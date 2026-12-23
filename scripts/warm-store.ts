// Opens every page in the live sitemap, so Cloudflare has a saved copy before the next shopper asks.
// A deploy starts with nothing saved. `pnpm cf:deploy` runs this last; run it alone with `pnpm cf:warm`
// after anything else that empties the cache. It never fails a deploy: a page it can't open is listed.
import { STORE } from "../lib/store";

const SITE = process.env.WARM_URL ?? STORE.siteUrl;
const TOGETHER = 4;
const PASSES = 3; // the first can still reach the version being replaced

async function open(path: string) {
  try {
    const response = await fetch(SITE + path, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "klaev-warm-bot" } });
    await response.arrayBuffer();
    return response.ok ? (response.headers.get("cf-cache-status") ?? "no cache here") : `answered ${response.status}`;
  } catch (error) {
    return error instanceof Error ? error.message : "failed";
  }
}

async function main() {
  const sitemap = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(20_000) });
  if (!sitemap.ok) throw new Error(`the sitemap answered ${sitemap.status}`);
  const paths = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  const last = new Map<string, string>();
  for (let pass = 0; pass < PASSES; pass++) {
    if (pass > 0) await new Promise((resolve) => setTimeout(resolve, 5000));
    for (let i = 0; i < paths.length; i += TOGETHER) {
      await Promise.all(paths.slice(i, i + TOGETHER).map(async (path) => last.set(path, await open(path))));
    }
  }
  const missed = [...last].filter(([, status]) => status !== "HIT");
  console.log(`${paths.length - missed.length} of ${paths.length} pages are saved at Cloudflare.`);
  for (const [path, status] of missed) console.log(`  not saved: ${path} (${status})`);
}

main().catch((error) => console.error("Couldn't open the pages after the deploy:", error instanceof Error ? error.message : error));
