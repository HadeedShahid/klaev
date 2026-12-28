// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { createTestDb } from "./db/test-db";
import { settings } from "./db/schema";

const { discordText, getDiscord, messagePost, orderPost, receiptPost, reviewPost, saveDiscord, sendDiscord, webhookUrl } = await import("./discord");

// Made-up webhooks, in the shape Discord copies them.
const link = (id: string, host = "discord.com") => `https://${host}/api/webhooks/${id}/${"a1B2-c3_D4".repeat(6)}`;
const ORDERS = link("100000000000000001");
const MESSAGES = link("100000000000000002");
const REVIEWS = link("100000000000000003");
const line = { title: "Black Cropped Sheepskin Leather Jacket", size: "S", quantity: 1, unitPrice: 17999, image: null };
const order = { number: 1235, paymentMethod: "cod", name: "Ali Khan", phone: "+923001234567", city: "Lahore", total: 18899, advance: 2000, lines: [line] };
const alert = orderPost(order);

let store: Awaited<ReturnType<typeof createTestDb>>;
const send = vi.fn();
const wait = vi.fn(async () => {});
const io = { send: send as unknown as typeof fetch, wait };
const ok = () => new Response(null, { status: 204 });
const posts = () => send.mock.calls.filter(([, init]) => init.method === "POST").map(([url, init]) => ({ url, body: JSON.parse(init.body) }));

beforeAll(async () => {
  store = await createTestDb();
}, 60_000);
afterAll(() => store?.dispose());
beforeEach(async () => {
  vi.clearAllMocks();
  send.mockImplementation(async () => ok());
  await store.db.delete(settings);
});

describe("webhookUrl", () => {
  test("takes the link Discord copies, from any of its apps, as one address", () => {
    expect(webhookUrl(` ${ORDERS} `)).toBe(ORDERS);
    for (const host of ["discordapp.com", "ptb.discord.com", "canary.discord.com"]) expect(webhookUrl(link("100000000000000001", host))).toBe(ORDERS);
    expect(webhookUrl(ORDERS.replace("/api/", "/api/v10/"))).toBe(ORDERS);
  });

  test("takes nothing else, so the store never posts anywhere but Discord", () => {
    for (const bad of ["", "hello", "https://discord.gg/abc", "https://discord.com/channels/1/2", link("1", "discord.com.evil.pk"), ORDERS.replace("https", "http"), `${ORDERS}/../../x`, `https://evil.pk/?${ORDERS}`]) {
      expect(webhookUrl(bad), bad).toBeNull();
    }
  });
});

// The wording the owner approved, one detail a line.
describe("what each post says", () => {
  const site = "https://klaev.com";
  const lines = (post: Parameters<typeof discordText>[0]) => discordText(post, site).split("\n");

  test("a new order", () => {
    expect(lines(orderPost(order))).toEqual([
      "**New order #1235**",
      "Ali Khan",
      "Lahore",
      "Black Cropped Sheepskin Leather Jacket, S",
      "PKR 18,899",
      "Cash on delivery",
      "https://klaev.com/admin/orders/1235",
    ]);
  });

  test("each thing ordered has its own line, with its size and how many", () => {
    const post = orderPost({ ...order, paymentMethod: "bank_transfer", city: null, lines: [{ ...line, quantity: 2 }, { ...line, title: "Brown Textured Belt", size: null }] });
    expect(lines(post)).toEqual([
      "**New order #1235**",
      "Ali Khan",
      "Black Cropped Sheepskin Leather Jacket, S, quantity 2",
      "Brown Textured Belt",
      "PKR 18,899",
      "Bank transfer",
      "https://klaev.com/admin/orders/1235",
    ]);
  });

  test("a payment receipt, with what to look for in the account", () => {
    expect(lines(receiptPost(order))).toEqual(["**Receipt for order #1235**", "Ali Khan", "Check for PKR 2,000", "https://klaev.com/admin/orders/1235"]);
    expect(lines(receiptPost({ ...order, paymentMethod: "bank_transfer" }))).toContain("Check for PKR 18,899");
  });

  test("a customer's message", () => {
    expect(lines(messagePost({ name: "Ali Khan", subject: "Size exchange", body: "Can I swap\nmy S for an M?" }))).toEqual([
      "**Message from Ali Khan**",
      "Size exchange",
      '"Can I swap my S for an M?"',
      "https://klaev.com/admin/messages",
    ]);
  });

  test("a review, with or without words", () => {
    const review = { name: "Ali Khan", rating: 5, body: "Great fit, soft leather.", title: line.title, orderNumber: 1235 };
    expect(lines(reviewPost(review))).toEqual(["**Review from Ali Khan, 5 of 5 stars**", line.title, '"Great fit, soft leather."', "https://klaev.com/admin/reviews"]);
    expect(lines(reviewPost({ ...review, body: null }))).toEqual(["**Review from Ali Khan, 5 of 5 stars**", line.title, "https://klaev.com/admin/reviews"]);
  });

  test("what a customer typed shows as typed: no formatting, no disguised links", () => {
    const text = discordText(messagePost({ name: "*Ali*", subject: "General", body: "[your admin](https://evil.pk) <@1> ||x|| `y`" }), site);
    expect(text).toContain("**Message from \\*Ali\\***");
    expect(text).toContain("\\[your admin\\](https://evil.pk) \\<@1\\> \\|\\|x\\|\\| \\`y\\`");
    expect(lines(orderPost({ ...order, name: "# Ali" }))[1]).toBe("\\# Ali");
  });

  test("a very long message is cut to what Discord takes, and keeps its link", () => {
    const text = discordText(messagePost({ name: "Ali", subject: "General", body: "*".repeat(5000) }), site);
    expect(text.length).toBeLessThanOrEqual(2000);
    expect(text.endsWith("...\nhttps://klaev.com/admin/messages")).toBe(true);
  });
});

