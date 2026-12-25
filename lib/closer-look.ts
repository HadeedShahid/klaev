import type { ProductImage } from "./catalog";

// A closer look: the details worth seeing on each jacket, cropped from its own product photos. A photo
// is named by its file, not its place, so reordering a jacket's photos in the admin changes nothing
// here, and removing one drops its card. `zoom` enlarges the photo around `at` (percent across, down).
type Detail = { photo: string; name: string; line: string; alt: string; zoom?: number; at?: [number, number] };

export type CloserLook = Omit<Detail, "photo"> & { image: ProductImage };

// The three cropped colours were photographed in the same positions, so they share one set of words and crops.
function cropped(colour: string, [collar, grain, pocket, cuff, back]: string[]): Detail[] {
  return [
    { photo: collar, name: "Pointed collar", line: "Over a clean front zip.", alt: `The pointed collar and front zip of the ${colour} jacket` },
    { photo: grain, name: "Full-grain sheepskin", line: "Soft and supple, with the natural grain intact.", alt: `The grain of the ${colour} sheepskin, up close`, zoom: 2, at: [88, 62] },
    { photo: pocket, name: "Welt pockets", line: "Two of them, set upright into the front.", alt: `A hand in the ${colour} jacket's welt pocket`, zoom: 1.9, at: [78, 88] },
    { photo: cuff, name: "Snap-tab cuffs", line: "Adjustable, with restrained metal hardware.", alt: `The snap-tab cuff of the ${colour} jacket`, zoom: 2.8, at: [40, 92] },
    { photo: back, name: "Cropped to the waist", line: "It finishes at the trouser waistband.", alt: `The back of the ${colour} jacket, finishing at the waistband`, zoom: 1.35, at: [50, 70] },
  ];
}

const DETAILS: Record<string, Detail[]> = {
  "black-cropped-leather-jacket": cropped("black", ["90d79eb9f37f", "a031d0b441d2", "562173e5d4cf", "20c7cdbfe545", "c31d5767e289"]),
  "burgundy-cropped-leather-jacket": cropped("burgundy", ["c4e69b5eb3f4", "9ea8c9cd48fd", "4ab599ca5719", "978bec08aa55", "77dd85ee4b91"]),
  "dark-brown-cropped-sheepskin-leather-jacket": cropped("dark brown", ["2ece82d1a213", "0ad45dce6753", "84fc537336b1", "a234399cc196", "e8a84e5c72ff"]),
  "black-lambskin-leather-jacket": [
    { photo: "2038fc62b743", name: "Band collar", line: "A tab across the front, closed with a snap.", alt: "The black lambskin jacket's band collar and snap tab" },
    { photo: "d4408237d3c0", name: "Quilted shoulders", line: "Stitched in rows across the top.", alt: "The quilted shoulder of the black lambskin jacket", zoom: 2.2, at: [88, 14] },
    { photo: "cce3ddd30237", name: "Zipped pockets", line: "Closed with solid metal YKK zips.", alt: "A hand in the black lambskin jacket's zipped pocket", zoom: 1.5, at: [40, 80] },
    { photo: "9e4044a46094", name: "Full-grain lambskin", line: "Soft on day one, better with the years.", alt: "The black lambskin jacket laid flat, up close at the chest pocket", zoom: 2.4, at: [62, 38] },
  ],
  "oxblood-lambskin-leather-jacket": [
    { photo: "180ab9842c5e", name: "Chest pocket", line: "Upright, closed with a zip.", alt: "The zipped chest pocket of the oxblood lambskin jacket" },
    { photo: "f868137b9aa6", name: "Hand-waxed lambskin", line: "Waxed panel by panel, so no two jackets match.", alt: "The highlights in the oxblood lambskin, with a hand in the pocket" },
    { photo: "10909a6c2518", name: "Structured fit", line: "Close at the shoulders, slim through the torso.", alt: "The oxblood lambskin jacket worn, from the front", zoom: 1.4, at: [50, 50] },
    { photo: "7ddeca1627ff", name: "Zipped cuffs", line: "YKK zips that age with the leather.", alt: "The zipped cuff of the oxblood lambskin jacket", zoom: 3, at: [22, 84] },
  ],
  "black-suede-jacket": [
    { photo: "37ea5f844c2d", name: "Band collar", line: "Closed with two snaps.", alt: "The black suede jacket's band collar and its two snaps" },
    { photo: "3c141f642283", name: "Goatskin suede", line: "Matte and velvety, with finer fibres than cowhide.", alt: "The texture of the black goatskin suede at the sleeve and pocket" },
    { photo: "5947ad103d8e", name: "Relaxed body", line: "Close at the shoulders, a little easier through the torso.", alt: "The black suede jacket worn open", zoom: 1.5, at: [55, 22] },
    { photo: "e97de6b64c61", name: "Minimal", line: "No logos, no loud hardware, no extra detail.", alt: "The plain back of the black suede jacket", zoom: 1.35, at: [50, 62] },
  ],
};

// Fewer than three cards is too thin for a section of its own, so then there's none.
export function closerLook(product: { handle: string; images: ProductImage[] }): CloserLook[] {
  const cards = (DETAILS[product.handle] ?? []).flatMap(({ photo, ...detail }) => {
    const image = product.images.find((candidate) => candidate.src.includes(photo));
    return image ? [{ ...detail, image }] : [];
  });
  return cards.length >= 3 ? cards : [];
}
