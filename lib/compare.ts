import type { Product } from "./catalog";
import { formatPKR } from "./money";
import { isRestocking } from "./restock";

// Compare the jackets: one column per line. The words are the store's own, from the jackets' details;
// prices and sizes always come from the catalog. A collection without words here (the belts) has no column.
const LINES = [
  { collection: "cropped-leather-jackets", name: "Cropped", leather: "Sheepskin", feel: "Soft, with structure", collar: "Pointed", fit: "Short, to the waist" },
  { collection: "leather-jackets", name: "Lambskin", leather: "Lambskin", feel: "Soft from day one", collar: "Band", fit: "Slim through the body" },
  { collection: "suede-jackets", name: "Suede", leather: "Goatskin suede", feel: "Matte and velvety", collar: "Band, two snaps", fit: "Easier through the body" },
];

export const COMPARE_ROWS = [
  { key: "leather", label: "Leather" },
  { key: "feel", label: "Feel" },
  { key: "collar", label: "Collar" },
  { key: "fit", label: "Fit" },
  { key: "sizes", label: "In stock" },
  { key: "price", label: "Price" },
] as const;

export type CompareColumn = Record<(typeof COMPARE_ROWS)[number]["key"], string> & {
  name: string;
  href: string;
  image: Product["images"][number] | undefined;
  current: boolean;
};

const inStock = (product: Product) => product.variants.some((variant) => variant.available);

export function compareLines(products: Product[], handle: string): CompareColumn[] {
  const viewed = products.find((product) => product.handle === handle);
  if (!viewed || !LINES.some((line) => line.collection === viewed.collection)) return [];
  const columns = LINES.flatMap(({ collection, ...words }) => {
    const items = products.filter((product) => product.collection === collection);
    if (items.length === 0) return [];
    const current = collection === viewed.collection;
    // The jacket on the page stands for its own line; the others show one that can be bought.
    const shown = current ? viewed : (items.find(inStock) ?? items[0]);
    // Every size any colour has, in the order the jackets list them.
    const sizes = [...new Set(items.flatMap((item) => item.variants.map((variant) => variant.size)))].filter(
      (size): size is string => size !== null && items.some((item) => item.variants.some((variant) => variant.size === size && variant.available)),
    );
    const lowest = Math.min(...items.map((item) => item.price));
    return [
      {
        ...words,
        sizes: sizes.length ? sizes.join(", ") : items.some(isRestocking) ? "Restocking soon" : "Sold out",
        price: items.every((item) => item.price === lowest) ? formatPKR(lowest) : `From ${formatPKR(lowest)}`,
        href: items.length > 1 ? `/collections/${collection}` : `/products/${shown.handle}`,
        image: shown.images[0],
        current,
      },
    ];
  });
  return columns.length > 1 ? columns : [];
}
