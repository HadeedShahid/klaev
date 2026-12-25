"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

// Back and forward for a swipe rail, on screens wide enough for a mouse; phones swipe. Each press
// moves one card, and an arrow with nowhere to go is off.
export function RailArrows({ targetId, label }: { targetId: string; label: string }) {
  const [ends, setEnds] = useState({ start: true, end: false });

  useEffect(() => {
    const rail = document.getElementById(targetId);
    if (!rail) return;
    const read = () => setEnds({ start: rail.scrollLeft < 4, end: rail.scrollLeft > rail.scrollWidth - rail.clientWidth - 4 });
    read();
    rail.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      rail.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [targetId]);

  const move = (direction: 1 | -1) => {
    const rail = document.getElementById(targetId);
    const card = rail?.firstElementChild as HTMLElement | null;
    if (!rail || !card) return;
    const step = card.offsetWidth + (parseFloat(getComputedStyle(rail).columnGap) || 0);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollBy({ left: direction * step, behavior: still ? "auto" : "smooth" });
  };

  if (ends.start && ends.end) return null;
  const arrow =
    "grid size-12 place-items-center rounded-full bg-muted transition-[background-color,transform,opacity] hover:bg-accent active:scale-[0.96] aria-disabled:opacity-40 aria-disabled:hover:bg-muted aria-disabled:active:scale-100";
  // aria-disabled rather than disabled, so reaching the end by keyboard doesn't drop the focus.
  return (
    <div className="hidden gap-2 md:flex">
      <button type="button" aria-label={`Previous ${label}`} aria-disabled={ends.start} onClick={() => move(-1)} className={arrow}>
        <ChevronLeft className="size-5" strokeWidth={1.8} aria-hidden />
      </button>
      <button type="button" aria-label={`Next ${label}`} aria-disabled={ends.end} onClick={() => move(1)} className={arrow}>
        <ChevronRight className="size-5" strokeWidth={1.8} aria-hidden />
      </button>
    </div>
  );
}
