import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { newCustomAction } from "@/app/actions/custom";
import { ActionDialog } from "@/components/admin/action-dialog";
import { CustomBadge } from "@/components/admin/badges";
import { Field } from "@/components/admin/field";
import { PageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/admin/auth";
import { listCustomJackets } from "@/lib/admin/custom";
import { localPhone } from "@/lib/admin/format";
import { CUSTOM_LABELS } from "@/lib/admin/labels";
import { CUSTOM_TONES, TONE_DOT } from "@/lib/admin/tones";
import { MEASUREMENTS, missingMeasurements } from "@/lib/custom-jacket";
import { getDb } from "@/lib/db";
import { CUSTOM_STATUSES } from "@/lib/db/schema";
import { formatPKR } from "@/lib/money";
import { adminField } from "@/lib/styles";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Custom jackets" };

// Every custom jacket, from the first message to handed over, the last touched first.
export default async function CustomJacketsPage({ searchParams }: PageProps<"/admin/custom">) {
  await requireAdmin();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const tab = CUSTOM_STATUSES.find((status) => status === params.tab);
  const found = await listCustomJackets(await getDb(), { query });
  const rows = tab ? found.filter((jacket) => jacket.status === tab) : found;
  const href = (status?: string) => {
    const search = new URLSearchParams({ ...(status ? { tab: status } : {}), ...(query ? { q: query } : {}) }).toString();
    return `/admin/custom${search ? `?${search}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Custom jackets">
        <form role="search" action="/admin/custom" className="relative w-64 max-w-full">
          {tab ? <input type="hidden" name="tab" value={tab} /> : null}
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.8} aria-hidden />
          <input name="q" type="search" defaultValue={query} aria-label="Find a jacket" placeholder="Name, phone or jacket" className={cn(adminField, "h-9 pl-9")} />
        </form>
        <ActionDialog action={newCustomAction} label="New jacket" title="A new custom jacket" description="Whatever you have so far. The rest can wait." submit="Start it" variant="default">
          <Field id="new-custom-name" name="name" label="Customer" autoComplete="off" />
          <Field id="new-custom-phone" name="phone" label="Mobile number" inputMode="tel" autoComplete="off" />
          <Field id="new-custom-title" name="title" label="What they want" placeholder="Black racing jacket" autoComplete="off" />
        </ActionDialog>
      </PageHeader>
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <nav aria-label="Jacket status" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {[undefined, ...CUSTOM_STATUSES].map((status) => {
            const active = status === tab;
            return (
              <Link
                key={status ?? "all"}
                href={href(status)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  active && "bg-muted font-medium text-foreground",
                )}
              >
                {status ? <span className={cn("size-1.5 rounded-full", TONE_DOT[CUSTOM_TONES[status]])} aria-hidden /> : null}
                {status ? CUSTOM_LABELS[status] : "All"}
                <span className={cn("rounded-md px-1.5 text-xs tabular-nums", active ? "bg-background" : "bg-muted")}>
                  {status ? found.filter((jacket) => jacket.status === status).length : found.length}
                </span>
              </Link>
            );
          })}
        </nav>

        {query ? (
          <p className="text-sm text-muted-foreground">
            {found.length === 0 ? "No jackets" : `${found.length} ${found.length === 1 ? "jacket" : "jackets"}`} matching &ldquo;{query}&rdquo;.{" "}
            <Link href={tab ? `/admin/custom?tab=${tab}` : "/admin/custom"} className="font-medium text-foreground underline-offset-4 hover:underline">
              Clear search
            </Link>
          </p>
        ) : null}

        <Card className="py-0">
          {rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {query || tab ? "None here." : "No custom jackets yet. Start one when someone asks, and fill it in as you go."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Customer</TableHead>
                  <TableHead className="hidden md:table-cell">Jacket</TableHead>
                  <TableHead className="hidden lg:table-cell">Measurements</TableHead>
                  <TableHead className="hidden sm:table-cell">Status</TableHead>
                  <TableHead className="pr-4 text-right">Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((jacket) => {
                  const owed = jacket.price === null || jacket.status === "closed" ? 0 : jacket.price - jacket.paid;
                  const measured = MEASUREMENTS.length - missingMeasurements(jacket.measurements).length;
                  return (
                    <TableRow key={jacket.id} className="relative border-hairline">
                      <TableCell className="max-w-48 pl-4">
                        <Link href={`/admin/custom/${jacket.id}`} className="block truncate font-medium after:absolute after:inset-0">
                          {jacket.name ?? "No name yet"}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground tabular-nums">{jacket.phone ? localPhone(jacket.phone) : "No number"}</p>
                        <p className="truncate text-xs text-muted-foreground md:hidden">{jacket.title}</p>
                        <div className="mt-1.5 sm:hidden">
                          <CustomBadge status={jacket.status} />
                        </div>
                      </TableCell>
                      <TableCell className="hidden max-w-64 md:table-cell">
                        <p className="truncate">{jacket.title ?? <span className="text-muted-foreground">Not said yet</span>}</p>
                        {jacket.order ? <p className="text-xs text-muted-foreground tabular-nums">Order #{jacket.order.number}</p> : null}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground tabular-nums lg:table-cell">
                        {measured === MEASUREMENTS.length ? "All in" : `${measured} of ${MEASUREMENTS.length}`}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <CustomBadge status={jacket.status} />
                      </TableCell>
                      <TableCell className="pr-4 text-right tabular-nums">
                        <p className={cn(jacket.price === null ? "text-muted-foreground" : "font-medium")}>{jacket.price === null ? "Not set" : formatPKR(jacket.price)}</p>
                        {jacket.paid > 0 || jacket.order ? <p className="text-xs text-muted-foreground">{owed > 0 ? `${formatPKR(owed)} owed` : jacket.status === "closed" ? `${formatPKR(jacket.paid)} kept` : "Paid"}</p> : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
