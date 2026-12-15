import { whatsappLink } from "./store";

// Custom jackets: made to order, designed and priced with the customer on WhatsApp. There is no order
// system for them; every way in ends in a message already written. The prices are the owner's
// (14 December 2026), kept here rather than in the admin at their word: they rarely change.
// makingTime is a placeholder the owner will replace, as are the styles and details the page shows.
export const CUSTOM = {
  path: "/custom-leather-jackets",
  leatherFrom: 30_000,
  suedeFrom: 40_000,
  makingTime: "3 to 4 weeks",
} as const;

export function customMessage(style = "leather jacket") {
  return `Hi Klaev, I'd like a custom ${style} made to my measurements.`;
}

export function customLink(style?: string) {
  return whatsappLink(customMessage(style));
}

// The page's own pictures, stored by scripts/custom-photos.ts and listed in data/custom-photos.json.
// For now they are AI-made stand-ins (how each was made: klaev-photos/custom/PROVENANCE.md, outside
// the repo). The racing jacket's four are made from photos of the owner's own riding jacket, with its
// maker's logos left out. The designs' pictures are new, drawn from a customer's
// boards with nothing of theirs and no other brand's marks. Swap in photos of real custom work slot by
// slot as they come. The sheepskin close-up and the cropped jacket are the store's real product photos;
// the lambskin and suede close-ups are made from the store's photos of those two jackets, framed like
// the sheepskin one so the three read as a set.
export const CUSTOM_SLOTS = [
  "table-phone",
  "table-desktop",
  "style-biker",
  "style-bomber",
  "style-trucker",
  "style-car-coat",
  "style-suede-overshirt",
  "style-racing",
  "racing-side",
  "racing-sliders",
  "racing-lining",
  "style-cafe-racer",
  "style-touring",
  "style-aviator",
  "design-suede",
  "design-suede-closures",
  "design-suede-sleeve",
  "design-croc",
  "design-croc-collar",
  "design-croc-hem",
  "design-trucker",
  "design-trucker-motif",
  "design-trucker-yoke",
  "design-rockstar",
  "design-rockstar-piece",
  "design-rockstar-studs",
  "detail-hardware",
  "detail-lining",
  "detail-collar",
  "measure-flat",
  "leather-lambskin",
  "leather-suede",
] as const;
export type CustomSlot = (typeof CUSTOM_SLOTS)[number];

// Styles to start from, a grid of three by three from 768px and a swipe rail on phones. The cropped
// jacket is the real one the store sells (its worn photo); the rest are pictures of what can be made.
// `ask` names it in the WhatsApp message. The order keeps the grid varied: no two alike side by side,
// and the two riding styles together at the end (15 December 2026). Riding styles are padded at the
// shoulders, elbows and back, but the pads aren't certified, so the page says "padded" and never "CE",
// and their hides say "leather" until the owner names them.
export const CUSTOM_STYLES: { name: string; hide: string; ask: string; alt: string; slot?: CustomSlot; riding?: true }[] = [
  { name: "Cropped", hide: "Black sheepskin", ask: "cropped jacket", alt: "Black cropped sheepskin jacket, worn" },
  {
    name: "Bomber",
    hide: "Dark brown lambskin",
    ask: "bomber jacket",
    slot: "style-bomber",
    alt: "Dark brown lambskin bomber jacket with a ribbed collar, cuffs and waistband, worn",
  },
  {
    name: "Overshirt",
    hide: "Tan goatskin suede",
    ask: "suede overshirt",
    slot: "style-suede-overshirt",
    alt: "Tan goatskin suede overshirt, worn open",
  },
  {
    name: "Aviator",
    hide: "Brown sheepskin",
    ask: "aviator jacket",
    slot: "style-aviator",
    alt: "Brown sheepskin aviator jacket with a wide cream collar, a buckled strap at the collar and zipped hand pockets, worn open",
  },
  {
    name: "Biker",
    hide: "Black sheepskin",
    ask: "biker jacket",
    slot: "style-biker",
    alt: "Black sheepskin biker jacket with an asymmetric zip and a belted waist, worn",
  },
  {
    name: "Trucker",
    hide: "Burgundy sheepskin",
    ask: "trucker jacket",
    slot: "style-trucker",
    alt: "Burgundy sheepskin trucker jacket with a button front and chest pockets, worn",
  },
  {
    name: "Car coat",
    hide: "Black lambskin",
    ask: "car coat",
    slot: "style-car-coat",
    alt: "Black lambskin car coat to mid-thigh, worn",
  },
  {
    name: "Café racer",
    hide: "Dark brown leather, padded",
    ask: "café racer jacket",
    slot: "style-cafe-racer",
    riding: true,
    alt: "Dark brown leather café racer jacket with a band collar and padded shoulders, worn",
  },
  {
    name: "Touring",
    hide: "Black leather, padded",
    ask: "touring jacket",
    slot: "style-touring",
    riding: true,
    alt: "Black leather touring jacket with a snap storm flap over the zip, chest vents and waist straps, worn",
  },
];

