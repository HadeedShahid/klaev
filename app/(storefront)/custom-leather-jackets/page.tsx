import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { TABLE_ALT, TablePhoto, WhatsAppAsk } from "@/components/home/custom-tile";
import { Faq } from "@/components/home/faq";
import { StorySection } from "@/components/home/story";
import { WhatsAppGlyph } from "@/components/product/ask-on-whatsapp";
import { GalleryViewer } from "@/components/product/gallery-viewer";
import { BreadcrumbData } from "@/components/site/breadcrumbs";
import { JsonLd } from "@/components/site/json-ld";
import { CUSTOM_LISTING } from "@/data/search-listings";
import { getProduct, type ProductImage } from "@/lib/catalog";
import { CUSTOM, CUSTOM_DESIGNS, CUSTOM_STYLES, customLink, RACING, RACING_DETAILS } from "@/lib/custom";
import { customPhoto } from "@/lib/custom-photos";
import { formatPKR } from "@/lib/money";
import { customServiceData, faqData, SITE_OPEN_GRAPH } from "@/lib/seo";
import { instagramChatLink, STORE } from "@/lib/store";
import { pill } from "@/lib/styles";
import { cn } from "@/lib/utils";

const leatherFrom = formatPKR(CUSTOM.leatherFrom);
const suedeFrom = formatPKR(CUSTOM.suedeFrom);

// A shared link (WhatsApp, mostly) shows the cutting table, the page's opening photo, as a 1200 by 630
// JPEG that scripts/custom-photos.ts makes from it.
const SHARED = { url: "/og/custom.jpg", width: 1200, height: 630, alt: TABLE_ALT };

// The search listing and its reasoning: data/search-listings.ts.
export const metadata: Metadata = {
  title: CUSTOM_LISTING.title,
  description: CUSTOM_LISTING.description,
  alternates: { canonical: CUSTOM.path },
  openGraph: { ...SITE_OPEN_GRAPH, type: "website", url: CUSTOM.path, images: [SHARED] },
};

const STEPS = [
  "Send us a picture or an idea on WhatsApp.",
  "We agree the design, the leather and the price.",
  "You pay in advance, by bank transfer.",
  `We make it in ${CUSTOM.makingTime} and deliver it anywhere in Pakistan.`,
];

const QUESTIONS = [
  {
    question: "What does a custom leather jacket cost?",
    answer: `Sheepskin and lambskin jackets start from ${leatherFrom}, suede from ${suedeFrom}. The final price depends on the design, and we agree it with you before we cut.`,
  },
  {
    question: "How long does it take?",
    answer: `About ${CUSTOM.makingTime} to make, then ${STORE.deliveryDays} days to reach you anywhere in Pakistan.`,
  },
  {
    question: "How do I pay?",
    answer: "In advance, by bank transfer, once we have agreed the design and the price. Custom jackets aren't sent cash on delivery.",
  },
  {
    question: "Can I exchange it?",
    answer: "It is cut to your measurements, so it can't be exchanged for another size. That's why we go through every measurement with you before we cut.",
  },
];

