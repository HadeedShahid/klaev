import { CUSTOM } from "@/lib/custom";
import { formatPKR } from "@/lib/money";

// How the home page, the collection pages and the custom jackets page show in search results: the title (the layout adds
// " | Klaev" to a collection's) and the line under it. The collections' titles are Shopify's, word for
// word, so search sees no change. So are their descriptions, with corrections (delivery is free with
// bank transfer only, the belts are hidden, the suede is goatskin), except the lambskin and suede
// lines', rewritten to give their price (30 November 2026, below). A collection added in the admin
// gets a plain listing from its name (lib/seo.ts).
//
// The home page's follows what Pakistan searches (Google Trends, November 2026): "men" is the word
// most added to "leather jacket" after "pakistan", then "price". Its starting price is typed in, so
// change it here when the lambskin jackets' price changes. The description stays within 150
// characters, what Google showed whole on a phone (lib/seo.test.ts).
export type Listing = { title: string; description: string };

// The custom jackets page's (lib/custom.ts); the layout adds " | Klaev" to its title, 42 characters in
// all. What the searches showed (14 December 2026, a US search tool, so marketplaces outranked shops
// in Pakistan and no volumes were shown): the pages of the same kind in Pakistan call it "custom
// leather jackets" (The Jacket Maker's Pakistan page of that name, Idrees Leather's "Custom Leather
// Jackets and Goods"), with "customized", "made to measure" and "made to order" beside it. So the
// title is that phrase and Pakistan, nothing more: the owner turned down ", Made to Measure" on the
// end (15 December 2026). The prices come from lib/custom.ts; nothing the owner hasn't confirmed
// (the making time) is in either line.
export const CUSTOM_LISTING: Listing = {
  title: "Custom Leather Jackets in Pakistan",
  description: `Custom leather jackets cut to your measurements. Sheepskin and lambskin from ${formatPKR(CUSTOM.leatherFrom)}, suede from ${formatPKR(CUSTOM.suedeFrom)}. Send a photo on WhatsApp to start.`,
};

// A collection's listing, and the words its page shows under the jackets. {price} becomes the line's
// price from the jackets on sale (linePrice in lib/money.ts), so it never needs changing here.
//
// The lambskin and suede lines say their price (Search Console, 3 months to 30 November 2026): people
// add "price in pakistan" to jacket searches, and neither page said one. "Leather jacket price in
// pakistan" sat at position 47 and "suede jacket price in pakistan" at 28.
export type CollectionListing = Listing & { intro?: string };

export const HOME_LISTING: Listing = {
  title: "Men's Leather Jackets in Pakistan | Klaev",
  description:
    "Men's genuine leather jackets in Pakistan from PKR 14,999: cropped sheepskin, lambskin and suede. Cash on delivery, or free delivery on bank transfer.",
};

export const COLLECTION_LISTINGS: Record<string, CollectionListing> = {
  all: {
    title: "Genuine Leather Jackets Online in Pakistan",
    description: "Shop genuine leather jackets and suede jackets online in Pakistan. Export quality leather. Handcrafted with premium materials. Free delivery on bank transfer.",
  },
  "cropped-leather-jackets": {
    title: "Men’s Cropped Leather Jackets in Pakistan",
    description: "Shop men’s cropped leather jackets in full-grain sheepskin. Discover clean waist-length fits with free delivery on bank transfer from Klaev Pakistan.",
  },
  "leather-jackets": {
    title: "Men's Genuine Leather Jackets Online in Pakistan",
    description:
      "Men's genuine leather jackets in soft full-grain lambskin, {price} in Pakistan. No logos. Cash on delivery, or free delivery on bank transfer.",
    intro:
      "Men's leather jackets in full-grain lambskin, finished by hand in Pakistan. Soft from day one, and the grain ages into its own patina. Price in Pakistan: {price}. Cash on delivery, or free delivery on bank transfer.",
  },
  "suede-jackets": {
    title: "Men's Suede Leather Jackets Online in Pakistan",
    description:
      "Men's suede jackets in genuine goatskin suede, {price} in Pakistan. Matte and velvety. Cash on delivery, or free delivery on bank transfer.",
    intro:
      "Men's suede jackets in goatskin, finished as suede: matte and velvety in the hand. Lighter than full leather, for autumn evenings and mild winters. Price in Pakistan: {price}. Cash on delivery, or free delivery on bank transfer.",
  },
  "leather-belts": {
    title: "Men’s Leather Belts in Pakistan",
    description: "Men’s belts in single-piece cow leather, made in Pakistan. Pay cash on delivery or by bank transfer, delivered across Pakistan.",
  },
};
