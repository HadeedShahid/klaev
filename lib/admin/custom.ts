import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";

import { customStatus, type CustomStatus } from "../custom-jacket";
import type { Db } from "../db";
import { CUSTOM_STATUSES, customDetails, customJackets, customPayments, orderLines, orders, payments } from "../db/schema";
import { customerFor, newToken, nextNumber } from "../orders";
import { normalizePhone } from "../phone";
import { deletePayment, recordPayment, type Result } from "./orders";

// The custom jackets notebook. Nothing is required and nothing is blocked: a jacket is written down as
// it comes. "Make it an order" turns it into a normal order (source "custom", one line, no stock), and
// from then on the order holds its contact, price, cost and payments, so shipping, customers, sales and
// profit work as for any other. The jacket's page keeps writing to both.

const ok: Result = { ok: true };
const fail = (message: string) => ({ ok: false as const, message });
const GONE = "That jacket isn't there any more.";

const MAX_NOTES = 10_000;
const cut = (value: string, length = 200) => value.trim().slice(0, length) || null;
const wholeRupees = (amount: number) => Number.isSafeInteger(amount) && amount >= 0 && amount <= 10_000_000;

const withEverything = {
  details: { orderBy: asc(customDetails.id) },
  payments: true,
  order: {
    // Named one by one: a nested record comes back through json_array(), and D1 documents a limit of 32
    // arguments to a function, fewer than an order has columns.
    columns: { id: true, number: true, status: true, courierStatus: true, courierFee: true, shippedAt: true, name: true, phone: true, email: true, city: true, address1: true, discountTotal: true, deliveryFee: true },
    with: { lines: true, payments: true },
  },
} as const;

function find(db: Db, id: number) {
  if (!Number.isSafeInteger(id)) return Promise.resolve(undefined);
  return db.query.customJackets.findFirst({ where: eq(customJackets.id, id), with: withEverything });
}
type Row = NonNullable<Awaited<ReturnType<typeof find>>>;

// The jacket as its page shows it: the order's word where there's an order, its own before that.
function shown({ order, ...jacket }: Row) {
  const line = order?.lines[0] ?? null;
  const money = (order?.payments ?? jacket.payments)
    .map(({ id, method, amount, receivedAt }) => ({ id, method, amount, receivedAt }))
    .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime() || a.id - b.id);
  return {
    ...jacket,
    ...(order ? { name: order.name, phone: order.phone, email: order.email, city: order.city, address1: order.address1 } : {}),
    ...(line ? { title: line.title, price: line.unitPrice, cost: line.costPrice } : {}),
    status: customStatus(jacket, order),
    payments: money,
    paid: money.reduce((sum, payment) => sum + payment.amount, 0),
    order: order ? { number: order.number, status: order.status, courierStatus: order.courierStatus, courierFee: order.courierFee } : null,
  };
}
export type CustomJacket = ReturnType<typeof shown>;

export async function getCustomJacket(db: Db, id: number) {
  const row = await find(db, id);
  return row ? shown(row) : null;
}

// Every jacket, the last touched first. There are never enough of them to need pages.
export async function listCustomJackets(db: Db, { query = "" }: { query?: string } = {}) {
  const rows = await db.query.customJackets.findMany({ orderBy: [desc(customJackets.updatedAt), desc(customJackets.id)], with: withEverything });
  const text = query.trim().toLowerCase();
  const phone = normalizePhone(text);
  return rows
    .map(shown)
    .filter((jacket) => !text || [jacket.name, jacket.title, jacket.phone, jacket.order ? `#${jacket.order.number}` : null].some((value) => value?.toLowerCase().includes(text)) || (phone !== null && jacket.phone === phone));
}

export async function createCustomJacket(db: Db, input: { name: string; phone: string; title: string }) {
  const [created] = await db
    .insert(customJackets)
    .values({ token: newToken(), name: cut(input.name), phone: normalizePhone(input.phone) ?? cut(input.phone, 40), title: cut(input.title) })
    .returning({ id: customJackets.id });
  return created.id;
}

export type CustomInput = {
  status: string;
  // The status the page was opened with. Only a different pick moves anything, so a page left open
  // while the order was delivered can't pull it back.
  statusWas: string;
  title: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  address1: string;
  notes: string;
  size: string;
  measurements: Record<string, string>;
  // Null when left empty.
  price: number | null;
  cost: number | null;
  // Each picture or spec's note, by its id.
  detailNotes: Record<number, string>;
};

