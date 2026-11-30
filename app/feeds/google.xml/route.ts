import { getProducts } from "@/lib/catalog";
import { merchantFeed } from "@/lib/merchant-feed";

// The product feed Google Merchant Center fetches once a day (lib/merchant-feed.ts). Read on every
// request, like the sitemap, so the stock and prices Google gets are the store's at that moment.
export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(merchantFeed(await getProducts()), { headers: { "content-type": "application/xml; charset=utf-8" } });
}
