// Structured data (schema.org) for search engines and AI assistants: who the company is, where a page sits, and which
// table a page is about. Everything comes from company.json and the catalogue, and says only what the pages show.
import { getCollection } from 'astro:content';
import { COMPANY, SITE_NAME, published } from './site';
import { feet, fullName, productHref, type Brand, type Product } from './catalogue';
import { offersLd, tableOffer } from './offer';

const SITE = import.meta.env.SITE;
export const absolute = (path: string) => new URL(path, SITE).href;

/** A page description at the length search results show: cut after a whole word, never mid-sentence without a sign of it. */
export function clip(text: string, max = 165) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = cut.lastIndexOf('. ');
  return sentence > max * 0.6 ? cut.slice(0, sentence + 1) : cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.(]+$/, '') + '…';
}

/** Adds each sentence that still fits to a short description, so it fills the space Google gives it. */
export function fill(text: string, sentences: string[], max = 165) {
  return sentences.reduce((d, s) => (d.endsWith('.') && !d.includes(s) && d.length + 1 + s.length <= max ? `${d} ${s}` : d), clip(text, max));
}

export const BUSINESS_ID = absolute('/#entreprise');
export type JsonLd = Record<string, unknown>;
export interface Crumb { label: string; href: string }

/** Safe inside a <script>: a "<" in the content can never close it. */
export const jsonLdText = (graph: JsonLd[]) =>
  JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');

/** The company, on every page. The address drops the city from its last line: it has its own field. */
export async function businessLd(image?: string): Promise<JsonLd> {
  const c = COMPANY;
  const brands = published(await getCollection('brands')).sort((a, b) => a.data.order - b.data.order);
  const exclusive = brands.filter((b) => b.data.exclusive).map((b) => b.data.name);
  return {
    '@type': 'SportingGoodsStore', '@id': BUSINESS_ID, name: SITE_NAME, url: absolute('/'),
    description: `Vente, livraison et installation de tables de billard et de snooker professionnelles à ${c.city} et partout au Maroc.`
      + (exclusive.length ? ` Distributeur officiel et exclusif de ${exclusive.join(' et ')} au Maroc.` : ''),
    logo: absolute('/apple-touch-icon.png'), ...(image && { image }),
    ...(c.phone && { telephone: c.phone }),
    ...(c.email && { email: c.email }),
    address: {
      '@type': 'PostalAddress', addressLocality: c.city, addressCountry: 'MA',
      ...(c.address.length > 0 && { streetAddress: c.address.join(', ').replace(`, ${c.city}`, '') }),
    },
    ...(c.mapUrl && { hasMap: c.mapUrl }),
    ...(c.location && { geo: { '@type': 'GeoCoordinates', latitude: c.location.lat, longitude: c.location.lng } }),
    ...(c.confirmed?.hours && {
      openingHoursSpecification: [
        ...c.hours.filter((h) => h.opens && h.closes).map((h) => ({
          '@type': 'OpeningHoursSpecification', dayOfWeek: h.dayOfWeek, opens: h.opens, closes: h.closes,
        })),
        // Closed all day is written 00:00 to 00:00.
        ...(c.closedDates ?? []).filter((d) => d >= new Date().toISOString().slice(0, 10)).map((d) => ({
          '@type': 'OpeningHoursSpecification', validFrom: d, validThrough: d, opens: '00:00', closes: '00:00',
        })),
      ],
    }),
    areaServed: { '@type': 'Country', name: 'Maroc' },
    brand: brands.map((b) => ({ '@type': 'Brand', name: b.data.name })),
    ...(c.instagram && { sameAs: [c.instagram] }),
  };
}

export const websiteLd = (): JsonLd => ({
  '@type': 'WebSite', '@id': absolute('/#site'), url: absolute('/'), name: SITE_NAME, inLanguage: 'fr', publisher: { '@id': BUSINESS_ID },
});

/** The page's place in the site, home first. */
export const breadcrumbLd = (crumbs: Crumb[]): JsonLd => ({
  '@type': 'BreadcrumbList',
  itemListElement: [{ label: 'Accueil', href: '/' }, ...crumbs].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, item: absolute(c.href) })),
});

/** "table de billard 7FT", "table de snooker 12FT" */
export const tableKind = (p: Product) => `table de ${p.data.type === 'snooker' ? 'snooker' : 'billard'} ${feet(p.data.sizeFeet)}`;

/** A table; the page layout adds its photo. A Product with its price, or a ProductModel (a model and its specs) when it is "sur devis": Google expects a price on a Product. */
export const tableLd = (p: Product, brand: Brand): JsonLd => ({
  '@type': p.data.price ? 'Product' : 'ProductModel', name: fullName(p, brand), url: absolute(productHref(p)), category: tableKind(p),
  brand: { '@type': 'Brand', name: brand.data.name },
  ...(p.data.summary && { description: p.data.summary }),
  ...(p.data.price && { offers: offersLd(tableOffer(p.data), productHref(p)) }),
  additionalProperty: Object.entries({
    'Surface de jeu': p.data.compare.playingSurface, Encombrement: p.data.compare.outerSize, Ardoise: p.data.compare.slate,
    Bandes: p.data.compare.cushions, Drap: p.data.compare.cloth,
  }).filter(([, value]) => value).map(([name, value]) => ({ '@type': 'PropertyValue', name, value })),
});