// The custom jackets page: a showroom, not a shop. Big photographs and one claim per screen show
// what Klaev can make, and every way out is WhatsApp with the message written. No order system;
// the prices and making time live in lib/custom.ts.
export default async function CustomJacketsPage() {
  const [cropped, sheepskin] = await Promise.all([
    getProduct("black-cropped-leather-jacket"),
    getProduct("dark-brown-cropped-sheepskin-leather-jacket"),
  ]);
  // The store's own photos where it has them: the cropped jacket worn, and the sheepskin up close.
  const real = (photo: ProductImage | undefined, alt: string) => (photo ? { ...photo, alt } : undefined);
  const styles = CUSTOM_STYLES.map((style) => ({
    ...style,
    photo: style.slot ? customPhoto(style.slot, style.alt) : real(cropped?.images[1], style.alt),
  }));
  const racing = { ...RACING, photo: customPhoto(RACING.slot, RACING.alt) };
  const racingDetails = RACING_DETAILS.map((detail) => ({ ...detail, photo: customPhoto(detail.slot, detail.alt) }));
  // The viewer steps through the racing jacket, then its close-ups; each picture opens it at its own.
  const ridingPhotos = [racing, ...racingDetails].flatMap(({ name, photo }) => (photo ? [{ name, photo }] : []));
  const zoom: Record<string, number> = Object.fromEntries(ridingPhotos.map((entry, index) => [entry.name, index]));
  const designs = CUSTOM_DESIGNS.map((design) => ({
    ...design,
    // The big picture first, then its close-ups: the order its viewer steps through them.
    photos: [design, ...design.details].flatMap(({ name, slot, alt }) => {
      const photo = customPhoto(slot, alt);
      return photo ? [{ name, photo }] : [];
    }),
  }));
  const leathers = [
    { name: "Sheepskin", line: "Firm, full grain", price: leatherFrom, photo: real(sheepskin?.images[9], "Dark brown sheepskin at the collar, up close") },
    // Made from the store's own lambskin and suede jackets, in the sheepskin photo's framing and light.
    { name: "Lambskin", line: "Soft from day one", price: leatherFrom, photo: customPhoto("leather-lambskin", "Oxblood lambskin at the chest, up close") },
    { name: "Goatskin suede", line: "Matte and velvety", price: suedeFrom, photo: customPhoto("leather-suede", "Black goatskin suede at the collar, up close") },
  ];
  const details = [
    {
      name: "Hardware",
      line: "Silver, black or brass.",
      photo: customPhoto("detail-hardware", "Zips and snaps in silver, black and brass, each set on black leather"),
    },
    {
      name: "Lining",
      line: "Any colour inside.",
      photo: customPhoto("detail-lining", "A black leather jacket laid open on a burgundy satin lining with an inside pocket"),
    },
    {
      name: "Collar",
      line: "Pointed, rounded or a band.",
      photo: customPhoto("detail-collar", "The pointed collar and zip of a dark brown leather jacket, with its topstitching"),
    },
  ];
  const measured = customPhoto("measure-flat", "A black leather jacket laid flat, with a tape measure across the chest and along a sleeve");

  return (
    <div className="pb-8">
      <JsonLd data={faqData(QUESTIONS)} />
      <BreadcrumbData trail={[{ name: "Home", href: "/" }, { name: "Custom leather jackets", href: CUSTOM.path }]} />
      <JsonLd data={customServiceData(new URL(SHARED.url, STORE.siteUrl).toString())} />

      <section aria-labelledby="custom-title" className="flex flex-col items-center gap-6 md:gap-10">
        <div className="flex max-w-3xl flex-col items-center gap-3 px-5 pt-8 text-center md:px-8 md:pt-14">
          {/* Shoppers see "Custom leather jackets."; search and screen readers read "Custom leather jackets
              in Pakistan.", the words people search for. */}
          <h1 id="custom-title" className="text-[2.5rem] leading-[1.05] font-semibold tracking-tight text-balance md:text-6xl">
            Custom leather jackets<span className="sr-only"> in Pakistan</span>.
          </h1>
          <p className="text-lg text-balance text-muted-foreground md:text-xl">
            Any jacket you can picture, cut from real leather to your measurements.
          </p>
          <p data-testid="custom-price" className="font-medium tabular-nums md:text-lg">
            From {leatherFrom}
          </p>
          <StartBar />
        </div>
        <div className="w-full md:max-w-6xl md:px-8">
          <TablePhoto
            first
            sizes="(min-width: 1152px) 1088px, 100vw"
            className="aspect-4/5 w-full object-[50%_78%] md:aspect-2/1 md:rounded-2xl md:object-[50%_64%]"
          />
        </div>
      </section>

      <section id="riding" aria-labelledby="riding-title" className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-16 md:gap-10 md:px-8 md:pt-28">
        <Heading id="riding-title" title="Made to ride.">
          Motorcycle jackets, padded at the shoulders, elbows and back, and cut to your measurements.
        </Heading>
        {/* The racing jacket, then its close-ups (Café racer and Touring are in the styles grid). Phones
            swipe the close-ups like the styles; from 768px they run down beside the racing jacket,
            which holds still while they pass. Every picture opens the viewer, to swipe and zoom. */}
        <div id="riding-photos" className="grid gap-8 md:grid-cols-2 md:gap-x-10">
            <div className="relative flex flex-col gap-3 md:sticky md:top-20 md:self-start">
              <StyleCard style={racing} zoom={zoom[racing.name]} sizes="(min-width: 1152px) 524px, (min-width: 768px) 50vw, 100vw" />
            </div>
            <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:flex-col md:gap-10 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
              {racingDetails.map((detail) => (
                <li key={detail.name} className="relative flex w-[78%] shrink-0 snap-start flex-col gap-3 md:w-auto">
                  <Zoomable index={zoom[detail.name]} name={detail.name}>
                    {detail.photo ? (
                      <Image
                        {...detail.photo}
                        alt={detail.photo.alt}
                        sizes="(min-width: 1152px) 524px, (min-width: 768px) 50vw, 78vw"
                        className="aspect-square w-full rounded-2xl bg-muted object-cover"
                      />
                    ) : (
                      <div className="aspect-square w-full rounded-2xl bg-muted" />
                    )}
                  </Zoomable>
                  <p className="flex flex-col px-0.5">
                    <span className="font-medium">{detail.name}</span>
                    <span className="text-sm text-pretty text-muted-foreground">{detail.line}</span>
                  </p>
                </li>
              ))}
              {/* Room after the last card: Safari leaves out a scroller's end padding. */}
              <li aria-hidden className="w-2 shrink-0 md:hidden" />
            </ul>
        </div>
        <GalleryViewer targetId="riding-photos" title="the racing jacket" images={ridingPhotos.map((entry) => entry.photo)} />
      </section>

      <section aria-labelledby="designs-title" className="mx-auto flex max-w-6xl flex-col gap-8 px-5 pt-16 md:gap-14 md:px-8 md:pt-28">
        <Heading id="designs-title" title="Your own design.">
          Bring us a design of your own, or start from one of these.
        </Heading>
        <div className="flex flex-col gap-14 md:gap-24">
          {designs.map((design, index) => (
            <Design key={design.name} design={design} flip={index % 2 === 1} />
          ))}
        </div>
      </section>

      <section aria-labelledby="styles-title" className="flex flex-col gap-6 pt-16 md:pt-28">
        <Heading id="styles-title" title="Any style.">
          A few to start from. Or send us a picture of yours.
        </Heading>
        {/* A swipe rail on phones, the next card peeking in: nine at a size a jacket can be judged at,
            in one screen's height. From 768px a grid of three by three. Each card is one link; the rail's
            8px above and below (taken back by its margin) keeps a card's focus ring from being cut off. */}
        <ul className="flex snap-x snap-mandatory scroll-px-5 gap-3 -my-2 overflow-x-auto px-5 py-2 [scrollbar-width:none] md:mx-auto md:my-0 md:grid md:w-full md:max-w-6xl md:grid-cols-3 md:gap-x-5 md:gap-y-8 md:overflow-visible md:px-8 md:py-0 [&::-webkit-scrollbar]:hidden">
          {styles.map((style) => (
            <li key={style.name} className="flex w-[78%] shrink-0 snap-start md:w-auto">
              <StyleLink style={style} sizes="(min-width: 1152px) 350px, (min-width: 768px) 33vw, 78vw" />
            </li>
          ))}
          {/* Room after the last card: Safari leaves out a scroller's end padding. */}
          <li aria-hidden className="w-2 shrink-0 md:hidden" />
        </ul>
      </section>

      <section aria-labelledby="leather-title" className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-16 md:px-8 md:pt-28">
        <Heading id="leather-title" title="Your leather.">
          Cut from solid hides, never bonded. In the colour you choose.
        </Heading>
        <ul className="grid grid-cols-3 gap-2 md:gap-5">
          {leathers.map((leather) => (
            <li key={leather.name} className="flex flex-col gap-2">
              {leather.photo ? (
                <Image
                  {...leather.photo}
                  alt={leather.photo.alt}
                  // A third of the row, after the gutters and the two gaps between the three.
                  sizes="(min-width: 1152px) 350px, (min-width: 768px) calc((100vw - 104px) / 3), calc((100vw - 56px) / 3)"
                  className="aspect-4/5 w-full rounded-xl bg-muted object-cover md:rounded-2xl"
                />
              ) : (
                <div className="aspect-4/5 w-full rounded-xl bg-muted md:rounded-2xl" />
              )}
              {/* The prices line up along the row, even when "Goatskin suede" takes two lines. */}
              <div className="flex flex-1 flex-col px-0.5">
                <h3 className="text-sm font-medium md:text-base">{leather.name}</h3>
                <p className="hidden text-sm text-muted-foreground md:block">{leather.line}</p>
                <p className="mt-auto text-xs text-muted-foreground tabular-nums md:text-sm">From {leather.price}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="details-title" className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-16 md:px-8 md:pt-28">
        <Heading id="details-title" title="Every detail, your call.">
          Collar, closure, hardware, lining, pockets and length. Tell us, or show us.
        </Heading>
        {/* Phones: the first detail across the width, the other two beneath it side by side. */}
        <ul className="grid grid-cols-2 gap-x-2 gap-y-5 md:grid-cols-3 md:gap-5">
          {details.map((detail, index) => (
            <li key={detail.name} className={cn("flex flex-col gap-2", index === 0 && "col-span-2 md:col-span-1")}>
              {detail.photo ? (
                <Image
                  {...detail.photo}
                  alt={detail.photo.alt}
                  sizes={index === 0 ? "(min-width: 1152px) 350px, (min-width: 768px) 33vw, 100vw" : "(min-width: 1152px) 350px, 50vw"}
                  className="aspect-square w-full rounded-xl bg-muted object-cover md:rounded-2xl"
                />
              ) : (
                <div className="aspect-square w-full rounded-xl bg-muted md:rounded-2xl" />
              )}
              <p className="flex flex-col px-0.5 text-sm md:text-base">
                <span className="font-medium">{detail.name}</span>
                <span className="text-muted-foreground">{detail.line}</span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <StorySection id="measure" title="Cut to you." image={measured} imageFit="portrait">
        <p className="md:hidden">Send your measurements, or measure a jacket that fits you well.</p>
        <p className="hidden md:block">
          Send your measurements, or lay a jacket that fits you well flat and measure that. We go through every number with
          you before we cut.
        </p>
        {/* The guide is one picture (klaev-photos/custom/measure-guide), so a phone can open it and save it to send back. */}
        <a
          href="/custom/how-to-measure.webp"
          target="_blank"
          className="group inline-flex h-11 items-center gap-0.5 text-[0.9375rem] font-medium text-foreground hover:underline"
        >
          How to measure
          <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </a>
      </StorySection>

      <section aria-labelledby="how-title" className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-5 pt-16 md:px-8 md:pt-28">
        <h2 id="how-title" className="text-[2rem] leading-[1.1] font-semibold tracking-tight text-balance md:text-5xl">
          How it works.
        </h2>
        <ol className="flex w-full max-w-md flex-col divide-y divide-hairline rounded-2xl bg-muted px-5">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-4 py-4 text-[0.9375rem]">
              <span className="w-5 shrink-0 font-medium text-muted-foreground tabular-nums">{`0${index + 1}`}</span>
              <span className="text-pretty">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="start-title" className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-5 pt-16 text-center md:pt-28">
        <h2 id="start-title" className="text-[2rem] leading-[1.1] font-semibold tracking-tight text-balance md:text-5xl">
          Tell us what you have in mind.
        </h2>
        <p className="text-lg text-balance text-muted-foreground">A photo, a sketch, or a jacket you already love.</p>
        {/* Phones have the fixed bar beneath; this is the wide screens' way in. */}
        <StartLink className="hidden md:inline-flex" />
        <p className="text-sm text-muted-foreground">
          Or message us on{" "}
          <a href={instagramChatLink} className="text-foreground underline underline-offset-[0.2em] hover:no-underline">
            Instagram
          </a>
          , or{" "}
          <Link href="/pages/contact" className="text-foreground underline underline-offset-[0.2em] hover:no-underline">
            write to us
          </Link>
          .
        </p>
      </section>

      <Faq items={QUESTIONS} />
    </div>
  );
}

// The racing jacket: its picture, which opens the photo viewer, then its name and hide, and "Ask",
// which opens WhatsApp naming it. Its parent is relative, so the link's hidden words stay inside it
// rather than widening the page.
function StyleCard({
  style,
  sizes,
  zoom,
}: {
  style: { name: string; hide: string; ask: string; photo?: ProductImage };
  sizes: string;
  // Where its picture sits in a photo viewer, when it opens one.
  zoom?: number;
}) {
  return (
    <>
      <Zoomable index={zoom} name={style.name}>
        {style.photo ? (
          <Image
            {...style.photo}
            alt={style.photo.alt}
            sizes={sizes}
            className="aspect-4/5 w-full rounded-2xl bg-muted object-cover object-top"
          />
        ) : (
          <div className="aspect-4/5 w-full rounded-2xl bg-muted" />
        )}
      </Zoomable>
      {/* Ask beside the name; the hide runs under both, so a narrow card keeps it to one line. */}
      <div className="grid grid-cols-[1fr_auto] gap-x-3 px-0.5">
        <h3 className="font-medium">{style.name}</h3>
        <p className="col-span-2 text-sm text-muted-foreground">{style.hide}</p>
        <a
          href={customLink(style.ask)}
          target="_blank"
          rel="noreferrer"
          className="group col-start-2 row-start-1 -my-2.5 inline-flex h-11 items-center gap-2 text-sm font-medium hover:underline"
        >
          <WhatsAppAsk>
            Ask<span className="sr-only"> about a custom {style.ask} on WhatsApp</span>
          </WhatsAppAsk>
        </a>
      </div>
    </>
  );
}

// A style in the grid: the whole card is one link to WhatsApp, with that style's message written.
// Screen readers hear it as "Ask about a custom biker jacket on WhatsApp", then its hide, rather than
// the whole card. Hover dims the picture, as on the store's product cards, underlines Ask and nudges
// its chevron; a press dims the picture further; the focus ring goes round the whole card.
function StyleLink({ style, sizes }: { style: { name: string; hide: string; ask: string; photo?: ProductImage }; sizes: string }) {
  const hide = `style-${style.ask.replaceAll(" ", "-")}-hide`;
  return (
    <a
      href={customLink(style.ask)}
      target="_blank"
      rel="noreferrer"
      aria-label={`Ask about a custom ${style.ask} on WhatsApp`}
      aria-describedby={hide}
      className="group flex w-full flex-col gap-3 rounded-t-2xl rounded-b-lg focus-visible:outline-offset-4"
    >
      {style.photo ? (
        <Image
          {...style.photo}
          alt={style.photo.alt}
          sizes={sizes}
          className="aspect-4/5 w-full rounded-2xl bg-muted object-cover object-top transition-opacity group-hover:opacity-90 group-active:opacity-80"
        />
      ) : (
        <div className="aspect-4/5 w-full rounded-2xl bg-muted" />
      )}
      {/* Ask beside the name; the hide runs under both, 4px above the card's edge. The card's corners
          are the photo's at the top and tighter under the words, so the focus ring clears them. */}
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-0.5 pb-1">
        <h3 className="font-medium">{style.name}</h3>
        <span className="col-start-2 row-start-1 inline-flex items-center gap-2 text-sm font-medium group-hover:underline">
          <WhatsAppAsk>Ask</WhatsAppAsk>
        </span>
        <p id={hide} className="col-span-2 text-sm text-muted-foreground">
          {style.hide}
        </p>
      </div>
    </a>
  );
}

// One design as its own feature, with its own photo viewer. Phones: its name, line and Ask, then the
// big picture across the width and the two close-ups beneath it. From 768px the close-ups stand beside
// the big picture, which takes their height; from 1024px the words take a column of their own, and
// every other design mirrors, so the run of them doesn't read as a template. Below 1280px that column
// is as wide as the big picture's, so a name like "Suede frog-closure jacket" keeps to two lines.
function Design({
  design,
  flip,
}: {
  design: { name: string; line: string; ask: string; photos: { name: string; photo: ProductImage }[] };
  flip: boolean;
}) {
  const id = `design-${design.ask.replaceAll(" ", "-")}`;
  const [hero, ...details] = design.photos;
  return (
    <article
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "grid gap-4 md:grid-cols-[3fr_2fr] md:gap-5 lg:gap-8 xl:grid-cols-[2fr_3fr_2fr]",
        flip ? "lg:grid-cols-[2fr_3fr_3fr]" : "lg:grid-cols-[3fr_3fr_2fr]",
      )}
    >
      <div className={cn("relative flex flex-col gap-2 md:col-span-2 lg:col-span-1 lg:self-center", flip && "lg:order-last")}>
        <h3 id={`${id}-title`} className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
          <KeepWhole text={design.name} />
        </h3>
        <p className="text-pretty text-muted-foreground md:text-lg">{design.line}</p>
        <a
          href={customLink(design.ask)}
          target="_blank"
          rel="noreferrer"
          className="group inline-flex h-11 items-center gap-2 self-start text-[0.9375rem] font-medium hover:underline"
        >
          <WhatsAppAsk>
            Ask<span className="sr-only"> about a custom {design.ask} on WhatsApp</span>
          </WhatsAppAsk>
        </a>
      </div>
      {hero && (
        <Zoomable index={0} name={design.name} className={cn("aspect-4/5", details.length > 0 && "md:aspect-auto")}>
          <Image
            src={hero.photo.src}
            alt={hero.photo.alt}
            fill
            sizes="(min-width: 1280px) 440px, (min-width: 1024px) 38vw, (min-width: 768px) 60vw, 100vw"
            className="rounded-2xl bg-muted object-cover object-top"
          />
        </Zoomable>
      )}
      {details.length > 0 && (
        <ul className={cn("grid grid-cols-2 gap-3 md:grid-cols-1 md:gap-5 lg:gap-8", flip && "lg:order-first")}>
          {details.map((detail, index) => (
            <li key={detail.name}>
              <Zoomable index={index + 1} name={detail.name}>
                <Image
                  {...detail.photo}
                  alt={detail.photo.alt}
                  sizes="(min-width: 1280px) 292px, (min-width: 1024px) 26vw, (min-width: 768px) 40vw, 50vw"
                  className="aspect-square w-full rounded-2xl bg-muted object-cover"
                />
              </Zoomable>
            </li>
          ))}
        </ul>
      )}
      <GalleryViewer targetId={id} title={`the ${design.name.toLowerCase()}`} images={design.photos.map((entry) => entry.photo)} />
    </article>
  );
}

// Keeps each hyphenated word whole ("frog-closure"), so a narrow column breaks between words instead.
function KeepWhole({ text }: { text: string }) {
  return text.split(" ").map((word, index) => (
    <Fragment key={index}>
      {index > 0 && " "}
      {word.includes("-") ? <span className="whitespace-nowrap">{word}</span> : word}
    </Fragment>
  ));
}

// A picture that opens the photo viewer at `index`: the button lies over it rather than around it, so
// the picture stays an image to screen readers. Without an index it is just the picture.
function Zoomable({ index, name, className, children }: { index?: number; name: string; className?: string; children: ReactNode }) {
  if (index === undefined) return children;
  return (
    <div className={cn("relative", className)}>
      {children}
      <button
        type="button"
        data-open-photo={index}
        aria-label={`View the ${name.toLowerCase()} photo larger`}
        className="absolute inset-0 cursor-zoom-in rounded-2xl"
      />
    </div>
  );
}

function Heading({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 px-5 text-center">
      <h2 id={id} className="text-[2rem] leading-[1.1] font-semibold tracking-tight text-balance md:text-5xl">
        {title}
      </h2>
      <p className="text-lg text-balance text-muted-foreground">{children}</p>
    </div>
  );
}

// Every way into WhatsApp leads with its glyph, in the link's own colour, 18px and 8px (gap-2) from
// the words. The quiet ones ("Ask") also end in a chevron (WhatsAppAsk); the black pills don't, as no
// pill in the store has one.
const glyph = "size-[1.125rem] shrink-0";

function StartLink({ className }: { className?: string }) {
  return (
    <a href={customLink()} target="_blank" rel="noreferrer" className={cn(pill, "gap-2", className)}>
      <WhatsAppGlyph className={glyph} />
      Start on WhatsApp
    </a>
  );
}

// Phones: fixed to the bottom like the product page's Add to cart bar, so WhatsApp is one tap from
// anywhere on the page. From 768px it sits in the opening as the black pill.
function StartBar() {
  return (
    <div
      data-fixed-bar
      data-testid="start-bar"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-background px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mt-1 md:border-0 md:bg-transparent md:p-0"
    >
      {/* Tighter below 375px, so "From PKR 30,000" keeps to one line beside the pill. */}
      <div className="mx-auto flex max-w-6xl items-center gap-4 max-[374px]:gap-3">
        <p className="flex min-w-0 flex-1 flex-col text-left text-sm md:hidden">
          <span className="font-medium">Custom jacket</span>
          <span className="whitespace-nowrap text-muted-foreground tabular-nums">From {leatherFrom}</span>
        </p>
        <StartLink className="max-[374px]:px-5" />
      </div>
    </div>
  );
}
