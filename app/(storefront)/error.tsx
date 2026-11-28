"use client";

import { useEffect } from "react";

import { pill } from "@/lib/styles";

// Shown in place of a store page when something on it fails, most often a button pressed on a page
// opened before a deploy (the build key in AGENTS.md makes that rare). A full reload is the one
// fix that always works: it brings the page's code up to date, and the cart lives in a cookie.
export default function StoreError({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-5 py-24 md:px-8">
      <h1 className="text-[2rem] leading-tight font-semibold tracking-tight">This page needs a refresh</h1>
      <p className="text-muted-foreground">It may be out of date, or part of it didn&apos;t load. Your cart is saved.</p>
      <button type="button" onClick={() => window.location.reload()} className={pill}>
        Reload the page
      </button>
    </div>
  );
}
