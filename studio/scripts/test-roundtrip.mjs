// Checks the way to Sanity and back without an account: a small local server plays Sanity with the exported content,
// the site's pull script reads it, and the result is compared with site/src/content, picture by picture.
// --live reads the real project instead: right after moving in, both must be the same (but not the pictures' bytes:
// Sanity's servers encode them again).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, parse } from 'groq-js';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url)), site = resolve(here, '../../site');
spawnSync(process.execPath, [resolve(here, 'export-content.mjs')], { stdio: 'inherit' });
const docs = readFileSync(resolve(here, '../content.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

// What the import does: each picture becomes an asset document, and the field a reference to it.
const files = new Map(), assets = new Map();
let base = '';
async function walk(v) {
  if (!v || typeof v !== 'object') return;
  if (v._sanityAsset) {
    const path = fileURLToPath(v._sanityAsset.replace(/^image@/, '')), bytes = readFileSync(path), m = await sharp(bytes).metadata();
    const ext = extname(path).slice(1).replace('jpeg', 'jpg'), id = `image-${createHash('sha1').update(bytes).digest('hex')}-${m.width}x${m.height}-${ext}`;
    files.set(`/${id}`, bytes);
    assets.set(id, { _id: id, _type: 'sanity.imageAsset', url: `${base}/${id}`, extension: ext });
    v.asset = { _ref: id }; delete v._sanityAsset;
  }
  await Promise.all(Object.values(v).map(walk));
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  if (files.has(url.pathname)) return res.end(files.get(url.pathname));
  const value = await evaluate(parse(url.searchParams.get('query')), { dataset: [...docs, ...assets.values()] });
  res.end(JSON.stringify({ result: await value.get() }));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
base = `http://127.0.0.1:${server.address().port}`;
await Promise.all(docs.map(walk));

const code = await new Promise((r) => spawn(process.execPath, ['scripts/pull-content.mjs'], { cwd: site, stdio: 'inherit', env: process.argv.includes('--live') ? process.env : { ...process.env, SANITY_PROJECT_ID: 'test', SANITY_API_URL: base } }).on('exit', r));
server.close();
if (code) process.exit(1);

// Same content, whatever the order of the fields; a picture counts as the same when its bytes are.
const hash = (src) => process.argv.includes('--live') ? 'photo' : createHash('sha1').update(readFileSync(resolve(site, 'src/assets', src))).digest('hex');
const EMPTY = (v) => v === false || v === undefined || v === '' || (Array.isArray(v) && !v.length);
const norm = (v, k) => Array.isArray(v) ? v.map((x) => norm(x)) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).filter(([, x]) => !EMPTY(x)).filter(([n]) => !(k === 'logo' && n === 'alt')).sort(([a], [b]) => a.localeCompare(b)).map(([n, x]) => [n, n === 'src' && /^(photos|brands)\//.test(x) ? hash(x) : norm(x, n)])) : v;
let bad = 0;
const load = (dir) => {
  const at = (p) => resolve(site, 'src', dir, p), json = (p) => JSON.parse(readFileSync(at(p), 'utf8'));
  const pages = existsSync(at('site-images.json')) ? json('site-images.json').solutions : Object.fromEntries(json('solutions.json').map((s) => [s.id, s.image]));
  return Object.fromEntries([
    ...Object.entries(pages ?? {}).map(([id, { position, ...x }]) => [`site-images/${id}`, x]),
    ...['products', 'references'].flatMap((d) => readdirSync(at(d)).map((f) => [`${d}/${f}`, json(`${d}/${f}`)])),
    ...['brands', 'balls', 'cloths'].flatMap((n) => (existsSync(at(`${n}.json`)) ? json(`${n}.json`) : []).map((x) => [`${n}/${x.id}`, x])),
  ]);
};
const before = load('content'), after = load('content-cms');
for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
  if (before[k]?.sample) continue;
  const a = JSON.stringify(norm(before[k])), b = JSON.stringify(norm(after[k]));
  if (a !== b) { bad++; console.log(`DIFFÉRENT ${k}\n  avant ${a?.slice(0, 600)}\n  après ${b?.slice(0, 600)}`); }
}
// The home photo is cropped again on the way: its two versions must have the size of the site's own.
const home = JSON.parse(readFileSync(resolve(site, 'src/content-cms/site-images.json'), 'utf8')).hero;
const sizes = await Promise.all([home?.src, home?.srcPortrait].map(async (src) => { const m = await sharp(resolve(site, 'src/assets', src ?? '')).metadata(); return `${m.width}x${m.height}`; }));
if (!process.argv.includes('--live') && sizes.join() !== '2200x1238,1203x1504') { bad++; console.log(`DIFFÉRENT photo d’accueil : ${sizes}`); }
console.log(bad ? `${bad} fiches différentes.` : `Identique : ${Object.keys(after).length} fiches.`);
process.exit(bad ? 1 : 0);
