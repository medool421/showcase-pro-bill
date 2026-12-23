// Brings the published content of Sanity into the site before each build: tables, brands, balls, cloths and
// installations, with their pictures. It writes the same JSON as src/content/ into src/content-cms/ (see
// src/content.config.ts), and the pictures into src/assets/, so the pages and Astro's image work stay the same.
//
// No project ID in sanity.json: Sanity is not in use, and the site is built from src/content/. With one, anything that
// goes wrong stops the build: the site online then stays as it was, rather than losing its catalogue.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { colourLogo, inkLogo } from './lib/brand-logo.mjs';
import { QUERY, clean } from './lib/cms.mjs';

const OUT = 'src/content-cms';
const PHOTOS = 'src/assets/photos/cms';
const LOGOS = 'src/assets/brands/cms';
const MAX_WIDTH = 2560; // the widest photo the site serves (PHOTO_WIDTHS in src/lib/photos.ts)

const settings = JSON.parse(await readFile('sanity.json', 'utf8'));
const projectId = process.env.SANITY_PROJECT_ID || settings.projectId;
const dataset = process.env.SANITY_DATASET || settings.dataset;
const host = process.env.SANITY_API_URL || `https://${projectId}.api.sanity.io`; // SANITY_API_URL: the round-trip test
await Promise.all([OUT, PHOTOS, LOGOS].map((d) => rm(d, { recursive: true, force: true })));
if (!projectId) {
  console.log('[contenu] Sanity non configuré : contenu lu dans src/content.');
  process.exit(0);
}

/** A few tries: one network hiccup should not cost a build. */
async function get(url) {
  for (let n = 1; ; n++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) return res;
      throw new Error(`${res.status} ${await res.text().then((t) => t.slice(0, 300))}`);
    } catch (err) {
      if (n === 4) throw new Error(`Sanity ne répond pas (${url.split('?')[0]}) : ${err.message}`);
      await new Promise((r) => setTimeout(r, n * 1000));
    }
  }
}

const params = new URLSearchParams({ query: QUERY, perspective: 'published' });
const { result } = await (await get(`${host}/v2025-02-19/data/query/${dataset}?${params}`)).json();
for (const kind of ['products', 'brands', 'references']) {
  if (!result[kind]?.length) throw new Error(`Sanity ne contient aucun élément « ${kind} » publié : construction arrêtée pour ne pas vider le site.`);
}
for (const [kind, items] of Object.entries(result)) {
  const ids = items.map((x) => x.id);
  const bad = ids.find((id, i) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id ?? '') || ids.indexOf(id) !== i);
  if (bad !== undefined) throw new Error(`Adresse manquante, invalide ou en double dans « ${kind} » : ${bad}`);
}
await Promise.all([`${OUT}/products`, `${OUT}/references`, PHOTOS, LOGOS].map((d) => mkdir(d, { recursive: true })));

/** The picture's bytes as uploaded; a format the build cannot read (a phone's HEIC…) comes as JPEG. */
const READABLE = ['jpg', 'jpeg', 'png', 'webp'];
const download = async (img) => Buffer.from(await (await get(READABLE.includes(img.ext) || img.ext === 'svg' ? img.url : `${img.url}?fm=jpg&q=92`)).arrayBuffer());

