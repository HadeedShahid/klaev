import { instant } from "@next/playwright";
import { expect, test } from "@playwright/test";

const CROPPED = [
  { title: "Black Cropped Sheepskin Leather Jacket", href: "/products/black-cropped-leather-jacket" },
  { title: "Dark Brown Cropped Sheepskin Leather Jacket", href: "/products/dark-brown-cropped-sheepskin-leather-jacket" },
  { title: "Burgundy Cropped Sheepskin Leather Jacket", href: "/products/burgundy-cropped-leather-jacket" },
];

test.describe("landing page", () => {
  test("opens on the cropped jackets with the price and a way to shop them", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Klaev. Men's leather jackets in Pakistan.");
    await expect(page.getByText("Cropped leather jackets.", { exact: true })).toBeVisible();
    await expect(page.getByTestId("hero-price").filter({ visible: true })).toHaveText("PKR 17,999");
    await expect(page.getByRole("link", { name: "Shop cropped" })).toHaveAttribute(
      "href",
      "/collections/cropped-leather-jackets",
    );
    await expect(page.getByRole("link", { name: "See the colours" })).toHaveAttribute("href", "#colours");
    await expect(page.getByRole("img", { name: /cropped leather jacket/i }).first()).toBeVisible();
  });

  test("the hero's colour picker swaps the photos, and a photo opens that jacket", async ({ page }) => {
    await page.goto("/");
    const picker = page.getByRole("radiogroup", { name: "Colour" });
    await expect(picker.getByRole("radio", { name: "Black" })).toBeChecked();
    const main = page.getByTestId("hero-main");
    await expect(main).toHaveAttribute("href", "/products/black-cropped-leather-jacket");

    await picker.getByRole("radio", { name: "Burgundy" }).check();
    await expect(main).toHaveAttribute("href", "/products/burgundy-cropped-leather-jacket");
    await expect(main.getByRole("img")).toHaveAttribute("src", /burgundy-cropped-leather-jacket/);

    await main.click();
    await page.waitForURL("**/products/burgundy-cropped-leather-jacket");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Burgundy Cropped Sheepskin Leather Jacket");
  });

  test("lets a shopper tap any of the three colours right under the hero", async ({ page }) => {
    await page.goto("/");
    const colours = page.getByRole("region", { name: "Three colours" });
    for (const jacket of CROPPED) {
      await expect(colours.getByRole("link", { name: new RegExp(jacket.title) })).toHaveAttribute("href", jacket.href);
    }
  });

  test("See the colours glides down to the colours, clear of the header", async ({ page }) => {
    await page.goto("/");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("smooth");
    await page.getByRole("link", { name: "See the colours" }).click();
    const heading = page.getByRole("region", { name: "Three colours" }).getByRole("heading");
    await expect(heading).toBeInViewport();
    // The sticky header must not cover the heading once the scroll settles.
    await expect.poll(async () => (await heading.boundingBox())?.y ?? 0).toBeGreaterThan(56);
    // The address stays clean, so the section doesn't come back with the page.
    expect(new URL(page.url()).hash).toBe("");
  });

  test("on a laptop, See the colours lands on the heading with every card whole in view", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 760 });
    await page.goto("/");
    await page.getByRole("link", { name: "See the colours" }).click();
    const section = page.getByRole("region", { name: "Three colours" });
    const heading = section.getByRole("heading");
    const header = (await page.locator("header").first().boundingBox())!;
    // Once the glide settles, the heading sits just under the header, not a band of hero above it.
    await expect
      .poll(async () => (await heading.boundingBox())!.y - (header.y + header.height), { timeout: 5000 })
      .toBeLessThan(40);
    expect((await heading.boundingBox())!.y).toBeGreaterThan(header.y + header.height);
    for (const card of await section.getByRole("listitem").all()) {
      const box = (await card.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(760);
    }
  });

  test("tapping a colour opens that jacket", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("region", { name: "Three colours" }).getByRole("link", { name: /Dark Brown/ }).click();
    await page.waitForURL("**/products/dark-brown-cropped-sheepskin-leather-jacket");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dark Brown Cropped Sheepskin Leather Jacket");
  });

  test("answers the four doubts, one section each", async ({ page }) => {
    await page.goto("/");
    for (const heading of ["Cut to the waist.", "Real leather, up close.", "Sized by chest.", "How you pay."]) {
      await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
    }
    await expect(page.getByRole("row", { name: "Bottom hem 19.25 20.25 21.25 22.25" })).toBeVisible();
  });

  test("the first two sections stay to two lines on a phone, and read in full on a wide screen", async ({ page }) => {
    for (const [width, height, lines] of [[390, 844, 2], [1280, 800, 3]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("/");
      for (const id of ["cut", "leather"]) {
        const line = page.getByRole("region", { name: id === "cut" ? "Cut to the waist." : "Real leather, up close." }).locator("p:visible").first();
        const { height: tall, leading } = await line.evaluate((node) => ({ height: node.getBoundingClientRect().height, leading: parseFloat(getComputedStyle(node).lineHeight) }));
        expect(Math.round(tall / leading), id).toBeLessThanOrEqual(lines);
      }
    }
  });

  test("shows exactly what a cropped jacket costs each way to pay", async ({ page }) => {
    await page.goto("/");
    const pay = page.getByRole("region", { name: "How you pay." });
    const cod = pay.getByTestId("pay-cod");
    await expect(cod).toContainText("PKR 2,000");
    await expect(cod).toContainText("PKR 16,899");
    await expect(cod).toContainText("PKR 18,899");
    await expect(pay.getByTestId("pay-bank")).toContainText("PKR 17,999");
    await expect(pay.getByText(/Size exchanges within 3 days of delivery/)).toBeVisible();
  });

  test("points to the other jackets and to made-to-order", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Shop lambskin" })).toHaveAttribute("href", "/collections/leather-jackets");
    // To the suede collection, which searches for "suede jacket pakistan" can rank, not its one jacket.
    await expect(page.getByRole("link", { name: "Shop suede" })).toHaveAttribute("href", "/collections/suede-jackets");
    // Each line's photo is named after its jacket, for image search.
    const lines = page.getByRole("region", { name: "More jackets" });
    await expect(lines.getByRole("img", { name: /Lambskin Leather Jacket$/ })).toBeVisible();
    await expect(lines.getByRole("img", { name: "Black Goatskin Suede Jacket" })).toBeVisible();
    // The made-to-order tile is covered in custom.spec.ts.
    await expect(page.getByRole("region", { name: "Custom leather jackets." }).getByRole("link", { name: "Design yours" })).toHaveAttribute(
      "href",
      "/custom-leather-jackets",
    );
  });

  test("the FAQ states the real payment and exchange terms", async ({ page }) => {
    await page.goto("/");
    await page.getByText("Do you offer Cash on Delivery?").click();
    await expect(page.getByText(/send a PKR 2,000 advance/i)).toBeVisible();
    await page.getByText("What if it does not fit?").click();
    await expect(page.getByText(/No refunds\./).filter({ visible: true }).first()).toBeVisible();
  });

  test("FAQ answers slide open and closed rather than jumping", async ({ page }) => {
    await page.goto("/");
    const item = page.locator("details").filter({ hasText: "Do you offer Cash on Delivery?" });
    const closed = (await item.boundingBox())?.height ?? 0;

    await item.getByText("Do you offer Cash on Delivery?").click();
    // Partway through, the answer is still unfolding.
    expect(await item.evaluate((element) => element.getAnimations().length)).toBeGreaterThan(0);
    await expect(item.getByText(/send a PKR 2,000 advance/i)).toBeVisible();
    await expect.poll(async () => (await item.boundingBox())?.height ?? 0).toBeGreaterThan(closed + 20);

    await item.getByText("Do you offer Cash on Delivery?").click();
    expect(await item.evaluate((element) => element.getAnimations().length)).toBeGreaterThan(0);
    await expect.poll(async () => item.evaluate((element) => (element as HTMLDetailsElement).open)).toBe(false);
  });

  test("shows no belts while they are hidden", async ({ page }) => {
    await page.goto("/");
    expect(await page.locator("main").innerText()).not.toMatch(/belt/i);
  });

  test("the headline and price are in the static shell", async ({ page, baseURL }) => {
    test.skip(true, "Cache Components is off until OpenNext fixes it on Workers; see AGENTS.md");
    await instant(
      page,
      async () => {
        await page.goto("/");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cropped leather jackets.");
        await expect(page.getByTestId("hero-price").filter({ visible: true })).toHaveText("PKR 17,999");
      },
      { baseURL },
    );
  });
});
