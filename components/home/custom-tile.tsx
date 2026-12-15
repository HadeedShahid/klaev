import { ChevronRight } from "lucide-react";
import { getImageProps } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { WhatsAppGlyph } from "@/components/product/ask-on-whatsapp";
import { CUSTOM, customLink } from "@/lib/custom";
import { customPhoto } from "@/lib/custom-photos";
import { formatPKR } from "@/lib/money";
import { pill } from "@/lib/styles";
import { cn } from "@/lib/utils";

// The words of a quiet way into WhatsApp ("Ask"): WhatsApp's glyph leads, in the link's own colour, 18px
// and 8px from the words, and a chevron follows, so it reads as a link, nudging right on hover like
// every quiet link in the store. Its link, or the card around it, is the `group`. The black pills
// keep only the glyph.
export function WhatsAppAsk({ children }: { children: ReactNode }) {
  return (
    <>
      <WhatsAppGlyph className="size-[1.125rem] shrink-0" />
      <span className="inline-flex items-center gap-0.5">
        {children}
        <ChevronRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </>
  );
}

export const TABLE_ALT =
  "A cutting table with a dark brown hide, paper pattern pieces, chalk lines, shears and a tape measure, and behind it a rack of leather jackets in green croc-embossed leather, red suede and black leather";

// The cutting table, art directed: a tall photo on phones and a wide one from 768px, each with plain
// wall above the leather for words to sit on. Lazy by default; the custom page's opening loads it at
// once and first (eager, fetchPriority), without preloading, which would fetch both crops.
export function TablePhoto({ className, sizes, first = false }: { className?: string; sizes: string; first?: boolean }) {
  const phone = customPhoto("table-phone", TABLE_ALT);
  const desktop = customPhoto("table-desktop", TABLE_ALT);
  if (!phone || !desktop) return null;
  const {
    props: { srcSet: wide },
  } = getImageProps({ ...desktop, sizes });
  const { props } = getImageProps({
    ...phone,
    sizes: "100vw",
    ...(first && { loading: "eager", fetchPriority: "high" }),
  });
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={wide} sizes={sizes} />
      <img {...props} alt={TABLE_ALT} className={cn("bg-muted object-cover", className)} />
    </picture>
  );
}

// "Custom leather jackets." on the landing page, as a photo tile: edge to edge on phones at about three
// quarters of the screen, a rounded 16:9 inside the page's width from 768px. The words sit on the
// plain wall at the top of the photo, the way a product tile does; the button opens the custom page.
// On tablets (768 to 1279px) a 16:9 has too little wall for them, so the rack and the table would
// run into the words: there they stand on the tile's grey above the photo, as on the custom page.
export function CustomTile() {
  return (
    <section aria-labelledby="custom-title" className="pt-20 md:mx-auto md:max-w-6xl md:px-8 md:pt-28">
      <div className="relative flex flex-col overflow-hidden bg-muted md:rounded-2xl">
        <TablePhoto
          sizes="(min-width: 1152px) 1088px, 100vw"
          // Tablets crop the wide photo to 16:9 from the bottom; from 1280px it shows whole (2688 by
          // 1712), its extra wall above the rack holding the words clear of the rack and the leather.
          className="h-[clamp(34rem,78svh,44rem)] w-full object-top md:aspect-16/9 md:h-auto md:object-bottom xl:aspect-[2688/1712]"
        />
        <div className="absolute inset-x-0 top-0 flex flex-col items-center gap-3 px-5 pt-10 text-center md:static md:order-first md:pt-12 md:pb-8 xl:absolute xl:pb-0">
          {/* One line on every phone (28px below 390px), so the buttons stay on the wall, above the leather. */}
          <h2
            id="custom-title"
            className="text-[2rem] leading-[1.1] font-semibold tracking-tight text-balance max-[389px]:text-[1.75rem] md:text-5xl"
          >
            Custom leather jackets.
          </h2>
          <p className="max-w-md text-lg text-balance text-foreground/80">
            Any jacket, cut from real leather to your measurements.{" "}
            <span className="font-medium whitespace-nowrap text-foreground tabular-nums">From {formatPKR(CUSTOM.leatherFrom)}</span>
          </p>
          <div className="flex items-center gap-6 pt-2">
            <Link href={CUSTOM.path} prefetch className={pill}>
              Design yours
            </Link>
            <a
              href={customLink()}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex h-12 items-center gap-2 text-[0.9375rem] font-medium hover:underline"
            >
              <WhatsAppAsk>Ask on WhatsApp</WhatsAppAsk>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
