import { expect, test, type APIRequestContext } from "@playwright/test";

// worker.ts sets what Workers Cache keeps (lib/edge-cache.ts). next dev doesn't run it, so these check
// the Cloudflare build: the one GitHub's run makes, or the local preview (pnpm cf:preview) or the deployed
// Worker, through BASE_URL.
const base = process.env.BASE_URL;
// Workers Cache itself runs only on Cloudflare; the local preview has none.
const deployed = !!base && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);

async function caching(request: APIRequestContext, path: string) {
  const response = await request.get(path, { maxRedirects: 0 });
  return { status: response.status(), control: response.headers()["cache-control"], edge: response.headers()["cloudflare-cdn-cache-control"], tag: response.headers()["cache-tag"] };
}

test.describe("Workers Cache", () => {
  test.skip(!base && !process.env.CI, "next dev doesn't run worker.ts");

  test("store pages are kept at the edge under the store's tag", async ({ request }) => {
    const home = await (await request.get("/")).text();
    const product = home.match(/href="(\/products\/[a-z0-9-]+)"/)?.[1];
    expect(product).toBeTruthy();

    for (const path of ["/", "/collections/all", product!, "/blogs/blog", "/pages/about"]) {
      const { status, control, edge, tag } = await caching(request, path);
      expect({ status, control }, path).toEqual({ status: 200, control: "public, max-age=0" });
      // Cloudflare takes its own headers off before the response leaves, so only a local build shows them.
      if (!deployed) {
        expect(tag, path).toBe("store");
        expect(edge, path).toContain("stale-while-revalidate");
      }
    }
  });

  test("the cart, checkout, the admin, robots.txt and a missing page are never kept", async ({ request }) => {
    for (const path of ["/cart", "/checkout", "/admin/login", "/robots.txt", "/products/no-such-jacket"]) {
      const { control, tag } = await caching(request, path);
      expect(tag, path).toBeUndefined();
      expect(control ?? "", path).not.toContain("s-maxage");
    }
  });

  test("a page that hasn't changed stays kept when Cloudflare checks it", async ({ request }) => {
    test.skip(deployed, "Cloudflare asks this itself, and doesn't pass the page's ETag on");
    const etag = (await request.get("/pages/about")).headers()["etag"];
    expect(etag).toBeTruthy();
    const again = await request.get("/pages/about", { headers: { "if-none-match": etag } });
    expect(again.status()).toBe(304);
    expect(again.headers()["cache-tag"]).toBe("store");
  });

  test("on Cloudflare, a store page comes from the cache the second time, and the cart and admin never do", async ({ request }) => {
    test.skip(!deployed, "Workers Cache runs only on Cloudflare");
    for (const path of ["/pages/about", "/collections/all"]) {
      await request.get(path);
      expect((await request.get(path)).headers()["cf-cache-status"], path).toBe("HIT");
    }
    // A tracking code nobody has used before still gets the saved page.
    for (const tag of ["fbclid", "srsltid"]) {
      expect((await request.get(`/pages/about?${tag}=${crypto.randomUUID()}`)).headers()["cf-cache-status"], tag).toBe("HIT");
    }
    for (const path of ["/cart", "/admin/login", "/robots.txt"]) {
      await request.get(path);
      expect((await request.get(path)).headers()["cf-cache-status"] ?? "", path).not.toBe("HIT");
    }
  });
});
