import { describe, expect, it } from "vitest";

import snapshot from "@/data/catalog.json";

import { closerLook } from "./closer-look";

const jackets = snapshot.products.filter((product) => product.collection !== "leather-belts");

describe("a closer look", () => {
  it.each(jackets.map((jacket) => [jacket.handle, jacket] as const))("finds a photo for every detail of %s", (_, jacket) => {
    const cards = closerLook(jacket);
    expect(cards.length).toBe(jacket.collection === "cropped-leather-jackets" ? 5 : 4);
    expect(new Set(cards.map((card) => card.image.src)).size).toBe(cards.length);
    for (const card of cards) {
      expect(`${card.name} ${card.line} ${card.alt}`).not.toMatch(/[–—]/);
      // A crop is never stretched past what its photo holds on a sharp phone (300px card, twice over).
      expect(card.image.width / (card.zoom ?? 1)).toBeGreaterThanOrEqual(590);
    }
  });

  it("drops a card whose photo was removed, and the section once too few are left", () => {
    const [jacket] = jackets;
    const [first, ...rest] = closerLook(jacket);
    const without = (gone: string[]) => closerLook({ handle: jacket.handle, images: jacket.images.filter((image) => !gone.includes(image.src)) });
    expect(without([first.image.src])).toHaveLength(rest.length);
    expect(without(rest.map((card) => card.image.src))).toEqual([]);
  });

  it("shows nothing for a product it doesn't know", () => {
    expect(closerLook({ handle: "new-jacket", images: jackets[0].images })).toEqual([]);
  });
});
