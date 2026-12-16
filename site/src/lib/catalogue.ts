// Catalogue queries shared by the pages. The catalogue is professional tables only, grouped by type, size and brand
// ("Pool 7FT Rasson"). A type appears (its filter, its category page) only once a product of it is published.
import { getCollection, type CollectionEntry } from 'astro:content';
import { published } from './site';

export type Product = CollectionEntry<'products'>;
export type Brand = CollectionEntry<'brands'>;
export type TableType = Product['data']['type'];
export type CoinMechanism = NonNullable<Product['data']['coinMechanism']>;

export const TYPE_LABELS: Record<TableType, string> = { pool: 'Pool', snooker: 'Snooker' };
export const BEST_SELLER_LABEL = 'Best-seller';
export const OUT_OF_STOCK_LABEL = 'Rupture de stock';
/** The cloth colours offered in the product page preview (the colour shown on the flat of the cloth). */
export const CLOTH_COLOURS = [
  { id: 'vert', label: 'Vert', hex: '#1b7a43' },
  { id: 'gris', label: 'Gris', hex: '#a0a1a2' },
  { id: 'teal', label: 'Teal', hex: '#01acc1' },
  { id: 'bleu-poudre', label: 'Bleu poudre', hex: '#84a5d2' },
] as const;

export const COIN_LABELS: Record<CoinMechanism, string> = { serie: 'De série', option: 'En option', non: 'Non disponible' };

const COIN_MODE_LABELS = { jeton: 'jeton', argent: 'argent' } as const;
const COIN_KIND_LABELS = { mecanique: 'mécanique', electronique: 'électronique' } as const;

/** The "Monnayeur" line: the payment modes when given ("Jeton ou argent"), else the mechanism's label, with its kind
 * when given ("En option, mécanique"). */
export function coinText(p: Product['data']): string | undefined {
  if (p.coinModes?.length) {
    const text = p.coinModes.map((m) => COIN_MODE_LABELS[m]).join(' ou ');
    return text[0].toUpperCase() + text.slice(1);
  }
  if (!p.coinMechanism) return undefined;
  const label = COIN_LABELS[p.coinMechanism];
  return p.coinKind && p.coinMechanism !== 'non' ? `${label}, ${COIN_KIND_LABELS[p.coinKind]}` : label;
}

/** The comparison rows, in order. Each reads one optional field; an empty one shows "À confirmer", or the row's own
 * `missing` text for a value that is known not to be published anywhere (the weight: "-"). */
export const COMPARE_ROWS: { key: keyof Product['data']['compare']; label: string; missing?: string }[] = [
  { key: 'playingSurface', label: 'Surface de jeu' },
  { key: 'outerSize', label: 'Encombrement' },
  { key: 'slate', label: 'Ardoise' },
  { key: 'cushions', label: 'Bandes' },
  { key: 'cloth', label: 'Drap' },
  { key: 'ballReturn', label: 'Retour des billes' },
  { key: 'weight', label: 'Poids', missing: '-' },
];

/** What the site shows for a value the company has not given yet. */
export const TO_CONFIRM = 'À confirmer';

export const DEFAULT_QUOTE_NOTE = 'Sur devis, selon la finition et la quantité';

export interface Group { id: string; type: TableType; sizeFeet: number; brand: Brand; label: string; products: Product[] }

/** "7FT" */
export const feet = (n: number) => `${n}FT`;

export async function getCatalogue() {
  const brands = (await getCollection('brands')).sort((a, b) => a.data.order - b.data.order);
  const brandOf = (p: Product) => brands.find((b) => b.id === p.data.brand.id)!;
  // Best-sellers first, then each table's own order number, then its name.
  const products = published(await getCollection('products'))
    .sort((a, b) => Number(b.data.bestSeller) - Number(a.data.bestSeller) || a.data.order - b.data.order || a.data.name.localeCompare(b.data.name, 'fr'));

  const groups: Group[] = [];
  for (const p of products) {
    const brand = brandOf(p);
    const id = `${p.data.type}-${p.data.sizeFeet}-${brand.id}`;
    let g = groups.find((x) => x.id === id);
    if (!g) {
      const label = `${TYPE_LABELS[p.data.type]} ${feet(p.data.sizeFeet)} ${brand.data.name}`;
      groups.push((g = { id, type: p.data.type, sizeFeet: p.data.sizeFeet, brand, label, products: [] }));
    }
    g.products.push(p);
  }

  const types = (Object.keys(TYPE_LABELS) as TableType[]).filter((t) => products.some((p) => p.data.type === t));
  const usedBrands = brands.filter((b) => products.some((p) => p.data.brand.id === b.id));
  // The brands per type: Billard lists the pool brands, Snooker the snooker brands.
  const brandsByType = Object.fromEntries((Object.keys(TYPE_LABELS) as TableType[]).map((t) =>
    [t, usedBrands.filter((b) => products.some((p) => p.data.brand.id === b.id && p.data.type === t))])) as Record<TableType, Brand[]>;
  return { products, brands: usedBrands, brandsByType, brandOf, groups, types };
}

/** The full name a visitor knows the table by: "Rasson Apollo". */
export const fullName = (p: Product, brand: Brand) => `${brand.data.name} ${p.data.name}`;

/** One brand's tables of one type: /billard/rasson (pool), /snooker/rasson (snooker). */
export const BRAND_PATH: Record<TableType, string> = { pool: '/billard', snooker: '/snooker' };
export const brandHref = (type: TableType, brandId: string) => `${BRAND_PATH[type]}/${brandId}`;

/** The model part of a product's address: its id without the brand ("rasson-apollo-ii" gives "apollo-ii"). */
export const modelSlug = (p: Product) => {
  const prefix = p.data.brand.id + '-';
  return p.id.startsWith(prefix) ? p.id.slice(prefix.length) : p.id;
};
/** A product page sits under its brand: /billard/rasson/apollo-ii, /snooker/xingpai/s101. */
export const productHref = (p: Product) => `${brandHref(p.data.type, p.data.brand.id)}/${modelSlug(p)}`;

/** The static paths of one type's product pages, for /billard/[brand]/[model] and /snooker/[brand]/[model]. */
export async function productPaths(type: TableType) {
  const { products, brandOf } = await getCatalogue();
  return products.filter((p) => p.data.type === type).map((product) => ({
    params: { brand: product.data.brand.id, model: modelSlug(product) },
    props: { product, brand: brandOf(product) },
  }));
}

/** Real installations only (never samples, even in demo mode), with a photo. */
export async function getRealReferences() {
  return (await getCollection('references'))
    .filter((r) => !r.data.sample && r.data.images.length > 0)
    .sort((a, b) => a.data.order - b.data.order);
}

/** Réalisations appear (home section, navigation) once two real installations exist. */
export const REFERENCES_THRESHOLD = 2;
export async function showReferences() {
  return (await getRealReferences()).length >= REFERENCES_THRESHOLD;
}
