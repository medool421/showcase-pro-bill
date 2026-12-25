// The photos of a table, as the product page needs them: every cut-out table at the same size in a 4:3 picture, and the
// cloth's own layer (its shading in grey, transparent elsewhere), which the page recolours. Used by pull-content.mjs.
import sharp from 'sharp';
import { greyCloth } from './grey-cloth.mjs';

const SHARE_W = 1838 / 2000, SHARE_H = 1338 / 1500; // the part of the frame a table may fill
const OUT = 2000; // width of a framed photo

/** The box around what is not transparent. */
async function contentBox(data) {
  const { data: a, info: { width, height } } = await sharp(data).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) if (a[i] > 20) {
    if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
  }
  return right < 0 ? undefined : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** How to frame a cut-out table, or undefined when the photo is to stay as it is: already 4:3 and not cropped in
 * Sanity, or cropped into the table itself, to show a detail. */
export async function framing(data, crop) {
  const { width, height } = await sharp(data).metadata();
  if (!crop && Math.abs(width / height - 4 / 3) < 0.01) return undefined;
  const box = await contentBox(data);
  if (!box) return undefined;
  const slack = 0.005; // a hair's width is a slip of the mouse, not a choice
  const cuts = crop && ((crop.left ?? 0) > box.left / width + slack || (crop.top ?? 0) > box.top / height + slack
    || 1 - (crop.right ?? 0) < (box.left + box.width) / width - slack || 1 - (crop.bottom ?? 0) < (box.top + box.height) / height - slack);
  return cuts ? undefined : { box, width, height };
}