describe("saveDiscord", () => {
  test("saves the links once Discord knows each one, and posts nothing", async () => {
    expect(await saveDiscord(store.db, { orders: ORDERS, messages: MESSAGES, reviews: REVIEWS }, io)).toEqual({ ok: true, message: "Saved. Discord knows the links, so alerts go there now." });
    expect(await getDiscord(store.db)).toEqual({ orders: ORDERS, messages: MESSAGES, reviews: REVIEWS });
    expect(send.mock.calls.map(([url, init]) => [init.method, url])).toEqual([["GET", ORDERS], ["GET", MESSAGES], ["GET", REVIEWS]]);
  });

  test("one link does for everything, checked once", async () => {
    expect(await saveDiscord(store.db, { orders: ORDERS, messages: ORDERS, reviews: " " }, io)).toEqual({ ok: true, message: "Saved. Discord knows the link, so alerts go there now." });
    expect(send).toHaveBeenCalledTimes(1);
  });

  test("a wrong link is named and nothing is saved or sent", async () => {
    const result = await saveDiscord(store.db, { orders: ORDERS, messages: "https://discord.gg/klaev", reviews: "" }, io);
    expect(result).toEqual({ ok: false, message: "The Messages link isn't a Discord webhook. In Discord, open the channel's settings, then Integrations, Webhooks, Copy Webhook URL." });
    expect(send).not.toHaveBeenCalled();
    expect(await getDiscord(store.db)).toEqual({ orders: "", messages: "", reviews: "" });
  });

  test("a link Discord doesn't know is refused, and the working ones stay as they were", async () => {
    await saveDiscord(store.db, { orders: ORDERS, messages: "", reviews: "" }, io);
    send.mockImplementation(async (url) => (url === MESSAGES ? new Response("{}", { status: 404 }) : ok()));
    const result = await saveDiscord(store.db, { orders: ORDERS, messages: MESSAGES, reviews: "" }, io);
    expect(result).toEqual({ ok: false, message: "Discord doesn't know the Messages link. Copy it again from the channel's settings." });
    expect(await getDiscord(store.db)).toEqual({ orders: ORDERS, messages: "", reviews: "" });
  });

  test("Discord being down doesn't stop the save, and says so", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    send.mockRejectedValue(new Error("down"));
    expect(await saveDiscord(store.db, { orders: ORDERS, messages: "", reviews: "" }, io)).toEqual({ ok: true, message: "Saved, but Discord didn't answer, so the link isn't checked. Save again in a minute." });
    expect((await getDiscord(store.db)).orders).toBe(ORDERS);
    log.mockRestore();
  });

  test("clearing every link turns it off", async () => {
    await saveDiscord(store.db, { orders: ORDERS, messages: "", reviews: "" }, io);
    send.mockClear();
    expect(await saveDiscord(store.db, { orders: "", messages: "", reviews: "" }, io)).toEqual({ ok: true, message: "Saved. Nothing goes to Discord." });
    await sendDiscord(store.db, "orders", alert, "https://klaev.com", io);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("sendDiscord", () => {
  test("posts to the channel's own link, as Klaev, and pings nobody", async () => {
    await saveDiscord(store.db, { orders: ORDERS, messages: MESSAGES, reviews: "" }, io);
    send.mockClear();
    await sendDiscord(store.db, "messages", { ...alert, lines: ["@everyone hello"] }, "https://klaev.com", io);
    expect(posts()).toEqual([{ url: MESSAGES, body: { username: "Klaev", content: expect.stringContaining("@everyone hello"), allowed_mentions: { parse: [] }, flags: 4 } }]);
  });

  test("a channel without a link goes with the orders", async () => {
    await saveDiscord(store.db, { orders: ORDERS, messages: "", reviews: "" }, io);
    send.mockClear();
    await sendDiscord(store.db, "reviews", alert, "https://klaev.com", io);
    expect(posts()[0].url).toBe(ORDERS);
  });

  test("does nothing until a link is saved", async () => {
    await sendDiscord(store.db, "orders", alert, "https://klaev.com", io);
    expect(send).not.toHaveBeenCalled();
  });

  test("waits when Discord says it's busy, then tries again, three times at most", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await saveDiscord(store.db, { orders: ORDERS, messages: "", reviews: "" }, io);
    send.mockReset();
    const busy = () => new Response(JSON.stringify({ retry_after: 1.5 }), { status: 429 });
    send.mockResolvedValueOnce(busy()).mockResolvedValueOnce(ok());
    await sendDiscord(store.db, "orders", alert, "https://klaev.com", io);
    expect(send).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(1500);

    send.mockReset();
    send.mockImplementation(async () => busy());
    await sendDiscord(store.db, "orders", alert, "https://klaev.com", io);
    expect(send).toHaveBeenCalledTimes(3);
    log.mockRestore();
  });

  test("never throws, and never logs the link", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await saveDiscord(store.db, { orders: ORDERS, messages: "", reviews: "" }, io);
    for (const failure of [async () => new Response("{}", { status: 404 }), async () => Promise.reject(new Error(`fetch failed ${ORDERS}`))]) {
      send.mockImplementation(failure);
      await expect(sendDiscord(store.db, "orders", alert, "https://klaev.com", io)).resolves.toBeUndefined();
    }
    expect(log).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.mock.calls.map((call) => call.map(String)))).not.toContain("a1B2-c3_D4");
    log.mockRestore();
  });
});
