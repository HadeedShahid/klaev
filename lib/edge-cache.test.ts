// @vitest-environment node
import { describe, expect, it } from "vitest";

import { edgeCache, storeCacheKey, STORE_TAG } from "./edge-cache";

const KEPT = "s-maxage=31536000";
const EDGE = "public, max-age=86400, stale-while-revalidate=2592000, stale-if-error=2592000";

function page(path: string, init: { method?: string; status?: number; cacheControl?: string; cookie?: boolean } = {}) {
  const headers = new Headers({ "content-type": "text/html; charset=utf-8", vary: "rsc, next-router-state-tree" });
  if (init.cacheControl) headers.set("cache-control", init.cacheControl);
  if (init.cookie) headers.set("set-cookie", "klaev_cart=abc; Path=/");
  const request = new Request(`https://klaev.com${path}`, { method: init.method ?? "GET" });
  const response = new Response(init.status === 204 || init.status === 304 ? null : "<html>page</html>", { status: init.status ?? 200, headers });
  return edgeCache(request, response);
}

describe("edgeCache", () => {
  it("keeps a page Next keeps for a day, then shows it while a new one is fetched, under the store's tag", async () => {
    const response = page("/products/black-biker-jacket", { cacheControl: KEPT });
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(EDGE);
    // s-maxage, must-revalidate and proxy-revalidate all switch stale-while-revalidate off.
    expect(response.headers.get("cache-control")).toBe("public, max-age=0");
    expect(response.headers.get("cache-tag")).toBe(STORE_TAG);
    expect(response.headers.get("vary")).toBe("rsc, next-router-state-tree");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<html>page</html>");
  });

  it("keeps the saved page when Next answers that it hasn't changed", () => {
    // Workers Cache asks with If-None-Match once its copy is a day old, and Next answers 304.
    const response = page("/products/black-biker-jacket", { cacheControl: KEPT, status: 304 });
    expect(response.status).toBe(304);
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(EDGE);
    expect(response.headers.get("cache-tag")).toBe(STORE_TAG);
  });

  it("keeps nothing else at the edge, and leaves what the browser may keep as it was", () => {
    const pages = [
      page("/cart", { cacheControl: "private, no-cache, no-store, max-age=0, must-revalidate" }),
      page("/robots.txt", { cacheControl: "public, max-age=0, must-revalidate" }),
      page("/icon.png", { cacheControl: "public, max-age=3600" }),
      // Workers Cache keeps a 200 with no Cache-Control for two hours unless told otherwise.
      page("/admin/receipts/7"),
      page("/media/products/photo.webp"),
    ];
    for (const response of pages) {
      expect(response.headers.has("cache-tag")).toBe(false);
      expect(response.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    }
    expect(pages[0].headers.get("cache-control")).toBe("private, no-cache, no-store, max-age=0, must-revalidate");
    expect(pages[1].headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    expect(pages[2].headers.get("cache-control")).toBe("public, max-age=3600");
    expect(pages[3].headers.has("cache-control")).toBe(false);
  });

  it("never keeps the admin, the API, a cookie, a redirect or a missing page, whatever Next says", () => {
    const pages = [
      page("/admin/orders", { cacheControl: KEPT }),
      page("/api/e", { cacheControl: KEPT }),
      page("/", { cacheControl: KEPT, cookie: true }),
      page("/products/old-belt", { cacheControl: KEPT, status: 307 }),
      page("/products/nothing", { cacheControl: KEPT, status: 404 }),
      page("/", { cacheControl: KEPT, method: "POST" }),
    ];
    for (const response of pages) {
      expect(response.headers.has("cache-tag")).toBe(false);
      expect(response.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
      expect(response.headers.get("cache-control")).toBe("private, no-cache, no-store, max-age=0, must-revalidate");
    }
  });

  it("knows the admin and the API however their address is spelled", () => {
    for (const path of ["/%61dmin/orders", "/adm%69n", "/%61%70%69/e"]) {
      expect(page(path, { cacheControl: KEPT }).headers.get("cloudflare-cdn-cache-control"), path).toBe("no-store");
    }
  });

  it("keeps a HEAD request's answer like the page's", () => {
    const response = page("/", { cacheControl: KEPT, method: "HEAD" });
    expect(response.headers.get("cache-tag")).toBe(STORE_TAG);
  });
});

describe("storeCacheKey", () => {
  const key = (path: string, method = "GET") => storeCacheKey(new Request(`https://klaev.com${path}`, { method }));

  it("gives every tagged link to a page the page's own copy", () => {
    for (const query of ["", "?fbclid=abc", "?srsltid=x&variant=45831741505607", "?utm_source=ig&utm_medium=social&igsh=1", "?t="]) {
      expect(key(`/products/black-biker-jacket${query}`), query).toBe("/products/black-biker-jacket");
    }
    expect(key("/?fbclid=abc")).toBe("/");
  });

  it("keeps the router's own requests apart from the page", () => {
    expect(key("/collections/all?_rsc=1a2b&fbclid=abc")).toBe("/collections/all?_rsc=1a2b");
  });

  it("leaves the admin, the API and anything but a read alone", () => {
    expect(key("/admin/orders?status=new")).toBeUndefined();
    expect(key("/api/e?x=1")).toBeUndefined();
    expect(key("/cart?x=1", "POST")).toBeUndefined();
    expect(key("/%61dmin/orders?status=new")).toBeUndefined();
  });

  it("gives an encoded spelling the page's own copy, and leaves what has to stay encoded", () => {
    expect(key("/products/black%2Dbiker%2djacket")).toBe("/products/black-biker-jacket");
    expect(key("/products/a%2Fb%25")).toBe("/products/a%2Fb%25");
  });
});
