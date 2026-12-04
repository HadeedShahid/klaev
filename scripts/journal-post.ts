import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { parseBody } from "../lib/journal-body";
import { MEDIA_URL } from "../lib/media";

import { articleProblems, journalStatements, type JournalArticle } from "./lib/journal-import";
import { makeCopies, putAll } from "./lib/photos";
import { literal, toFile } from "./lib/sql";

// One journal article from a folder, with its pictures: how the weekly blog skill
// (.claude/skills/klaev-blog) puts a new or rewritten article on the store.
//
//   pnpm exec tsx scripts/journal-post.ts <folder>            the local bucket and database
//   pnpm exec tsx scripts/journal-post.ts <folder> --remote   the real ones
//
// The folder holds post.json (handle, title, excerpt, cover, coverAlt, seoTitle, seoDescription and,
// for an article already on the store, its publishedAt) and body.md in the journal's format
// (lib/journal-body.ts), where a picture line points at a file in the folder:
// ![what it shows](photos/1-everyday.png). Each picture and the cover is stored like a cover from the
// admin, at journal/<handle>/<12 hex of its hash>, and the line is rewritten to its address. The
// article is published, keyed by its handle: running it again updates the same row.
type Folder = { handle: string; title: string; excerpt: string; cover: string; coverAlt: string; seoTitle: string; seoDescription: string; publishedAt?: string };

const OUT = path.join(".wrangler", "media");
const LOCAL_PICTURE = /^!\[([^\]]+)\]\(([^)\s]+)\)$/;

async function store(file: string, handle: string, uploads: { key: string; file: string }[]) {
  const original = readFileSync(file);
  const key = `journal/${handle}/${createHash("sha256").update(original).digest("hex").slice(0, 12)}`;
  const { full, files } = await makeCopies(original, key, OUT);
  uploads.push(...files);
  return { src: `${MEDIA_URL}/${key}.webp`, width: full.width, height: full.height };
}

async function main(folder: string, remote: boolean) {
  const post: Folder = JSON.parse(readFileSync(path.join(folder, "post.json"), "utf8"));
  const uploads: { key: string; file: string }[] = [];

  const lines: string[] = [];
  for (const line of readFileSync(path.join(folder, "body.md"), "utf8").trim().split("\n")) {
    const picture = line.trim().match(LOCAL_PICTURE);
    if (!picture || picture[2].startsWith(`${MEDIA_URL}/`)) lines.push(line);
    else lines.push(`![${picture[1]}](${(await store(path.join(folder, picture[2]), post.handle, uploads)).src})`);
  }
  const body = lines.join("\n");
  const pictures = parseBody(body).filter((block) => block.kind === "picture").length;
  if (pictures !== lines.filter((line) => line.trim().startsWith("![")).length) throw new Error("A picture line didn't become a picture.");

  const cover = await store(path.join(folder, post.cover), post.handle, uploads);
  const now = new Date().toISOString();
  const article: JournalArticle = {
    handle: post.handle,
    title: post.title,
    excerpt: post.excerpt,
    body,
    coverSrc: cover.src,
    coverWidth: cover.width,
    coverHeight: cover.height,
    coverAlt: post.coverAlt,
    publishedAt: post.publishedAt ?? now,
    updatedAt: now,
    seoTitle: post.seoTitle,
    seoDescription: post.seoDescription,
  };
  const problems = articleProblems(article);
  if (problems.length) throw new Error(`${post.handle}: ${problems.join("; ")}.`);

  await putAll(uploads, remote);
  console.log(`Stored ${pictures} pictures and the cover (${uploads.length} files) in the ${remote ? "real" : "local"} klaev-media bucket.`);

  const statements = journalStatements([article]);
  if (remote) {
    // What revalidatePath("/", "layout") does from the admin: cached pages render again on their next
    // visit. Workers Cache still keeps its copies for up to a day: a deploy, or one Save in the admin, clears it.
    const html = await (await fetch("https://klaev.com/blogs/blog")).text();
    const build = html.match(/\\?"b\\?":\\?"([\w-]+)/)?.[1];
    if (!build) throw new Error("No build id on klaev.com/blogs/blog.");
    const at = Date.now();
    statements.push(`INSERT INTO revalidations (tag, revalidatedAt, stale, expire) VALUES (${literal(`${build}/_N_T_/layout`)}, ${at}, ${at}, NULL)`);
  }
  const sql = path.join(OUT, `${post.handle}.sql`);
  writeFileSync(sql, toFile(statements));
  execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", "klaev", remote ? "--remote" : "--local", "--file", sql, ...(remote ? ["-y"] : [])], { stdio: "inherit" });
  console.log(`Published /blogs/blog/${post.handle} on the ${remote ? "real" : "local"} database.`);
}

const [folder, flag] = process.argv.slice(2);
if (!folder) {
  console.error("Usage: tsx scripts/journal-post.ts <folder> [--remote]");
  process.exit(1);
}
main(folder, flag === "--remote").catch((error) => {
  console.error(error);
  process.exit(1);
});
