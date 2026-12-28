import "server-only";

import { eq } from "drizzle-orm";

import { PAYMENT_LABELS } from "./admin/labels";
import type { Db } from "./db";
import { settings } from "./db/schema";
import { expected, oneLine, type AlertOrder } from "./emails/alerts";
import { formatPKR } from "./money";

// The owner's alerts in the team's Discord, beside the emails and phones (lib/notify.ts). Each channel
// there has a webhook: a private link that posts into it, pasted under Settings. No bot runs, and
// nothing comes back. A link is a secret (anyone holding it can post), so it's kept in settings, never
// in code, and never logged.

export type DiscordLinks = { orders: string; messages: string; reviews: string };
type Channel = keyof DiscordLinks;
// What a post says: its first line in bold, then one detail a line, then the page to deal with it.
type Post = { title: string; lines: string[]; url: string };
type Io = { send?: typeof fetch; wait?: (ms: number) => Promise<unknown> };

const SETTING = "discord";
const CHANNELS: { name: Channel; label: string }[] = [
  { name: "orders", label: "Orders" },
  { name: "messages", label: "Messages" },
  { name: "reviews", label: "Reviews" },
];
// Discord takes 2,000 characters; the rest is room for the link.
const MAX_TEXT = 1800;
const TRIES = 3;
const MAX_WAIT_MS = 5000;

// The one address a pasted link stands for, or null when it isn't a Discord webhook, so the store
// can't be pointed at any other site.
export function webhookUrl(value: string) {
  const match = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/(\d{15,25})\/([\w-]{40,100})$/.exec(value.trim());
  return match ? `https://discord.com/api/webhooks/${match[1]}/${match[2]}` : null;
}

// Customers type part of this, so what Discord would read as formatting or a disguised link is shown as typed.
const plain = (value: string) => value.replace(/[\\*_~`|<>[\]]/g, "\\$&").replace(/^[#-]/, "\\$&");

export function discordText({ title, lines, url }: Post, site: string) {
  const text = [`**${plain(title)}**`, ...lines.map(plain)].join("\n");
  return `${text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}...` : text}\n${site}${url}`;
}

// The four posts, in the wording the owner approved. An order's phone, email and address stay in the admin.
export const orderPost = (order: AlertOrder): Post => ({
  title: `New order #${order.number}`,
  lines: [
    oneLine(order.name),
    ...(order.city ? [oneLine(order.city)] : []),
    ...order.lines.map((line) => [line.title, line.size, line.quantity > 1 && `quantity ${line.quantity}`].filter(Boolean).join(", ")),
    formatPKR(order.total),
    PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod,
  ],
  url: `/admin/orders/${order.number}`,
});

export const receiptPost = (order: AlertOrder): Post => ({
  title: `Receipt for order #${order.number}`,
  lines: [oneLine(order.name), `Check for ${expected(order)}`],
  url: `/admin/orders/${order.number}`,
});

export const messagePost = (message: { name: string; subject: string; body: string }): Post => ({
  title: `Message from ${oneLine(message.name)}`,
  lines: [message.subject, `"${oneLine(message.body)}"`],
  url: "/admin/messages",
});

export const reviewPost = (review: { name: string; rating: number; body: string | null; title: string }): Post => ({
  title: `Review from ${oneLine(review.name)}, ${review.rating} of 5 stars`,
  lines: [review.title, ...(review.body ? [`"${oneLine(review.body)}"`] : [])],
  url: "/admin/reviews",
});

export async function getDiscord(db: Db): Promise<DiscordLinks> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, SETTING) });
  const value = (row?.value ?? {}) as Partial<Record<Channel, unknown>>;
  const pick = (name: Channel) => (typeof value[name] === "string" ? (webhookUrl(value[name]) ?? "") : "");
  return { orders: pick("orders"), messages: pick("messages"), reviews: pick("reviews") };
}

// Asks Discord once, waiting its turn when it says it's busy: Workers share their addresses with other
// sites, so that can happen on a quiet day. Never throws.
async function ask(url: string, init: RequestInit, { send = fetch, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }: Io): Promise<"ok" | "unknown" | "failed"> {
  try {
    for (let attempt = 1; ; attempt++) {
      const response = await send(url, { ...init, signal: AbortSignal.timeout(10_000) });
      if (response.ok) return "ok";
      if (response.status === 429 && attempt < TRIES) {
        const { retry_after } = (await response.json().catch(() => ({}))) as { retry_after?: number };
        await wait(Math.min((retry_after ?? 1) * 1000, MAX_WAIT_MS));
        continue;
      }
      console.error(`Discord refused an alert or a link: ${response.status}`);
      return response.status === 401 || response.status === 404 ? "unknown" : "failed";
    }
  } catch (error) {
    console.error(`Discord didn't answer: ${error instanceof Error ? error.name : "unknown error"}`);
    return "failed";
  }
}

// A channel without a link of its own goes with the orders, so one link does for everything.
export async function sendDiscord(db: Db, channel: Channel, post: Post, site: string, io: Io = {}) {
  try {
    const links = await getDiscord(db);
    const url = links[channel] || links.orders;
    if (!url) return;
    // `parse: []` pings nobody, whatever a customer typed. Flag 4 hides the link's preview, which would only be the sign-in page.
    const body = JSON.stringify({ username: "Klaev", content: discordText(post, site), allowed_mentions: { parse: [] }, flags: 4 });
    await ask(url, { method: "POST", headers: { "Content-Type": "application/json" }, body }, io);
  } catch (error) {
    console.error("Discord alert failed", error instanceof Error ? error.name : error);
  }
}

// Saves the links once Discord says it knows each one, so a wrong one shows now and not at the next
// order. Looking a link up posts nothing in its channel.
export async function saveDiscord(db: Db, input: DiscordLinks, io: Io = {}): Promise<{ ok: boolean; message: string }> {
  const links: DiscordLinks = { orders: "", messages: "", reviews: "" };
  for (const { name, label } of CHANNELS) {
    if (!input[name].trim()) continue;
    const url = webhookUrl(input[name]);
    if (!url) return { ok: false, message: `The ${label} link isn't a Discord webhook. In Discord, open the channel's settings, then Integrations, Webhooks, Copy Webhook URL.` };
    links[name] = url;
  }

  const urls = [...new Set(Object.values(links).filter(Boolean))];
  const results = await Promise.all(urls.map((url) => ask(url, { method: "GET" }, io)));
  const wrong = CHANNELS.find(({ name }) => links[name] && results[urls.indexOf(links[name])] === "unknown");
  if (wrong) return { ok: false, message: `Discord doesn't know the ${wrong.label} link. Copy it again from the channel's settings.` };

  await db
    .insert(settings)
    .values({ key: SETTING, value: links })
    .onConflictDoUpdate({ target: settings.key, set: { value: links, updatedAt: new Date() } });
  if (urls.length === 0) return { ok: true, message: "Saved. Nothing goes to Discord." };
  const link = urls.length > 1 ? "links" : "link";
  if (results.includes("failed")) return { ok: true, message: `Saved, but Discord didn't answer, so the ${link} ${urls.length > 1 ? "aren't" : "isn't"} checked. Save again in a minute.` };
  return { ok: true, message: `Saved. Discord knows the ${link}, so alerts go there now.` };
}
