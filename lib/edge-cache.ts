// Store pages are cached in front of the Worker by Workers Cache ("cache" in wrangler.jsonc): a cached
// page reaches the shopper without Next running, so it needs no database read.
// worker.ts looks each page up under storeCacheKey() and passes every response through edgeCache().
// Next marks the pages it keeps with s-maxage; those are kept for a day, under one tag that
// refreshStore() (lib/refresh-store.ts) purges whenever something they show changes. After the day the
// saved page is still shown at once while Cloudflare asks for it again in the background; the day
// bounds a purge that fails.
// Everything else is marked no-store for Cloudflare only (Cloudflare-CDN-Cache-Control), because
// Workers Cache would otherwise keep some of it anyway: a 200 with no Cache-Control for two hours,
// which for an admin file would hand it to anyone with the link. Browsers still follow Cache-Control.
// Runs in worker.ts, outside Next, so it imports nothing.

export const STORE_TAG = "store";

// For Cloudflare. No s-maxage or must-revalidate, here or in what the browser gets: they switch
// stale-while-revalidate off.
const KEEP_AT_EDGE = "public, max-age=86400, stale-while-revalidate=2592000, stale-if-error=2592000";
const KEEP_IN_BROWSER = "public, max-age=0";
const NEVER = "private, no-cache, no-store, max-age=0, must-revalidate";

const PRIVATE = /^\/(admin|api)(\/|$)/;

// The address as OpenNext routes it (since 1.21.1): letters, digits and -._~ mean the same encoded or
// not, so /%61dmin is the admin too and mustn't slip past PRIVATE.
function pathOf(url: URL) {
  return url.pathname.replace(/%([0-9a-f]{2})/gi, (encoded, hex) => {
    const plain = String.fromCharCode(parseInt(hex, 16));
    return /[A-Za-z0-9\-._~]/.test(plain) ? plain : encoded;
  });
}

// What a page is saved under. The pages Next keeps are static, so nothing in the query changes them
// (a linked size is chosen in the browser), but Instagram, Google and ads put a new code in every
// link (fbclid, srsltid), and each one would count as a page never seen. Only _rsc stays: it's how
// Next's router asks for a page's data instead of the page. Undefined keeps the address as it is.
export function storeCacheKey(request: Request): string | undefined {
  const url = new URL(request.url);
  const pathname = pathOf(url);
  if ((request.method !== "GET" && request.method !== "HEAD") || PRIVATE.test(pathname)) return undefined;
  const rsc = url.searchParams.get("_rsc");
  return rsc === null ? pathname : `${pathname}?_rsc=${encodeURIComponent(rsc)}`;
}

export function edgeCache(request: Request, response: Response): Response {
  const cacheControl = response.headers.get("cache-control") ?? "";
  const pathname = pathOf(new URL(request.url));
  const keep =
    cacheControl.includes("s-maxage") &&
    (request.method === "GET" || request.method === "HEAD") &&
    // 304 is the page unchanged, when Cloudflare checks a saved copy: refusing it would drop the copy.
    (response.status === 200 || response.status === 304) &&
    !response.headers.has("set-cookie") &&
    !cacheControl.includes("private") &&
    !cacheControl.includes("no-store") &&
    !PRIVATE.test(pathname);

  const headers = new Headers(response.headers);
  if (keep) {
    headers.set("cache-control", KEEP_IN_BROWSER);
    headers.set("cloudflare-cdn-cache-control", KEEP_AT_EDGE);
    headers.set("cache-tag", STORE_TAG);
  } else {
    headers.set("cloudflare-cdn-cache-control", "no-store");
    if (cacheControl.includes("s-maxage")) headers.set("cache-control", NEVER);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
