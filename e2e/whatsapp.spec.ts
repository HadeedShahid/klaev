import { expect, test } from "@playwright/test";

// "Ask us on WhatsApp" under the size step, and the owner's fit note under the sizes.
// Dark brown S: tests add it to the cart, but no test orders it, so it stays in stock.
const CROPPED = "/products/dark-brown-cropped-sheepskin-leather-jacket";

const base = process.env.BASE_URL;
const local = !base || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);
const PASSWORD = process.env.ADMIN_TEST_PASSWORD ?? "local-admin-password";

test("Ask us on WhatsApp opens a chat that names the jacket, and the size once one is chosen", async ({ page }) => {
  await page.goto(CROPPED);
  const ask = page.getByTestId("ask-link").filter({ visible: true });
  await expect(ask).toContainText("Questions? Ask us on WhatsApp");
  await expect(ask).toHaveAttribute("target", "_blank");
  const message = async () => new URL((await ask.getAttribute("href"))!).searchParams.get("text");
  expect(await message()).toBe("Hi Klaev, I have a question about the Dark Brown Cropped Sheepskin Leather Jacket.");
  await page.getByRole("radiogroup", { name: "Size" }).getByRole("radio", { name: /^S\b/ }).check();
  expect(await message()).toBe("Hi Klaev, I have a question about the Dark Brown Cropped Sheepskin Leather Jacket in size S.");
});

test.describe("with the admin", () => {
  test.skip(!local, "signs in with the local test password and changes a product");

  test("the fit note written in the admin shows under the sizes, and goes when cleared", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    // Each phone writes on its own jacket, so the two runs don't clear each other's note.
    const [title, path] =
      testInfo.project.name === "iphone"
        ? ["Black Lambskin Leather Jacket", "/products/black-lambskin-leather-jacket"]
        : ["Oxblood Lambskin Leather Jacket", "/products/oxblood-lambskin-leather-jacket"];
    const note = `Model is 5'11" and wears M (${testInfo.project.name}).`;

    await page.goto("/admin");
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
    await page.goto("/admin/products");
    const editor = (await page.getByRole("link", { name: title, exact: true }).getAttribute("href"))!;

    await page.goto(editor);
    await page.getByLabel("Fit note").fill(note);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await page.goto(path);
    await expect(page.getByText(note).filter({ visible: true })).toBeVisible();

    await page.goto(editor);
    await page.getByLabel("Fit note").fill("");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await page.goto(path);
    await expect(page.getByText(note)).toHaveCount(0);
  });
});
