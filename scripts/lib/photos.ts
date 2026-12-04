import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import sharp from "sharp";

import { MEDIA_FULL_WIDTH, MEDIA_WIDTHS } from "../../lib/media";

const run = promisify(execFile);

// A photo as the store keeps it (storePhoto in lib/admin/media.ts): WebP at `key`.webp, full size capped
// at MEDIA_FULL_WIDTH, and `key`-<width>.webp for each of MEDIA_WIDTHS. The files are written under
// `dir` for put() to upload; returns them and the full-size copy's size.
export async function makeCopies(original: Buffer, key: string, dir: string) {
  const files: { key: string; file: string }[] = [];
  const write = async (name: string, width: number) => {
    const { data, info } = await sharp(original).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    const file = path.join(dir, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, data);
    files.push({ key: name, file });
    return info;
  };
  const full = await write(`${key}.webp`, MEDIA_FULL_WIDTH);
  for (const width of MEDIA_WIDTHS) await write(`${key}-${width}.webp`, width);
  return { full, files };
}

// One file into the klaev-media bucket, the real one or the local one, with a few tries.
export async function put({ key, file }: { key: string; file: string }, remote: boolean) {
  const args = ["exec", "wrangler", "r2", "object", "put", `klaev-media/${key}`, "--file", file, remote ? "--remote" : "--local"];
  args.push("--content-type", "image/webp", "--cache-control", "public, max-age=31536000, immutable");
  for (let attempt = 1; ; attempt++) {
    try {
      await run("pnpm", args);
      return;
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
}

// Every file: a few at a time on the real bucket (its API answers the odd one with a 500), one at a
// time locally, where Wrangler's local storage fails when several processes open it.
export async function putAll(files: { key: string; file: string }[], remote: boolean) {
  const queue = [...files];
  await Promise.all(
    Array.from({ length: remote ? 6 : 1 }, async () => {
      for (let upload = queue.shift(); upload; upload = queue.shift()) await put(upload, remote);
    }),
  );
}
