// Billiard balls, by brand: /billes lists the ball brands, /billes/<brand> a brand's sets, /billes/<brand>/<set> one set.
// A ball brand is one with sets in src/content/balls.json, or with "Billes de billard" among its categories in
// brands.json (so it shows before its sets are added).
import { getCollection, type CollectionEntry } from 'astro:content';

export type BallSet = CollectionEntry<'balls'>;
export type BallBrand = { brand: CollectionEntry<'brands'>; sets: BallSet[] };

export async function getBallBrands(): Promise<BallBrand[]> {
  const brands = (await getCollection('brands')).sort((a, b) => a.data.order - b.data.order);
  const balls = (await getCollection('balls')).sort((a, b) => a.data.order - b.data.order);
  return brands
    .map((brand) => ({ brand, sets: balls.filter((s) => s.data.brand.id === brand.id) }))
    .filter((g) => g.sets.length > 0 || g.brand.data.categories.includes('Billes de billard'));
}

export const ballBrandHref = (brandId: string) => `/billes/${brandId}`;
export const ballSetHref = (set: BallSet) => `/billes/${set.data.brand.id}/${set.id}`;
