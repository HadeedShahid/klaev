import { relations, sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";

import type { SizeGuide } from "../sizing";

// Money is whole rupees: PKR has no paisa in practice, and formatPKR refuses fractions.
// Times are Unix seconds. Column names are snake_case in SQL (see `casing` in lib/db and drizzle.config.ts).

export type ProductSection = {
  heading: string;
  items: { title: string | null; text: string }[];
  paragraphs: string[];
};

const createdAt = integer({ mode: "timestamp" })
  .notNull()
  .default(sql`(unixepoch())`);
const updatedAt = integer({ mode: "timestamp" })
  .notNull()
  .default(sql`(unixepoch())`)
  .$onUpdate(() => new Date());

export const collections = sqliteTable("collections", {
  handle: text().primaryKey(),
  title: text().notNull(),
  position: integer().notNull().default(0),
});

export const products = sqliteTable(
  "products",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    handle: text().notNull().unique(),
    // Drafts are kept but never shown or sold (belts are drafts until they launch). Archived products
    // are retired: hidden from the store and from the admin's working lists.
    status: text({ enum: ["active", "draft", "archived"] }).notNull().default("draft"),
    title: text().notNull(),
    collectionHandle: text()
      .notNull()
      .references(() => collections.handle, { onUpdate: "cascade" }),
    price: integer().notNull(),
    compareAtPrice: integer(),
    colour: text(),
    tagline: text(),
    // A line under the size buttons, in the owner's words: the model's height and size worn, how it fits.
    fitNote: text(),
    intro: text({ mode: "json" }).$type<string[]>().notNull().default([]),
    sections: text({ mode: "json" }).$type<ProductSection[]>().notNull().default([]),
    sizeGuide: text({ mode: "json" }).$type<SizeGuide>(),
    tags: text({ mode: "json" }).$type<string[]>().notNull().default([]),
    // Kept from Shopify so search results keep their wording through the move.
    seoTitle: text(),
    seoDescription: text(),
    position: integer().notNull().default(0),
    publishedAt: integer({ mode: "timestamp" }),
    createdAt,
    updatedAt,
  },
  (t) => [index("products_collection_idx").on(t.collectionHandle)],
);

export const variants = sqliteTable(
  "variants",
  {
    // Variants imported from Shopify keep their Shopify ids, so carts and old orders still resolve.
    id: integer().primaryKey({ autoIncrement: true }),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text().notNull().unique(),
    size: text(),
    colour: text(),
    position: integer().notNull().default(0),
    // Units free to sell. An order takes its units when it is placed; a cancellation puts them back.
    stock: integer().notNull().default(0),
    // What Klaev paid per unit, for profit reports. Never shown on the storefront.
    costPrice: integer(),
    createdAt,
    updatedAt,
  },
  (t) => [index("variants_product_idx").on(t.productId), check("variants_stock_check", sql`${t.stock} >= 0`)],
);

export const productImages = sqliteTable(
  "product_images",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    position: integer().notNull().default(0),
    src: text().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    alt: text().notNull(),
  },
  (t) => [index("product_images_product_idx").on(t.productId)],
);

export const customers = sqliteTable(
  "customers",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    name: text(),
    // Lowercase. Some customers only ever gave a phone number.
    email: text().unique(),
    // International format, +92 for Pakistan (lib/phone.ts).
    phone: text(),
    acceptsMarketing: integer({ mode: "boolean" }).notNull().default(false),
    address1: text(),
    address2: text(),
    city: text(),
    province: text(),
    postalCode: text(),
    country: text().notNull().default("PK"),
    tags: text({ mode: "json" }).$type<string[]>().notNull().default([]),
    note: text(),
    shopifyId: text().unique(),
    createdAt,
    updatedAt,
  },
  (t) => [index("customers_phone_idx").on(t.phone)],
);

// pending: placed, waiting for the advance or transfer. refused: turned away at the door (returned to origin).
export const ORDER_STATUSES = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled", "refused"] as const;
// Where a shipped parcel is, as the courier's tracking shows it. Set by hand from the admin.
export const COURIER_STATUSES = ["booked", "in_transit", "out_for_delivery", "attempted", "returning"] as const;
export const PAYMENT_METHODS = ["cod", "bank_transfer", "in_person"] as const;

