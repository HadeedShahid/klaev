import { expect, test, type Locator, type Page } from "@playwright/test";

import { addToCart } from "./helpers";

// The admin signs in with the local test password (.dev.vars.example). Against the deployed
// preview there is no such password and these tests would change real orders, so they skip.
const base = process.env.BASE_URL;
const local = !base || /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);
const PASSWORD = process.env.ADMIN_TEST_PASSWORD ?? "local-admin-password";

// A 1 by 1 PNG standing in for a phone screenshot of a bank transfer.
const RECEIPT = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function signIn(page: Page) {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
}

// Picks a size in a select whose options read "M, 1 in stock" or "L, 1 free": by the size, since the
// count depends on what earlier runs left.
async function chooseSize(select: Locator, size: string) {
  const value = await select.locator("option", { hasText: new RegExp(`^${size},`) }).getAttribute("value");
  await select.selectOption(value ?? "");
}

// Opens the Update status menu and picks a step.
async function step(page: Page, name: RegExp | string) {
  await page.getByRole("button", { name: "Update status" }).click();
  await page.getByRole("menuitem", { name }).click();
}

// Creates a cash on delivery order, so a test that reads the orders list has one there on a fresh
// database too (CI's), not only on a local one with orders left from earlier runs. It sells black
// cropped XL, which only the "confirmed without its advance" test also sells, and which nothing
// checks the stock of; every sale restocks the one it sells, so the size never runs short.
// With `paid`, it's a sale in person, handed over there and then and paid that way.
async function createOrder(page: Page, phone: string, paid?: "Cash" | "Bank transfer") {
  const title = "Black Cropped Sheepskin Leather Jacket";
  await page.goto("/admin/inventory");
  const row = page.getByRole("row").filter({ hasText: title }).filter({ has: page.getByRole("cell", { name: "XL", exact: true }) });
  await row.getByRole("button", { name: "Restock" }).click();
  const restock = page.getByRole("dialog", { name: `Restock ${title}, size XL` });
  await restock.getByLabel("How many came in").fill("1");
  await restock.getByRole("button", { name: "Restock" }).click();
  await expect(restock).toBeHidden();

  await page.goto("/admin/orders/new");
  await page.getByLabel("Add a jacket or belt").selectOption({ label: `${title}, PKR 17,999` });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await chooseSize(page.getByLabel("Size"), "XL");
  await page.getByLabel("Name", { exact: true }).fill("Bilal Qureshi");
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByLabel("City").fill("Multan");
  await page.getByLabel("Address").fill("House 7, Street 4");
  if (paid) {
    await page.getByRole("radio", { name: /^In person/ }).check();
    await page.getByRole("radiogroup", { name: "Paid by" }).getByRole("radio", { name: paid }).check();
  }
  await page.getByRole("button", { name: "Create order" }).click();
  await expect(page).toHaveURL(/\/admin\/orders\/\d+$/);
}

