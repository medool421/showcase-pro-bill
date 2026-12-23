// Makes a brand's logo ready for the site, from a picture on a white background. `file` is a path or a buffer. Used by
// scripts/build-brand-logo.mjs (by hand) and scripts/pull-content.mjs (logos uploaded to Sanity).
import sharp from 'sharp';

/** One colour: darkness as alpha, stretched so a coloured ink (navy, say) comes out fully opaque, cropped to the ink. */
export async function inkLogo(file, size) {
  const alpha = await sharp(file).flatten({ background: '#fff' }).greyscale().negate().normalise({ lower: 0, upper: 99 })
    .trim({ threshold: 10 }).resize({ height: size }).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const { width, height } = alpha.info;
  return sharp({ create: { width, height, channels: 3, background: '#000' } })
    .joinChannel(alpha.data, { raw: { width, height, channels: 1 } }).png({ compressionLevel: 9 }).toBuffer();
}

/** Full colour: the logo's own pixels exactly as supplied; only the white paper around it becomes transparent. The
 *  paper is the near-white reachable from the image's border, so white inside the logo (the ball, highlights) stays.
 *  No colour is changed and the edge is not blurred. Then cropped to the logo and scaled down. */
export async function colourLogo(file, size) {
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
