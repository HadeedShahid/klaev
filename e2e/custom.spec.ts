import { expect, test, type Locator } from "@playwright/test";

// The custom jackets page: a showroom whose every way out is WhatsApp with the message written.
const CUSTOM = "/custom-leather-jackets";
const STORE_CHAT = /^https:\/\/wa\.me\/923231483650\?text=/;

const message = async (link: Locator) => new URL((await link.getAttribute("href"))!).searchParams.get("text");

test.describe("custom jackets", () => {
  test("lives at a short address; the /pages/ one it never went live at is a 404", async ({ page }) => {
    expect((await page.goto(CUSTOM))!.status()).toBe(200);
    expect((await page.goto("/pages/custom-leather-jackets"))!.status()).toBe(404);
  });

  test("the header's Custom link opens the page, which names itself for search", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Custom", exact: true }).click();
    await expect(page).toHaveURL(CUSTOM);
    // Shoppers see "Custom leather jackets."; search and screen readers also read "in Pakistan".
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Custom leather jackets in Pakistan.");
    await expect(page.locator("h1 .sr-only")).toHaveText("in Pakistan");
    await expect(page).toHaveTitle("Custom Leather Jackets in Pakistan | Klaev");
    // After a tap, Next briefly holds the home page's description and this one while it swaps the
    // head (CI caught it once, 15 December 2026), so wait for the swap before reading it.
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /PKR 30,000.*PKR 40,000/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://klaev.com${CUSTOM}`);
  });

  test("shows the owner's prices: leather from PKR 30,000, suede from PKR 40,000", async ({ page }) => {
    await page.goto(CUSTOM);
    await expect(page.getByTestId("custom-price")).toHaveText("From PKR 30,000");
    // The opening photo is on screen at once, so it loads first, not lazily.
    const opening = page.getByRole("img", { name: /^A cutting table with a dark brown hide/ });
    await expect(opening).toHaveAttribute("loading", "eager");
    await expect(opening).toHaveAttribute("fetchpriority", "high");
    const leather = page.getByRole("region", { name: "Your leather." });
    for (const [name, price] of [
      ["Sheepskin", "From PKR 30,000"],
      ["Lambskin", "From PKR 30,000"],
      ["Goatskin suede", "From PKR 40,000"],
    ]) {
      await expect(leather.getByRole("listitem").filter({ hasText: name })).toContainText(price);
    }
    // The answers say the same, and how custom jackets are paid.
    await page.getByText("How do I pay?").click();
    await expect(page.getByText(/In advance, by bank transfer/)).toBeVisible();
  });

  test("Start on WhatsApp stays at the bottom of a phone's screen and opens a chat with the message written", async ({ page }) => {
    await page.goto(CUSTOM);
    const bar = page.getByTestId("start-bar");
    const start = bar.getByRole("link", { name: "Start on WhatsApp" });
    await expect(start).toHaveAttribute("href", STORE_CHAT);
    await expect(start).toHaveAttribute("target", "_blank");
    expect(await message(start)).toBe("Hi Klaev, I'd like a custom leather jacket made to my measurements.");
    await expect(bar).toContainText("From PKR 30,000");

    const height = page.viewportSize()!.height;
    for (const y of [0, 2400]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await expect.poll(async () => Math.round((await bar.boundingBox())!.y + (await bar.boundingBox())!.height)).toBe(height);
    }
  });

  test("each style is one card asking about itself on WhatsApp, and they swipe sideways on a phone", async ({ page }) => {
    await page.goto(CUSTOM);
    const styles = page.getByRole("region", { name: "Any style." });
    const biker = styles.getByRole("link", { name: "Ask about a custom biker jacket on WhatsApp" });
    await expect(biker).toHaveAttribute("href", STORE_CHAT);
    expect(await message(biker)).toBe("Hi Klaev, I'd like a custom biker jacket made to my measurements.");
    // The whole card is the link: its picture and name are inside it, and it reads as its question,
    // then its hide, rather than the whole card.
    await expect(biker.getByRole("img", { name: /^Black sheepskin biker jacket/ })).toBeAttached();
    await expect(biker.getByRole("heading", { name: "Biker", exact: true })).toBeAttached();
    await expect(biker).toHaveAccessibleDescription("Black sheepskin");
    const names = ["Cropped", "Bomber", "Overshirt", "Aviator", "Biker", "Trucker", "Car coat", "Café racer", "Touring"];
    expect(await styles.getByRole("heading", { level: 3 }).allTextContents()).toEqual(names);
    // One link per card, none inside another.
    await expect(styles.getByRole("link")).toHaveCount(names.length);
    await expect(styles.locator("a a")).toHaveCount(0);
    // The riding styles are padded, never a safety rating the pads don't carry.
    await expect(styles.getByRole("link", { name: "Ask about a custom café racer jacket on WhatsApp" })).toHaveAccessibleDescription(
      "Dark brown leather, padded",
    );
    expect(await styles.textContent()).not.toMatch(/\bCE\b|certif/i);
    // The cropped jacket is the store's own photo; every style has words for screen readers.
    await expect(styles.getByRole("img", { name: "Black cropped sheepskin jacket, worn" })).toBeAttached();
    expect(await styles.getByRole("img").count()).toBe(names.length);

    const rail = styles.getByRole("list");
    const { scroll, width } = await rail.evaluate((list) => ({ scroll: list.scrollWidth, width: list.clientWidth }));
    expect(scroll).toBeGreaterThan(width * 2);
    // The next card peeks in from the right, so the row reads as one to swipe.
    const second = await styles.getByRole("listitem").nth(1).boundingBox();
    expect(second!.x).toBeLessThan(page.viewportSize()!.width);
    // Only the row scrolls sideways, never the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  });

  test("the racing jacket has a section of its own, up close, asking on WhatsApp", async ({ page }) => {
    await page.goto(CUSTOM);
    const riding = page.getByRole("region", { name: "Made to ride." });
    const racing = riding.getByRole("link", { name: "Ask about a custom racing jacket on WhatsApp" });
    await expect(racing).toHaveAttribute("href", STORE_CHAT);
    expect(await message(racing)).toBe("Hi Klaev, I'd like a custom racing jacket made to my measurements.");
    // Café racer and Touring are in the styles grid now.
    expect(await riding.getByRole("heading", { level: 3 }).allTextContents()).toEqual(["Racing"]);
    expect(await riding.getByRole("link", { name: /^Ask about a custom .* on WhatsApp$/ }).count()).toBe(1);
    // The racing jacket's hump, then the parts that make it riding gear.
    await expect(riding.getByRole("img", { name: /^Black leather racing jacket from behind, with a race hump/ })).toBeAttached();
    // Its close-ups are big: most of a phone's width, swiped sideways like the styles.
    const width = page.viewportSize()!.width;
    for (const name of ["Sliders", "Stretch panels", "Zip-out lining"]) {
      const photo = riding.getByRole("listitem").filter({ hasText: name }).getByRole("img");
      expect((await photo.boundingBox())!.width).toBeGreaterThan(width * 0.6);
    }
    expect(await riding.getByRole("img").count()).toBe(4);
    // Padded, as the owner says; never a safety rating the pads don't carry.
    await expect(riding).toContainText("padded");
    expect(await riding.textContent()).not.toMatch(/\bCE\b|certif/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
  });

  test("a riding picture opens large, to swipe through the racing jacket's pictures and zoom into", async ({ page }) => {
    await page.goto(CUSTOM);
    const riding = page.getByRole("region", { name: "Made to ride." });
    await riding.getByRole("button", { name: "View the sliders photo larger" }).click();
    const viewer = page.getByRole("dialog", { name: "Photos of the racing jacket" });
    await expect(viewer).toBeVisible();
    await expect(viewer).toContainText("2 of 4");
    await expect(viewer.getByRole("img", { name: /glossy black shoulder slider/ })).toBeInViewport();
    await viewer.getByRole("button", { name: "Close photos" }).click();
    await expect(viewer).toBeHidden();
    // The racing jacket opens it too, at its own picture.
    await riding.getByRole("button", { name: "View the racing photo larger" }).click();
    await expect(viewer).toContainText("1 of 4");
  });

  test("bolder designs each have their own feature: a big picture, two close-ups and Ask, naming the design", async ({ page }) => {
    await page.goto(CUSTOM);
    const designs = page.getByRole("region", { name: "Your own design." });
    const names = ["Suede frog-closure jacket", "Motif trucker", "Croc-embossed biker", "Rockstar biker"];
    await expect(designs.getByRole("article")).toHaveCount(names.length);
    for (const name of names) {
      const design = designs.getByRole("article", { name });
      await expect(design.getByRole("img")).toHaveCount(3);
      const ask = design.getByRole("link", { name: `Ask about a custom ${name.toLowerCase()} on WhatsApp` });
      expect(await message(ask)).toBe(`Hi Klaev, I'd like a custom ${name.toLowerCase()} made to my measurements.`);
    }
    // The big picture fills the width on phones, and the close-ups sit two across beneath it.
    const first = designs.getByRole("article", { name: names[0] });
    const width = page.viewportSize()!.width;
    const pictures = await Promise.all([0, 1, 2].map(async (index) => (await first.getByRole("img").nth(index).boundingBox())!));
    expect(pictures[0].width).toBeGreaterThan(width * 0.85);
    expect(pictures[1].width).toBeGreaterThan(width * 0.4);
    expect(pictures[1].y).toBe(pictures[2].y);
    // Klaev's own designs: no other brand's name, and croc-embossed, never crocodile.
    expect(await designs.textContent()).not.toMatch(/chrome|hearts|crocodile|shearling/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });

  test("a design's pictures open large, to swipe through and zoom into", async ({ page }) => {
    await page.goto(CUSTOM);
    const suede = page.getByRole("article", { name: "Suede frog-closure jacket" });
    await suede.getByRole("button", { name: "View the frog closures photo larger" }).click();
    const viewer = page.getByRole("dialog", { name: "Photos of the suede frog-closure jacket" });
    await expect(viewer).toBeVisible();
    await expect(viewer).toContainText("2 of 3");
    await expect(viewer.getByRole("img", { name: /frog closures down the front/ })).toBeInViewport();
    await viewer.getByRole("button", { name: "Close photos" }).click();
    await expect(viewer).toBeHidden();
    // Each design has its own viewer, opening at the picture tapped.
    await page.getByRole("article", { name: "Rockstar biker" }).getByRole("button", { name: "View the rockstar biker photo larger" }).click();
    await expect(page.getByRole("dialog", { name: "Photos of the rockstar biker" })).toContainText("1 of 3");
  });

  test("after the opening photo: the racing jacket, then the main designs, then the styles", async ({ page }) => {
    await page.goto(CUSTOM);
    const headings = await page.getByRole("heading", { level: 2 }).allTextContents();
    expect(headings.slice(0, 4)).toEqual(["Made to ride.", "Your own design.", "Any style.", "Your leather."]);
    // The Start bar is the way in on phones, the pill on wide screens: no link down the page.
    await expect(page.getByRole("link", { name: "See what we make" })).toHaveCount(0);
  });

  test("the styles are a grid of three by three on tablets and laptops", async ({ page }) => {
    for (const [width, height] of [[820, 1180], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.goto(CUSTOM);
      const cards = page.getByRole("region", { name: "Any style." }).getByRole("link");
      const boxes = await cards.evaluateAll((links) => links.map((link) => link.getBoundingClientRect()).map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })));
      expect(boxes, `${width}px`).toHaveLength(9);
      expect(new Set(boxes.map((box) => box.x)).size, `${width}px columns`).toBe(3);
      expect(new Set(boxes.map((box) => box.y)).size, `${width}px rows`).toBe(3);
    }
  });

  test("tells how it works and how custom jackets are measured, with the answers marked up for search", async ({ page }) => {
    await page.goto(CUSTOM);
    const steps = page.getByRole("region", { name: "How it works." }).getByRole("listitem");
    await expect(steps).toHaveCount(4);
    await expect(steps.first()).toContainText("Send us a picture or an idea on WhatsApp.");
    await expect(page.getByRole("region", { name: "Cut to you." }).getByRole("img")).toHaveAttribute("alt", /tape measure/);
    const data = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(data.some((json) => json.includes('"FAQPage"') && json.includes("What does a custom leather jacket cost?"))).toBe(true);
    // The other ways to reach the store, for someone who'd rather not use WhatsApp.
    const start = page.getByRole("region", { name: "Tell us what you have in mind." });
    await expect(start.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://ig.me/m/getklaev");
    await expect(start.getByRole("link", { name: "write to us" })).toHaveAttribute("href", "/pages/contact");
  });

  test("How to measure has a section of its own: the six measurements drawn on photos, and the guide to save", async ({ page, request }) => {
    await page.goto(CUSTOM);
    const guide = page.getByRole("region", { name: "How to measure." });
    await expect(guide.getByRole("listitem").filter({ has: page.getByRole("figure") })).toHaveCount(4);
    for (const name of ["Front", "Back", "Armhole, arm raised", "The sleeve seam"]) {
      await expect(guide.getByRole("figure", { name })).toBeAttached();
    }
    const steps = guide.getByRole("list").last().getByRole("listitem");
    await expect(steps).toHaveCount(6);
    await expect(steps.nth(5)).toContainText("Armhole");
    const save = guide.getByRole("link", { name: "Save the guide" });
    await expect(save).toHaveAttribute("href", "/custom/how-to-measure.webp");
    const response = await request.get("/custom/how-to-measure.webp");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/webp");
  });

  test("the landing page's Custom leather jackets tile opens the page, or WhatsApp", async ({ page }) => {
    await page.goto("/");
    const tile = page.getByRole("region", { name: "Custom leather jackets." });
    await expect(tile.getByRole("img")).toHaveAttribute("alt", /cutting table/);
    await expect(tile).toContainText("From PKR 30,000");
    const ask = tile.getByRole("link", { name: "Ask on WhatsApp" });
    expect(await message(ask)).toBe("Hi Klaev, I'd like a custom leather jacket made to my measurements.");
    await tile.getByRole("link", { name: "Design yours" }).click();
    await expect(page).toHaveURL(CUSTOM);
  });

  test("the landing page's tile keeps its words off the rack and the table at every width", async ({ page }) => {
    // Where the words end and the photo starts, and the rack's right edge (24.4% across the wide photo).
    const measure = () =>
      page.getByRole("region", { name: "Custom leather jackets." }).evaluate((tile) => {
        const photo = tile.querySelector("img")!.getBoundingClientRect();
        const words = tile.querySelector("h2")!.parentElement!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(tile.querySelector("h2")!);
        return { photoTop: photo.top, wordsTop: words.top, wordsBottom: words.bottom, headLeft: range.getBoundingClientRect().left, rackRight: photo.left + photo.width * 0.244 };
      });
    // Tablets, portrait and landscape: the words stand above the photo.
    for (const [width, height] of [[768, 1024], [820, 1180], [834, 1194], [1024, 768], [1180, 820]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/");
      const tile = await measure();
      expect(tile.wordsBottom, `${width}px`).toBeLessThanOrEqual(tile.photoTop + 0.5);
    }
    // From 1280px they sit on the wall, the headline clear of the rack.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const wide = await measure();
    expect(wide.wordsTop).toBeGreaterThanOrEqual(wide.photoTop);
    expect(wide.headLeft - wide.rackRight).toBeGreaterThan(12);
  });

  test("every way into WhatsApp shows the WhatsApp glyph, one size, in the button's own colour, and each quiet Ask an arrow; links within the store don't", async ({
    page,
  }) => {
    // What each WhatsApp link's glyph looks like, and how many store links carry one.
    const glyphs = () =>
      page.evaluate(() => {
        // The links on screen: the close's pill is hidden on phones, where the Start bar stands in for it.
        const links = [...document.querySelectorAll<HTMLAnchorElement>("main a[href]")].filter((link) => link.getClientRects().length > 0);
        const whatsapp = links.filter((link) => link.href.startsWith("https://wa.me/"));
        return {
          count: whatsapp.length,
          looks: [
            ...new Set(
              whatsapp.map((link) => {
                const glyph = link.querySelector("[data-glyph='whatsapp']");
                if (!glyph) return `missing on ${link.textContent}`;
                const box = glyph.getBoundingClientRect();
                const same = getComputedStyle(glyph).color === getComputedStyle(link).color;
                // The black pills keep only the glyph; every quiet "Ask" ends in a chevron after its words.
                const pill = getComputedStyle(link).backgroundColor !== "rgba(0, 0, 0, 0)";
                const arrow = link.querySelector("svg.lucide-chevron-right");
                const after = arrow && arrow.getBoundingClientRect().left > box.right ? `a ${arrow.getBoundingClientRect().width}px arrow after` : "no arrow";
                return `${box.width}x${box.height} ${same ? "in the link's colour" : "in another colour"}, ${pill ? "pill" : "quiet"} with ${after}`;
              }),
            ),
          ],
          elsewhere: links.filter((link) => !link.href.startsWith("https://wa.me/") && link.querySelector("[data-glyph='whatsapp']")).length,
        };
      });
    await page.goto(CUSTOM);
    // The Start bar (the opening pill on wide screens), the racing jacket, the four designs and the nine styles.
    const page_ = await glyphs();
    expect(page_.count).toBeGreaterThanOrEqual(15);
    expect(page_.looks.sort()).toEqual(["18x18 in the link's colour, pill with no arrow", "18x18 in the link's colour, quiet with a 16px arrow after"]);
    expect(page_.elsewhere).toBe(0);
    await page.goto("/");
    const tile = page.getByRole("region", { name: "Custom leather jackets." });
    await expect(tile.getByRole("link", { name: "Ask on WhatsApp" }).locator("[data-glyph='whatsapp']")).toBeVisible();
    await expect(tile.getByRole("link", { name: "Ask on WhatsApp" }).locator("svg.lucide-chevron-right")).toBeVisible();
    await expect(tile.getByRole("link", { name: "Design yours" }).locator("[data-glyph='whatsapp']")).toHaveCount(0);
  });

  test("the footer and the contact page point to it too", async ({ page }) => {
    await page.goto("/pages/contact");
    await expect(page.locator("footer").getByRole("link", { name: "Custom jackets" })).toHaveAttribute("href", CUSTOM);
    await expect(page.locator("main").getByRole("link", { name: "custom jacket", exact: true })).toHaveAttribute("href", CUSTOM);
  });
});
