// The Worker's entry (wrangler.jsonc "main"). Every request comes in through the default export, which
// isn't cached itself: it passes the request to Store, which is, under the key storeCacheKey() gives it,
// so links that differ only by a tracking code share one saved page. Store is OpenNext's handler, with
// each response's caching set by edgeCache() (both in lib/edge-cache.ts). Everything goes through Store,
// the admin too, because a purge (refreshStore) only reaches the entrypoint it's called from.
// The default export also has the daily schedule ("triggers" in
// wrangler.jsonc), which sends the review emails. Wrangler bundles this with the OpenNext build.
import { WorkerEntrypoint } from "cloudflare:workers";

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore `.open-next/worker.js` exists only after `opennextjs-cloudflare build`
import handler from "./.open-next/worker.js";

import { edgeCache, storeCacheKey } from "./lib/edge-cache";
import { sendReviewRequests } from "./lib/review-requests";

export class Store extends WorkerEntrypoint<CloudflareEnv> {
  async fetch(request: Request) {
    return edgeCache(request, await handler.fetch(request, this.env, this.ctx));
  }
}

export default {
  async fetch(request, _env, ctx) {
    const { Store: store } = ctx.exports as unknown as { Store: Fetcher };
    // The visitor's city and country (lib/analytics.ts) travel in cf, so it's added to, not replaced.
    return store.fetch(request, { cf: { ...request.cf, cacheKey: storeCacheKey(request) } });
  },
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(sendReviewRequests(env.DB, env.EMAIL));
  },
} satisfies ExportedHandler<CloudflareEnv>;
