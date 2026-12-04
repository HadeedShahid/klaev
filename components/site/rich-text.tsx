import Image from "next/image";
import Link from "next/link";

import { inlineParts, parseBody } from "@/lib/journal-body";
import { cn } from "@/lib/utils";

function Inline({ text }: { text: string }) {
  return inlineParts(text).map((part, index) =>
    part.href ? (
      part.href.startsWith("/") ? (
        <Link key={index} href={part.href} className="underline underline-offset-[0.2em] hover:no-underline">
          {part.text}
        </Link>
      ) : (
        <a key={index} href={part.href} className="underline underline-offset-[0.2em] hover:no-underline" {...(part.href.startsWith("https://") ? { target: "_blank", rel: "noreferrer" } : {})}>
          {part.text}
        </a>
      )
    ) : (
      <span key={index}>{part.text}</span>
    ),
  );
}

// A journal article's or a page's body as written in the admin: paragraphs, headings, lists, links
// and pictures, all as text, never as HTML. Pictures are made for the phone, at 3:4.
export function RichText({ body, className }: { body: string; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-5 text-[1.0625rem] leading-relaxed", className)}>
      {parseBody(body).map((block, index) =>
        block.kind === "heading" ? (
          <h2 key={index} className="pt-3 text-2xl font-semibold tracking-tight text-balance">
            {block.text}
          </h2>
        ) : block.kind === "picture" ? (
          <div key={index} className="relative aspect-3/4 overflow-hidden rounded-2xl bg-muted">
            <Image src={block.src} alt={block.alt} fill sizes="(min-width: 768px) 672px, 100vw" className="object-cover" />
          </div>
        ) : block.kind === "list" ? (
          <ul key={index} className="flex list-disc flex-col gap-2 pl-5 marker:text-muted-foreground">
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>
                <Inline text={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={index} className="text-pretty">
            <Inline text={block.text} />
          </p>
        ),
      )}
    </div>
  );
}
