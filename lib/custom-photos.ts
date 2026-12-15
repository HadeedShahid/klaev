import photos from "@/data/custom-photos.json";

import type { CustomSlot } from "./custom";

type Stored = { src: string; width: number; height: number };

// A custom page picture by its slot, as scripts/custom-photos.ts stored it, with the words that
// describe it for search and screen readers.
export function customPhoto(slot: CustomSlot, alt: string) {
  const stored = (photos as Record<string, Stored | undefined>)[slot];
  return stored ? { ...stored, alt } : undefined;
}
