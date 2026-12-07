// Rebuilds the web logo and icons from the company's artwork in brand/logo-source.svg.
// Run it after replacing that file: npm run build:logo
// The icons crop the 8-ball and star out of the full logo; the crop box below is measured on this artwork
// (in pixels of the 160 px-tall logo) and needs adjusting if the logo's layout changes.
import sharp from 'sharp';

const SOURCE = 'brand/logo-source.svg';
const ICON_BOX = { x: 119.5, y: 0, w: 101, h: 100 };
const LOGO_HEIGHT = 160;

const full = await sharp(SOURCE, { density: 144 }).png().toBuffer().then((b) => sharp(b).trim().toBuffer({ resolveWithObject: true }));
const k = full.info.height / LOGO_HEIGHT;
await sharp(full.data).resize({ height: LOGO_HEIGHT }).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile('public/logo.png');

const cut = await sharp(full.data)
  .extract({ left: Math.round(ICON_BOX.x * k), top: Math.round(ICON_BOX.y * k), width: Math.round(ICON_BOX.w * k), height: Math.round(ICON_BOX.h * k) })
  .toBuffer({ resolveWithObject: true });
// The bottom-right corner of the box catches the top of the "d" in "Billard": clear it.
const { width: cw, height: ch } = cut.info;
const eraser = { input: { create: { width: Math.round(cw * 0.14), height: Math.round(ch * 0.2), channels: 4, background: '#000' } }, left: Math.round(cw * 0.86), top: Math.round(ch * 0.8), blend: 'dest-out' };
const mark = await sharp(cut.data).composite([eraser]).png().toBuffer();

const clear = { r: 0, g: 0, b: 0, alpha: 0 };
await sharp(mark).resize(64, 64, { fit: 'contain', background: clear }).png({ compressionLevel: 9 }).toFile('public/favicon-64.png');
// Home-screen icon: iOS fills transparency with black, so it sits on the Jour surface with a margin.
const inner = await sharp(mark).resize(140, 140, { fit: 'contain', background: clear }).toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: '#f8f5ef' } })
  .composite([{ input: inner, left: 20, top: 20 }]).png({ compressionLevel: 9, palette: true }).toFile('public/apple-touch-icon.png');

console.log('logo.png, favicon-64.png and apple-touch-icon.png written to public/');
