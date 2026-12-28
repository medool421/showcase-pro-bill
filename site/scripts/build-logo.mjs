// Builds the light files the site serves from the company's artwork in brand/.
// The SVGs there are PNG images in an SVG wrapper (several MB each), too heavy to serve as they are.
// Run it after replacing any of them: npm run build:logo
//   brand/logo-dark.svg  (white lettering, for the dark Salle theme) -> public/logo-dark.png
//   brand/logo-dark.svg                                         -> src/assets/logo-dark-large.webp, for the countdown (/lancement)
//   brand/logo-light.svg (black lettering, for the light Jour theme) -> public/logo-light.png
//   brand/logo-light.svg                                        -> public/logo-devis.jpg, on white, for the devis
//   brand/favicon.svg    (the 8-ball and star)                      -> public/favicon-64.png, public/apple-touch-icon.png
//   brand/favicon.svg                                           -> public/mark-devis.jpg, on white, for the devis's footer
import sharp from 'sharp';

const LOGO_HEIGHT = 160; // shown at 48px, so sharp on 3x screens
const render = (file, density) => sharp(file, { density }).png().toBuffer().then((b) => sharp(b).trim().toBuffer());

for (const theme of ['dark', 'light']) {
  const out = await sharp(await render(`brand/logo-${theme}.svg`, 72)).resize({ height: LOGO_HEIGHT })
    .png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(`public/logo-${theme}.png`);
  console.log(`logo-${theme}.png ${out.width} × ${out.height}, ${out.size} bytes`);
}

// Shown up to 120px high on the countdown.
const large = await sharp(await render('brand/logo-dark.svg', 72)).resize({ height: 360 }).webp({ quality: 88, alphaQuality: 95 }).toFile('src/assets/logo-dark-large.webp');
console.log(`logo-dark-large.webp ${large.width} × ${large.height}, ${large.size} bytes`);

// Printed about 6 cm wide on the devis, with a little white around it. A JPEG, like the logos added in /admin/reglages.
const printed = await sharp(await render('brand/logo-light.svg', 72)).resize({ width: 900 }).flatten({ background: '#fff' })
  .extend({ top: 20, bottom: 20, left: 20, right: 20, background: '#fff' }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toFile('public/logo-devis.jpg');
console.log(`logo-devis.jpg ${printed.width} × ${printed.height}, ${printed.size} bytes`);

const mark = await render('brand/favicon.svg', 288);
const small = await sharp(mark).resize({ width: 400 }).flatten({ background: '#fff' }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toFile('public/mark-devis.jpg');
console.log(`mark-devis.jpg ${small.width} × ${small.height}, ${small.size} bytes`);
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
await sharp(mark).resize(64, 64, { fit: 'contain', background: clear }).png({ compressionLevel: 9 }).toFile('public/favicon-64.png');
// Home-screen icon: iOS fills transparency with black, so it sits on the Jour surface with a margin.
const inner = await sharp(mark).resize(140, 140, { fit: 'contain', background: clear }).toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: '#f8f5ef' } })
  .composite([{ input: inner, left: 20, top: 20 }]).png({ compressionLevel: 9, palette: true }).toFile('public/apple-touch-icon.png');
console.log('favicon-64.png, apple-touch-icon.png');
