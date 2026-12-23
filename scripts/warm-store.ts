// Opens every page in the live sitemap, so Cloudflare has a saved copy before the next shopper asks.
// A deploy starts with nothing saved. `pnpm cf:deploy` runs this last; run it alone with `pnpm cf:warm`
// after anything else that empties the cache. It never fails a deploy: a page it can't save is listed.
//
// For some seconds after a deploy parts of Cloudflare still answer with the old version, and opening a
// page then saves the old one under the new version (6 of 27 pages, 23 December 2026), pointing at
// scripts the next deploy may have removed. So it waits first, then checks each page names this build.
import { readFileSync } from "node:fs";

import { STORE } from "../lib/store";

const SITE = process.env.WARM_URL ?? STORE.siteUrl;
const TOGETHER = 4;
const PASSES = 2; // one to save each page, one to see that it was
const SETTLE_MS = process.argv.includes("--now") ? 0 : 60_000;
const BUILD = readFileSync(".next/BUILD_ID", "utf8").trim();

const OLD = "saved from an older build";

async function open(path: string) {
  try {
    const response = await fetch(SITE + path, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "klaev-warm-bot" } });
    const html = await response.text();
    if (!response.ok) return `answered ${response.status}`;
    if (!html.includes(BUILD)) return OLD;
    return response.headers.get("cf-cache-status") ?? "no cache here";
  } catch (error) {
    return error instanceof Error ? error.message : "failed";
  }
}

async function main() {
  if (SETTLE_MS) console.log("Waiting a minute for the deploy to reach all of Cloudflare...");
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  const sitemap = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(20_000) });
  if (!sitemap.ok) throw new Error(`the sitemap answered ${sitemap.status}`);
  const paths = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  const last = new Map<string, string>();
  for (let pass = 0; pass < PASSES; pass++) {
    if (pass > 0) await new Promise((resolve) => setTimeout(resolve, 2000));
    for (let i = 0; i < paths.length; i += TOGETHER) {
      await Promise.all(paths.slice(i, i + TOGETHER).map(async (path) => last.set(path, await open(path))));
    }
  }
  const missed = [...last].filter(([, status]) => status !== "HIT");
  console.log(`${paths.length - missed.length} of ${paths.length} pages are saved at Cloudflare.`);
  for (const [path, status] of missed) console.log(`  check: ${path} (${status})`);
  if (missed.some(([, status]) => status === OLD)) console.log("Deploy again to clear the older pages.");
}

main().catch((error) => console.error("Couldn't open the pages after the deploy:", error instanceof Error ? error.message : error));
