import { ChevronDown } from "lucide-react";

import { Disclosure } from "@/components/ui/disclosure";

// Each question is its own soft Panel Grey card, like the rest of the store. The padding sits on the
// summary and the answer, not the <details>, so the slide-shut animation lands exactly on the row.
export function Faq({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <section aria-labelledby="faq-title" className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-16 md:px-8 md:py-24">
      <h2 id="faq-title" className="text-[1.75rem] leading-tight font-semibold tracking-tight md:text-4xl">
        Questions
      </h2>
      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <Disclosure
            key={item.question}
            className="rounded-2xl bg-muted transition-colors"
            summaryClassName="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 font-medium [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            summary={
              <>
                <span className="text-pretty">{item.question}</span>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-background">
                  <ChevronDown className="disclosure-chevron size-4" aria-hidden />
                </span>
              </>
            }
          >
            <p className="max-w-[60ch] px-5 pb-5 text-[0.9375rem] leading-relaxed text-muted-foreground">{item.answer}</p>
          </Disclosure>
        ))}
      </div>
    </section>
  );
}
