// Billiard cloths, by brand: /tapis lists the cloth brands and every cloth, /tapis/<brand> a brand's cloths,
// /tapis/<brand>/<cloth> one cloth. A cloth is a "range" of its brand in src/content/cloths.json.
// A cloth brand is one with cloths there, or with "Draps de billard" among its categories in brands.json (so it shows
// before its cloths are added).
import { getCollection, type CollectionEntry } from 'astro:content';
import { published } from './site';

export type Cloth = CollectionEntry<'cloths'>['data']['ranges'][number] & { slug: string; fullName: string };
export type ClothBrand = { brand: CollectionEntry<'brands'>; description?: string; cloths: Cloth[] };

/** A cloth's address, from its name: "Elite Pro" is /tapis/hainsworth/elite-pro. */
const slugify = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function getClothBrands(): Promise<ClothBrand[]> {
  const brands = published(await getCollection('brands')).sort((a, b) => a.data.order - b.data.order);
  const entries = (await getCollection('cloths')).sort((a, b) => a.data.order - b.data.order);
  return brands
    .map((brand) => {
      const own = entries.filter((c) => c.data.brand.id === brand.id);
      const name = brand.data.name;
      return {
        brand,
        description: own.find((c) => c.data.description)?.data.description ?? brand.data.description,
        cloths: own.flatMap((c) => c.data.ranges).map((r) => ({ ...r, slug: slugify(r.name), fullName: r.name.includes(name) ? r.name : `${name} ${r.name}` })),
      };
    })
    .filter((g) => g.cloths.length > 0 || g.brand.data.categories.includes('Draps de billard'));
}

/** The cloths for snooker and those for the other tables, by the game they name; one for both ("Snooker et pool") is in both. */
export function clothsByTable(groups: ClothBrand[]): { snooker: ClothBrand[]; billard: ClothBrand[] } {
  const only = (keep: (game: string) => boolean) => groups
    .map((g) => ({ ...g, cloths: g.cloths.filter((c) => keep((c.game ?? '').toLowerCase())) })).filter((g) => g.cloths.length > 0);
  return { snooker: only((game) => game.includes('snooker')), billard: only((game) => !game.includes('snooker') || /pool|billard/.test(game)) };
}

export const clothBrandHref = (brandId: string) => `/tapis/${brandId}`;
export const clothHref = (brandId: string, cloth: Cloth) => `/tapis/${brandId}/${cloth.slug}`;