/** Upright, cropped as chosen in Sanity, and no wider than the site needs. A picture that is already so stays untouched. */
// fallback: what the picture shows, when nobody has described it.
const done = new Map();
function photo(img, fallback) {
  if (!img?.url) return undefined;
  const crop = img.crop && ['left', 'right', 'top', 'bottom'].some((k) => img.crop[k] > 0) ? img.crop : undefined;
  const name = createHash('sha1').update(img.id + JSON.stringify(crop ?? '')).digest('hex').slice(0, 20);
  if (!done.has(name)) done.set(name, (async () => {
    let data = await download(img);
    let meta = await sharp(data).metadata();
    if (meta.orientation > 1 || crop || meta.width > MAX_WIDTH) {
      if (meta.orientation > 1) { data = await sharp(data).rotate().toBuffer(); meta = await sharp(data).metadata(); }
      let work = sharp(data);
      if (crop) {
        const left = Math.round(meta.width * (crop.left ?? 0)), top = Math.round(meta.height * (crop.top ?? 0));
        work = work.extract({ left, top, width: Math.max(1, Math.round(meta.width * (1 - (crop.right ?? 0))) - left), height: Math.max(1, Math.round(meta.height * (1 - (crop.bottom ?? 0))) - top) });
      }
      work = work.resize({ width: MAX_WIDTH, withoutEnlargement: true });
      data = await (meta.format === 'png' ? work.png() : meta.format === 'webp' ? work.webp({ quality: 92 }) : work.jpeg({ quality: 92 })).toBuffer();
      meta = await sharp(data).metadata();
    }
    const cutout = meta.hasAlpha && !(await sharp(data).stats()).isOpaque;
    const file = `${name}.${meta.format === 'jpeg' ? 'jpg' : meta.format}`;
    await writeFile(`${PHOTOS}/${file}`, data);
    return { src: `photos/cms/${file}`, width: meta.width, height: meta.height, ...(cutout && { cutout }) };
  })());
  return done.get(name).then((p) => ({ ...p, alt: img.alt || fallback }));
}

/** A logo already cut out stays as it is; one on a white background is cut out as scripts/build-brand-logo.mjs does. */
async function logo(brand) {
  if (!brand.logo?.url) return undefined;
  const colour = !!brand.logoColour;
  let data = await download(brand.logo), ext = 'png';
  if (brand.logo.ext === 'svg') ext = 'svg';
  else if ((await sharp(data).stats()).isOpaque) data = colour ? await colourLogo(data, 300) : await inkLogo(data, 240);
  else if ((await sharp(data).metadata()).format !== 'png') data = await sharp(data).png().toBuffer();
  await writeFile(`${LOGOS}/${brand.id}.${ext}`, data);
  return { src: `brands/cms/${brand.id}.${ext}`, alt: brand.name, ...(colour && { colour }) };
}

const all = (list, make) => Promise.all((list ?? []).map(make));
/** The asset's fingerprint, out of "image-<sha1>-2000x1500-webp". */
const print = (img) => img?.id?.split('-')[1];

const products = await all(result.products, async ({ datasheet, clothTint, ...p }) => {
  const { photo: madeFor, ...tint } = clothTint ?? {};
  const first = p.images?.[0];
  const cropped = first?.crop && Object.values(first.crop).some((n) => n > 0);
  // The site builds a table's address from its brand: "rasson-apollo-ii" is /billard/rasson/apollo-ii.
  const id = p.id.startsWith(`${p.brand}-`) ? p.id : `${p.brand}-${p.id}`;
  return { ...p, id, images: await all(p.images, (i) => photo(i, p.name)),
    clothTint: madeFor && madeFor === print(first) && !cropped ? tint : undefined,
    datasheet: datasheet && { href: datasheet.href, meta: `PDF, ${(datasheet.size / 1e6).toFixed(1).replace('.', ',')} Mo` } };
});
const brands = await all(result.brands, async ({ logoColour, ...b }) => ({ ...b, logo: await logo({ ...b, logoColour }) }));
const balls = await all(result.balls, async (b) => ({ ...b, image: await photo(b.image, b.name) }));
const references = await all(result.references, async (r) => ({ ...r, logo: await photo(r.logo, `Logo ${r.venue}`), images: await all(r.images, (i) => photo(i, r.venue)) }));

const json = (v) => JSON.stringify(v, null, 2) + '\n';
const one = (dir, list, extra) => all(list, ({ id, ...x }) => writeFile(`${OUT}/${dir}/${id}.json`, json({ ...extra, ...clean(x) })));
await Promise.all([
  one('products', products), one('references', references, { installed: '' }), // installed may stay blank, but must be there
  ...Object.entries({ brands, balls, cloths: result.cloths }).map(([name, list]) => writeFile(`${OUT}/${name}.json`, json(clean(list) ?? []))),
]);
console.log(`[contenu] Sanity : ${products.length} tables, ${brands.length} marques, ${balls.length} billes, ${result.cloths.length} tapis, ${references.length} réalisations, ${done.size} photos.`);