export const orders = sqliteTable(
  "orders",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    // The number customers see. Shopify used #1001 to #1021; this store carries on from there.
    number: integer().notNull().unique(),
    // The secret in the customer's order link (/orders/<token>). Orders imported from Shopify have none.
    token: text().unique(),
    customerId: integer().references(() => customers.id, { onDelete: "set null" }),
    status: text({ enum: ORDER_STATUSES }).notNull().default("pending"),
    paymentMethod: text({ enum: PAYMENT_METHODS }).notNull(),
    // Contact and delivery details as given with the order, kept even if the customer record changes.
    name: text().notNull(),
    email: text(),
    phone: text(),
    address1: text(),
    address2: text(),
    city: text(),
    province: text(),
    postalCode: text(),
    country: text().notNull().default("PK"),
    // subtotal is the lines before any discount; total = subtotal - discountTotal + deliveryFee.
    subtotal: integer().notNull(),
    discountCode: text(),
    discountTotal: integer().notNull().default(0),
    deliveryFee: integer().notNull().default(0),
    total: integer().notNull(),
    // Cash on delivery: the advance sent to confirm the order. The courier collects the rest.
    advance: integer().notNull().default(0),
    // What the courier charged Klaev upfront for this parcel (delivery, plus cash handling on COD).
    courierFee: integer(),
    // What the courier kept when paying a COD order's cash out: 4% of the COD amount as tax, and
    // anything else it deducted. Set with the payout.
    codTax: integer().notNull().default(0),
    trackingNumber: text(),
    // While shipped: booked, in transit, out for delivery, a failed attempt, or on its way back.
    courierStatus: text({ enum: COURIER_STATUSES }),
    courierStatusAt: integer({ mode: "timestamp" }),
    note: text(),
    // web: placed on the site. manual: entered by Klaev (WhatsApp, in person). exchange: a size
    // exchange, sent out against the order it replaces. custom: made from a custom jacket (customJackets).
    source: text({ enum: ["web", "manual", "exchange", "custom"] }).notNull().default("web"),
    // An exchange: the order it replaces, the size coming back, and when that arrived and went back in stock.
    exchangeOf: integer().references((): AnySQLiteColumn => orders.id, { onDelete: "set null" }),
    returnVariantId: integer().references(() => variants.id, { onDelete: "set null" }),
    returnedAt: integer({ mode: "timestamp" }),
    shopifyId: text().unique(),
    createdAt,
    confirmedAt: integer({ mode: "timestamp" }),
    packedAt: integer({ mode: "timestamp" }),
    shippedAt: integer({ mode: "timestamp" }),
    deliveredAt: integer({ mode: "timestamp" }),
    cancelledAt: integer({ mode: "timestamp" }),
    refusedAt: integer({ mode: "timestamp" }),
    // When the courier paid this COD order's cash out to Klaev.
    paidOutAt: integer({ mode: "timestamp" }),
    // When the "How is it fitting?" email asked for a review. It's sent once.
    reviewAskedAt: integer({ mode: "timestamp" }),
    updatedAt,
  },
  (t) => [
    index("orders_customer_idx").on(t.customerId),
    index("orders_status_idx").on(t.status),
    index("orders_created_idx").on(t.createdAt),
  ],
);

export const orderLines = sqliteTable(
  "order_lines",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    // Null once the variant is deleted; the copied details below keep the line readable.
    variantId: integer().references(() => variants.id, { onDelete: "set null" }),
    title: text().notNull(),
    size: text(),
    sku: text(),
    quantity: integer().notNull(),
    unitPrice: integer().notNull(),
    // Unit cost when sold, so later cost changes do not rewrite past profit.
    costPrice: integer(),
  },
  (t) => [
    index("order_lines_order_idx").on(t.orderId),
    index("order_lines_variant_idx").on(t.variantId),
    check("order_lines_quantity_check", sql`${t.quantity} > 0`),
  ],
);

// Discount codes customers type at checkout: a percentage or a fixed amount off the order, or free
// delivery. Every limit is optional. Uses are counted from the orders that carry the code.
export const DISCOUNT_KINDS = ["percent", "fixed", "free_delivery"] as const;

