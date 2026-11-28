import { expect, test, type Page } from "@playwright/test";

import { addToCart } from "./helpers";

// A page opened before a deploy calls its server actions by the IDs of the build it came from. When a
// deploy changes them, the server answers that it doesn't know the action (a 409 with this header),
// and Next throws. These tests answer the action that way, as a deploy would, and check the page
// recovers through its error screen instead of Next's blank "Application error".
async function answerAsAfterADeploy(page: Page) {
  await page.route(
    () => true,
    (route) => {
      const request = route.request();
      if (request.method() === "POST" && request.headers()["next-action"]) {
        return route.fulfill({ status: 409, headers: { "x-nextjs-action-not-found": "1" }, body: "" });
      }
      return route.fallback();
    },
  );
}

test("a product page left open across a deploy asks for a reload, and Add to cart works after it", async ({ page }) => {
  // Dark brown S: tests add it to the cart, but no test orders it, so it stays in stock.
  await page.goto("/products/dark-brown-cropped-sheepskin-leather-jacket");
  await answerAsAfterADeploy(page);
  await page.getByRole("radio", { name: /^S\b/ }).check();
  await page.getByTestId("buy-button").filter({ visible: true }).click();

  await expect(page.getByRole("heading", { name: "This page needs a refresh", level: 1 })).toBeVisible();
  await expect(page.getByText("Your cart is saved.")).toBeVisible();
  // The store's header stays, so the shopper is still plainly on Klaev.
  await expect(page.getByRole("banner")).toBeVisible();

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.getByRole("button", { name: "Reload the page" }).click();
  await expect(page.getByRole("heading", { name: "This page needs a refresh" })).toBeHidden();
  await addToCart(page, "S");
});

test.describe("admin", () => {
  const base = process.env.BASE_URL;
  const local = !base || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);
  test.skip(!local, "signs in with the local test password");

  test("an admin page left open across a deploy keeps its menu, asks for a reload, and works after it", async ({ page }) => {
    await page.goto("/admin");
    await page.getByLabel("Password").fill(process.env.ADMIN_TEST_PASSWORD ?? "local-admin-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
    await page.goto("/admin/settings");
    await answerAsAfterADeploy(page);
    await page.getByRole("button", { name: "Save" }).first().click();

    await expect(page.getByRole("heading", { name: "This page needs a refresh", level: 1 })).toBeVisible();
    await expect(page.getByText("check it went through")).toBeVisible();
    // On a phone the menu lives in the page header; the error screen keeps it.
    await expect(page.getByRole("button", { name: "Toggle Sidebar" }).filter({ visible: true })).toBeVisible();

    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.getByRole("button", { name: "Reload the page" }).click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Save" }).first().click();
    await expect(page.getByRole("status").filter({ hasText: "The store shows the new amounts now." })).toBeVisible();
  });
});