test.describe("admin", () => {
  test.skip(!local, "signs in with the local test password and changes orders");
  test.use({ viewport: { width: 1440, height: 900 } });

  test("is behind a password, and opens on the dashboard", async ({ page, request }) => {
    expect((await request.get("/admin/receipts/1")).status()).toBe(401);
    await page.goto("/admin/stock");
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.getByLabel("Password").fill("not the password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "That password isn't right." })).toBeVisible();
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
    for (const card of ["Sales", "Orders", "Cash with the courier", "Needs action", "Recent orders", "Running low"]) {
      await expect(page.getByText(card, { exact: true }).first()).toBeVisible();
    }
    // "Profit before jacket cost" while a delivered order's cost isn't set, as in the seed.
    await expect(page.getByText(/^Profit( before jacket cost)?$/).first()).toBeVisible();
    await page.getByRole("link", { name: "7 days" }).click();
    await expect(page.getByText("Per day, last 7 days")).toBeVisible();

    await page.goto("/admin/checkouts");
    await expect(page.getByRole("heading", { name: "Abandoned checkouts", level: 1 })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("orders filter by payment and date, in colour, and the tabs and export keep the filters", async ({ page }, testInfo) => {
    test.slow();
    await signIn(page);
    // A change on the dashboard is green going up and red going down.
    for (const delta of await page.locator("[data-delta]").all()) {
      const text = (await delta.textContent()) ?? "";
      await expect(delta).toHaveAttribute("data-tone", text.startsWith("+") ? "green" : text.startsWith("-") ? "red" : "grey");
    }

    await createOrder(page, testInfo.project.name === "iphone" ? "0321 5550401" : "0321 5550402");
    await page.goto("/admin/orders");
    // Every status and payment badge has its colour, and its words: colour is never the only sign.
    const badges = page.getByRole("table").locator("[data-tone]").filter({ visible: true });
    await expect(badges.first()).toBeVisible();
    for (const badge of await badges.all()) {
      await expect(badge).toHaveAttribute("data-tone", /^(green|blue|violet|amber|red|grey)$/);
      await expect(badge).not.toBeEmpty();
    }

    await page.getByRole("combobox", { name: "Payment method" }).click();
    await page.getByRole("option", { name: "Bank transfer" }).click();
    await expect(page).toHaveURL(/method=bank_transfer/);
    await page.getByRole("combobox", { name: "Placed" }).click();
    await page.getByRole("option", { name: "Last 30 days" }).click();
    await expect(page).toHaveURL(/placed=30d/);
    expect(page.url()).toContain("method=bank_transfer");
    for (const row of await page.getByRole("table").getByRole("row").filter({ has: page.getByRole("link") }).all()) {
      await expect(row).toContainText("Bank transfer");
    }

    // Moving between tabs keeps the filters, and so does the export.
    await page.getByRole("navigation", { name: "Order status" }).getByRole("link", { name: /^To ship/ }).click();
    await expect(page).toHaveURL(/tab=to_ship/);
    expect(page.url()).toContain("method=bank_transfer");
    const exported = await page.getByRole("button", { name: "Export" }).getAttribute("href");
    expect(exported).toContain("method=bank_transfer");
    const csv = await (await page.request.get(exported!)).text();
    for (const line of csv.trim().split("\n").slice(1)) expect(line).toContain("Bank transfer");

    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/tab=to_ship$/);

    // A stretch with nothing in it says so, and offers the way back.
    await page.goto("/admin/orders?placed=custom&from=2020-01-01&to=2020-01-02");
    await expect(page.getByText("No orders match these filters.")).toBeVisible();
    await expect(page.getByLabel("From")).toHaveValue("2020-01-01");
    await expect(page.getByRole("link", { name: "Clear filters" })).toBeVisible();
  });

  test("the back link on an order works like the browser's back button, filters and all", async ({ page }, testInfo) => {
    test.slow();
    await signIn(page);
    await createOrder(page, testInfo.project.name === "iphone" ? "0321 5550501" : "0321 5550502");
    await page.goto("/admin/orders");
    await page.getByRole("combobox", { name: "Payment method" }).click();
    await page.getByRole("option", { name: "Cash on delivery" }).click();
    await expect(page).toHaveURL(/method=cod/);
    const list = page.url();

    await page.getByRole("table").getByRole("link").first().click();
    await expect(page).toHaveURL(/\/admin\/orders\/\d+$/);
    const order = page.url();
    await page.getByRole("main").getByRole("link", { name: "Orders", exact: true }).click();
    await expect(page).toHaveURL(list);
    await expect(page.getByRole("combobox", { name: "Payment method" })).toContainText("Cash on delivery");

    // An order opened in a fresh tab has nothing to go back to, so it goes to the orders list.
    const [fresh] = await Promise.all([page.waitForEvent("popup"), page.evaluate((url) => window.open(url), order)]);
    await fresh.waitForURL(order);
    await fresh.getByRole("main").getByRole("link", { name: "Orders", exact: true }).click();
    await expect(fresh).toHaveURL(/\/admin\/orders$/);
  });

  test("a jacket picked up in person and paid by bank transfer is recorded as a transfer and delivered at once", async ({ page }, testInfo) => {
    await signIn(page);
    await expect(async () => {
      await page.goto("/admin/orders/new");
      await page.getByRole("radio", { name: /^In person/ }).check();
      // Cash unless chosen otherwise.
      await expect(page.getByRole("radiogroup", { name: "Paid by" }).getByRole("radio", { name: "Cash" })).toBeChecked();
    }).toPass();
    // In person is always paid and handed over there and then, so there's nothing to tick.
    await expect(page.getByRole("checkbox")).toHaveCount(0);

    const phone = testInfo.project.name === "iphone" ? "0321 5550601" : "0321 5550602";
    await createOrder(page, phone, "Bank transfer");
    const number = page.url().match(/(\d+)$/)![1];
    await expect(page.locator("header").filter({ hasText: `#${number}` }).getByText("Delivered", { exact: true })).toBeVisible();
    // Handed over, so there's nothing to ship, and its progress skips packing and shipping.
    await expect(page.getByRole("button", { name: /^Mark shipped/ })).toHaveCount(0);
    const progress = page.getByRole("list", { name: "Order progress" });
    await expect(progress.getByRole("listitem")).toHaveText([/^Placed/, /^Paid/, /^Picked up/]);
    await page.getByRole("tab", { name: "Payments" }).click();
    // By name: while the tabs swap, the Overview's own item at the same price is still there.
    await expect(page.getByRole("tabpanel", { name: "Payments" }).getByRole("listitem").filter({ hasText: "PKR 17,999" })).toContainText("Bank transfer, picked up in person");
    // No courier, so the profit has nothing left to wait for.
    await expect(page.getByRole("tabpanel", { name: "Payments" })).toContainText("Courier charge−PKR 0");
    await expect(page.getByRole("tabpanel", { name: "Payments" })).not.toContainText("Not shipped yet");

    // The customer's tracking page tells it the same way.
    await page.goto("/track");
    await page.getByLabel("Order number").fill(number);
    await page.getByLabel("Mobile number").fill(phone);
    await page.getByRole("button", { name: "Track order" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: /^(Placed|Confirmed|Packed|Shipped|Picked up|Delivered)/ })).toHaveText([/^Placed/, /^Confirmed/, /^Picked up/]);
  });

  test("a custom jacket goes from an enquiry with measurements and a zipper picture to an order, part paid, and its profit", async ({ page }, testInfo) => {
    const phone = testInfo.project.name === "iphone" ? "0321 5550701" : "0321 5550702";
    const name = `Hamza ${testInfo.project.name} ${Date.now().toString(36)}`;
    await signIn(page);
    await expect(async () => {
      await page.goto("/admin/custom");
      await page.getByRole("button", { name: "New jacket" }).click();
      await expect(page.getByRole("dialog", { name: "A new custom jacket" })).toBeVisible({ timeout: 3000 });
    }).toPass();
    // Nothing is required to start one: the name comes later.
    const start = page.getByRole("dialog", { name: "A new custom jacket" });
    await start.getByLabel("What they want").fill("Black racing jacket");
    await start.getByRole("button", { name: "Start it" }).click();
    await expect(page).toHaveURL(/\/admin\/custom\/\d+$/);
    await expect(page.getByText("Still needed: all six.")).toBeVisible();

    // What's typed survives a picture going in and a figure being refused.
    await page.getByLabel("Notes").fill("Wants it before Eid. Red lining.");
    await page.getByLabel("Add pictures").setInputFiles({ name: "zipper.png", mimeType: "image/png", buffer: RECEIPT });
    await page.getByLabel("Note on picture 1").fill("This zipper, size number 8");
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Chest").fill("40");
    await page.getByLabel("Price").fill("abc");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "whole number of rupees" })).toBeVisible();
    await expect(page.getByLabel("Notes")).toHaveValue("Wants it before Eid. Red lining.");
    await page.getByLabel("Price").fill("30,000");
    await page.getByLabel("What it cost").fill("18,000");
    await expect(page.getByLabel("Money", { exact: true })).toContainText("ProfitPKR 12,000");

    // An order needs a number, and says so. Everything typed is kept.
    await page.getByRole("button", { name: "Make it an order" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "a full mobile number" })).toBeVisible();
    await expect(page.getByText("Still needed: shoulder, arm length, collar, jacket length, armhole.")).toBeVisible();

    await page.getByRole("button", { name: "Record a payment" }).click();
    const payment = page.getByRole("dialog", { name: "Record a payment" });
    await payment.getByLabel("Amount").fill("10,000");
    await payment.getByRole("button", { name: "Record it" }).click();
    await expect(payment).toBeHidden();
    await expect(page.getByLabel("Money", { exact: true })).toContainText("Still owedPKR 20,000");

    await page.getByLabel("Mobile number").fill(phone);
    await page.getByRole("button", { name: "Make it an order" }).click();
    await expect(page.getByRole("status").filter({ hasText: /It's order #\d+ now\./ })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Notes")).toHaveValue("Wants it before Eid. Red lining.");
    await expect(page.getByLabel("Note on picture 1")).toHaveValue("This zipper, size number 8");
    await expect(page.getByLabel("Status")).toHaveValue("making");
    const picture = await page.getByRole("img", { name: "Picture: This zipper, size number 8" }).getAttribute("src");
    expect((await page.request.get(picture!)).headers()["content-type"]).toBe("image/webp");

    // The order: part paid, its own jacket linked, and not for the courier yet.
    await page.getByRole("link", { name: /^Order #/ }).click();
    await expect(page).toHaveURL(/\/admin\/orders\/\d+$/);
    const number = page.url().match(/(\d+)$/)![1];
    const header = page.locator("header").filter({ hasText: `#${number}` });
    await expect(header.getByText("Part paid")).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit items" })).toHaveCount(0);
    await page.goto("/admin/orders?tab=to_ship&q=" + number);
    await expect(page.getByText("No orders matching")).toBeVisible();

    // The customer reads that it's being made.
    await page.goto("/track");
    await page.getByLabel("Order number").fill(number);
    await page.getByLabel("Mobile number").fill(phone);
    await page.getByRole("button", { name: "Track order" }).click();
    await expect(page.getByTestId("track-status")).toHaveText("Confirmed. We're making it.");

    // Handed over: the order is delivered with it, and the profit is in.
    await page.goto(`/admin/orders/${number}`);
    await header.getByRole("link", { name: "Custom jacket" }).click();
    await page.getByLabel("Status").selectOption("delivered");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await page.getByRole("link", { name: /^Order #/ }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/orders/${number}$`));
    await expect(header.getByText("Delivered", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Payments" }).click();
    await expect(page.getByRole("tabpanel", { name: "Payments" })).toContainText("ProfitPKR 12,000");
  });

  test("a message from the contact form waits in Messages until it's handled", async ({ page }, testInfo) => {
    const name = `Contact ${testInfo.project.name} ${Date.now().toString(36)}`;
    await page.goto("/pages/contact");
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Mobile number").fill("0321 9998887");
    await page.locator("label").filter({ hasText: "A custom jacket" }).click();
    await page.getByLabel("Message").fill("A tan cropped jacket, please.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Your message is with us." })).toBeVisible();

    await signIn(page);
    await page.getByRole("link", { name: "Messages" }).click();
    const message = page.locator("[data-testid^=message-]").filter({ hasText: name });
    await expect(message).toContainText("A custom jacket");
    await expect(message.getByRole("link", { name: /^WhatsApp/ })).toHaveAttribute("href", /wa\.me\/923219998887/);
    await message.getByRole("button", { name: "Mark handled" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Mark handled" }).click();
    await expect(message).toBeHidden();
    await page.getByRole("link", { name: "Handled" }).click();
    await expect(page.locator("[data-testid^=message-]").filter({ hasText: name })).toBeVisible();
  });

  test("an edited policy shows on the store until put back", async ({ page }, testInfo) => {
    // Pages are one set for the whole store, so only one phone edits one.
    test.skip(testInfo.project.name !== "iphone", "one phone edits the shared page");
    await signIn(page);
    await page.goto("/admin/content/pages");
    await page.getByRole("link", { name: "About Klaev" }).click();
    await page.getByLabel("Page", { exact: true }).fill("We make jackets.\n\n## Visit\nSee the [size chart](/pages/jackets-size-chart).");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await page.goto("/pages/about");
    await expect(page.getByRole("heading", { name: "Visit", level: 2 })).toBeVisible();
    await expect(page.getByRole("link", { name: "size chart", exact: true })).toHaveAttribute("href", "/pages/jackets-size-chart");

    await page.goto("/admin/content/pages");
    await page.getByRole("link", { name: "About Klaev" }).click();
    await page.getByRole("button", { name: "Put back the original" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Put it back" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("button", { name: "Put back the original" })).toBeHidden();
    await page.goto("/pages/about");
    await expect(page.getByRole("heading", { name: "Where it comes from", level: 2 })).toBeVisible();
  });

  test("a visit from a tagged Instagram link shows in the live view, the overview and the funnel", async ({ page }, testInfo) => {
    const campaign = `e2e-${testInfo.project.name}-${Date.now().toString(36)}`;
    await page.goto(`/?utm_source=instagram&utm_campaign=${campaign}`);
    await expect.poll(async () => (await page.context().cookies()).some((cookie) => cookie.name === "klaev_sid")).toBe(true);
    await page.goto("/pages/jackets-size-chart");
    // The tracker sends each page as it shows; give the last one a moment to land.
    await page.waitForTimeout(500);

    await signIn(page);
    await page.goto("/admin/analytics/live");
    await expect(page.getByRole("link", { name: "/pages/jackets-size-chart" }).first()).toBeVisible();
    await page.goto("/admin/analytics?days=7");
    await expect(page.getByText(campaign)).toBeVisible();
    await expect(page.getByRole("cell", { name: "Instagram" })).toBeVisible();
    await page.goto("/admin/analytics/funnel?days=7");
    await expect(page.getByText("Visited the store")).toBeVisible();
    await page.goto("/admin/analytics/reports?tab=behaviour&days=7");
    await expect(page.getByText("Landing pages", { exact: true })).toBeVisible();
    // Profit by month, then what each collection and jacket made, with their own CSV.
    await page.goto("/admin/analytics/reports?tab=profit");
    await expect(page.getByText("By collection and product", { exact: true })).toBeVisible();
    const products = await page.request.get("/admin/export/report?tab=profit&table=profit-by-product&days=30");
    expect(products.status()).toBe(200);
    expect(await products.text()).toContain("Collection and product");
    const csv = await page.request.get("/admin/export/report?tab=sales&table=by-product&days=30");
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain("Product");
  });

  test("the admin follows the computer's dark setting, a choice of light sticks, and the store stays light", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
    await signIn(page);
    expect(await dark()).toBe(true);

    await page.getByRole("button", { name: "Appearance" }).click();
    await page.getByRole("menuitemradio", { name: "Light" }).click();
    expect(await dark()).toBe(false);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
    expect(await dark()).toBe(false);

    await page.getByRole("button", { name: "Appearance" }).click();
    await page.getByRole("menuitemradio", { name: "Match this computer" }).click();
    expect(await dark()).toBe(true);

    await page.goto("/");
    expect(await dark()).toBe(false);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("the menu closes once a page in it is tapped, the page you're on included", async ({ page }) => {
      await signIn(page);
      const menu = page.getByRole("dialog", { name: "Sidebar" });
      const open = async () => {
        await page.getByRole("button", { name: "Toggle Sidebar" }).first().click();
        await expect(menu).toBeVisible();
      };

      await open();
      await menu.getByRole("link", { name: "Orders", exact: true }).click();
      await expect(menu).toBeHidden();
      await expect(page).toHaveURL(/\/admin\/orders$/);

      // A section's own pages show once you're in it.
      await open();
      await menu.getByRole("link", { name: "Create order" }).click();
      await expect(menu).toBeHidden();
      await expect(page).toHaveURL(/\/admin\/orders\/new$/);

      await open();
      await menu.getByRole("link", { name: "Create order" }).click();
      await expect(menu).toBeHidden();
    });
  });

  // Burgundy's and the suede's M and L are sold out in the seed and no other test looks at them; each
  // phone restocks its own jacket's two sizes.
  test("an order taken on WhatsApp: change its size, ship it, exchange it, and take the old one back", async ({ page }, testInfo) => {
    test.slow();
    const iphone = testInfo.project.name === "iphone";
    const title = iphone ? "Burgundy Cropped Sheepskin Leather Jacket" : "Black Goatskin Suede Jacket";
    const price = iphone ? "PKR 17,999" : "PKR 18,999";
    await signIn(page);

    await page.goto("/admin/inventory");
    for (const size of ["M", "L"]) {
      const row = page
        .getByRole("row")
        .filter({ hasText: title })
        .filter({ has: page.getByRole("cell", { name: size, exact: true }) });
      await row.getByRole("button", { name: "Restock" }).click();
      const restock = page.getByRole("dialog", { name: `Restock ${title}, size ${size}` });
      await restock.getByLabel("How many came in").fill("1");
      await restock.getByRole("button", { name: "Restock" }).click();
      await expect(restock).toBeHidden();
    }

    // Sold on WhatsApp at an agreed price, the advance already in.
    await page.goto("/admin/orders");
    await page.getByRole("link", { name: "Create order" }).last().click();
    await page.getByLabel("Add a jacket or belt").selectOption({ label: `${title}, ${price}` });
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await chooseSize(page.getByLabel("Size"), "M");
    await page.getByLabel("Price each, PKR").fill("16500");
    await page.getByLabel("Name", { exact: true }).fill("Hira Shah");
    await page.getByLabel("Mobile number").fill(iphone ? "0321 5550101" : "0321 5550102");
    await page.getByLabel("City").fill("Lahore");
    await page.getByLabel("Address").fill("House 3, Street 9");
    await page.getByLabel("The advance is in").check();
    await page.getByRole("button", { name: "Create order" }).click();
    await expect(page).toHaveURL(/\/admin\/orders\/\d+$/);
    const number = page.url().match(/(\d+)$/)?.[1];
    const header = page.locator("header").filter({ hasText: `#${number}` });
    await expect(header.getByText("Confirmed", { exact: true })).toBeVisible();
    await expect(page.getByText("PKR 17,400").first()).toBeVisible();

    // They'd pay the rest by transfer: the delivery fee goes, and the advance stays as paid.
    await step(page, /^Change to bank transfer/);
    const toTransfer = page.getByRole("dialog", { name: `Change #${number} to bank transfer?` });
    await expect(toTransfer.getByText("PKR 17,400 → PKR 16,500")).toBeVisible();
    await expect(toTransfer.getByText("Still due by transfer")).toBeVisible();
    await expect(toTransfer.getByText("PKR 14,500")).toBeVisible();
    await toTransfer.getByRole("button", { name: "Change to bank transfer" }).click();
    await expect(toTransfer).toBeHidden();
    await expect(page.getByText(/· Bank transfer$/)).toBeVisible();
    await expect(page.getByText("PKR 16,500").first()).toBeVisible();
    // Then cash on delivery after all: back as it was, the advance already in.
    await step(page, /^Change to cash on delivery/);
    const toCod = page.getByRole("dialog", { name: `Change #${number} to cash on delivery?` });
    await expect(toCod.getByText("PKR 16,500 → PKR 17,400")).toBeVisible();
    await expect(toCod.getByText("PKR 15,400")).toBeVisible();
    await toCod.getByRole("button", { name: "Change to cash on delivery" }).click();
    await expect(toCod).toBeHidden();
    await expect(page.getByText(/· Cash on delivery$/)).toBeVisible();
    await expect(page.getByText("PKR 17,400").first()).toBeVisible();

    // They'd rather have L.
    await page.getByRole("button", { name: "Edit items" }).click();
    const items = page.getByRole("dialog", { name: `Items in #${number}` });
    await chooseSize(items.getByLabel("Size"), "L");
    await items.getByRole("button", { name: "Save items" }).click();
    await expect(items).toBeHidden();
    await expect(page.getByText("Size L", { exact: true })).toBeVisible();

    const slip = await page.request.get(`/admin/print/${number}?doc=slip`);
    expect(await slip.text()).toContain("Packing slip");
    const label = await page.request.get(`/admin/print/${number}?doc=label`);
    expect(await label.text()).toContain(`Box label for #${number}`);
    await step(page, "Mark packed");
    await step(page, /^Mark shipped/);
    const ship = page.getByRole("dialog", { name: `Ship #${number}` });
    await ship.getByLabel("Tracking number").fill(`PX-${number}`);
    await ship.getByRole("button", { name: "Mark shipped" }).click();
    await expect(header.getByText("Booked", { exact: true })).toBeVisible();
    await step(page, /^Mark delivered/);
    await expect(header.getByText("Delivered", { exact: true })).toBeVisible();

    // L didn't fit after all: M goes out as an exchange, and the L comes back into stock. They pay
    // the delivery by bank transfer first, as exchanges usually are.
    await page.getByRole("button", { name: "Exchange a size" }).click();
    const exchange = page.getByRole("dialog", { name: `Exchange a size from #${number}` });
    await chooseSize(exchange.getByLabel("New size"), "M");
    await exchange.getByLabel("Delivery charge").fill("310");
    await expect(exchange.getByRole("radio", { name: /^Bank transfer/ })).toBeChecked();
    await expect(exchange.getByRole("radio", { name: /^Cash on delivery/ })).not.toBeChecked();
    await exchange.getByRole("button", { name: "Send the new size" }).click();
    await expect(page.getByRole("link", { name: `#${number}`, exact: true })).toBeVisible();
    await expect(page).not.toHaveURL(new RegExp(`/admin/orders/${number}$`));
    const sent = page.url().match(/(\d+)$/)![1];
    const sentHeader = page.locator("header").filter({ hasText: `#${sent}` });
    await expect(sentHeader.getByRole("link", { name: `Exchange for #${number}`, exact: true })).toHaveAttribute("href", `/admin/orders/${number}`);
    await expect(sentHeader.getByText("To confirm", { exact: true })).toBeVisible();
    await step(page, "Confirm, PKR 310 received");
    await expect(sentHeader.getByText("Confirmed", { exact: true })).toBeVisible();
    await expect(page.getByText("The old jacket isn't back yet.")).toBeVisible();
    await page.getByRole("button", { name: "It's back" }).click();
    await page.getByRole("dialog", { name: "Is the old jacket back?" }).getByRole("button", { name: "Yes, back in stock" }).click();
    await expect(page.getByText(/^The old jacket was back in stock on/)).toBeVisible();

    // Its review goes on the order it replaced, so adding one to the exchange points there.
    await page.goto(`/admin/reviews/new?order=${sent}`);
    const pointer = page.getByRole("alert").filter({ hasText: "is a size exchange for" });
    await expect(pointer).toHaveText(`#${sent} is a size exchange for #${number}, so the review goes on #${number}, in the size they kept. Open #${number}`);
    await pointer.getByRole("link", { name: `Open #${number}` }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/reviews/new\\?order=${number}$`));
    await expect(pointer).toHaveCount(0);
    await expect(page.getByLabel("Words")).toBeVisible();

    // In the orders list the exchange says which order it's for, and its badge opens that order
    // rather than the exchange's own row; the original has no badge.
    await page.goto("/admin/orders");
    const row = (order: string) => page.getByRole("row").filter({ has: page.getByRole("link", { name: `#${order}`, exact: true }) });
    await expect(row(number!).getByText(/^Exchange for/)).toHaveCount(0);
    await row(sent).getByRole("link", { name: `Exchange for #${number}`, exact: true }).filter({ visible: true }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/orders/${number}$`));

    const csv = await (await page.request.get("/admin/export/orders")).text();
    expect(csv).toContain(`"${number}"`);
  });

  // Black cropped XL is sold out in the seed; only createOrder also sells it, and each sale restocks the one it sells.
  test("an order confirmed without its advance, as Shopify's came, records it from Update status", async ({ page }, testInfo) => {
    test.slow();
    const title = "Black Cropped Sheepskin Leather Jacket";
    await signIn(page);
    await page.goto("/admin/inventory");
    const stockRow = page.getByRole("row").filter({ hasText: title }).filter({ has: page.getByRole("cell", { name: "XL", exact: true }) });
    await stockRow.getByRole("button", { name: "Restock" }).click();
    const restock = page.getByRole("dialog", { name: `Restock ${title}, size XL` });
    await restock.getByLabel("How many came in").fill("1");
    await restock.getByRole("button", { name: "Restock" }).click();
    await expect(restock).toBeHidden();

    // A cash on delivery order, confirmed with nothing received, then given its advance.
    await page.goto("/admin/orders/new");
    await page.getByLabel("Add a jacket or belt").selectOption({ label: `${title}, PKR 17,999` });
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await chooseSize(page.getByLabel("Size"), "XL");
    await page.getByLabel("Name", { exact: true }).fill("Zubair Ahmad");
    await page.getByLabel("Mobile number").fill(testInfo.project.name === "iphone" ? "0321 5550301" : "0321 5550302");
    await page.getByLabel("City").fill("Dera Ghazi Khan");
    await page.getByLabel("Address").fill("Shop 245, New Sabzi Mandi");
    await page.getByRole("button", { name: "Create order" }).click();
    await expect(page).toHaveURL(/\/admin\/orders\/\d+$/);
    const number = page.url().match(/(\d+)$/)![1];
    const advance = page.getByRole("dialog", { name: `Advance for #${number}` });
    for (const amount of ["0", "2000"]) {
      if (amount === "2000") await step(page, /^Confirm$/);
      await step(page, "Change the advance");
      await advance.getByLabel("Advance").fill(amount);
      await advance.getByRole("button", { name: "Save" }).click();
      await expect(advance).toBeHidden();
    }

    // Received nothing yet, so the next step is recording it, in one go.
    await page.getByRole("tab", { name: "Payments" }).click();
    const money = page.locator("dl").filter({ hasText: "To collect at the door" });
    await expect(money).toContainText(/Advance received\s*PKR 0/);
    await step(page, "Record the advance, PKR 2,000");
    await expect(advance).toContainText("the rider collects PKR 16,899");
    await advance.getByRole("button", { name: "Record advance" }).click();
    await expect(advance).toBeHidden();
    await expect(money).toContainText(/Advance received\s*PKR 2,000/);
    await expect(money).toContainText(/To collect at the door\s*PKR 16,899/);

    // Once it's in, it isn't offered again.
    await page.getByRole("button", { name: "Update status" }).click();
    await expect(page.getByRole("menuitem", { name: /^Record the advance/ })).toHaveCount(0);

    // He came to the office for it instead: the delivery fee comes off, and he pays the rest there in cash.
    await page.getByRole("menuitem", { name: /^Picked up at the office/ }).click();
    const pickup = page.getByRole("dialog", { name: `Was #${number} picked up at the office?` });
    await expect(pickup.getByLabel("Take off the PKR 900 delivery fee")).toBeChecked();
    await expect(pickup.getByText("PKR 18,899 → PKR 17,999")).toBeVisible();
    await expect(pickup.getByText("PKR 15,999")).toBeVisible();
    await pickup.getByLabel("Cash").check();
    await pickup.getByRole("button", { name: "Yes, picked up" }).click();
    await expect(pickup).toBeHidden();
    const header = page.locator("header").filter({ hasText: `#${number}` });
    await expect(header.getByText("Delivered", { exact: true })).toBeVisible();
    await expect(page.getByText(/^Picked up/).first()).toBeVisible();
    await expect(page.getByText(/· In person$/)).toBeVisible();
    await page.getByRole("tab", { name: "Payments" }).click();
    await expect(page.getByText("Cash, paid at pickup")).toBeVisible();
    await page.getByRole("tab", { name: "History" }).click();
    await expect(page.getByText("Picked up in person", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Payments" }).click();
    await expect(page.getByText(/Courier charge\s*−PKR 0/)).toBeVisible();
  });

  // Oxblood's M and L are sold out and no other test looks at them; each phone restocks its own.
  test("restock a size, sell it, and take the order from receipt to the courier's payout", async ({ page }, testInfo) => {
    // A whole order's life and its customer: longer than one page's test.
    test.slow();
    const size = testInfo.project.name === "iphone" ? "M" : "L";
    const title = "Oxblood Lambskin Leather Jacket";
    await signIn(page);

    // Stock: one more of this size came in.
    await page.getByRole("link", { name: "Products", exact: true }).click();
    await page.getByRole("link", { name: "Inventory", exact: true }).click();
    const stockRow = page
      .getByRole("row")
      .filter({ hasText: title })
      .filter({ has: page.getByRole("cell", { name: size, exact: true }) });
    await expect(stockRow).toContainText("Sold out");
    await stockRow.getByRole("button", { name: "Restock" }).click();
    const restock = page.getByRole("dialog", { name: `Restock ${title}, size ${size}` });
    await restock.getByLabel("How many came in").fill("1");
    await restock.getByRole("button", { name: "Restock" }).click();
    await expect(restock).toBeHidden();
    await expect(stockRow).not.toContainText("Sold out");

    // The shop sells it straight away; the customer orders it and sends the advance.
    await page.goto("/products/oxblood-lambskin-leather-jacket");
    await addToCart(page, size);
    await page.goto("/checkout");
    await page.getByLabel("Full name").fill("Sara Malik");
    await page.getByLabel("Mobile number").fill("0345 1234567");
    await page.getByLabel("Email").fill(`sara-${testInfo.project.name}@example.com`);
    await page.getByLabel("City").fill("Karachi");
    await page.getByLabel("Full address").fill("Flat 4, Block 7, Clifton");
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page).toHaveURL(/\/orders\//);
    const number = (await page.getByRole("heading", { level: 1 }).textContent())?.match(/#(\d+)/)?.[1];
    expect(number).toBeTruthy();
    await page.getByLabel("Upload screenshot").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: RECEIPT });
    await expect(page.getByTestId("order-lead")).toContainText("Receipt received.");

    // To confirm: the row flags the receipt; the order shows it beside what it should show.
    // Found by number: the local database keeps orders from earlier runs, so the queue runs to pages.
    await page.goto(`/admin/orders?tab=to_confirm&q=${number}`);
    const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: `#${number}`, exact: true }) });
    await expect(row).toContainText("Receipt in");
    await row.getByRole("link", { name: `#${number}`, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/orders/${number}$`));
    const header = page.locator("header").filter({ hasText: `#${number}` });
    await expect(page.getByRole("img", { name: /^Receipt uploaded/ })).toBeVisible();
    await expect(page.getByText("It should show PKR 2,000.")).toBeVisible();
    expect(await page.getByRole("link", { name: "WhatsApp Sara" }).getAttribute("href")).toContain("wa.me/923451234567");
    await expect(page.getByText("03451234567").first()).toBeVisible();
    await step(page, "Confirm, PKR 2,000 received");
    await expect(header.getByText("Confirmed", { exact: true })).toBeVisible();

    // Ship: the tracking number, and the courier's charge from the default.
    await step(page, /^Mark shipped/);
    const ship = page.getByRole("dialog", { name: `Ship #${number}` });
    await expect(ship.getByLabel("Courier charge")).toHaveValue("590");
    await ship.getByLabel("Tracking number").fill(`PX-${number}`);
    await ship.getByRole("button", { name: "Mark shipped" }).click();
    await expect(header.getByText("Booked", { exact: true })).toBeVisible();

    // The courier's booking receipt goes in the Shipping box, and opens behind the admin session.
    await page.getByLabel("Upload shipping receipt").setInputFiles({ name: "booking.png", mimeType: "image/png", buffer: RECEIPT });
    await expect(page.getByText("Shipping receipt added.")).toBeVisible();
    const booking = page.getByRole("link", { name: "Open the shipping receipt" });
    await expect(booking).toBeVisible();
    await expect(page.getByLabel("Replace shipping receipt")).toBeAttached();
    expect((await page.request.get((await booking.getAttribute("href"))!)).headers()["content-type"]).toBe("image/png");

    // The courier's tracking says it's out for delivery; the customer's tracking page says so too.
    await step(page, "Out for delivery");
    await expect(header.getByText("Out for delivery", { exact: true })).toBeVisible();

    // Delivered: the rider's PKR 13,899 is with the courier until it pays out, less 4% (PKR 556).
    await step(page, "Mark delivered, PKR 13,899 collected");
    await expect(header.getByText("With courier", { exact: true })).toBeVisible();
    await step(page, /^Record the courier's payout/);
    const payout = page.getByRole("dialog", { name: `Courier payout for #${number}` });
    await expect(payout.getByLabel("Amount paid out")).toHaveValue("13343");
    await expect(payout.getByText("The courier kept PKR 556, recorded as tax.")).toBeVisible();
    await payout.getByRole("button", { name: "Record payout" }).click();
    await expect(header.getByText("Paid", { exact: true })).toBeVisible();

    await page.getByRole("tab", { name: "Payments" }).click();
    await expect(page.getByText("Kept by the courier as tax", { exact: true })).toBeVisible();
    // What the rider took at the door, which the tax was worked out on.
    await expect(page.locator("dt", { hasText: "Collected at the door" }).locator("xpath=following-sibling::dd[1]")).toHaveText("PKR 13,899");

    // The courier's papers for that payout: its voucher with the tax, and the transfer screenshot.
    await page.getByLabel("Upload PostEx voucher").setInputFiles({ name: "voucher.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") });
    await expect(page.getByRole("link", { name: "Open the PostEx voucher" })).toBeVisible();
    await page.getByLabel("Upload payout screenshot").setInputFiles({ name: "payout.png", mimeType: "image/png", buffer: RECEIPT });
    await expect(page.getByRole("link", { name: "Open the payout screenshot" })).toBeVisible();
    const voucher = await page.getByRole("link", { name: "Open the PostEx voucher" }).getAttribute("href");
    expect((await page.request.get(voucher!)).headers()["content-type"]).toBe("application/pdf");

    await page.getByRole("tab", { name: "History" }).click();
    await expect(page.getByText(`Shipped, tracking PX-${number}`)).toBeVisible();
    await expect(page.getByText("Shipping receipt added", { exact: true })).toBeVisible();
    await expect(page.getByText("PostEx voucher added", { exact: true })).toBeVisible();
    await expect(page.getByText("Courier paid out, PKR 556 kept as tax")).toBeVisible();

    // The customer: every order they placed, and a note for next time. Both phones order as Sara,
    // so she may already have the other phone's order.
    await page.getByRole("tab", { name: "Overview" }).click();
    await page.getByRole("link", { name: /^(First order|\d+ other orders?)$/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Sara Malik");
    await expect(page.getByRole("link", { name: `#${number}`, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Edit" }).nth(1).click();
    const notes = page.getByRole("dialog", { name: "Notes on Sara Malik" });
    await notes.getByLabel("Note").fill("Prefers evening calls.");
    await notes.getByRole("button", { name: "Save" }).click();
    await expect(notes).toBeHidden();
    await expect(page.getByText("Prefers evening calls.")).toBeVisible();

    await page.getByRole("link", { name: "Customers", exact: true }).first().click();
    await page.getByLabel("Find a customer").fill("0345 1234567");
    await page.getByLabel("Find a customer").press("Enter");
    await expect(page.getByRole("link", { name: "Sara Malik" }).first()).toBeVisible();
  });

  test("write a journal article, publish it, read it on the store, then delete it", async ({ page }, testInfo) => {
    const title = `Caring for lambskin ${testInfo.project.name} ${Date.now().toString(36)}`;
    await signIn(page);
    await page.goto("/admin/content/journal");
    await page.getByRole("button", { name: "New article" }).click();
    const create = page.getByRole("dialog", { name: "A new article" });
    await create.getByLabel("Title").fill(title);
    await create.getByRole("button", { name: "Start writing" }).click();
    await expect(page).toHaveURL(/\/admin\/content\/journal\/\d+$/);

    await page.getByLabel("Summary").fill("Three habits that keep it soft.");
    const photo = "https://media.klaev.com/products/dark-brown-cropped-sheepskin-leather-jacket/02814017fe4f.webp";
    await page.getByLabel("Article").fill(`Lambskin likes air.\n\n![A jacket on a wide hanger](${photo})\n\n## Three habits\n- Hang it on a wide hanger.\n- Keep it dry.`);
    await page.getByLabel("Status").selectOption("published");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    const handle = await page.getByLabel("Address").inputValue();

    await page.goto("/blogs/blog");
    await page.getByRole("link", { name: new RegExp(title) }).click();
    await expect(page).toHaveURL(`/blogs/blog/${handle}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByRole("heading", { name: "Three habits", level: 2 })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Hang it on a wide hanger." })).toBeVisible();
    await expect(page.getByRole("img", { name: "A jacket on a wide hanger" })).toBeVisible();

    await page.goBack();
    await page.goto("/admin/content/journal");
    await page.getByRole("link", { name: title }).click();
    await page.getByRole("button", { name: "Delete article" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete it" }).click();
    await expect(page).toHaveURL(/\/admin\/content\/journal$/);
    expect((await page.request.get(`/blogs/blog/${handle}`)).status()).toBe(404);
  });

  test("a question added to the FAQ shows on the home page", async ({ page }, testInfo) => {
    // The FAQ is one list for the whole store, so only one phone edits it.
    test.skip(testInfo.project.name !== "iphone", "one phone edits the shared FAQ");
    await signIn(page);
    await page.goto("/admin/content/faq");
    await page.getByRole("button", { name: "Add a question" }).click();
    await page.getByPlaceholder("The question").last().fill("Do you deliver to Gilgit?");
    await page.getByPlaceholder("The answer").last().fill("Yes. Cash on delivery adds {cod_fee} delivery there too.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();

    await page.goto("/");
    await page.getByText("Do you deliver to Gilgit?").click();
    await expect(page.getByText("Yes. Cash on delivery adds PKR 900 delivery there too.")).toBeVisible();

    // Back as it was.
    await page.goto("/admin/content/faq");
    await page.getByRole("button", { name: "Remove this question" }).last().click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  });

  test("settings show the checkout terms and the bank account, and save them", async ({ page }) => {
    await signIn(page);
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByLabel("Cash on delivery fee, PKR")).toHaveValue("900");
    await expect(page.getByLabel("Advance to confirm, PKR")).toHaveValue("2000");
    await expect(page.getByLabel("Account number")).toHaveValue("00001234567890");
    await page.getByLabel("Advance to confirm, PKR").fill("2,000");
    await page.getByRole("button", { name: "Save" }).first().click();
    await expect(page.getByRole("status").filter({ hasText: "The store shows the new amounts now." })).toBeVisible();
    await page.getByLabel("New password", { exact: true }).fill("short");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "The current password isn't right." })).toBeVisible();
  });

  test("the Meta pixel stays off until it's switched on, and then loads after the page", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "android", "a store-wide switch, so one browser at a time");
    const scripts: string[] = [];
    await page.route("https://connect.facebook.net/**", (route) => {
      scripts.push(route.request().url());
      return route.fulfill({ status: 200, contentType: "text/javascript", body: "" });
    });

    await page.goto("/pages/about");
    await page.waitForLoadState("networkidle");
    expect(scripts).toEqual([]);
    expect(await page.evaluate(() => typeof window.fbq)).toBe("undefined");

    await signIn(page);
    await page.goto("/admin/settings");
    await page.getByLabel("Pixel ID").fill("1234567890");
    await page.getByLabel("Send events to Meta").check();
    await page.locator("form").filter({ has: page.getByLabel("Pixel ID") }).getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved. The store's pages show it now.")).toBeVisible();

    const beacon = page.waitForRequest((request) => request.url().endsWith("/api/m"));
    await page.goto("/pages/about?fbclid=abcDEF123");
    expect((await beacon).postDataJSON()).toMatchObject({ name: "PageView", url: expect.stringMatching(/\/pages\/about$/) });
    await expect.poll(() => scripts.length).toBe(1);
    expect(await page.evaluate(() => window.fbq?.disablePushState)).toBe(true);
    expect((await page.context().cookies()).find((cookie) => cookie.name === "_fbc")?.value).toMatch(/^fb\.1\.\d{13}\.abcDEF123$/);

    await page.goto("/admin/settings");
    await page.getByLabel("Send events to Meta").uncheck();
    await page.locator("form").filter({ has: page.getByLabel("Pixel ID") }).getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved. The store's pages show it now.")).toBeVisible();
    await page.goto("/pages/about");
    expect(await page.evaluate(() => typeof window.fbq)).toBe("undefined");
  });

  test("create a discount code, turn it off so checkout stops taking it, then remove it", async ({ page }, testInfo) => {
    test.slow();
    // The database keeps codes between runs, so each run makes its own.
    const code = `E2E${testInfo.project.name.toUpperCase()}${Date.now().toString(36).toUpperCase()}`;
    await signIn(page);
    await page.getByRole("link", { name: "Discounts" }).click();
    await page.getByRole("button", { name: "Create code" }).click();
    const create = page.getByRole("dialog", { name: "Create a discount code" });
    await create.getByLabel("Code").fill(code.toLowerCase());
    await create.getByLabel("Takes off").selectOption("fixed");
    await create.getByLabel("Amount, PKR").fill("1,500");
    await create.getByLabel("Minimum order, PKR").fill("10000");
    await create.getByLabel("Once per customer").check();
    await create.getByRole("button", { name: "Create code" }).click();
    await expect(create).toBeHidden();

    const row = page.getByTestId(`discount-${code}`);
    await expect(row).toContainText("PKR 1,500 off, orders of PKR 10,000 or more, once per customer");
    await expect(row.getByText("Active", { exact: true })).toBeVisible();

    // Checkout takes it while it's on, and not once it's off.
    await page.goto("/products/dark-brown-cropped-sheepskin-leather-jacket");
    await addToCart(page, "M");
    await page.goto("/checkout");
    await page.getByLabel("Discount code").fill(code);
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByTestId("checkout-discount")).toHaveText("−PKR 1,500");

    await page.goto("/admin/discounts");
    await row.getByRole("button", { name: `Actions for ${code}` }).click();
    await page.getByRole("menuitem", { name: "Turn off" }).click();
    await expect(row.getByText("Off", { exact: true })).toBeVisible();
    await page.goto("/checkout");
    await page.getByLabel("Discount code").fill(code);
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByText("That code isn't valid.")).toBeVisible();

    // No order used it, so it can go.
    await page.goto("/admin/discounts");
    await row.getByRole("button", { name: `Actions for ${code}` }).click();
    await page.getByRole("menuitem", { name: "Remove…" }).click();
    await page.getByRole("dialog", { name: `Remove ${code}?` }).getByRole("button", { name: "Remove it" }).click();
    await expect(row).toBeHidden();
  });

  test("the admin installs as its own app, and Settings turns alerts on for the phone it's open on", async ({ page }, testInfo) => {
    // The sign-in page already offers the app, so it can be installed before signing in.
    await page.goto("/admin/login");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/admin/manifest.webmanifest");
    const manifest = await (await page.request.get("/admin/manifest.webmanifest")).json();
    expect(manifest).toMatchObject({ name: "Klaev Admin", start_url: "/admin", scope: "/admin", display: "standalone" });
    for (const icon of manifest.icons) expect((await page.request.get(icon.src)).status()).toBe(200);
    const helper = await page.request.get("/admin/sw.js");
    expect(helper.headers()["content-type"]).toContain("javascript");
    expect(await helper.text()).toContain("showNotification");

    await signIn(page);
    await page.goto("/admin/settings");
    const card = page.locator('[data-slot="card"]').filter({ has: page.getByText("Alerts on this phone", { exact: true }) });
    await expect(card.getByText(/No phone gets them yet\./)).toBeVisible();
    // Test browsers can't reach a real push service, so this stops at the offer. An iPhone outside its
    // Home Screen app is told how to get there; Chrome with notifications blocked says how to allow
    // them, and once they're allowed offers the button.
    if (testInfo.project.name === "iphone") {
      await expect(card.getByText(/add the admin to your Home Screen/)).toBeVisible();
    } else {
      await expect(card.getByText(/Notifications are blocked for this site/)).toBeVisible();
      // Allowed, it offers the button. Playwright's Chrome reports notifications as denied on the page
      // even once they're granted, so the page is told they're allowed; real Chrome is checked by hand.
      await page.context().addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "granted" }));
      const allowed = await page.context().newPage();
      await allowed.goto("/admin/settings");
      const offer = allowed.locator('[data-slot="card"]').filter({ has: allowed.getByText("Alerts on this phone", { exact: true }) });
      await expect(offer.getByRole("button", { name: "Turn on alerts" })).toBeVisible();
    }
  });
});