export const discounts = sqliteTable("discounts", {
  id: integer().primaryKey({ autoIncrement: true }),
  // Stored in capitals; customers can type it any way.
  code: text().notNull().unique(),
  kind: text({ enum: DISCOUNT_KINDS }).notNull(),
  // Percent off (1 to 100) or rupees off; unused for free delivery.
  value: integer().notNull().default(0),
  minSubtotal: integer(),
  startsAt: integer({ mode: "timestamp" }),
  endsAt: integer({ mode: "timestamp" }),
  usageLimit: integer(),
  // One use per phone number.
  oncePerCustomer: integer({ mode: "boolean" }).notNull().default(false),
  active: integer({ mode: "boolean" }).notNull().default(true),
  createdAt,
  updatedAt,
});

// Every change to a size's stock and why, newest last: a restock, a count corrected by hand, a sale,
// or pieces back from a cancelled or refused order. `stockAfter` is what was left after it.
export const STOCK_REASONS = ["restock", "correction", "sale", "cancelled", "refused", "edit", "exchange"] as const;

export const stockChanges = sqliteTable(
  "stock_changes",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    variantId: integer()
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    change: integer().notNull(),
    stockAfter: integer().notNull(),
    reason: text({ enum: STOCK_REASONS }).notNull(),
    orderId: integer().references(() => orders.id, { onDelete: "set null" }),
    note: text(),
    createdAt,
  },
  (t) => [index("stock_changes_variant_idx").on(t.variantId)],
);

// The payment ledger: every rupee received against an order. Paid so far is the sum of its rows.
// A COD advance is a bank_transfer row on a cod order; the courier's collection is a cod row.
export const payments = sqliteTable(
  "payments",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    method: text({ enum: ["bank_transfer", "cod", "cash"] }).notNull(),
    amount: integer().notNull(),
    reference: text(),
    note: text(),
    receivedAt: integer({ mode: "timestamp" }).notNull(),
    createdAt,
  },
  (t) => [index("payments_order_idx").on(t.orderId)],
);

// The files kept on an order in the private klaev-receipts R2 bucket, under `key`: the customer's
// payment receipts (they may send several), and one each of the admin's own records: the courier's
// shipping receipt, and for cash on delivery the courier's payout voucher and the screenshot of
// its transfer.
export const RECEIPT_KINDS = ["payment", "shipping", "voucher", "payout"] as const;
export type ReceiptKind = (typeof RECEIPT_KINDS)[number];

export const receipts = sqliteTable(
  "receipts",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    key: text().notNull().unique(),
    contentType: text().notNull(),
    size: integer().notNull(),
    // What the file is (RECEIPT_KINDS). Only "payment" receipts are the customer's; the rest are the
    // admin's own records, never shown to the customer.
    kind: text({ enum: RECEIPT_KINDS }).notNull().default("payment"),
    createdAt,
  },
  (t) => [index("receipts_order_idx").on(t.orderId)],
);

// Store settings the admin will edit, one JSON value per key (lib/settings.ts).
// A checkout someone started: what they'd typed and what was in the cart, saved once the phone
// number is in. It's abandoned if no order follows; `orderId` is set when one does.
export const checkouts = sqliteTable(
  "checkouts",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    // The browser's key to its own checkout (the klaev_checkout cookie).
    token: text().notNull().unique(),
    name: text(),
    email: text(),
    phone: text().notNull(),
    city: text(),
    address: text(),
    lines: text({ mode: "json" }).$type<{ variantId: number; title: string; size: string | null; quantity: number; price: number }[]>().notNull(),
    subtotal: integer().notNull(),
    orderId: integer().references(() => orders.id, { onDelete: "set null" }),
    // When Klaev followed up on WhatsApp.
    contactedAt: integer({ mode: "timestamp" }),
    createdAt,
    updatedAt,
  },
  (t) => [index("checkouts_phone_idx").on(t.phone), index("checkouts_updated_idx").on(t.updatedAt)],
);

// The journal: articles at /blogs/blog/<handle>, the address Shopify gave them. The body is plain
// text: a blank line starts a paragraph, "## " a heading, "- " a list item (lib/journal.ts).
export const POST_STATUSES = ["draft", "published"] as const;

