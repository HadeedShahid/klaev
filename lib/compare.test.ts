import { describe, expect, it } from "vitest";

import type { Product } from "./catalog";
import { compareLines } from "./compare";

const jacket = (handle: string, collection: string, price: number, sizes: Record<string, boolean>, tags: string[] = []) =>
  ({
    handle,
    collection,
    price,
    tags,
    images: [{ src: `${handle}.webp`, width: 4, height: 5, alt: "" }],
    variants: Object.entries(sizes).map(([size, available]) => ({ id: size, sku: size, size, colour: null, available })),
  }) as unknown as Product;

const brown = jacket("brown", "cropped-leather-jackets", 17999, { S: false, M: false, L: false });
const black = jacket("black", "cropped-leather-jackets", 17999, { S: true, M: false, L: true });
const lambskin = jacket("lambskin", "leather-jackets", 14999, { M: true, L: false });
const oxblood = jacket("oxblood", "leather-jackets", 15999, { M: false, L: false });
const suede = jacket("suede", "suede-jackets", 18999, { M: false });
const belt = jacket("belt", "leather-belts", 2500, { One: true });
const all = [brown, black, oxblood, lambskin, suede, belt];

describe("comparing the lines", () => {
  it("gives each line one column, marks the one being viewed and shows its own photo", () => {
    const columns = compareLines(all, "brown");
    expect(columns.map(({ name, current }) => [name, current])).toEqual([["Cropped", true], ["Lambskin", false], ["Suede", false]]);
    expect(columns[0].image?.src).toBe("brown.webp");
    // The others show one that can be bought.
    expect(columns[1].image?.src).toBe("lambskin.webp");
  });

  it("takes sizes and prices from the catalog, across a line's colours", () => {
    const [cropped, lamb, sued] = compareLines(all, "brown");
    expect([cropped.sizes, cropped.price]).toEqual(["S, L", "PKR 17,999"]);
    expect([lamb.sizes, lamb.price]).toEqual(["M", "From PKR 14,999"]);
    expect(sued.sizes).toBe("Sold out");
  });

  it("links a line with colours to its collection, and a lone jacket to its page", () => {
    const [, lamb, sued] = compareLines(all, "brown");
    expect(lamb.href).toBe("/collections/leather-jackets");
    expect(sued.href).toBe("/products/suede");
  });

  it("isn't shown on a belt, nor with nothing to compare", () => {
    expect(compareLines(all, "belt")).toEqual([]);
    expect(compareLines([brown, black], "brown")).toEqual([]);
  });
});
