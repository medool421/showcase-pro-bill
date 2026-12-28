// Brings the published content of Sanity into the site before each build: tables, brands, balls, cloths,
// installations and the pages' own pictures (site-images.json). It writes the same JSON as src/content/ into src/content-cms/ (see
// src/content.config.ts), and the pictures into src/assets/, so the pages and Astro's image work stay the same.
//
// No project ID in sanity.json: Sanity is not in use, and the site is built from src/content/. With one, anything that
// goes wrong stops the build: the site online then stays as it was, rather than losing its catalogue.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { colourLogo, inkLogo } from './lib/brand-logo.mjs';
import { QUERY, clean } from './lib/cms.mjs';
import { clothLayer, frame, framing } from './lib/table-photo.mjs';

const OUT = 'src/content-cms';
const PHOTOS = 'src/assets/photos/cms';
const LOGOS = 'src/assets/brands/cms';
const LAYERS = 'public/tapis/cms';
const BY_HAND = 'scripts/cloth-layers';
const MAX_WIDTH = 2560; // the widest photo the site serves (PHOTO_WIDTHS in src/lib/photos.ts)

const settings = JSON.parse(await readFile('sanity.json', 'utf8'));
const projectId = process.env.SANITY_PROJECT_ID || settings.projectId;
const dataset = process.env.SANITY_DATASET || settings.dataset;
const host = process.env.SANITY_API_URL || `https://${projectId}.api.sanity.io`; // SANITY_API_URL: the round-trip test
await Promise.all([OUT, PHOTOS, LOGOS, LAYERS].map((d) => rm(d, { recursive: true, force: true })));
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
const { result: { siteImages, ...result } } = await (await get(`${host}/v2025-02-19/data/query/${dataset}?${params}`)).json();
for (const kind of ['products', 'brands', 'references']) {
  if (!result[kind]?.length) throw new Error(`Sanity ne contient aucun élément « ${kind} » publié : construction arrêtée pour ne pas vider le site.`);
}
for (const [kind, items] of Object.entries(result)) {
  const ids = items.map((x) => x.id);
  const bad = ids.find((id, i) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id ?? '') || ids.indexOf(id) !== i);
  if (bad !== undefined) throw new Error(`Adresse manquante, invalide ou en double dans « ${kind} » : ${bad}`);
}
await Promise.all([`${OUT}/products`, `${OUT}/references`, PHOTOS, LOGOS, LAYERS].map((d) => mkdir(d, { recursive: true })));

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

/** The point chosen in Sanity, as a CSS object-position inside the cropped picture. Undefined when none was chosen. */
const within = (n) => Math.min(1, Math.max(0, n));
function position({ hotspot: h, crop: c }) {
  if (!h) return undefined;
  const at = (n, start = 0, end = 0) => `${(within((n - start) / (1 - start - end)) * 100).toFixed(1)}%`;
  return `${at(h.x, c?.left, c?.right)} ${at(h.y, c?.top, c?.bottom)}`;
}
/** A picture of a page's section, or undefined: the site then keeps the one in its code. */
const section = async (img, fallback) => (img?.url ? { ...(await photo(img, fallback)), position: position(img) } : undefined);