/** The photo (or its cloth layer, which has the same shape) in that frame, never enlarged. */
export async function frame(data, { box, width, height }, format) {
  const { width: w, height: h } = await sharp(data).metadata();
  const sx = w / width, sy = h / height; // a layer may be drawn at another size than its photo
  const b = { left: Math.round(box.left * sx), top: Math.round(box.top * sy) };
  b.width = Math.min(w - b.left, Math.round(box.width * sx)); b.height = Math.min(h - b.top, Math.round(box.height * sy));
  const W = Math.round(Math.max(b.width / SHARE_W, b.height / SHARE_H * 4 / 3) / 4) * 4, H = W * 3 / 4;
  const left = Math.floor((W - b.width) / 2), top = Math.floor((H - b.height) / 2);
  const whole = await sharp(data).ensureAlpha().extract(b)
    .extend({ left, right: W - b.width - left, top, bottom: H - b.height - top, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp(whole).resize({ width: OUT, withoutEnlargement: true }).webp({ quality: format === 'layer' ? 90 : 94, alphaQuality: 100 }).toBuffer();
}

const ramp = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** Each value becomes the largest one within r pixels, along the rows and then the columns. */
function grow(from, W, r) {
  let list = from;
  for (const step of [1, W]) {
    const out = Float32Array.from(list);
    for (let d = 1; d <= r; d++) for (let i = d * step; i < list.length; i++) {
      const j = i - d * step;
      if (list[j] > out[i]) out[i] = list[j];
      if (list[i] > out[j]) out[j] = list[i];
    }
    list = out;
  }
  return list;
}

const at = (list, p) => list.sort((a, b) => a - b)[Math.floor((list.length - 1) * p)];
const hex = (tones) => '#' + tones.map((t) => at(t, .5).toString(16).padStart(2, '0')).join('');

/**
 * The cloth layer of a cut-out photo: { layer, photo, colour }. A vivid cloth is found by its colour, and the photo comes
 * back without the thin edge of the old colour around it; a grey one by the table's shape (grey-cloth.mjs). Undefined
 * whenever neither is certain (a black cloth, a detail): the page then leaves that photo's cloth as it is.
 */
export async function clothLayer(data) {
  return await vividLayer(data) ?? await greyLayer(data);
}

async function greyLayer(data) {
  const { data: px, info: { width: W, height: H } } = await sharp(data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = await greyCloth(px, W, H);
  if (!mask) return undefined;
  const values = [], tones = [[], [], []], layer = Buffer.alloc(W * H * 4), peak = (o) => Math.max(px[o], px[o + 1], px[o + 2]);
  for (let i = 0; i < W * H; i += 3) if (mask[i] > .95) { values.push(peak(i * 4)); for (let c = 0; c < 3; c++) tones[c].push(px[i * 4 + c]); }
  const full = at(values, .97);
  for (let i = 0; i < W * H; i++) if (mask[i]) { const o = i * 4; layer.fill(Math.min(255, Math.round(peak(o) / full * 255)), o, o + 3); layer[o + 3] = Math.round(mask[i] * px[o + 3]); }
  return { layer: await sharp(layer, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toBuffer(), photo: data, colour: hex(tones) };
}

async function vividLayer(data) {
  const { data: px, info: { width: W, height: H } } = await sharp(data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const N = W * H, sat = new Float32Array(N), chroma = new Float32Array(N), hue = new Float32Array(N), peak = new Float32Array(N);
  const hist = new Float64Array(360);
  let opaque = 0, vivid = 0, x0 = W, x1 = 0;
  for (let i = 0; i < N; i++) {
    const a = px[i * 4 + 3];
    if (a < 20) continue;
    const x = i % W; if (x < x0) x0 = x; if (x > x1) x1 = x;
    const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255, max = Math.max(r, g, b), c = max - Math.min(r, g, b);
    peak[i] = max; chroma[i] = c; sat[i] = max ? c / max : 0;
    hue[i] = !c ? 0 : (max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4) * 60;
    if (a > 230) { opaque++; if (sat[i] > .45 && c > .2) { vivid++; hist[Math.floor(hue[i]) % 360]++; } }
  }
  if (vivid < opaque * .015) return undefined;
  let main = 0, most = 0;
  for (let h = 0; h < 360; h++) {
    let n = 0; for (let d = -25; d <= 25; d++) n += hist[(h + d + 360) % 360];
    if (n > most) { most = n; main = h; }
  }
  if (most < vivid * .85) return undefined;

  const mask = new Float32Array(N);
  for (let i = 0; i < N; i++) if (chroma[i] > .07 && hueGap(hue[i], main) < 40) mask[i] = ramp(sat[i], .22, .45) * ramp(chroma[i], .07, .16) * px[i * 4 + 3] / 255;

  // The cloth is the largest patch of that colour; what is level with it (a cushion cut off by a pocket) belongs to it,
  // anything lower (a coin mechanism's screen) does not.
  const seen = new Uint8Array(N), stack = new Int32Array(N);
  let best = { size: 0 };
  for (let s = 0; s < N; s++) {
    if (seen[s] || mask[s] < .3) continue;
    let top = 0, size = 0, l = W, r = 0, t = H, b = 0;
    stack[top++] = s; seen[s] = 1;
    while (top) {
      const i = stack[--top], x = i % W, y = (i - x) / W; size++;
      if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !seen[j] && mask[j] >= .3) { seen[j] = 1; stack[top++] = j; }
    }
    if (size > best.size) best = { size, l, r, t, b };
  }
  if (!best.size || best.r - best.l < (x1 - x0) * .5) return undefined;
  const pad = Math.round(H * .01);
  for (let i = 0; i < N; i++) { const y = Math.floor(i / W); if (y < best.t - pad || y > best.b + pad) mask[i] = 0; }

  const values = [], tones = [[], [], []];
  for (let i = 0; i < N; i += 3) if (mask[i] > .95) { values.push(peak[i]); for (let c = 0; c < 3; c++) tones[c].push(px[i * 4 + c]); }
  if (!values.length) return undefined;
  const full = at(values, .97), colour = hex(tones);

  // Within a few pixels of the cloth, what is left of its colour on the rails turns grey.
  const R = Math.max(2, Math.round(W / 400));
  const near = grow(mask, W, R);
  // The layer reaches one pixel further than the cloth: a compressed photo lets its colour run that far.
  const wide = grow(mask, W, 1);
  for (let i = 0; i < N; i++) wide[i] *= px[i * 4 + 3] / 255;
  const layer = Buffer.alloc(N * 4);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    if (near[i] > .1 && hueGap(hue[i], main) < 40) {
      const k = 1 - ramp(mask[i], .9, 1), grey = .2126 * px[o] + .7152 * px[o + 1] + .0722 * px[o + 2];
      for (let c = 0; c < 3; c++) px[o + c] = Math.round(px[o + c] * (1 - k) + grey * k);
    }
    const shade = Math.round(Math.min(1, peak[i] / full) * 255);
    layer[o] = layer[o + 1] = layer[o + 2] = shade; layer[o + 3] = Math.round(wide[i] * 255);
  }
  const raw = { raw: { width: W, height: H, channels: 4 } };
  const [l, p] = await Promise.all([sharp(layer, raw).webp({ quality: 90, alphaQuality: 100 }).toBuffer(), sharp(px, raw).webp({ quality: 94, alphaQuality: 100, smartSubsample: true }).toBuffer()]);
  return { layer: l, photo: p, colour };
}
