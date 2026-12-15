---
version: 1
slug: "app-storefront-custom-leather-jackets-page-tsx"
primary_target: "app/(storefront)/custom-leather-jackets/page.tsx"
related_targets: ["components/home/custom-tile.tsx","components/site/header.tsx"]
---

# Custom jackets (`/custom-leather-jackets`)

**Mode:** Persuade. **Who:** a man on a phone, usually from Instagram, the home page tile or the header, who wants a jacket the store doesn't stock (a style, a colour, a fit) and wonders whether Klaev can make it and what it costs. **Action:** open WhatsApp with a message already written. **Proof on hand:** the real product photos (model, flat-lays, leather close-ups), the owner's prices (leather from PKR 30,000, suede from PKR 40,000), advance-only payment, "we do everything custom". FastGen pictures (styles, details, cutting table, measured flat) stand in for real custom work until the owner has photos. **Constraints:** a pitch, not a shop: no configurator, no order system; values baked in code (`lib/custom.ts`), not the admin; 390px first; no client JavaScript; inherits DESIGN.md. Placeholders the owner will replace: making time, the five styles, hardware finishes, the exchange line.

## Direction contract

THESIS: A showroom, not a shop. Big calm photographs and one claim per screen prove Klaev can cut the jacket you picture, then hand you to WhatsApp. It refuses the configurator form and the product grid.

OWN-WORLD: DESIGN.md unchanged: white Paper, Panel Grey, Ink, one grey voice, the black pill, Geist, tabular PKR, no shadows. Every picture sits on the studio's pale grey seamless, so the leather carries the colour.

STORY: The visitor reads "Custom leather jackets." and "From PKR 30,000", sees a hide being cut with the main designs hanging behind it, meets the racing jacket up close, then those designs one by one, swipes or scans the nine styles Klaev can make, sees the three hides priced, the details they choose, how measurements work and the four steps from message to delivery, then taps Start on WhatsApp.

FIRST VIEWPORT: 390 by 844. Header with Shop and Custom. Centred "Custom leather jackets." (hero size), one lead line, "From PKR 30,000" in price type. The cutting-table photo runs edge to edge beneath, past the fold. (A "See what we make" link once sat here; the owner dropped it on 15 December 2026, since the Start bar is the way in and the designs come next.) The fixed bottom bar holds "Custom jacket / From PKR 30,000" and the black "Start on WhatsApp" pill; from 768px that bar becomes the pill in the top block.

FORM: The Showroom Scroll: the landing page's story chapters with a swipe rail of styles. Structure locked by the owner in discussion on 14 December 2026 (no concept seed). Signature moment: each style card opens WhatsApp naming that style.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Riding section (14 December 2026)

The owner asked for a special section for biking. "Made to ride." sits after the everyday styles: the racing jacket (pictures made from the owner's own riding jacket, its maker's logos left out) large, beside its sliders, stretch panels and zip-out lining as close-up rows, then Café racer and Touring two across. Special through scale and structure, not a dark ground: DESIGN.md rejects dark, moody leather styling. "Padded", never "CE"; no price of its own; each card asks on WhatsApp. Hides read "leather" until the owner names them.

## Design features (14 December 2026)

The owner asked for dedicated sections for designs a customer brought, "especially the suede ones", plus a rockstar jacket. "Your own design." sits after the riding section: each design is its own feature, the name, one line and Ask, a big picture and two close-ups, and its own photo viewer. Phones stack them; from 1024px the words, picture and close-ups take three columns and every other design mirrors, so four in a row don't read as a template. Kept compact on purpose: no captions under the close-ups (their alt text describes them). Pictures are new and Klaev's own: nothing of the customer's, no other brand's name or marks.

## Main designs first, the WhatsApp mark, tablets (15 December 2026)

The owner: the biker, the red suede, the motif trucker and the rockstar biker "are kind of the main designs", so "Your own design." now opens the page right after the cutting table, in that order, with the styles and the riding section below. Its heading and lead still read right there and are unchanged. Every link into WhatsApp leads with the WhatsApp glyph in its own colour (DESIGN.md, WhatsApp Mark); links to the custom page don't. The Lambskin and Goatskin suede tiles are new close-ups made from the store's own jackets in the sheepskin photo's framing, so the three read as a set. On tablets the home tile's words stand above its photo (768 to 1279px), and the designs' words column widens below 1280px so the long names keep to two lines.

## Racing first, designs, then a three by three of styles (15 December 2026)

The owner asked for "Made to ride." on its own at the top, then the designs (suede first, motif trucker, croc-embossed biker, rockstar last), and "Any style." last as a full grid: Café racer and Touring moved into it from the riding section, and a ninth style, Aviator (brown sheepskin, cream collar), was made to complete three by three. "Made to ride."'s lead ("Motorcycle jackets, padded at the shoulders, elbows and back, and cut to your measurements.") is unchanged: it names no style it no longer shows. Phones keep the swipe rail for the nine rather than a two-column grid, so each jacket stays big enough to judge and the section stays one screen tall. Each style card is one link to WhatsApp (named "Ask about a custom ... on WhatsApp", its hide as the description). Design features and the racing card keep a separate Ask, since their pictures open the photo viewer. Every quiet Ask now ends in a chevron after the WhatsApp glyph; the pills keep the glyph alone.

## The address (15 December 2026)

Shortened from /pages/custom-leather-jackets (a Shopify habit) to /custom-leather-jackets before the page first went live, at the owner's word ("Shorten it"). The old address was never live, so it has no redirect and answers 404 like any unknown store page.
