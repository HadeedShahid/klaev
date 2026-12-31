import { getCloudflareContext } from "@opennextjs/cloudflare";
import { eq } from "drizzle-orm";

import { isAdmin } from "@/lib/admin/auth";
import { getDb } from "@/lib/db";
import { customDetails } from "@/lib/db/schema";

// A custom jacket's picture or PDF. Like receipts, the bucket is private and this route, behind the admin
// session, is its only door. The admin's own browser may keep it for an hour: a page holds many.
export async function GET(_: Request, { params }: RouteContext<"/admin/custom-pictures/[id]">) {
  if (!(await isAdmin())) return new Response("Sign in first.", { status: 401, headers: { "Cache-Control": "no-store" } });
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) return new Response("Not found.", { status: 404 });
  const [detail] = await (await getDb()).select().from(customDetails).where(eq(customDetails.id, id));
  if (!detail?.key) return new Response("Not found.", { status: 404 });
  const { env } = await getCloudflareContext({ async: true });
  const file = await env.RECEIPTS.get(detail.key);
  if (!file) return new Response("Not found.", { status: 404 });
  // A PDF that's downloaded or shared goes by its note.
  const name = detail.contentType === "application/pdf" ? `; filename*=UTF-8''${encodeURIComponent([...(detail.note ?? "Specs")].slice(0, 80).join(""))}.pdf` : "";
  return new Response(file.body, {
    headers: {
      "Content-Type": detail.contentType ?? "image/webp",
      "Content-Disposition": `inline${name}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
