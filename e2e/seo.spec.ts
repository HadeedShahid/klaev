import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Where a request is sent, without following it: the status and the path it points to.
async function landing(request: APIRequestContext, path: string) {
  const response = await request.get(path, { maxRedirects: 0 });
  const location = response.headers()["location"];
  return { status: response.status(), to: location ? new URL(location, "http://store").pathname : null };
}

async function structuredData(page: Page) {
  const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
  return scripts.map((text) => JSON.parse(text));
}

test.describe("search engines", () => {
  test("the sitemap lists the live store at klaev.com, with photos, and leaves hidden products out", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("xml");
    const xml = await response.text();
    for (const path of [
      "/",
      "/collections/all",
      "/collections/cropped-leather-jackets",
      "/products/dark-brown-cropped-sheepskin-leather-jacket",
      "/pages/about",
      "/pages/contact",
      "/pages/jackets-size-chart",
      "/custom-leather-jackets",
      "/policies/refund-policy",
      "/policies/privacy-policy",
      "/blogs/blog",
    ]) {
      expect(xml, path).toContain(`<loc>https://klaev.com${path}</loc>`);
    }
    expect(xml).toContain("<image:loc>");
    expect(xml).not.toContain("leather-belt");
    expect(xml).not.toMatch(/\/(cart|checkout|track|orders)\b/);
  });

  test("AI tools get the store at /llms.txt, in full at /llms-full.txt, and how to shop at /agents.md, all from the live catalog", async ({ request }) => {
    const index = await request.get("/llms.txt");
    expect(index.status()).toBe(200);
    expect(index.headers()["content-type"]).toBe("text/plain; charset=utf-8");
    const text = await index.text();
    expect(text).toMatch(/^# Klaev\n\n> /);
    expect(text).toContain("- [Dark Brown Cropped Sheepskin Leather Jacket](https://klaev.com/products/dark-brown-cropped-sheepskin-leather-jacket): PKR 17,999.");
    expect(text).toContain("- [Custom jackets](https://klaev.com/custom-leather-jackets): made to measure in any style.");
    // Belts are drafts: nothing hidden is listed.
    expect(text).not.toContain("belt](");

    const full = await request.get("/llms-full.txt");
    expect(full.status()).toBe(200);
    expect(full.headers()["content-type"]).toBe("text/plain; charset=utf-8");
    const fullText = await full.text();
    expect(fullText).toContain("### Black Lambskin Leather Jacket");
    expect(fullText).toContain("## Exchanges and refunds");

    const agents = await request.get("/agents.md");
    expect(agents.status()).toBe(200);
    expect(agents.headers()["content-type"]).toBe("text/markdown; charset=utf-8");
    expect(await agents.text()).toContain("## Placing an order");
  });

  test("Google Merchant Center gets every size on sale at /feeds/google.xml, under the item IDs Shopify gave it", async ({ request }) => {
    const response = await request.get("/feeds/google.xml");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("application/xml; charset=utf-8");
    const xml = await response.text();
    // Six jackets on sale with 21 sizes between them. The belts are drafts, so they're left out.
    expect(xml.match(/<item>/g)).toHaveLength(21);
    expect(xml).not.toContain("belt");
    expect(xml).toContain("<g:id>shopify_ZZ_9077865939015_49253873647687</g:id>");
    expect(xml).toContain("<g:title>Men's Dark Brown Cropped Sheepskin Leather Jacket, Size S</g:title>");
    expect(xml).toContain("<g:link>https://klaev.com/products/dark-brown-cropped-sheepskin-leather-jacket?variant=49253873647687</g:link>");
    expect(xml).toContain("<g:id>shopify_ZZ_7346324996167_42205323231303</g:id>");
    expect(xml.match(/<g:availability>(in_stock|out_of_stock)<\/g:availability>/g)).toHaveLength(21);
  });

  test("robots.txt opens klaev.com to crawlers, and keeps them off any other address", async ({ request, baseURL }) => {
    const text = await (await request.get("/robots.txt")).text();
    if (new URL(baseURL!).host === "klaev.com") {
      expect(text).toContain("Disallow: /checkout");
      expect(text).toContain("Sitemap: https://klaev.com/sitemap.xml");
    } else {
      expect(text).toMatch(/^Disallow: \/$/m);
    }
  });

  test("Shopify's old addresses lead to their places in the new store", async ({ request }) => {
    for (const [from, status, to] of [
      ["/collections/cropped-leather-jackets/products/black-cropped-leather-jacket", 308, "/products/black-cropped-leather-jacket"],
      ["/collections/all/products/black-suede-jacket", 308, "/products/black-suede-jacket"],
      ["/collections/leather-jackets/black", 308, "/collections/leather-jackets"],
      ["/products", 308, "/collections/all"],
      ["/collections", 307, "/collections/all"],
      ["/search?q=suede", 307, "/collections/all"],
      ["/account", 307, "/track"],
      ["/account/login", 307, "/track"],
      ["/62407966791/orders/0f1e2d3c4b5a/authenticate?key=abc", 308, "/track"],
      ["/62407966791/checkouts/cn/abc123", 308, "/cart"],
      ["/checkouts/cn/abc123", 308, "/cart"],
      ["/cart/49253873647687:1", 308, "/cart"],
      ["/blogs/blog/tagged/style", 308, "/blogs/blog"],
      ["/sitemap_products_1.xml?from=1&to=2", 308, "/sitemap.xml"],
    ] as const) {
      expect(await landing(request, from), from).toEqual({ status, to });
    }
    // The catch-alls leave the store's own pages alone.
    expect((await request.get("/cart", { maxRedirects: 0 })).status()).toBe(200);
    expect((await request.get("/collections/all", { maxRedirects: 0 })).status()).toBe(200);
  });

  test("a hidden product or collection (the belts) sends visitors to what's on sale; unknown ones are a 404", async ({ request }) => {
    expect(await landing(request, "/products/black-studded-leather-belt")).toEqual({ status: 307, to: "/collections/all" });
    expect(await landing(request, "/collections/leather-belts")).toEqual({ status: 307, to: "/collections/all" });
    expect((await request.get("/products/no-such-jacket")).status()).toBe(404);
    expect((await request.get("/collections/no-such-collection")).status()).toBe(404);
  });

  test("a product page names its one address and gives search engines its price, stock and photos", async ({ page }) => {
    await page.goto("/products/dark-brown-cropped-sheepskin-leather-jacket?variant=49253873647687");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://klaev.com/products/dark-brown-cropped-sheepskin-leather-jacket");
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "Klaev");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://klaev.com/products/dark-brown-cropped-sheepskin-leather-jacket");

    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "product");
    await expect(page.locator('meta[property="og:price:amount"]')).toHaveAttribute("content", "17,999");

    const data = await structuredData(page);
    expect(data.map((entry) => entry["@type"])).toContain("Organization");
    const product = data.find((entry) => entry["@type"] === "ProductGroup");
    expect(product).toMatchObject({ name: "Dark Brown Cropped Sheepskin Leather Jacket", brand: { name: "Klaev" }, category: "Coats & Jackets" });
    expect(product.image.length).toBeGreaterThan(1);
    expect(product.hasVariant.length).toBeGreaterThan(1);
    expect(product.hasVariant[0].offers).toMatchObject({ price: 17999, priceCurrency: "PKR" });
  });

  test("the home page has its search title and introduces the store", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Men's Leather Jackets in Pakistan | Klaev");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Men's genuine leather jackets in Pakistan from PKR 14,999: cropped sheepskin, lambskin and suede. Cash on delivery, or free delivery on bank transfer.",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/klaev\.com\/?$/);
    const data = await structuredData(page);
    expect(data.find((entry) => entry["@type"] === "FAQPage").mainEntity.length).toBeGreaterThan(0);
    const graph = data.find((entry) => entry["@graph"])["@graph"];
    expect(graph.map((node: { "@type": string }) => node["@type"])).toEqual(["OnlineStore", "WebSite"]);
    expect(graph[0].hasShippingService.shippingConditions.shippingRate).toEqual({ "@type": "MonetaryAmount", maxValue: 900, currency: "PKR" });
  });

  test("a collection page has its own search title, description and address", async ({ page }) => {
    await page.goto("/collections/suede-jackets?sort=price");
    await expect(page).toHaveTitle("Men's Suede Leather Jackets Online in Pakistan | Klaev");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /goatskin suede/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://klaev.com/collections/suede-jackets");
  });

  test("a shared link shows a picture: the store's own preview, or the page's photo at a size WhatsApp takes", async ({ page, request }) => {
    const preview = async () => ({
      url: await page.locator('meta[property="og:image"]').first().getAttribute("content"),
      width: await page.locator('meta[property="og:image:width"]').first().getAttribute("content"),
      height: await page.locator('meta[property="og:image:height"]').first().getAttribute("content"),
    });
    const own = { url: "https://klaev.com/og/klaev.jpg", width: "1200", height: "630" };
    for (const path of ["/", "/policies/refund-policy", "/pages/contact", "/blogs/blog"]) {
      await page.goto(path);
      expect(await preview(), path).toEqual(own);
    }
    // WhatsApp drops a preview picture over about 300 KB.
    const file = await request.get("/og/klaev.jpg");
    expect(file.headers()["content-type"]).toBe("image/jpeg");
    expect((await file.body()).length).toBeLessThan(300_000);

    await page.goto("/products/dark-brown-cropped-sheepskin-leather-jacket");
    const product = await preview();
    expect(product.url).toMatch(/^https:\/\/.+\/products\/dark-brown-cropped-sheepskin-leather-jacket\/[0-9a-f]{12}-1200\.webp$/);
    expect([product.width, product.height]).toEqual(["1200", "1499"]);

    await page.goto("/collections/suede-jackets");
    expect((await preview()).url).toMatch(/\/products\/black-suede-jacket\/[0-9a-f]{12}-1200\.webp$/);
  });

  test("the custom jackets page tells search and a shared link what it offers, in data that parses", async ({ page, request }) => {
    const canonical = "https://klaev.com/custom-leather-jackets";
    await page.goto("/custom-leather-jackets");
    const meta = (selector: string) => page.locator(selector).first().getAttribute("content");
    await expect(page).toHaveTitle("Custom Leather Jackets in Pakistan | Klaev");
    expect(await meta('meta[name="description"]')).toBe(
      "Custom leather jackets cut to your measurements. Sheepskin and lambskin from PKR 30,000, suede from PKR 40,000. Send a photo on WhatsApp to start.",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
    expect(await meta('meta[property="og:url"]')).toBe(canonical);
    expect(await meta('meta[property="og:title"]')).toBe("Custom Leather Jackets in Pakistan | Klaev");

    // WhatsApp shows the cutting table: a JPEG at 1200 by 630, under the 300 KB it drops a preview over.
    expect(await meta('meta[property="og:image"]')).toBe("https://klaev.com/og/custom.jpg");
    expect([await meta('meta[property="og:image:width"]'), await meta('meta[property="og:image:height"]')]).toEqual(["1200", "630"]);
    expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(await meta('meta[name="twitter:image"]')).toBe("https://klaev.com/og/custom.jpg");
    const picture = await request.get("/og/custom.jpg");
    expect(picture.headers()["content-type"]).toBe("image/jpeg");
    expect((await picture.body()).length).toBeLessThan(300_000);

    // Every block parses, and each has what search needs of it.
    const blocks = await structuredData(page);
    const ofType = (type: string) => blocks.filter((block) => block["@type"] === type);
    expect(blocks.map((block) => block["@type"]).sort()).toEqual(["BreadcrumbList", "FAQPage", "Organization", "Service"]);
    const [organization] = ofType("Organization");
    const [faq] = ofType("FAQPage");
    expect(faq.mainEntity.length).toBeGreaterThan(0);
    for (const question of faq.mainEntity) {
      expect(question["@type"]).toBe("Question");
      expect(question.name).toBeTruthy();
      expect(question.acceptedAnswer.text).toBeTruthy();
      // Only questions the page shows.
      await expect(page.getByText(question.name, { exact: true })).toBeAttached();
    }
    const [breadcrumbs] = ofType("BreadcrumbList");
    expect(breadcrumbs.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://klaev.com/" },
      { "@type": "ListItem", position: 2, name: "Custom leather jackets", item: canonical },
    ]);
    const [service] = ofType("Service");
    expect(service).toMatchObject({
      serviceType: "Custom leather jackets",
      url: canonical,
      image: "https://klaev.com/og/custom.jpg",
      provider: { "@id": organization["@id"] },
      areaServed: { "@type": "Country", name: "Pakistan" },
    });
    expect(service.offers.map((offer: { priceSpecification: { minPrice: number; priceCurrency: string } }) => offer.priceSpecification)).toEqual([
      { "@type": "PriceSpecification", minPrice: 30000, priceCurrency: "PKR" },
      { "@type": "PriceSpecification", minPrice: 40000, priceCurrency: "PKR" },
    ]);
    // Made to order, so no product or merchant listing, and no rating without reviews of custom work.
    const json = JSON.stringify(blocks);
    expect(json).not.toMatch(/"Product"|"AggregateRating"|"Review"/);
  });

  test("the browser tab, the home screen and Google show the Klaev icon", async ({ page, request }) => {
    await page.goto("/");
    const icons = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll((links) =>
      links.map((link) => ({ rel: link.getAttribute("rel"), href: new URL((link as HTMLLinkElement).href).pathname, sizes: link.getAttribute("sizes") })),
    );
    expect(icons).toEqual(
      expect.arrayContaining([
        { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
        { rel: "icon", href: "/icon.png", sizes: "512x512" },
        { rel: "apple-touch-icon", href: "/apple-icon.png", sizes: "180x180" },
      ]),
    );
    for (const path of ["/favicon.ico", "/icon.png", "/apple-icon.png"]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
    }
  });

  test("the cart and checkout stay out of search results", async ({ page }) => {
    for (const path of ["/cart", "/checkout"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /noindex/);
    }
  });
});
