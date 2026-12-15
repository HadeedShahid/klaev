import { expect, test } from "@playwright/test";

test.describe("header", () => {
  test("is a full-width glass bar that stays in reach", async ({ page }) => {
    await page.goto("/products/dark-brown-cropped-sheepskin-leather-jacket");
    const bar = page.locator("header").first();
    const style = await bar.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        blur: computed.backdropFilter || computed.getPropertyValue("-webkit-backdrop-filter"),
        background: computed.backgroundColor,
      };
    });
    expect(style.blur).toContain("blur");
    // Translucent white, so what scrolls beneath shows through. Browsers report it in their own colour
    // syntax (lab, oklch, rgba); whichever, the alpha is below 1.
    expect(style.background).toMatch(/(\/\s*|,\s*)0?\.\d+\)$/);

    const box = await bar.boundingBox();
    expect(box!.x).toBe(0);
    expect(box!.width).toBe(page.viewportSize()!.width);

    await page.evaluate(() => window.scrollTo(0, 1600));
    await expect.poll(async () => (await bar.boundingBox())?.y ?? 999).toBe(0);
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Shop" })).toBeVisible();
  });

  test("Shop is ink like the wordmark, so it reads over dark leather beneath the glass", async ({ page }) => {
    await page.goto("/");
    const colour = (name: string) =>
      page.locator("header").getByRole("link", { name, exact: true }).evaluate((link) => getComputedStyle(link).color);
    expect(await colour("Shop")).toBe(await colour("Klaev"));
  });

  test("Shop and Custom sit side by side left of the wordmark, even on a 360px phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    const shop = (await nav.getByRole("link", { name: "Shop", exact: true }).boundingBox())!;
    const custom = (await nav.getByRole("link", { name: "Custom", exact: true }).boundingBox())!;
    const wordmark = (await page.locator("header").getByRole("link", { name: "Klaev", exact: true }).boundingBox())!;
    expect(custom.y).toBe(shop.y);
    expect(shop.x + shop.width).toBeLessThanOrEqual(custom.x);
    expect(custom.x + custom.width).toBeLessThan(wordmark.x);
    // Big enough to tap.
    expect(custom.height).toBeGreaterThanOrEqual(44);
    await expect(nav.getByRole("link", { name: "Custom", exact: true })).toHaveAttribute("href", "/custom-leather-jackets");
  });

  // Shop and the tag apart by 18px on most phones and 20px from tablets up; narrower phones get what
  // they can spare while the tag keeps 8px clear of the wordmark's K.
  test("Shop and the Custom tag stand apart, and the tag stays clear of the wordmark", async ({ page }) => {
    for (const [width, apart] of [
      [360, 10],
      [375, 14],
      [390, 18],
      [1280, 20],
    ]) {
      await page.setViewportSize({ width, height: 780 });
      await page.goto("/");
      const gaps = await page.evaluate(() => {
        const text = (node: Node, end?: number) => {
          const range = document.createRange();
          range.setStart(node, 0);
          range.setEnd(node, end ?? node.textContent!.length);
          return range.getBoundingClientRect();
        };
        const nav = document.querySelector('nav[aria-label="Main"]')!;
        const shop = text(nav.querySelector("a")!.firstChild!);
        const pill = nav.querySelector(".leather-tag")!.getBoundingClientRect();
        const mark = [...document.querySelector('header a[href="/"]')!.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)!;
        return { apart: pill.left - shop.right, clear: text(mark, 1).left - pill.right };
      });
      expect(gaps.apart, `${width}px`).toBeCloseTo(apart, 0);
      expect(gaps.clear, `${width}px`).toBeGreaterThanOrEqual(8);
    }
  });

  test("Custom is a Leather tag: a black leather pill with a moving sheen and a running stitch round its edge", async ({ page }) => {
    await page.goto("/");
    const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Custom", exact: true });
    const pill = link.locator(".leather-tag");
    const stitch = pill.locator("svg");
    await expect(stitch).toHaveAttribute("aria-hidden", "true");

    // A 32px pill inside the 44px tap target, and the stitch inset 3px all round it.
    const linkBox = (await link.boundingBox())!;
    const pillBox = (await pill.boundingBox())!;
    const stitchBox = (await stitch.boundingBox())!;
    expect(linkBox.height).toBeGreaterThanOrEqual(44);
    expect(pillBox.height).toBeCloseTo(32, 0);
    expect(stitchBox.x - pillBox.x).toBeCloseTo(3, 0);
    expect(stitchBox.y - pillBox.y).toBeCloseTo(3, 0);
    expect(stitchBox.width).toBeCloseTo(pillBox.width - 6, 0);
    expect(stitchBox.height).toBeCloseTo(pillBox.height - 6, 0);

    const style = await pill.evaluate((element) => {
      const computed = getComputedStyle(element);
      const rect = getComputedStyle(element.querySelector("rect")!);
      return {
        color: computed.color,
        image: computed.backgroundImage,
        size: computed.backgroundSize,
        flow: computed.animationName,
        stitch: rect.animationName,
        dashes: rect.strokeDasharray,
      };
    });
    expect(style.color).toBe("rgb(255, 255, 255)");
    expect(style.image).toContain("linear-gradient");
    expect(style.size).toBe("200% 100%");
    expect(style.flow).toBe("leather-tag-flow");
    expect(style.stitch).toBe("leather-tag-stitch");
    expect(style.dashes.replace(/px/g, "").replace(/,/g, "")).toBe("3 3");
  });

  test("the Leather tag holds still for visitors who ask for less motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const pill = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Custom", exact: true }).locator(".leather-tag");
    const style = await pill.evaluate((element) => ({
      flow: getComputedStyle(element).animationName,
      image: getComputedStyle(element).backgroundImage,
      stitch: getComputedStyle(element.querySelector("rect")!).animationName,
      stroke: getComputedStyle(element.querySelector("rect")!).strokeDasharray,
    }));
    expect(style.flow).toBe("none");
    expect(style.stitch).toBe("none");
    // Still the gradient and still the stitch, just not moving.
    expect(style.image).toContain("linear-gradient");
    expect(style.stroke).not.toBe("none");
  });

  test("visitors who ask for less transparency get a solid bar", async ({ page, browserName }) => {
    // Only Chromium can emulate the setting, through the DevTools protocol.
    test.skip(browserName !== "chromium", "Chromium only");
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
    });
    await page.goto("/");
    const style = await page.locator("header").first().evaluate((element) => {
      const computed = getComputedStyle(element);
      return { blur: computed.backdropFilter, background: computed.backgroundColor };
    });
    expect(style.blur).toBe("none");
    expect(style.background).not.toMatch(/(\/\s*|,\s*)0?\.\d+\)$/);
  });
});