// The racing jacket opens the page's designs as "Made to ride.", on its own with its close-ups: the
// owner's call (14 December 2026, "because that's special"; first after the opening since 15 December).
// No price of its own: the leather prices hold, and it asks on WhatsApp.
export const RACING: { name: string; hide: string; ask: string; alt: string; slot: CustomSlot } = {
  name: "Racing",
  hide: "Black leather, padded",
  ask: "racing jacket",
  slot: "style-racing",
  alt: "Black leather racing jacket from behind, with a race hump behind the neck, a padded back panel, shoulder and elbow sliders and white stripes, worn",
};

// Every riding jacket on the page: the racing jacket, then the riding styles in the grid.
export const RIDING_NAMES = [RACING.name, ...CUSTOM_STYLES.filter((style) => style.riding).map((style) => style.name)];

// What makes the racing jacket riding gear, each with its close-up.
export const RACING_DETAILS: { name: string; line: string; alt: string; slot: CustomSlot }[] = [
  {
    name: "Sliders",
    line: "Hard caps over the shoulder and elbow pads.",
    slot: "racing-sliders",
    alt: "The arm of a black leather racing jacket: a glossy black shoulder slider, ribbed leather above the elbow and a glossy elbow slider",
  },
  {
    name: "Stretch panels",
    line: "At the sides and inner arms, so it moves with you on the bike.",
    slot: "racing-side",
    alt: "The side of a black leather racing jacket with the arm raised: black stretch fabric under the arm and down the side, between ribbed leather panels, above the waist strap",
  },

  {
    name: "Zip-out lining",
    line: "Quilted for cold rides. Zip it out for summer.",
    slot: "racing-lining",
    alt: "Inside a black leather racing jacket: a black quilted lining, half unzipped, over a mesh layer",
  },
];

// Bolder designs to start from, each shown as its own feature: a big picture, two close-ups and Ask.
// A customer brought the first three as an idea; the owner wants them made for anyone (14 December
// 2026), and asked for the rockstar jacket too. They are the page's main designs, so they come first,
// in the owner's order (15 December 2026: the suede first, the rockstar last). Klaev's own: never another brand's name or marks.
// The croc is embossed leather, and nothing says what the cream collar and lining are made of.
export const CUSTOM_DESIGNS: {
  name: string;
  line: string;
  ask: string;
  alt: string;
  slot: CustomSlot;
  details: { name: string; alt: string; slot: CustomSlot }[];
}[] = [
  {
    name: "Suede frog-closure jacket",
    line: "Oxblood suede with black rope frog closures, and sleeves that zip out longer.",
    ask: "suede frog-closure jacket",
    slot: "design-suede",
    alt: "Oxblood suede jacket with a high collar and three black rope frog closures, worn",
    details: [
      {
        name: "Frog closures",
        slot: "design-suede-closures",
        alt: "Black rope frog closures down the front of an oxblood suede jacket, with leather-trimmed pockets",
      },
      {
        name: "Zip-out sleeve",
        slot: "design-suede-sleeve",
        alt: "The cuff of an oxblood suede sleeve with a zip all the way round and three black rope knots",
      },
    ],
  },
  {
    name: "Motif trucker",
    line: "Black leather with a raised flower and vine motif down the sleeve.",
    ask: "motif trucker",
    slot: "design-trucker",
    alt: "Black leather trucker jacket from the side, with a raised black flower and vine motif down the sleeve, worn",
    details: [
      {
        name: "Sleeve motif",
        slot: "design-trucker-motif",
        alt: "A black leather sleeve with a raised flower and vine motif stitched from the shoulder to the cuff",
      },
      {
        name: "Yoke and pockets",
        slot: "design-trucker-yoke",
        alt: "The pointed yoke, flap pockets and domed silver buttons of a black leather trucker jacket",
      },
    ],
  },
  {
    name: "Croc-embossed biker",
    line: "Deep petrol croc-embossed leather, with a cream collar and lining and silver hardware.",
    ask: "croc-embossed biker",
    slot: "design-croc",
    alt: "Deep petrol croc-embossed leather biker jacket with a cream collar and lining, open over a black top, worn",
    details: [
      {
        name: "Collar and lining",
        slot: "design-croc-collar",
        alt: "The cream collar and lining of a petrol croc-embossed biker jacket, with silver snaps and zip",
      },
      {
        name: "Pocket and hem",
        slot: "design-croc-hem",
        alt: "A zip pocket and a belt tab with a silver snap at the hem of a petrol croc-embossed biker jacket",
      },
    ],
  },
  {
    name: "Rockstar biker",
    line: "Black leather with a snake and rose across the back, patches around it and studs on the shoulders.",
    ask: "rockstar biker",
    slot: "design-rockstar",
    alt: "Black leather biker jacket from behind, with an embroidered snake and rose across the back, patches and studded shoulders, worn",
    details: [
      {
        name: "Back piece",
        slot: "design-rockstar-piece",
        alt: "An embroidered snake coiled round a red rose on the back of a black leather jacket, with lightning, flame, moon, dice and swallow patches",
      },
      {
        name: "Studs and patches",
        slot: "design-rockstar-studs",
        alt: "Silver pyramid studs along the shoulder of a black leather jacket, with lightning bolt patches and the snake's head",
      },
    ],
  },
];
