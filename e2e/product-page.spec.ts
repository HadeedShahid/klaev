import { expect, test } from "@playwright/test";

const CROPPED = "/products/dark-brown-cropped-sheepskin-leather-jacket";
const LAMBSKIN = "/products/black-lambskin-leather-jacket";

test.describe("product page", () => {
  test("shows the name, price and every photo", async ({ page }) => {
    await page.goto(CROPPED);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Dark Brown Cropped Sheepskin Leather Jacket",
    );
    await expect(page.getByTestId("product-price").filter({ visible: true })).toHaveText("PKR 17,999");
    await expect(page.getByRole("img", { name: /photo \d+ of 12$/ })).toHaveCount(12);
  });

  test("keeps the search title and description the Shopify store ranked with", async ({ page }) => {
    // Not a page whose stock the checkout tests change (they sell burgundy S and suede XL).
    await page.goto("/products/black-cropped-leather-jacket");
    await expect(page).toHaveTitle("Men’s Black Cropped Leather Jacket | Klaev Pakistan");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /^Shop Klaev’s men’s black cropped leather jacket, crafted from full-grain sheepskin/,
    );
  });

  // Search lists each size by its own link (?variant=, as Shopify's were), and Google wants that link
  // to open with the size chosen: "showing the right image, price, and availability".
  test("a link to one size opens with that size chosen; a sold-out size's link opens with it marked sold out", async ({ page }) => {
    const sizes = page.getByRole("radiogroup", { name: "Size" });
    const buy = page.getByTestId("buy-button");

    await page.goto(`${CROPPED}?variant=49253873647687`);
    await expect(sizes.getByRole("radio", { name: /^S\b/ })).toBeChecked();
    await expect(buy).toHaveText("Add to cart, size S");

    // XL is sold out: it can't be chosen, so nothing is, and XL says so.
    await page.goto(`${CROPPED}?variant=49253873745991`);
    await expect(sizes.getByRole("radio", { name: /^XL\b/ })).toBeDisabled();
    await expect(sizes.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(buy).toHaveText("Choose a size");

    // Another product's size, or a made-up one, picks nothing.
    await page.goto(`${CROPPED}?variant=45831741505607`);
    await expect(buy).toHaveText("Choose a size");
    await expect(sizes.getByRole("radio", { checked: true })).toHaveCount(0);
  });

  test("choosing a size puts it in the address, so the link keeps it, without adding a step to Back", async ({ page }) => {
    const sizes = page.getByRole("radiogroup", { name: "Size" });
    await page.goto("/collections/all");
    await page.goto(`${CROPPED}?utm_source=instagram`);

    await sizes.getByRole("radio", { name: /^S\b/ }).check();
    await expect(page).toHaveURL(`${CROPPED}?utm_source=instagram&variant=49253873647687`);
    await sizes.getByRole("radio", { name: /^L\b/ }).check();
    await expect(page).toHaveURL(`${CROPPED}?utm_source=instagram&variant=49253873713223`);

    // The address it now shows opens with that size chosen.
    await page.reload();
    await expect(sizes.getByRole("radio", { name: /^L\b/ })).toBeChecked();
    await expect(page.getByTestId("buy-button")).toHaveText("Add to cart, size L");

    // Back leaves the jacket in one step, rather than going back through the sizes.
    await page.goBack();
    await expect(page).toHaveURL(/\/collections\/all$/);
  });

  test("sizes name their measurements, and sold-out sizes stay visible but can't be chosen", async ({
    page,
  }) => {
    await page.goto(CROPPED);
    const sizes = page.getByRole("radiogroup", { name: "Size" });

    await expect(sizes.getByRole("radio", { name: /^M\b/ })).toBeEnabled();
    await expect(sizes.getByText("Jacket chest 43 in")).toBeVisible();

    const soldOut = sizes.getByRole("radio", { name: /^XL\b/ });
    await expect(soldOut).toBeDisabled();
    await expect(sizes.getByText("Sold out")).toBeVisible();
  });

  test("body-measured jackets give the chest range each size fits", async ({ page }) => {
    await page.goto(LAMBSKIN);
    const sizes = page.getByRole("radiogroup", { name: "Size" });
    await expect(sizes.getByText("Fits chest 38 to 40 in")).toBeVisible();
  });

  test("the details accordion slides open", async ({ page }) => {
    await page.goto(CROPPED);
    const section = page.locator("details").filter({ hasText: "Key features" });
    await section.getByText("Key features").click();
    expect(await section.evaluate((element) => element.getAnimations().length)).toBeGreaterThan(0);
    await expect(section.getByText("Full-grain sheepskin", { exact: false }).first()).toBeVisible();
  });

  test("the size guide opens a measurement table", async ({ page }) => {
    await page.goto(CROPPED);
    await page.getByText("Size guide").click();
    const table = page.getByRole("table").filter({ hasText: "Shoulder" });
    await expect(table.getByRole("columnheader", { name: "Inches" })).toBeVisible();
    for (const row of ["Chest 20.5 21.5 22.5 23.5", "Bottom hem 19.25 20.25 21.25 22.25", "Shoulder 17.25 17.75 18.25 18.75", "Sleeve length 25 25 26 26", "Back length (C.B.) 22.5 23 23.5 24"]) {
      await expect(table.getByRole("row", { name: row })).toBeVisible();
    }
  });

  test("lambskin and suede jackets open their own chart, in centimetres", async ({ page }) => {
    for (const handle of ["black-lambskin-leather-jacket", "oxblood-lambskin-leather-jacket", "black-suede-jacket"]) {
      await page.goto(`/products/${handle}`);
      await page.locator("summary", { hasText: "Size guide" }).click();
      const table = page.getByRole("table").filter({ hasText: "Shoulder" });
      await expect(table.getByRole("columnheader", { name: "Centimetres" })).toBeVisible();
      await expect(table.getByRole("row")).toHaveCount(10);
      await expect(table.getByRole("row", { name: "Sleeve length 65.9 66.5 67.1" })).toBeVisible();
      // The panel opens all the way: the last row isn't clipped.
      const cuff = table.getByRole("row", { name: "Cuff 12.4 13 13.6" });
      await cuff.scrollIntoViewIfNeeded();
      await expect(cuff).toBeInViewport();
    }
  });

  test("spells out what cash on delivery and bank transfer each cost", async ({ page }) => {
    await page.goto(CROPPED);
    const payment = page.getByRole("region", { name: "How you pay" });

    const cod = payment.getByTestId("pay-cod").filter({ visible: true });
    await expect(cod).toContainText("Cash on delivery");
    await expect(cod).toContainText("PKR 2,000");
    await expect(cod).toContainText("PKR 16,899");
    await expect(cod).toContainText("PKR 900");

    const bank = payment.getByTestId("pay-bank").filter({ visible: true });
    await expect(bank).toContainText("Bank transfer");
    await expect(bank).toContainText("PKR 17,999");
    await expect(bank).toContainText("Free delivery");
  });

  test("states the exchange policy and offers WhatsApp help", async ({ page }) => {
    await page.goto(CROPPED);
    await expect(page.getByText("Size exchanges within 3 days of delivery")).toBeVisible();
    await expect(page.getByText("No refunds.").filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /WhatsApp/ }).first()).toHaveAttribute(
      "href",
      /^https:\/\/wa\.me\/923231483650/,
    );
  });

  test("the buy button asks for a size first, then names it", async ({ page }) => {
    await page.goto(CROPPED);
    const buy = page.getByTestId("buy-button").filter({ visible: true });

    await expect(buy).toHaveText("Choose a size");
    await buy.click();
    await expect(page).toHaveURL(CROPPED);
    await expect(page.getByRole("radiogroup", { name: "Size" })).toBeInViewport();

    await page.getByRole("radio", { name: /^M\b/ }).check();
    await expect(buy).toHaveText("Add to cart, size M");
  });

  test("the buy bar says what to send now and keeps its height when a size is chosen", async ({ page }) => {
    await page.goto("/products/oxblood-lambskin-leather-jacket");
    const bar = page.getByTestId("buy-bar").filter({ visible: true });
    await expect(bar).toContainText("PKR 2,000 to confirm");
    const before = await bar.boundingBox();

    await page.getByRole("radio", { name: /^XL\b/ }).check();
    await expect(page.getByTestId("buy-button").filter({ visible: true })).toHaveText("Add to cart, size XL");
    const after = await bar.boundingBox();
    expect(after?.height).toBe(before?.height);
  });

  test("adds a sized jacket to the cart", async ({ page }) => {
    await page.goto(CROPPED);
    await page.getByRole("radio", { name: /^M\b/ }).check();
    await page.getByTestId("buy-button").filter({ visible: true }).click();

    // The cart drawer confirms it, with the jacket and its size.
    await expect(
      page.getByRole("dialog", { name: "Cart" }).getByRole("listitem").filter({ hasText: "Size M" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("link", { name: "Cart, 1 item" })).toBeVisible();
  });

  test("a closer look shows the jacket's details, swiped or stepped with the arrows", async ({ page }) => {
    await page.goto(CROPPED);
    const look = page.getByRole("region", { name: "A closer look" });
    const cards = look.getByRole("listitem");
    await expect(cards.filter({ hasText: "Pointed collar" }).getByRole("img", { name: /collar and front zip of the dark brown/ })).toBeVisible();
    await expect(look.getByRole("img")).toHaveCount(5);

    // Phones swipe: no arrows, and the last card can be brought fully into view.
    await expect(look.getByRole("button")).toHaveCount(0);
    const last = cards.filter({ hasText: "Cropped to the waist" });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 0.9 });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload();
    const back = look.getByRole("button", { name: "Previous detail" });
    const forward = look.getByRole("button", { name: "Next detail" });
    await expect(back).toHaveAttribute("aria-disabled", "true");
    await expect(async () => {
      await forward.click();
      await expect(back).toHaveAttribute("aria-disabled", "false", { timeout: 1000 });
    }).toPass();
    await expect(async () => {
      await forward.click();
      await expect(forward).toHaveAttribute("aria-disabled", "true", { timeout: 3000 });
    }).toPass();
    // Down to the section only: the arrows have to have brought the last card in sideways themselves.
    await look.evaluate((section) => section.scrollIntoView());
    await expect(last).toBeInViewport({ ratio: 0.9 });
  });

  test("compares the lines, marking the one being viewed and linking to the others", async ({ page }) => {
    await page.goto(LAMBSKIN);
    const table = page.getByRole("table", { name: "Compare the jackets" });
    await expect(table.getByRole("row", { name: "Leather Sheepskin Lambskin Goatskin suede" })).toBeVisible();
    await expect(table.getByRole("row", { name: "Price PKR 17,999 PKR 14,999 PKR 18,999" })).toBeVisible();

    const here = table.getByRole("columnheader", { name: /Lambskin/ });
    await expect(here).toContainText("You're here");
    await expect(here.getByRole("link")).toHaveCount(0);
    await expect(table.getByRole("link", { name: /Suede/ })).toHaveAttribute("href", "/products/black-suede-jacket");
    await table.getByRole("link", { name: /Cropped/ }).click();
    await expect(page).toHaveURL("/collections/cropped-leather-jackets");
  });

  test("an unknown product is a real 404", async ({ page }) => {
    const response = await page.goto("/products/not-a-real-product");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page isn't here");
    await expect(page.getByRole("link", { name: "See all products" })).toHaveAttribute("href", "/");
  });
});
