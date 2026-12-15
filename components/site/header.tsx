import Link from "next/link";

import { CUSTOM } from "@/lib/custom";

import { CartLink } from "./cart-link";

// Shop: 44px tall with a Press Grey bubble on hover. 10px of side room on phones, 12px from tablets up,
// and 8px below 375px, where Shop and the Custom tag need every pixel to clear the centred wordmark.
const navLink =
  "flex h-11 items-center rounded-full px-2.5 text-sm transition-colors hover:bg-accent max-[374px]:px-2 md:px-3";

// Full-width glass (the `glass` utility in app/theme.css) with a faint hairline to seat it. Shop on the
// left in ink, so it holds its contrast over dark leather beneath, then Custom as a black leather tag,
// the one thing in the header that moves for its own sake; the wordmark centred; the cart on the
// right. 48px tall on phones, 52px from tablets up.
export function SiteHeader() {
  return (
    <header className="glass sticky top-0 z-40 border-b border-foreground/8 [view-transition-name:site-header]">
      <div className="mx-auto grid h-12 max-w-6xl grid-cols-[1fr_auto_1fr] items-center px-5 md:h-13 md:px-8">
        <nav aria-label="Main" className="-ml-2.5 flex items-center justify-self-start max-[374px]:-ml-2 md:-ml-3">
          <Link href="/collections/all" className={navLink}>
            Shop
          </Link>
          {/* The Leather tag (`.leather-tag` in app/store.css): the 44px link holds a 32px pill with 11px
              inside (10px below 390px, 8px below 375px, so Android's wider text still clears the K). Its left room sets the gap after "Shop": 18px from 390px wide
              (20px from tablets up), 14px from 375px and 10px below, the most those phones can spare
              while the pill keeps 8px clear of the wordmark's K. The focus ring sits on the pill. */}
          <Link
            href={CUSTOM.path}
            className="group flex h-11 items-center pr-0.5 pl-1 text-sm focus-visible:outline-none max-[374px]:pr-0 max-[374px]:pl-0.5 min-[390px]:pl-2"
          >
            <span className="leather-tag relative flex h-8 items-center rounded-full px-[11px] font-semibold whitespace-nowrap transition-[filter] group-hover:brightness-110 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ring group-active:translate-y-px max-[389px]:px-[10px] max-[374px]:px-[8px]">
              <svg aria-hidden="true" className="leather-tag-stitch">
                <rect width="100%" height="100%" ry="50%" />
              </svg>
              Custom
            </span>
          </Link>
        </nav>
        {/* The left padding balances the letter spacing after the V, so the word sits on the true centre. */}
        <Link href="/" className="pl-[0.28em] text-[1.0625rem] font-semibold tracking-[0.28em] uppercase">
          Klaev
        </Link>
        <div className="justify-self-end">
          <CartLink />
        </div>
      </div>
    </header>
  );
}
