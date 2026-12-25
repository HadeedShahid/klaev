import Image from "next/image";

import type { CloserLook as Card } from "@/lib/closer-look";

import { RailArrows } from "./rail-arrows";

// What to notice on the jacket, one detail a card: a crop of its own photos, a name and a line. A
// swipe rail at every width, the next card peeking in, with arrows from 768px (lib/closer-look.ts).
export function CloserLook({ handle, cards }: { handle: string; cards: Card[] }) {
  if (cards.length === 0) return null;
  const id = `closer-look-${handle}`;

  return (
    <section aria-labelledby={`${id}-title`} className="mx-auto max-w-6xl pt-16 md:px-8 md:pt-24">
      <div className="flex min-h-12 items-center justify-between gap-4 px-5 pb-5 md:px-0">
        <h2 id={`${id}-title`} className="text-xl font-semibold tracking-tight">
          A closer look
        </h2>
        <RailArrows targetId={id} label="detail" />
      </div>
      <ul
        id={id}
        className="scrollbar-none flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 md:scroll-px-0 md:gap-5 md:px-0"
      >
        {cards.map(({ image, name, line, alt, zoom = 1, at = [50, 50] }) => (
          <li key={name} className="flex w-[78%] shrink-0 snap-start flex-col gap-3 md:w-80">
            <div className="overflow-hidden rounded-2xl bg-muted">
              <Image
                src={image.src}
                width={image.width}
                height={image.height}
                alt={alt}
                // The photo is drawn `zoom` times its card, so it's asked for at that width.
                sizes={`(min-width: 768px) ${Math.round(320 * zoom)}px, ${Math.round(78 * zoom)}vw`}
                className="aspect-4/5 w-full object-cover"
                style={zoom === 1 ? undefined : { scale: zoom, transformOrigin: `${at[0]}% ${at[1]}%` }}
              />
            </div>
            <p className="flex flex-col px-0.5">
              <span className="font-medium">{name}</span>
              <span className="text-sm text-pretty text-muted-foreground">{line}</span>
            </p>
          </li>
        ))}
        {/* Room after the last card: Safari leaves out a scroller's end padding. */}
        <li aria-hidden className="w-2 shrink-0 md:hidden" />
      </ul>
    </section>
  );
}
