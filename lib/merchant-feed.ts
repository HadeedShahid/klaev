import type { Product } from "./catalog";
import { sharedImage } from "./seo";
import { STORE } from "./store";

// The store as Google Merchant Center reads it (free listings and Shopping ads): an RSS feed in
// Google's product namespace, one item per size, served at /feeds/google.xml and fetched by Google
// once a day. Delivery and exchanges are set on the Merchant Center account, so items don't repeat
// them. https://support.google.com/merchants/answer/7052112

// Merchant Center first got the store from Shopify's app, whose item IDs are
// shopify_ZZ_<Shopify product>_<Shopify variant>. Sizes kept their Shopify variant IDs here, so with
// each product's Shopify number they keep their item IDs too, and Google keeps their approvals and
// history instead of treating them as new products. A product made since gets klaev_<size>.
const SHOPIFY_PRODUCTS: Record<string, string> = {
  "dark-brown-cropped-sheepskin-leather-jacket": "9077865939015",
  "burgundy-cropped-leather-jacket": "9075770949703",
  "black-cropped-leather-jacket": "8422906495047",
  "black-suede-jacket": "7346324996167",
  "oxblood-lambskin-leather-jacket": "7346321195079",
  "black-lambskin-leather-jacket": "7346114953287",
  "black-stitched-leather-belt": "7480560418887",
  "black-studded-leather-belt": "7480559108167",
  "brown-textured-leather-belt": "7480558944327",
  "maroon-stitched-leather-belt": "7480553537607",
  "brown-dotted-leather-belt": "7480546951239",
  "brown-black-twin-shade-leather-belt": "7480403361863",
};

const JACKETS = "Apparel & Accessories > Clothing > Outerwear > Coats & Jackets";
const MORE_PHOTOS = 10;

// Every value goes between tags, never in an attribute, so quotes can stay as they are.
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The leather, as the jacket's name gives it: "Sheepskin leather", "Goatskin suede".
function material(title: string) {
  const skin = title.match(/\b(sheepskin|lambskin|goatskin|cowhide)\b/i)?.[1].toLowerCase();
  if (!skin) return undefined;
  return `${skin[0].toUpperCase()}${skin.slice(1)} ${/\bsuede\b/i.test(title) ? "suede" : "leather"}`;
}

function itemId(product: Product, variantId: string) {
  const shopify = SHOPIFY_PRODUCTS[product.handle];
  return shopify ? `shopify_ZZ_${shopify}_${variantId}` : `klaev_${variantId}`;
}

function items(product: Product) {
  const [first, ...rest] = product.images.map((image) => sharedImage(image).url);
  if (!first) return [];
  const title = /^men/i.test(product.title) ? product.title : `Men's ${product.title}`;
  const description = product.intro.length > 0 ? product.intro.join("\n\n") : (product.tagline ?? product.seoDescription ?? product.title);
  const onSale = product.compareAtPrice !== null && product.compareAtPrice > product.price;
  return product.variants.map((variant) => {
    const fields: [string, string | undefined][] = [
      ["id", itemId(product, variant.id)],
      ["item_group_id", product.handle],
      ["title", variant.size ? `${title}, Size ${variant.size}` : title],
      ["description", description],
      ["link", `${STORE.siteUrl}/products/${product.handle}?variant=${variant.id}`],
      ["image_link", first],
      ...rest.slice(0, MORE_PHOTOS).map((url): [string, string] => ["additional_image_link", url]),
      ["availability", variant.available ? "in_stock" : "out_of_stock"],
      ["price", `${onSale ? product.compareAtPrice : product.price} PKR`],
      ["sale_price", onSale ? `${product.price} PKR` : undefined],
      ["brand", "Klaev"],
      ["condition", "new"],
      ["identifier_exists", "no"],
      ["google_product_category", product.collection.endsWith("-jackets") ? JACKETS : undefined],
      ["gender", "male"],
      ["age_group", "adult"],
      ["color", product.colour ?? variant.colour ?? undefined],
      ["size", variant.size ?? undefined],
      ["material", material(product.title)],
    ];
    const lines = fields.flatMap(([name, value]) => (value === undefined ? [] : [`<g:${name}>${escape(value)}</g:${name}>`]));
    return `<item>\n${lines.join("\n")}\n</item>`;
  });
}

export function merchantFeed(products: Product[]) {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">`,
    `<channel>`,
    `<title>Klaev</title>`,
    `<link>${STORE.siteUrl}/</link>`,
    `<description>Men's leather jackets, delivered across Pakistan.</description>`,
    ...products.flatMap(items),
    `</channel>`,
    `</rss>`,
    "",
  ].join("\n");
}