/** The phone's 4:5 version of the home photo: the whole height around the chosen point, whatever the computer's crop. */
async function phoneCrop(img) {
  const data = await sharp(await download(img)).rotate().toBuffer();
  const { width: W, height: H } = await sharp(data).metadata();
  const width = Math.min(W, Math.round(H * 0.8)), height = Math.min(H, Math.round(W / 0.8));
  const start = (size, part, at = 0.5) => Math.round(within((size * at - part / 2) / (size - part || 1)) * (size - part));
  const file = `${createHash('sha1').update(`4x5 ${img.id} ${JSON.stringify(img.hotspot ?? '')}`).digest('hex').slice(0, 20)}.jpg`;
  await sharp(data).extract({ left: start(W, width, img.hotspot?.x), top: start(H, height, img.hotspot?.y), width, height })
    .resize({ width: 1600, withoutEnlargement: true }).flatten({ background: '#000' }).jpeg({ quality: 92 }).toFile(`${PHOTOS}/${file}`);
  return `photos/cms/${file}`;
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
const shortHash = (data) => createHash('sha1').update(data).digest('hex').slice(0, 20);
/** Writes a cloth layer, named after its own content, and gives its address on the site. */
async function saveLayer(layer) {
  const file = `${shortHash(layer)}.webp`;
  await writeFile(`${LAYERS}/${file}`, layer);
  return `/tapis/cms/${file}`;
}
/** The asset's fingerprint, out of "image-<sha1>-2000x1500-webp". */
const print = (img) => img?.id?.split('-')[1];

/** Cloth layers drawn by hand over one exact photo, as the site shows it (framed): "<any name>.<the photo's sha1>.webp". */
const byHand = new Map((await readdir(BY_HAND)).map((file) => [file.split('.').at(-2), `${BY_HAND}/${file}`]));

/**
 * A table's photo. A cut-out table is framed like the others (4:3, same size) unless it already is, or was cropped to
 * show a detail. On a table with the cloth colour preview, the photo also gets its cloth's layer: the one drawn by hand
 * for that photo (clothTint.src for the main one, else BY_HAND), or one made here, when the cloth is found for certain.
 */
async function tablePhoto(img, name, clothTint) {
  const plain = await photo(img, name);
  const crop = img.crop && Object.values(img.crop).some((n) => n > 0) ? img.crop : undefined;
  const own = clothTint && byHand.has(print(img)) ? await readFile(byHand.get(print(img))) : undefined;
  if (!plain?.cutout) return own && !crop ? { ...plain, tint: await saveLayer(own) } : plain;
  const drawn = clothTint?.src && clothTint.photo === print(img) ? await readFile(`public${clothTint.src}`) : undefined;
  let data = await download(img);
  const how = await framing(data, crop);
  // Already as it should be, with its own layer: nothing to redo (the layer is clothTint.src). A detail keeps its cloth.
  if (!how && (drawn || crop || !clothTint)) return { ...plain, ...(drawn && !crop && { drawn: true }) };
  if (how) data = await frame(data, how, 'photo');
  const made = clothTint ? await clothLayer(data) : undefined;
  if (!how && !made) return own ? { ...plain, tint: await saveLayer(own) } : plain;
  if (made) data = made.photo; // without the old colour's edge, whichever layer is used
  const layer = drawn ? await frame(drawn, how, 'layer') : own ?? made?.layer;
  const file = `${shortHash(data)}.webp`;
  const { width, height } = await sharp(data).metadata();
  await writeFile(`${PHOTOS}/${file}`, data);
  return { src: `photos/cms/${file}`, width, height, cutout: true, alt: plain.alt, ...(layer && { tint: await saveLayer(layer) }), ...(made && { clothColour: made.colour }) };
}

const products = await all(result.products, async ({ datasheet, clothTint, ...p }) => {
  // The site builds a table's address from its brand: "rasson-apollo-ii" is /billard/rasson/apollo-ii.
  const id = p.id.startsWith(`${p.brand}-`) ? p.id : `${p.brand}-${p.id}`;
  const images = await all(p.images, (i) => tablePhoto(i, p.name, clothTint));
  // clothTint.src is the main photo's layer; every other photo carries its own.
  const { photo: _, src, ...tint } = clothTint ?? {};
  const onFirst = images[0]?.drawn;
  images.forEach((i, n) => { if (i.drawn && n) i.tint = src; delete i.drawn; });
  return { ...p, id, images, clothTint: onFirst ? { src, ...tint } : images.some((i) => i.tint) ? tint : undefined,
    datasheet: datasheet && { href: datasheet.href, meta: `PDF, ${(datasheet.size / 1e6).toFixed(1).replace('.', ',')} Mo` } };
});
const brands = await all(result.brands, async ({ logoColour, ...b }) => ({ ...b, logo: await logo({ ...b, logoColour }) }));
const balls = await all(result.balls, async (b) => ({ ...b, image: await photo(b.image, b.name) }));
const cloths = await all(result.cloths, async (c) => ({ ...c, ranges: await all(c.ranges, async (r) => ({ ...r, image: await photo(r.image, r.name) })) }));
const references = await all(result.references, async (r) => ({ ...r, logo: await photo(r.logo, `Logo ${r.venue}`), images: await all(r.images, (i) => photo(i, r.venue)) }));

const { hero, heroPhone, about, services, solutions } = siteImages ?? {};
const [home, phone, ...pages] = await Promise.all([
  section(hero, 'Salle équipée par Pro Billard'),
  heroPhone?.url ? photo(heroPhone, '').then((p) => p.src) : hero?.url && phoneCrop(hero),
  section(about, 'L’équipe Pro Billard'), section(services, 'Installation d’une table de billard'),
  Promise.all(Object.entries(solutions ?? {}).map(async ([id, img]) => [id, await section(img, 'Salle équipée')])).then(Object.fromEntries),
]);
const sections = { hero: home && { ...home, srcPortrait: phone }, heroPhone: home ? undefined : phone, about: pages[0], services: pages[1], solutions: pages[2] };

const json = (v) => JSON.stringify(v, null, 2) + '\n';
const one = (dir, list, extra) => all(list, ({ id, ...x }) => writeFile(`${OUT}/${dir}/${id}.json`, json({ ...extra, ...clean(x) })));
await Promise.all([
  one('products', products), one('references', references, { installed: '' }), // installed may stay blank, but must be there
  ...Object.entries({ brands, balls, cloths }).map(([name, list]) => writeFile(`${OUT}/${name}.json`, json(clean(list) ?? []))),
  writeFile(`${OUT}/site-images.json`, json(clean(sections) ?? {})),
]);
console.log(`[contenu] Sanity : ${products.length} tables, ${brands.length} marques, ${balls.length} billes, ${cloths.flatMap((c) => c.ranges).length} tapis, ${references.length} réalisations, ${done.size} photos.`);
