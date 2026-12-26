// Billiard cloths, by brand: /tapis lists the cloth brands, /tapis/<brand> a brand's ranges and colours.
// A cloth brand is one with ranges in src/content/cloths.json, or with "Draps de billard" among its categories in
// brands.json (so it shows before its ranges are added).
import { getCollection, type CollectionEntry } from 'astro:content';
import { published } from './site';

export type ClothBrand = { brand: CollectionEntry<'brands'>; description?: string; ranges: CollectionEntry<'cloths'>['data']['ranges'] };

export async function getClothBrands(): Promise<ClothBrand[]> {
  const brands = published(await getCollection('brands')).sort((a, b) => a.data.order - b.data.order);
  const cloths = (await getCollection('cloths')).sort((a, b) => a.data.order - b.data.order);
  return brands
    .map((brand) => {
      const own = cloths.filter((c) => c.data.brand.id === brand.id);
      return { brand, description: own.find((c) => c.data.description)?.data.description ?? brand.data.description, ranges: own.flatMap((c) => c.data.ranges) };
    })
    .filter((g) => g.ranges.length > 0 || g.brand.data.categories.includes('Draps de billard'));
}

export const clothBrandHref = (brandId: string) => `/tapis/${brandId}`;
