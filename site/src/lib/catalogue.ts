// Catalogue queries shared by the pages.
import { getCollection, type CollectionEntry } from 'astro:content';
import { published } from './site';

export type Range = CollectionEntry<'ranges'>;
export type Product = CollectionEntry<'products'>;

export async function getCatalogue() {
  const ranges = (await getCollection('ranges')).sort((a, b) => a.data.order - b.data.order);
  const products = published(await getCollection('products')).sort((a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name, 'fr'));
  const byRange = (id: string) => products.filter((p) => p.data.range.id === id);
  const rangeOf = (p: Product) => ranges.find((r) => r.id === p.data.range.id)!;
  return { ranges, products, byRange, rangeOf };
}

/** /tables/… for billiard tables, /equipements/… for the rest. */
export function productHref(p: Product, range: Range) {
  return `/${range.data.kind === 'billard' ? 'tables' : 'equipements'}/${p.id}`;
}
