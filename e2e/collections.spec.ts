import { expect, test } from "@playwright/test";

test.describe("collections", () => {
  test("a line lists its jackets", async ({ page }) => {
    await page.goto("/collections/cropped-leather-jackets");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Men’s Cropped Leather Jackets");
    await expect(page.getByRole("main").getByRole("link", { name: /Cropped Sheepskin Leather Jacket/ })).toHaveCount(3);
  });

  test("the lambskin and suede pages say what the line is and its price in Pakistan, after the jackets", async ({ page }) => {
    for (const [path, price] of [
      ["/collections/leather-jackets", "PKR 14,999"],
      ["/collections/suede-jackets", "PKR 18,999"],
    ]) {
      await page.goto(path);
      const intro = page.getByText(`Price in Pakistan: ${price}.`);
      await expect(intro).toBeVisible();
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", new RegExp(`${price} in Pakistan`));
      // The jackets come first, so a phone still opens on them.
      const firstJacket = await page.getByRole("main").getByRole("listitem").first().boundingBox();
      expect((await intro.boundingBox())!.y, path).toBeGreaterThan(firstJacket!.y);
    }
  });

  test("shop all lists every jacket and no belts", async ({ page }) => {
    await page.goto("/collections/all");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("All");
    await expect(page.getByRole("main").getByRole("link", { name: /Jacket/ })).toHaveCount(6);
    expect(await page.locator("main").innerText()).not.toMatch(/belt/i);
  });

  test("the header's Shop link opens shop all", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Shop" }).click();
    await page.waitForURL("**/collections/all");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("All");
  });

  for (const path of ["/collections/not-a-collection", "/products/not-a-jacket"]) {
    test(`${path} is not on the site`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page isn't here");
    });
  }

  // The belts are hidden for now, but old links to them still lead somewhere to shop (e2e/seo.spec.ts).
  for (const path of ["/collections/leather-belts", "/products/black-stitched-leather-belt"]) {
    test(`${path} opens shop all while the belts are hidden`, async ({ page }) => {
      await page.goto(path);
      await page.waitForURL("**/collections/all");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("All");
    });
  }
});
