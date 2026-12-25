import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { COMPARE_ROWS, type CompareColumn } from "@/lib/compare";
import { cn } from "@/lib/utils";

// The lines side by side, the one on the page marked. A real table laid out as a grid (so the roles
// are spelled out: some browsers forget them once a table isn't displayed as one). On phones each
// row's name sits above its three values; from 768px it has a column of its own.
export function CompareLines({ handle, columns }: { handle: string; columns: CompareColumn[] }) {
  if (columns.length === 0) return null;
  const title = `compare-${handle}`;
  const grid = cn("grid gap-x-2 md:gap-x-5", columns.length === 2 ? "grid-cols-2 md:grid-cols-[8rem_repeat(2,1fr)]" : "grid-cols-3 md:grid-cols-[8rem_repeat(3,1fr)]");

  return (
    <section aria-labelledby={title} className="mx-auto max-w-6xl px-5 pt-16 md:px-8 md:pt-24">
      <h2 id={title} className="pb-5 text-xl font-semibold tracking-tight">
        Compare the jackets
      </h2>
      <table role="table" aria-labelledby={title} className="block text-center">
        <thead role="rowgroup" className="block">
          <tr role="row" className={cn(grid, "pb-5")}>
            <td role="cell" className="hidden md:block" />
            {columns.map((column) => (
              <th key={column.name} role="columnheader" scope="col" className="font-normal">
                <Column column={column} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="block">
          {COMPARE_ROWS.map((row) => (
            <tr key={row.key} role="row" className={cn(grid, "items-baseline gap-y-1 border-t border-hairline py-3.5 md:py-5")}>
              <th role="rowheader" scope="row" className="col-span-full text-xs font-normal text-muted-foreground md:col-span-1 md:text-left md:text-sm">
                {row.label}
              </th>
              {columns.map((column) => (
                <td key={column.name} role="cell" className="text-sm font-medium text-balance tabular-nums md:text-lg">
                  {column[row.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Column({ column: { name, href, image, current } }: { column: CompareColumn }) {
  const photo = image ? (
    <Image
      src={image.src}
      width={image.width}
      height={image.height}
      alt=""
      sizes="(min-width: 1152px) 300px, (min-width: 768px) 28vw, 33vw"
      className="aspect-4/5 w-full rounded-xl bg-muted object-cover transition-opacity group-hover:opacity-90 md:rounded-2xl"
    />
  ) : null;
  const words = "flex flex-col items-center";
  // The line on the page is where the shopper already is, so it's marked rather than linked.
  if (current) {
    return (
      <div className="flex flex-col gap-2 md:gap-3">
        {photo}
        <span className={words}>
          <span className="text-[0.9375rem] font-medium md:text-lg">{name}</span>
          <span className="text-xs text-muted-foreground md:text-sm">You&apos;re here</span>
        </span>
      </div>
    );
  }
  return (
    <Link href={href} prefetch className="group flex flex-col gap-2 rounded-xl md:gap-3 md:rounded-2xl">
      {photo}
      <span className={words}>
        <span className="text-[0.9375rem] font-medium md:text-lg">{name}</span>
        <span className="inline-flex items-center gap-0.5 text-xs underline-offset-[0.2em] group-hover:underline md:text-sm">
          Take a look
          <ChevronRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" strokeWidth={1.8} aria-hidden />
        </span>
      </span>
    </Link>
  );
}
