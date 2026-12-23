// The site's content (site/src/content) as a file Sanity can import, pictures included. Run once, to move in:
//   npm run content:export
//   npx sanity dataset import content.ndjson production
// Importing again over edited content would undo the edits: --missing (add only what is not there) is the safe way.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const site = resolve(here, '../../site');
const read = (f) => JSON.parse(readFileSync(resolve(site, 'src/content', f), 'utf8'));
const folder = (d) => readdirSync(resolve(site, 'src/content', d)).filter((f) => f.endsWith('.json')).map((f) => ({ id: basename(f, '.json'), ...read(`${d}/${f}`) }));

const file = (src) => resolve(site, 'src/assets', src);
const image = (img) => img && { _type: 'image', ...(img.alt && { alt: img.alt }), _sanityAsset: `image@${pathToFileURL(file(img.src)).href}` };
const key = (list, type, make = (x) => x) => list?.map((x, i) => ({ _key: `k${i}`, ...(type && { _type: type }), ...make(x) }));
const specs = (list) => key(list, 'spec');
const slug = (current) => ({ _type: 'slug', current });
const brandRef = (id) => ({ _type: 'reference', _ref: `brand-${id}` });
const real = (list) => list.filter((x) => !x.sample).map(({ sample, ...x }) => x);

const docs = [
  ...real(read('brands.json')).map(({ id, logo, logoNote, ...b }) => ({ _id: `brand-${id}`, _type: 'brand', slug: slug(id), ...b, ...(logo && { logo: image({ src: logo.src }), logoColour: !!logo.colour }) })),
  ...real(folder('products')).map(({ id, brand, keySpecs, specSections, images, clothTint, ...p }) => ({
    _id: `product-${id}`, _type: 'product', slug: slug(id), brand: brandRef(brand), ...p,
    keySpecs: specs(keySpecs), specSections: key(specSections, 'specSection', (s) => ({ ...s, rows: specs(s.rows) })), images: key(images, 'image', image),
    ...(clothTint && { clothTint: { ...clothTint, photo: createHash('sha1').update(readFileSync(file(images[0].src))).digest('hex') } }),
  })),
  ...real(read('balls.json')).map(({ id, brand, specs: list, image: img, ...b }) => ({ _id: `ball-${id}`, _type: 'ball', slug: slug(id), brand: brandRef(brand), ...b, specs: specs(list), image: image(img) })),
  ...real(read('cloths.json')).map(({ id, brand, ranges, ...c }) => ({ _id: `cloth-${id}`, _type: 'cloth', brand: brandRef(brand), ...c, ranges: key(ranges, 'range', (r) => ({ ...r, colours: key(r.colours, 'colour') })) })),
  ...real(folder('references')).map(({ id, location, logo, images, ...r }) => ({ _id: `installation-${id}`, _type: 'installation', slug: slug(id), ...r, ...(location && { location: { _type: 'geopoint', ...location } }), logo: image(logo), images: key(images, 'image', image) })),
];
const out = resolve(here, '../content.ndjson');
writeFileSync(out, docs.map((d) => JSON.stringify(d)).join('\n') + '\n');
console.log(`${docs.length} fiches dans ${out}`);
