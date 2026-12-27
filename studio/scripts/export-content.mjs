// The site's content (site/src/content) as a file Sanity can import, pictures included. Run once, to move in:
//   npm run content:export
//   npx sanity dataset import content.ndjson production
// With --site-images, only "Images du site", in site-images.ndjson.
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

// The home photo is the original picture: its crop is the computer's framing, its hotspot the middle of the phone's.
const venue = Object.fromEntries(read('solutions.json').map((s) => [s.id, s.image && image(s.image)]));
const company = JSON.parse(readFileSync(resolve(site, 'src/data/company.json'), 'utf8'));
const siteImages = {
  _id: 'siteImages', _type: 'siteImages',
  hero: {
    ...image({ src: 'photos/accueil/hero.jpg', alt: company.heroPhoto.alt }),
    crop: { _type: 'sanity.imageCrop', left: 248 / 2675, right: 227 / 2675, top: 266 / 1504, bottom: 0 },
    hotspot: { _type: 'sanity.imageHotspot', x: 1300.5 / 2675, y: 885 / 1504, width: 0.4, height: 0.8 },
  },
  clubs: venue.clubs, salles: venue['salles-de-jeux'], cafes: venue.cafes, hotels: venue.hotels,
};

const only = process.argv.includes('--site-images');
const docs = only ? [siteImages] : [
  siteImages,
  ...real(read('brands.json')).map(({ id, logo, logoNote, ...b }) => ({ _id: `brand-${id}`, _type: 'brand', slug: slug(id), ...b, ...(logo && { logo: image({ src: logo.src }), logoColour: !!logo.colour }) })),
  ...real(folder('products')).map(({ id, brand, keySpecs, specSections, images, clothTint, ...p }) => ({
    _id: `product-${id}`, _type: 'product', slug: slug(id), brand: brandRef(brand), ...p,
    keySpecs: specs(keySpecs), specSections: key(specSections, 'specSection', (s) => ({ ...s, rows: specs(s.rows) })), images: key(images, 'image', image),
    ...(clothTint && { clothTint: { ...clothTint, photo: createHash('sha1').update(readFileSync(file(images[0].src))).digest('hex') } }),
  })),
  ...real(read('balls.json')).map(({ id, brand, specs: list, image: img, ...b }) => ({ _id: `ball-${id}`, _type: 'ball', slug: slug(id), brand: brandRef(brand), ...b, specs: specs(list), image: image(img) })),
  ...real(read('cloths.json')).map(({ id, brand, ranges, ...c }) => ({ _id: `cloth-${id}`, _type: 'cloth', brand: brandRef(brand), ...c, ranges: key(ranges, 'range', (r) => ({ ...r, specs: specs(r.specs), image: image(r.image), colours: key(r.colours, 'colour') })) })),
  ...real(folder('references')).map(({ id, location, logo, images, ...r }) => ({ _id: `installation-${id}`, _type: 'installation', slug: slug(id), ...r, ...(location && { location: { _type: 'geopoint', ...location } }), logo: image(logo), images: key(images, 'image', image) })),
];
const out = resolve(here, only ? '../site-images.ndjson' : '../content.ndjson');
writeFileSync(out, docs.map((d) => JSON.stringify(d)).join('\n') + '\n');
console.log(`${docs.length} fiches dans ${out}`);
