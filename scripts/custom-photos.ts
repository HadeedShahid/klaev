import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";

import { CUSTOM_SLOTS } from "../lib/custom";
import { MEDIA_URL } from "../lib/media";

import { makeCopies, putAll } from "./lib/photos";

// The custom jackets page's pictures, from a folder holding one file per slot (table-phone.jpg,
// style-biker.png and so on: the names in CUSTOM_SLOTS, any image type):
//
//   pnpm exec tsx scripts/custom-photos.ts <folder>            the local bucket
//   pnpm exec tsx scripts/custom-photos.ts <folder> --remote   the real one
//
// Each is stored like a product photo, at custom/<12 hex of its hash>, at full size and every width in
// lib/media.ts, and data/custom-photos.json is rewritten with each slot's address and size. Swapping a
// picture for a real one is a new file in the folder and a new run.
//
// The wide cutting table also becomes public/og/custom.jpg, the picture a shared link to the page
// shows: 1200 by 630 and JPEG, because WhatsApp, where the page is mostly shared, is reported to drop
// WebP previews and ones over 300 KB. The crop is centred: it trims some of the plain wall above the
// rack of jackets and the near edge of the table, and keeps the rack whole.
const OUT = path.join(".wrangler", "media");
const SHARED = path.join("public", "og", "custom.jpg");

async function main(folder: string, remote: boolean) {
  const files = readdirSync(folder);
  const uploads: { key: string; file: string }[] = [];
  const photos: Record<string, { src: string; width: number; height: number }> = {};
  for (const slot of CUSTOM_SLOTS) {
    const name = files.find((file) => path.parse(file).name === slot);
    if (!name) throw new Error(`No picture for ${slot} in ${folder}.`);
    const original = readFileSync(path.join(folder, name));
    const key = `custom/${createHash("sha256").update(original).digest("hex").slice(0, 12)}`;
    const { full, files: copies } = await makeCopies(original, key, OUT);
    uploads.push(...copies);
    photos[slot] = { src: `${MEDIA_URL}/${key}.webp`, width: full.width, height: full.height };
    if (slot === "table-desktop") {
      await sharp(original).rotate().resize(1200, 630, { fit: "cover", position: "centre" }).jpeg({ quality: 82, mozjpeg: true }).toFile(SHARED);
    }
  }
  await putAll(uploads, remote);
  writeFileSync(path.join("data", "custom-photos.json"), `${JSON.stringify(photos, null, 2)}\n`);
  console.log(`${CUSTOM_SLOTS.length} pictures, ${uploads.length} files, ${remote ? "real" : "local"} bucket.`);
}

const [folder, flag] = process.argv.slice(2);
if (!folder) {
  console.error("Usage: tsx scripts/custom-photos.ts <folder> [--remote]");
  process.exit(1);
}
main(folder, flag === "--remote").catch((error) => {
  console.error(error);
  process.exit(1);
});