// What picking a status does to the jacket's order. Delivered and Closed end it, and anything earlier
// opens it again, so a wrong pick is put right by picking the right one. No stock is involved.
function orderFollows(status: CustomStatus, order: Pick<NonNullable<Row["order"]>, "status" | "shippedAt">): Partial<typeof orders.$inferInsert> {
  const now = new Date();
  const ended = order.status === "delivered" || order.status === "cancelled" || order.status === "refused";
  if (status === "delivered") {
    if (order.status === "delivered") return {};
    // Handed over without a courier unless it had shipped, so there's no charge to wait for.
    return { status: "delivered", deliveredAt: now, cancelledAt: null, refusedAt: null, ...(order.shippedAt ? {} : { courierFee: 0 }) };
  }
  if (status === "closed") {
    if (order.status === "cancelled" || order.status === "refused") return {};
    return { status: "cancelled", cancelledAt: now, deliveredAt: null };
  }
  if (!ended) return {};
  return {
    status: order.shippedAt ? "shipped" : "confirmed",
    deliveredAt: null,
    cancelledAt: null,
    refusedAt: null,
    ...(order.shippedAt ? {} : { courierFee: null }),
  };
}

// Saves the whole page. Only a figure that isn't a number is turned away, along with an order's price,
// name and number once there is an order.
export async function saveCustomJacket(db: Db, id: number, input: CustomInput): Promise<Result> {
  const row = await find(db, id);
  if (!row) return fail(GONE);
  if (input.price !== null && !wholeRupees(input.price)) return fail("The price is a whole number of rupees, like 25,000.");
  if (input.cost !== null && !wholeRupees(input.cost)) return fail("The cost is a whole number of rupees, like 14,000.");
  if (input.notes.length > MAX_NOTES) return fail("Those notes are too long to keep. Shorten them a little.");
  const { order } = row;
  const contact = {
    name: cut(input.name),
    phone: normalizePhone(input.phone) ?? cut(input.phone, 40),
    email: cut(input.email)?.toLowerCase() ?? null,
    city: cut(input.city),
    address1: cut(input.address1, 500),
  };
  if (order && (!contact.name || input.price === null)) return fail(`It's order #${order.number} now, so it needs a name and a price.`);
  if (order && !normalizePhone(input.phone)) return fail(`It's order #${order.number} now, so it needs a full mobile number.`);

  const picked = input.status === input.statusWas ? undefined : CUSTOM_STATUSES.find((candidate) => candidate === input.status);
  const title = cut(input.title);
  const measurements = Object.fromEntries(Object.entries(input.measurements).flatMap(([name, value]) => (value.trim() ? [[name, value.trim().slice(0, 300)]] : [])));
  const statements: BatchItem<"sqlite">[] = [
    db
      .update(customJackets)
      .set({ ...contact, status: picked ?? row.status, title, notes: input.notes.trim() || null, size: cut(input.size, 60), measurements, price: input.price, cost: input.cost, updatedAt: new Date() })
      .where(eq(customJackets.id, id)),
    ...row.details.flatMap((detail) => {
      const note = input.detailNotes[detail.id];
      return note === undefined || (note.trim() || null) === detail.note
        ? []
        : [db.update(customDetails).set({ note: note.trim().slice(0, 1000) || null }).where(eq(customDetails.id, detail.id))];
    }),
  ];
  if (order && input.price !== null) {
    statements.push(
      db
        .update(orders)
        .set({ ...contact, name: contact.name!, subtotal: input.price, total: input.price - order.discountTotal + order.deliveryFee, ...(picked ? orderFollows(picked, order) : {}) })
        .where(eq(orders.id, order.id)),
      db
        .update(orderLines)
        .set({ title: title ?? "Custom jacket", unitPrice: input.price, costPrice: input.cost })
        .where(eq(orderLines.orderId, order.id)),
    );
  }
  const [first, ...rest] = statements;
  await db.batch([first, ...rest]);
  return ok;
}

// Turns the jacket into a normal order, confirmed, with the payments so far on it. An order can't
// exist without a name, a number and a price, so those are asked for here and nowhere earlier.
export async function makeCustomOrder(db: Db, id: number): Promise<{ ok: true; number: number } | { ok: false; message: string }> {
  const row = await find(db, id);
  if (!row) return fail(GONE);
  if (row.order) return { ok: true, number: row.order.number };
  const { name, price } = row;
  const phone = normalizePhone(row.phone ?? "");
  const missing = [!name && "a name", !phone && "a full mobile number", price === null && "a price"].filter((item) => item !== false);
  if (!name || !phone || price === null) {
    return fail(`Saved. To make it an order it still needs ${missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0]}.`);
  }

  const now = new Date();
  const { token } = row;
  const orderId = sql`(SELECT id FROM orders WHERE token = ${token})`;
  const contact = { name, phone, email: row.email, city: row.city, address1: row.address1 };
  const buyer = await customerFor(db, contact);
  const status = row.status === "enquiry" ? "making" : row.status;
  try {
    await db.batch([
      buyer.statement,
      db.insert(orders).values({
        number: nextNumber,
        token,
        customerId: buyer.id,
        status: "confirmed",
        confirmedAt: now,
        paymentMethod: "bank_transfer",
        ...contact,
        subtotal: price,
        total: price,
        source: "custom",
        ...orderFollows(status, { status: "confirmed", shippedAt: null }),
      }),
      db.insert(orderLines).values({ orderId, title: row.title ?? "Custom jacket", size: "Custom", quantity: 1, unitPrice: price, costPrice: row.cost }),
      // Columns as in payments: id, order_id, method, amount, reference, note, received_at, created_at.
      db.insert(payments).select(sql`SELECT NULL, ${orderId}, method, amount, NULL, NULL, received_at, unixepoch() FROM custom_payments WHERE jacket_id = ${id}`),
      db.delete(customPayments).where(eq(customPayments.jacketId, id)),
      db.update(customJackets).set({ orderId, status }).where(eq(customJackets.id, id)),
    ]);
  } catch (error) {
    // A second press at the same moment: the token is taken, so nothing was written, and the order is there.
    const again = await find(db, id);
    if (again?.order) return { ok: true, number: again.order.number };
    throw error;
  }
  const [created] = await db.select({ number: orders.number }).from(orders).where(eq(orders.token, token));
  return { ok: true, number: created.number };
}

