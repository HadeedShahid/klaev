import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// BASE_URL points the suite at an already running build instead of the dev server:
// the local Cloudflare preview (http://localhost:8787) or a deployed preview.
const external = process.env.BASE_URL;
const baseURL = external ?? `http://localhost:${PORT}`;

// GitHub tests the Cloudflare build, what klaev.com runs. Its small machine took so long to compile pages
// in the dev server that long tests ran out of time, and the dev server opens the local database from
// several processes at once, which failed queries at random. Locally the dev server is quicker to start;
// `CI=1 pnpm test:e2e` runs what GitHub runs. --local-upstream keeps the address localhost, or Wrangler
// answers as klaev.com and Safari's engine drops the cookies. cf-typegen writes the types the build checks
// against, which git doesn't keep.
const server = process.env.CI
  ? `pnpm cf-typegen && pnpm exec opennextjs-cloudflare build && pnpm exec opennextjs-cloudflare preview --port ${PORT} --local-upstream localhost:${PORT}`
  : `pnpm dev --port ${PORT}`;

// db:setup leaves settings as they were. A Discord link pasted while trying the admin would get every
// test's order posted to the real channel, and FAQ questions left by a failed run fail the next.
const clearSettings = `pnpm exec wrangler d1 execute klaev --local --command "DELETE FROM settings WHERE key IN ('discord', 'faq')"`;

// Nearly every Klaev visitor is on a phone, so both projects are phones:
// Safari's engine for iPhones, Chromium for Android.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // On the dev server, Wrangler's local database now and then fails a query with "internal error" when
  // five browsers hit it at once (D1_ERROR: Failed to get session commit token). One retry absorbs that
  // locally; Playwright still lists the test as flaky. The real database doesn't do this.
  retries: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? "github" : "list",
  // The dev server compiles each page and server action the first time it's used, which with five
  // workers at once can outlast the default 5 seconds.
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: "admin.setup.ts" },
    { name: "iphone", use: { ...devices["iPhone 15"] }, dependencies: ["setup"] },
    { name: "android", use: { ...devices["Pixel 7"] }, dependencies: ["setup"] },
  ],
  // The test server always starts fresh on a reset local database: checkout tests place orders and
  // take stock, so a reused server would run out of the sizes they buy.
  webServer: external
    ? undefined
    : {
        command: `pnpm db:setup && ${clearSettings} && ${server}`,
        // Wrangler traces every request locally. On a busy machine the traces time out, the errors pile up
        // and its server quits partway through the run (seen on 25 December 2026, Wrangler 4.177).
        env: { X_LOCAL_OBSERVABILITY: "false" },
        url: baseURL,
        reuseExistingServer: false,
        timeout: 300_000,
      },
});
