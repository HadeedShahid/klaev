// @vitest-environment node
import { describe, expect, test } from "vitest";

import type { Product } from "./catalog";
import { merchantFeed } from "./merchant-feed";

const photo = (n: number) => ({
  src: `https://media.klaev.com/products/black-cropped-leather-jacket/photo${n}.webp`,
  width: 2560,
  height: 3200,
  alt: `Photo ${n}`,
});

const cropped: Product = {
  handle: "black-cropped-leather-jacket",
  status: "active",
  title: "Black Cropped Sheepskin Leather Jacket",
  collection: "cropped-leather-jackets",
  price: 17999,
  compareAtPrice: null,
  colour: "Black",
  tagline: "Cropped clean. Built in full grain.",
  fitNote: null,
  seoTitle: "Men’s Black Cropped Leather Jacket | Klaev Pakistan",
  seoDescription: null,
  intro: ["Cut to sit at the waist.", "A-grade full-grain sheepskin, finished in Pakistan."],
  sections: [],
  variants: [
    { id: "45831741505607", sku: "KLAEV-CROP-BLK-S", size: "S", colour: "Black", available: true },
    { id: "45831741538375", sku: "KLAEV-CROP-BLK-M", size: "M", colour: "Black", available: false },
  ],
  sizeGuide: null,
  images: Array.from({ length: 12 }, (_, i) => photo(i + 1)),
  tags: [],
};

// A jacket added in the admin after Shopify: no Shopify number, a sale price, and words to escape.
const added: Product = {
  ...cropped,
  handle: "tan-suede-trucker-jacket",
  title: "Tan Goatskin Suede Trucker Jacket",
  collection: "suede-jackets",
  price: 15999,
  compareAtPrice: 18999,
  colour: "Tan",
  intro: ["Suede & a <b>trucker</b> cut."],
  variants: [{ id: "49999999999001", sku: "SUD-TAN-L", size: "L", colour: null, available: true }],
  images: [photo(1)],
};

const items = (xml: string) => [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((match) => match[1]);
const field = (item: string, name: string) => [...item.matchAll(new RegExp(`<g:${name}>([^<]*)</g:${name}>`, "g"))].map((match) => match[1]);

describe("the Google Merchant Center feed", () => {
  test("is RSS in Google's product namespace", () => {
    const xml = merchantFeed([cropped]);
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0" xmlns:g="http:\/\/base.google.com\/ns\/1.0">/);
    expect(xml).toContain("<link>https://klaev.com/</link>");
    expect(xml.trim().endsWith("</rss>")).toBe(true);
  });

  test("lists each size as its own item, grouped by jacket, opening on that size", () => {
    const [small, medium] = items(merchantFeed([cropped]));
    expect(field(small, "item_group_id")).toEqual(["black-cropped-leather-jacket"]);
    expect(field(small, "title")).toEqual(["Men's Black Cropped Sheepskin Leather Jacket, Size S"]);
    expect(field(small, "link")).toEqual(["https://klaev.com/products/black-cropped-leather-jacket?variant=45831741505607"]);
    expect(field(small, "size")).toEqual(["S"]);
    expect(field(small, "availability")).toEqual(["in_stock"]);
    expect(field(medium, "title")).toEqual(["Men's Black Cropped Sheepskin Leather Jacket, Size M"]);
    expect(field(medium, "availability")).toEqual(["out_of_stock"]);
  });

  test("a jacket from the Shopify days keeps the item IDs Shopify gave Google; one added since gets its own", () => {
    const [small, medium] = items(merchantFeed([cropped]));
    expect(field(small, "id")).toEqual(["shopify_ZZ_8422906495047_45831741505607"]);
    expect(field(medium, "id")).toEqual(["shopify_ZZ_8422906495047_45831741538375"]);
    expect(field(items(merchantFeed([added]))[0], "id")).toEqual(["klaev_49999999999001"]);
  });

  test("says what the jacket is: price, brand, men's, adult, new, colour, leather and category", () => {
    const [small] = items(merchantFeed([cropped]));
    expect(field(small, "price")).toEqual(["17999 PKR"]);
    expect(field(small, "sale_price")).toEqual([]);
    expect(field(small, "brand")).toEqual(["Klaev"]);
    expect(field(small, "condition")).toEqual(["new"]);
    expect(field(small, "identifier_exists")).toEqual(["no"]);
    expect(field(small, "gender")).toEqual(["male"]);
    expect(field(small, "age_group")).toEqual(["adult"]);
    expect(field(small, "color")).toEqual(["Black"]);
    expect(field(small, "material")).toEqual(["Sheepskin leather"]);
    expect(field(small, "google_product_category")).toEqual(["Apparel &amp; Accessories &gt; Clothing &gt; Outerwear &gt; Coats &amp; Jackets"]);
    expect(field(small, "description")).toEqual(["Cut to sit at the waist.\n\nA-grade full-grain sheepskin, finished in Pakistan."]);
  });

  test("shows the first photo and up to ten more, each at the 1200 wide copy", () => {
    const [small] = items(merchantFeed([cropped]));
    expect(field(small, "image_link")).toEqual(["https://media.klaev.com/products/black-cropped-leather-jacket/photo1-1200.webp"]);
    const more = field(small, "additional_image_link");
    expect(more).toHaveLength(10);
    expect(more[0]).toBe("https://media.klaev.com/products/black-cropped-leather-jacket/photo2-1200.webp");
  });

  test("a sale shows the old price with the sale price, as the jacket's page does", () => {
    const [tan] = items(merchantFeed([added]));
    expect(field(tan, "price")).toEqual(["18999 PKR"]);
    expect(field(tan, "sale_price")).toEqual(["15999 PKR"]);
  });

  test("escapes what it quotes, and takes the colour and leather from the jacket", () => {
    const [tan] = items(merchantFeed([added]));
    expect(field(tan, "description")).toEqual(["Suede &amp; a &lt;b&gt;trucker&lt;/b&gt; cut."]);
    expect(field(tan, "color")).toEqual(["Tan"]);
    expect(field(tan, "material")).toEqual(["Goatskin suede"]);
  });

  test("leaves out a jacket with no photo, which Google can't list", () => {
    expect(items(merchantFeed([{ ...added, images: [] }, cropped]))).toHaveLength(2);
  });
});
