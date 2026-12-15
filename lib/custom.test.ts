import { describe, expect, it } from "vitest";

import { CUSTOM, CUSTOM_DESIGNS, CUSTOM_SLOTS, CUSTOM_STYLES, customLink, customMessage, RACING, RACING_DETAILS, RIDING_NAMES } from "./custom";

describe("custom jackets", () => {
  it("starts leather at PKR 30,000 and suede at PKR 40,000, in whole rupees", () => {
    expect(CUSTOM.leatherFrom).toBe(30_000);
    expect(CUSTOM.suedeFrom).toBe(40_000);
    expect(Number.isInteger(CUSTOM.leatherFrom) && Number.isInteger(CUSTOM.suedeFrom)).toBe(true);
  });

  it("writes the WhatsApp message, naming the style when there is one", () => {
    expect(customMessage()).toBe("Hi Klaev, I'd like a custom leather jacket made to my measurements.");
    expect(customMessage("biker jacket")).toBe("Hi Klaev, I'd like a custom biker jacket made to my measurements.");
  });

  it("opens a chat with the store with that message written", () => {
    const link = new URL(customLink("bomber jacket"));
    expect(link.origin + link.pathname).toBe("https://wa.me/923231483650");
    expect(link.searchParams.get("text")).toBe(customMessage("bomber jacket"));
  });

  it("has a picture slot for every style it shows", () => {
    for (const style of [...CUSTOM_STYLES, RACING]) if (style.slot) expect(CUSTOM_SLOTS).toContain(style.slot);
    for (const detail of RACING_DETAILS) expect(CUSTOM_SLOTS).toContain(detail.slot);
    for (const design of CUSTOM_DESIGNS) {
      expect(CUSTOM_SLOTS).toContain(design.slot);
      for (const detail of design.details) expect(CUSTOM_SLOTS).toContain(detail.slot);
    }
  });

  it("shows the designs as Klaev's own: no other brand, no claims on what the hides are", () => {
    expect(CUSTOM_DESIGNS.map((design) => design.name)).toEqual([
      "Suede frog-closure jacket",
      "Motif trucker",
      "Croc-embossed biker",
      "Rockstar biker",
    ]);
    for (const design of CUSTOM_DESIGNS) expect(design.details).toHaveLength(2);
    // The croc look is embossed leather, and nothing says what the collar and lining are made of.
    const words = JSON.stringify(CUSTOM_DESIGNS);
    expect(words).not.toMatch(/chrome|hearts|\bace\b|atelier|crocodile|shearling|sherpa|faux|fur\b/i);
  });

  it("calls riding jackets padded, never certified: the owner's pads carry no CE rating", () => {
    expect(RIDING_NAMES).toEqual(["Racing", "Café racer", "Touring"]);
    const riding = [RACING, ...CUSTOM_STYLES.filter((style) => style.riding)];
    for (const style of riding) expect(style.hide).toMatch(/, padded$/);
    expect(JSON.stringify({ CUSTOM_STYLES, RACING, RACING_DETAILS })).not.toMatch(/\bCE\b|certif/i);
  });

  it("starts from nine styles, a full three by three, with the two riding styles side by side", () => {
    expect(CUSTOM_STYLES.map((style) => style.name)).toEqual([
      "Cropped",
      "Bomber",
      "Overshirt",
      "Aviator",
      "Biker",
      "Trucker",
      "Car coat",
      "Café racer",
      "Touring",
    ]);
    expect(new Set(CUSTOM_STYLES.map((style) => style.ask)).size).toBe(9);
  });

  it("keeps the brand's punctuation: no em or en dashes in any line", () => {
    const words = JSON.stringify({ CUSTOM, CUSTOM_STYLES, RACING, RACING_DETAILS, CUSTOM_DESIGNS });
    expect(words).not.toMatch(/[–—]/);
  });
});