export const posts = sqliteTable("posts", {
  id: integer().primaryKey({ autoIncrement: true }),
  handle: text().notNull().unique(),
  title: text().notNull(),
  excerpt: text(),
  body: text().notNull().default(""),
  coverSrc: text(),
  coverWidth: integer(),
  coverHeight: integer(),
  coverAlt: text(),
  status: text({ enum: POST_STATUSES }).notNull().default("draft"),
  publishedAt: integer({ mode: "timestamp" }),
  seoTitle: text(),
  seoDescription: text(),
  createdAt,
  updatedAt,
});

// What happens on the store, for Analytics: page views from the tracker, and carts and orders
// recorded by the server. A visitor is a random id kept a year in a cookie, a session one kept for
// 30 minutes after the last page. The first event of a session carries where the visit came from.
export const EVENT_TYPES = ["view", "cart", "order"] as const;

export const events = sqliteTable(
  "events",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    type: text({ enum: EVENT_TYPES }).notNull(),
    visitorId: text().notNull(),
    sessionId: text().notNull(),
    // The session's first page: its source, referrer and campaign are set here only.
    entry: integer({ mode: "boolean" }).notNull().default(false),
    path: text().notNull().default(""),
    productHandle: text(),
    source: text(),
    referrer: text(),
    campaign: text(),
    device: text({ enum: ["phone", "tablet", "desktop"] }),
    country: text(),
    city: text(),
    orderNumber: integer(),
    createdAt,
  },
  (t) => [
    index("events_created_idx").on(t.createdAt),
    index("events_type_created_idx").on(t.type, t.createdAt),
    index("events_session_idx").on(t.sessionId),
  ],
);

// The store's pages and policies as edited in the admin. A page with no row here shows its
// starting text from data/pages.ts.
export const pages = sqliteTable("pages", {
  handle: text().primaryKey(),
  title: text().notNull(),
  description: text().notNull(),
  body: text().notNull(),
  updatedAt,
});

// Messages from the contact form, newest first in the admin's inbox until handled.
export const MESSAGE_SUBJECTS = ["general", "order", "custom", "exchange"] as const;

export const messages = sqliteTable(
  "messages",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    name: text().notNull(),
    email: text(),
    phone: text(),
    subject: text({ enum: MESSAGE_SUBJECTS }).notNull().default("general"),
    body: text().notNull(),
    handledAt: integer({ mode: "timestamp" }),
    createdAt,
  },
  (t) => [index("messages_created_idx").on(t.createdAt)],
);

// What buyers say about what they bought. Every review belongs to a real order: written through the
// review link on a delivered order's page, or typed in by Klaev from a WhatsApp or Instagram message
// the customer agreed to share. Nothing shows on the store until it's published.
export const REVIEW_STATUSES = ["pending", "published", "hidden"] as const;
export const REVIEW_SOURCES = ["site", "whatsapp", "instagram"] as const;

export const reviews = sqliteTable(
  "reviews",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    orderId: integer().references(() => orders.id, { onDelete: "set null" }),
    // One review per line of an order.
    orderLineId: integer()
      .unique()
      .references(() => orderLines.id, { onDelete: "set null" }),
    rating: integer().notNull(),
    body: text(),
    // As shown on the store: a first name and an initial, and the city the order went to.
    name: text().notNull(),
    city: text(),
    size: text(),
    status: text({ enum: REVIEW_STATUSES }).notNull().default("pending"),
    source: text({ enum: REVIEW_SOURCES }).notNull().default("site"),
    // Picked for the home page.
    featured: integer({ mode: "boolean" }).notNull().default(false),
    reply: text(),
    // A photo the customer sent of them wearing it, and the screenshot of a message typed in from
    // WhatsApp or Instagram. Both are stored like product photos (lib/admin/media.ts).
    photoSrc: text(),
    photoWidth: integer(),
    photoHeight: integer(),
    screenshotSrc: text(),
    screenshotWidth: integer(),
    screenshotHeight: integer(),
    publishedAt: integer({ mode: "timestamp" }),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("reviews_product_status_idx").on(t.productId, t.status),
    index("reviews_order_idx").on(t.orderId),
    check("reviews_rating_check", sql`${t.rating} BETWEEN 1 AND 5`),
  ],
);

export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  value: text({ mode: "json" }).notNull(),
  updatedAt,
});

// The custom jackets notebook (/admin/custom): each jacket from the first enquiry on, filled in any
// order. Once it's made into an order, that order holds the contact, price, cost and payments, and the
// jacket reads them from there (lib/admin/custom.ts), so the two can't disagree.
export const CUSTOM_STATUSES = ["enquiry", "making", "ready", "delivered", "closed"] as const;

