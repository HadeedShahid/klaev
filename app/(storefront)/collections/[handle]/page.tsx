import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ProductCard } from "@/components/product/product-card";
import { BreadcrumbData, Breadcrumbs } from "@/components/site/breadcrumbs";
import { emptyCollectionRedirect, getCollection, getCollections } from "@/lib/catalog";
import { getRatings } from "@/lib/reviews";
import { collectionSeo, sharedImage, SITE_OPEN_GRAPH } from "@/lib/seo";

// Listed at build and rendered on first visit, like the product pages. A collection added in the
// admin since the last deploy renders on request; unknown handles are still a real 404.
export const dynamicParams = true;

export async function generateStaticParams() {
  const collections = await getCollections();
  return [{ handle: "all" }, ...collections.map((collection) => ({ handle: collection.handle }))];
}

export async function generateMetadata({ params }: PageProps<"/collections/[handle]">): Promise<Metadata> {
  const collection = await getCollection((await params).handle);
  if (!collection) return {};
  const listing = collectionSeo(collection);
  const canonical = `/collections/${collection.handle}`;
  // A shared collection shows its first jacket's photo.
  const photo = collection.items[0]?.images[0];
  return {
    title: listing.title,
    description: listing.description,
    alternates: { canonical },
    openGraph: { ...SITE_OPEN_GRAPH, type: "website", url: canonical, ...(photo ? { images: [sharedImage(photo)] } : {}) },
  };
}

// As on the product page, the handle is checked before anything streams so a missing collection
// answers with a real 404 status, and one with nothing on sale (the belts) with a real redirect.
export default async function CollectionPage({ params }: PageProps<"/collections/[handle]">) {
  const { handle } = await params;
  const collection = await getCollection(handle);
  if (!collection) {
    const elsewhere = await emptyCollectionRedirect(handle);
    if (elsewhere) redirect(elsewhere);
    notFound();
  }
  const ratings = await getRatings(collection.items);
  const { intro } = collectionSeo(collection);

  const trail = [
    { name: "Home", href: "/" },
    { name: collection.title, href: `/collections/${collection.handle}` },
  ];

  return (
    <>
      <BreadcrumbData trail={trail} />
      <Breadcrumbs trail={trail} placement="top" />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 pt-8 pb-16 md:px-8 md:pt-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-[2rem] leading-tight font-semibold tracking-tight">{collection.title}</h1>
          <p className="text-sm text-muted-foreground">
            {collection.items.length} {collection.items.length === 1 ? "piece" : "pieces"}
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-5">
          {/* The first row on a phone loads at once, the first photo ahead of everything (Google times it). */}
          {collection.items.map((product, index) => (
            <li key={product.handle}>
              <ProductCard
                product={product}
                sizes="(min-width: 768px) 25vw, 50vw"
                loading={index < 2 ? "eager" : undefined}
                fetchPriority={index === 0 ? "high" : undefined}
                rating={ratings[product.handle]}
              />
            </li>
          ))}
        </ul>
        {/* What the line is and costs, for search (data/search-listings.ts). After the jackets, so a phone opens on them. */}
        {/* A price never breaks between "PKR" and its amount. */}
        {intro ? <p className="max-w-2xl text-pretty text-muted-foreground">{intro.replaceAll("PKR ", "PKR ")}</p> : null}
      </div>
      <Breadcrumbs trail={trail} placement="bottom" />
    </>
  );
}
