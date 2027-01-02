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
/** The cloth colours most played on American pool tables (9-ball, 10-ball), for the US pool tables' preview. */
export const CLOTH_COLOURS_US = [
  { id: 'bleu-electrique', label: 'Bleu électrique', hex: '#2f8fd0' },
  { id: 'bleu-tournoi', label: 'Bleu tournoi', hex: '#0d5ca6' },
  { id: 'vert-americain', label: 'Vert américain', hex: '#1a4636' },
  { id: 'gris', label: 'Gris', hex: '#8a8d91' },
  { id: 'rouge', label: 'Rouge', hex: '#a3192b' },
  { id: 'bordeaux', label: 'Bordeaux', hex: '#5e1a26' },
  { id: 'noir', label: 'Noir', hex: '#2a2a2c' },
] as const;
/** Which set of colours a table's preview offers: clothTint.palette in its product file. */
export const CLOTH_PALETTES = { standard: CLOTH_COLOURS, us: CLOTH_COLOURS_US } as const;

export const COIN_LABELS: Record<CoinMechanism, string> = { serie: 'De série', option: 'En option', non: 'Non disponible' };

const COIN_MODE_LABELS = { jeton: 'jeton', argent: 'argent' } as const;
const COIN_KIND_LABELS = { mecanique: 'mécanique', electronique: 'électronique' } as const;

/** The "Monnayeur" line: the payment modes when given ("Jeton ou argent"), else the mechanism's label, with its kind
 * when given ("En option, mécanique"). */
export function coinText(p: Product['data']): string | undefined {
  if (p.coinModes?.length) {
    const text = p.coinModes.map((m) => COIN_MODE_LABELS[m]).join(' ou ');
    // Fitted on every table of the model: say so, the modes alone could read as an option.
    if (p.coinMechanism === 'serie') return `Inclus, ${text}`;
    return text[0].toUpperCase() + text.slice(1);
  }
  if (!p.coinMechanism) return undefined;
  const label = COIN_LABELS[p.coinMechanism];
  return p.coinKind && p.coinMechanism !== 'non' ? `${label}, ${COIN_KIND_LABELS[p.coinKind]}` : label;
}

/** The comparison rows, in order. Each reads one optional field; an empty one is left out ("À confirmer" in demo mode), or shows the row's own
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

/** What demo mode shows for a value the company has not given yet. */
export const TO_CONFIRM = 'À confirmer';

export const DEFAULT_QUOTE_NOTE = 'Sur devis, selon les accessoires fournis';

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
  // Pro Billard's own brand is listed with the pool brands even before its first table is published.
  const usedBrands = brands.filter((b) => b.data.own || products.some((p) => p.data.brand.id === b.id));
  // The brands per type: Billard lists the pool brands, Snooker the snooker brands.
  const brandsByType = Object.fromEntries((Object.keys(TYPE_LABELS) as TableType[]).map((t) =>
    [t, usedBrands.filter((b) => (t === 'pool' && b.data.own) || products.some((p) => p.data.brand.id === b.id && p.data.type === t))])) as Record<TableType, Brand[]>;
  return { products, brands: usedBrands, brandsByType, brandOf, groups, types };
}

/** The current tables that show a price, the lowest first. */
export async function getPricedTables() {
  const { products, brandOf } = await getCatalogue();
  return products.filter((p) => p.data.price && !p.data.discontinued).sort((a, b) => a.data.price! - b.data.price!)
    .map((p) => ({ product: p, name: fullName(p, brandOf(p)), href: productHref(p), kind: p.data.type === 'snooker' ? 'snooker' : 'billard', size: feet(p.data.sizeFeet) }));
}

/** The model alone, "Apollo", also when Sanity's model name starts with the brand ("Elite Pool Pro" gives "Pro"). */
export const modelName = (p: Product, brand: Brand) => (p.data.name.toLowerCase().startsWith(`${brand.data.name} `.toLowerCase()) ? p.data.name.slice(brand.data.name.length + 1) : p.data.name);
/** The full name a visitor knows the table by: "Rasson Apollo". */
export const fullName = (p: Product, brand: Brand) => `${brand.data.name} ${modelName(p, brand)}`;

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

/** Real installations only (never samples, even in demo mode), with a photo or a place on the map. */
export async function getRealReferences() {
  return (await getCollection('references'))
    .filter((r) => !r.data.sample && (r.data.images.length > 0 || r.data.location))
    .sort((a, b) => a.data.order - b.data.order);
}

/** Réalisations appear (home section, navigation) once two real installations exist. */
export const REFERENCES_THRESHOLD = 2;
export async function showReferences() {
  return (await getRealReferences()).length >= REFERENCES_THRESHOLD;
}