export const customJackets = sqliteTable(
  "custom_jackets",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    status: text({ enum: CUSTOM_STATUSES }).notNull().default("enquiry"),
    // Its order's token, made with the jacket: orders.token is unique, so it can only become one order.
    token: text().notNull().unique(),
    // What the jacket is, as the customer reads it on their order.
    title: text(),
    name: text(),
    // International format where it reads as a number, otherwise as typed.
    phone: text(),
    email: text(),
    city: text(),
    address1: text(),
    notes: text(),
    // S, M or anything else they go by, and the measurements by name (lib/custom-jacket.ts), as typed.
    size: text(),
    measurements: text({ mode: "json" }).$type<Record<string, string>>().notNull().default({}),
    price: integer(),
    cost: integer(),
    orderId: integer()
      .unique()
      .references(() => orders.id, { onDelete: "set null" }),
    createdAt,
    updatedAt,
  },
  (t) => [index("custom_jackets_status_idx").on(t.status)],
);

// A picture with a note on it ("this zipper, size 8"), or either alone. The files are in the private
// klaev-receipts bucket, under `key`.
export const customDetails = sqliteTable(
  "custom_details",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    jacketId: integer()
      .notNull()
      .references(() => customJackets.id, { onDelete: "cascade" }),
    key: text().unique(),
    contentType: text(),
    note: text(),
    createdAt,
  },
  (t) => [index("custom_details_jacket_idx").on(t.jacketId)],
);

// Money in before there's an order. Making the order moves these rows into its payments.
export const customPayments = sqliteTable(
  "custom_payments",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    jacketId: integer()
      .notNull()
      .references(() => customJackets.id, { onDelete: "cascade" }),
    method: text({ enum: ["bank_transfer", "cash"] }).notNull(),
    amount: integer().notNull(),
    receivedAt: integer({ mode: "timestamp" }).notNull(),
    createdAt,
  },
  (t) => [index("custom_payments_jacket_idx").on(t.jacketId)],
);

// The phones that get the admin's alerts: one row per browser that turned them on in Settings, with
// the address and keys its push service gave it (lib/push.ts).
export const alertDevices = sqliteTable("alert_devices", {
  id: integer().primaryKey({ autoIncrement: true }),
  endpoint: text().notNull().unique(),
  p256dh: text().notNull(),
  auth: text().notNull(),
  createdAt,
});

export const collectionsRelations = relations(collections, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  collection: one(collections, { fields: [products.collectionHandle], references: [collections.handle] }),
  variants: many(variants),
  images: many(productImages),
}));

export const variantsRelations = relations(variants, ({ one }) => ({
  product: one(products, { fields: [variants.productId], references: [products.id] }),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, { fields: [orders.customerId], references: [customers.id] }),
  lines: many(orderLines),
  payments: many(payments),
  receipts: many(receipts),
  customJacket: one(customJackets),
}));

export const customJacketsRelations = relations(customJackets, ({ one, many }) => ({
  order: one(orders, { fields: [customJackets.orderId], references: [orders.id] }),
  details: many(customDetails),
  payments: many(customPayments),
}));

export const customDetailsRelations = relations(customDetails, ({ one }) => ({
  jacket: one(customJackets, { fields: [customDetails.jacketId], references: [customJackets.id] }),
}));

export const customPaymentsRelations = relations(customPayments, ({ one }) => ({
  jacket: one(customJackets, { fields: [customPayments.jacketId], references: [customJackets.id] }),
}));

export const orderLinesRelations = relations(orderLines, ({ one }) => ({
  order: one(orders, { fields: [orderLines.orderId], references: [orders.id] }),
  variant: one(variants, { fields: [orderLines.variantId], references: [variants.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
}));

export const stockChangesRelations = relations(stockChanges, ({ one }) => ({
  variant: one(variants, { fields: [stockChanges.variantId], references: [variants.id] }),
  order: one(orders, { fields: [stockChanges.orderId], references: [orders.id] }),
}));

export const receiptsRelations = relations(receipts, ({ one }) => ({
  order: one(orders, { fields: [receipts.orderId], references: [orders.id] }),
}));
