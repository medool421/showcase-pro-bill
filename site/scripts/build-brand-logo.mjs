// Turns a brand's logo, supplied as an image on a white background, into the PNG the site expects in
// src/assets/brands/ (see the brands collection in src/content.config.ts). Two kinds:
// - one colour (default): the ink becomes the shape and the white becomes transparent; the site then redraws the
//   shape in its own ink colour through a CSS mask. For flat logos (Rasson, Xing Pai).
// - --colour: the logo exactly as supplied, with only the white around it made transparent. For a logo that must
//   not be altered (Supreme). Set "colour": true on the brand's logo in src/content/brands.json.
// The result is a transparent PNG; the site serves it as a light WebP (src/lib/brands.ts). When the brand supplies a real
// vector file, put it in src/assets/brands/ as an SVG instead and point the brand's logo at it.
// Usage: node scripts/build-brand-logo.mjs <image> <brand-id> [--colour]
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { colourLogo, inkLogo } from './lib/brand-logo.mjs';

const args = process.argv.slice(2);
const colour = args.includes('--colour');
const [input, id] = args.filter((a) => a !== '--colour');
if (!input || !/^[\w-]+$/.test(id ?? '')) {
  console.error('Usage: node scripts/build-brand-logo.mjs <image> <brand-id> [--colour]');
  process.exit(1);
}

const png = colour ? await colourLogo(input, 300) : await inkLogo(input, 240);
const { width, height } = await sharp(png).metadata();
await mkdir('src/assets/brands', { recursive: true });
await writeFile(`src/assets/brands/${id}.png`, png);
console.log(`src/assets/brands/${id}.png ${width} × ${height}, ${png.length} bytes${colour ? ', in colour' : ''}`);
