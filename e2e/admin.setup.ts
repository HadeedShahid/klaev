import { expect, test as setup } from "@playwright/test";

import { ADMIN_SESSION, local, PASSWORD } from "./helpers";

// Signs in to the admin once, for signIn() in helpers.ts. The sign-in screen has its own test in admin.spec.ts.
setup("sign in to the admin", async ({ page }) => {
  setup.skip(!local, "signs in with the local test password");
  await page.goto("/admin/login");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  await page.context().storageState({ path: ADMIN_SESSION });
});
