// Turns a brand's logo, supplied as an image on a white background, into the SVG the site expects in
// src/assets/brands/ (see the brands collection in src/content.config.ts). Two kinds:
// - one colour (default): the ink becomes the shape and the white becomes transparent; the site then redraws the
//   shape in its own ink colour through a CSS mask. For flat logos (Rasson, Xing Pai).
// - --colour: the logo exactly as supplied, with only the white around it made transparent. For a logo that must
//   not be altered (Supreme). Set "colour": true on the brand's logo in src/content/brands.json.
// The result is a PNG in an SVG wrapper: replace it with a real vector file when the brand supplies one.
// Usage: node scripts/build-brand-logo.mjs <image> <brand-id> [--colour]
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const args = process.argv.slice(2);
const colour = args.includes('--colour');
const [input, id] = args.filter((a) => a !== '--colour');
if (!input || !/^[\w-]+$/.test(id ?? '')) {
  console.error('Usage: node scripts/build-brand-logo.mjs <image> <brand-id> [--colour]');
  process.exit(1);
}

const png = colour ? await colourLogo(input, 300) : await inkLogo(input, 240);
const { width, height } = await sharp(png).metadata();
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
  + `<image width="${width}" height="${height}" href="data:image/png;base64,${png.toString('base64')}"/></svg>\n`;
await mkdir('src/assets/brands', { recursive: true });
await writeFile(`src/assets/brands/${id}.svg`, svg);
console.log(`src/assets/brands/${id}.svg ${width} × ${height}, ${svg.length} bytes${colour ? ', in colour' : ''}`);

/** One colour: darkness as alpha, stretched so a coloured ink (navy, say) comes out fully opaque, cropped to the ink. */
async function inkLogo(file, size) {
  const alpha = await sharp(file).flatten({ background: '#fff' }).greyscale().negate().normalise({ lower: 0, upper: 99 })
    .trim({ threshold: 10 }).resize({ height: size }).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const { width, height } = alpha.info;
  return sharp({ create: { width, height, channels: 3, background: '#000' } })
    .joinChannel(alpha.data, { raw: { width, height, channels: 1 } }).png({ compressionLevel: 9 }).toBuffer();
}

/** Full colour: the logo's own pixels exactly as supplied; only the white paper around it becomes transparent. The
 *  paper is the near-white reachable from the image's border, so white inside the logo (the ball, highlights) stays.
 *  No colour is changed and the edge is not blurred. Then cropped to the logo and scaled down. */
async function colourLogo(file, size) {
  const { data, info } = await sharp(file).flatten({ background: '#fff' }).removeAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const WHITE = 240; // every channel at or above this counts as paper
  const paper = (i) => data[i * 3] >= WHITE && data[i * 3 + 1] >= WHITE && data[i * 3 + 2] >= WHITE;
  const alpha = Buffer.alloc(w * h, 255);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (alpha[i] === 0 || !paper(i)) continue;
    alpha[i] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  const cut = await sharp(data, { raw: { width: w, height: h, channels: 3 } })
    .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer();
  return sharp(cut).trim().resize({ height: size }).png({ compressionLevel: 9 }).toBuffer();
}