export async function addCustomPayment(db: Db, id: number, input: { method: string; amount: number; receivedAt: Date }): Promise<Result> {
  const row = await find(db, id);
  if (!row) return fail(GONE);
  if (row.order) return recordPayment(db, row.order.number, { ...input, reference: "" });
  const method = (["bank_transfer", "cash"] as const).find((candidate) => candidate === input.method);
  if (!method) return fail("Choose how it was paid.");
  if (!wholeRupees(input.amount) || input.amount === 0) return fail("The amount is a whole number of rupees.");
  if (Number.isNaN(input.receivedAt.getTime())) return fail("Add the date it was received.");
  await db.insert(customPayments).values({ jacketId: id, method, amount: input.amount, receivedAt: input.receivedAt });
  return ok;
}

export async function removeCustomPayment(db: Db, id: number, paymentId: number): Promise<Result> {
  const row = await find(db, id);
  if (!row) return fail(GONE);
  if (!(row.order?.payments ?? row.payments).some((payment) => payment.id === paymentId)) return fail("That payment isn't there any more.");
  if (row.order) return deletePayment(db, paymentId);
  await db.delete(customPayments).where(and(eq(customPayments.id, paymentId), eq(customPayments.jacketId, id)));
  return ok;
}

// A jacket written down by mistake. One that's an order stays: closing it keeps its money in the reports.
export async function deleteCustomJacket(db: Db, bucket: R2Bucket, id: number): Promise<Result> {
  const row = await find(db, id);
  if (!row) return ok;
  if (row.order) return fail(`It's order #${row.order.number}, so it can't be deleted. Pick Closed instead.`);
  const keys = row.details.flatMap((detail) => (detail.key ? [detail.key] : []));
  await db.batch([
    db.delete(customDetails).where(eq(customDetails.jacketId, id)),
    db.delete(customPayments).where(eq(customPayments.jacketId, id)),
    db.delete(customJackets).where(eq(customJackets.id, id)),
  ]);
  if (keys.length > 0) await bucket.delete(keys);
  return ok;
}

// Pictures come in as WebP, cut down in the browser (lib/photo-copies.ts), and PDFs as they are. Both
// sit in the private receipts bucket under the jacket.
export const MAX_PICTURE_BYTES = 10 * 1024 * 1024;
export const TOO_BIG = "That file is too big. 10 MB is the most it can be.";
export const newPictureKey = (id: number, pdf = false) => `custom/${id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${pdf ? "pdf" : "webp"}`;
const isPictureKeyFor = (id: number, key: string) => new RegExp(`^custom/${id}/\\d+-[0-9a-f]{8}\\.(webp|pdf)$`).test(key);
export const pictureType = (key: string) => (key.endsWith(".pdf") ? "application/pdf" : "image/webp");

// Puts a picture or PDF on the jacket once it's in the bucket, or a line for a note without one (no
// key). A PDF can't be told apart at a glance as a picture can, so its note starts as its file's name.
export async function addCustomDetail(db: Db, bucket: R2Bucket, id: number, key: string | null, fileName = ""): Promise<Result> {
  if (key !== null) {
    const stored = isPictureKeyFor(id, key) ? await bucket.head(key) : null;
    if (!stored) return fail("That file didn't arrive. Try again.");
    if (stored.size > MAX_PICTURE_BYTES) {
      await bucket.delete(key);
      return fail(TOO_BIG);
    }
  }
  const [jacket] = await db.select({ id: customJackets.id }).from(customJackets).where(eq(customJackets.id, id));
  if (!jacket) return fail(GONE);
  await db.batch([
    db.insert(customDetails).values({ jacketId: id, key, contentType: key ? pictureType(key) : null, note: cut(fileName.trim().replace(/\.pdf$/i, "")) }),
    db.update(customJackets).set({ updatedAt: new Date() }).where(eq(customJackets.id, id)),
  ]);
  return ok;
}

export async function removeCustomDetail(db: Db, bucket: R2Bucket, id: number, detailId: number): Promise<Result> {
  const [removed] = await db
    .delete(customDetails)
    .where(and(eq(customDetails.id, detailId), eq(customDetails.jacketId, id)))
    .returning({ key: customDetails.key });
  if (removed?.key) await bucket.delete(removed.key);
  return ok;
}
