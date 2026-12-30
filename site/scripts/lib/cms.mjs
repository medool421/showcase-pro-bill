// What the site reads from Sanity, and how it becomes the JSON of src/content.config.ts. The fields are those of
// ../studio/schemas: change them together.
const IMAGE = '{ alt, crop, "id": asset->_id, "url": asset->url, "ext": asset->extension }';
const PLACED = IMAGE.replace('crop,', 'crop, hotspot { x, y },');
const SPEC = '{ label, value }';

export const QUERY = `{
  "products": *[_type == "product"] | order(order asc, slug.current asc) {
    "id": slug.current, name, "brand": brand->slug.current, type, sizeFeet, discontinued, summary, keySpecs[]${SPEC},
    compare { playingSurface, outerSize, slate, cushions, cloth, ballReturn, weight },
    coinMechanism, coinModes, coinKind, specSections[]{ title, rows[]${SPEC} }, images[defined(asset)]${IMAGE},
    "datasheet": datasheet.asset->{ "href": url, size }, price, priceFrom, priceNote, stock, quoteNote, bestSeller, outOfStock,
    clothTint { src, palette, default, photo }, order
  },
  "brands": *[_type == "brand"] | order(order asc, slug.current asc) {
    "id": slug.current, name, country, categories, description, exclusive, own, "logo": logo${IMAGE}, logoColour, order
  },
  "balls": *[_type == "ball"] | order(order asc, slug.current asc) {
    "id": slug.current, "brand": brand->slug.current, name, game, summary, price, priceFor, stock, specs[]${SPEC}, "image": image${IMAGE}, order
  },
  "cloths": *[_type == "cloth"] | order(order asc) {
    "id": brand->slug.current, "brand": brand->slug.current, description, ranges[]{ name, game, note, price, priceFor, stock, specs[]${SPEC}, "image": image${IMAGE}, colours[]{ name, hex } }, order
  },
  "references": *[_type == "installation"] | order(order asc, slug.current asc) {
    "id": slug.current, venue, clientType, city, year, installed, location { lat, lng }, instagram, maps,
    "logo": logo${IMAGE}, images[defined(asset)]${IMAGE}, order
  },
  "siteImages": *[_id == "siteImages"][0] {
    "hero": hero${PLACED}, "heroPhone": heroPhone${PLACED}, "about": about${PLACED}, "services": services${PLACED},
    "solutions": { "clubs": clubs${PLACED}, "salles-de-jeux": salles${PLACED}, "cafes": cafes${PLACED}, "hotels": hotels${PLACED} }
  }
}`;

/** Without the empty values: Sanity gives null for a field left blank, the site expects it to be absent. */
export function clean(v) {
  if (Array.isArray(v)) return v.map(clean).filter((x) => x !== undefined);
  if (v && typeof v === 'object') {
    const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]).filter(([, x]) => x !== undefined));
    return Object.keys(out).length ? out : undefined;
  }
  return v === null || v === '' ? undefined : v;
}
