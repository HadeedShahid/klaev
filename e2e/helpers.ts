import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

// Tests that sign in to the admin or place orders run only against a local server: they use the local
// test password (.dev.vars.example) and change orders and stock.
const base = process.env.BASE_URL;
export const local = !base || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);
export const PASSWORD = process.env.ADMIN_TEST_PASSWORD ?? "local-admin-password";

// The session admin.setup.ts signs in for, once a run. The built Worker allows five sign-ins a minute,
// as the live one does, so tests share it rather than each signing in.
export const ADMIN_SESSION = "test-results/.auth/admin.json";

// Opens the admin's dashboard, signed in.
export async function signIn(page: Page) {
  await page.context().addCookies(JSON.parse(readFileSync(ADMIN_SESSION, "utf8")).cookies);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
}

// Adds one unit of a size to stock, from the admin's inventory. Needs to be signed in.
export async function restock(page: Page, title: string, size: string) {
  await page.goto("/admin/inventory");
  const row = page.getByRole("row").filter({ hasText: title }).filter({ has: page.getByRole("cell", { name: size, exact: true }) });
  await row.getByRole("button", { name: "Restock" }).click();
  const dialog = page.getByRole("dialog", { name: `Restock ${title}, size ${size}` });
  await dialog.getByLabel("How many came in").fill("1");
  await dialog.getByRole("button", { name: "Restock" }).click();
  await expect(dialog).toBeHidden();
}

// Adds the product on the current page to the cart (choosing `size` first when given), then closes
// the cart drawer that slides in, so the test can carry on with the page.
export async function addToCart(page: Page, size?: string) {
  if (size) await page.getByRole("radio", { name: new RegExp(`^${size}\\b`) }).check();
  await page.getByTestId("buy-button").filter({ visible: true }).click();
  const drawer = page.getByRole("dialog", { name: "Cart" });
  await expect(drawer.getByRole("listitem").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
}
