// The brands shown as logos (home "Marques" section, /marques). A logo is a file in src/assets/brands/, its proportions
// read from the file so every logo can be drawn at the same height. A brand without a logo, or whose file is missing,
// is drawn as its name in the display serif.
//
// A PNG logo (what scripts/build-brand-logo.mjs makes) is served as a WebP that Astro makes at build time, at most
// LOGO_HEIGHT tall: logos are drawn 80px tall at most, so that stays sharp on 3x screens. A vector SVG, should a brand
// supply one, is served as it is.
//
// The home page draws its logos smaller (at most 64px tall and 12rem wide, see .logos__mark) and right under the first
// screen, where their weight delays the main photo: it takes the small file (logo.small), sharp at that size on 3x screens.
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import { getCollection } from 'astro:content';
import { published } from './site';

const LOGO_HEIGHT = 240;
/** Height of the small file: three times the drawn one. A logo under 2.5 wide for 1 tall is drawn taller (LogoCarousel). */
const smallHeight = (ratio: number) => Math.round(Math.min(ratio < 2.5 ? 192 : 144, Math.max(96, 576 / ratio)));
const rasters = import.meta.glob<{ default: ImageMetadata }>('/src/assets/brands/**/*.png', { eager: true });
const vectors = import.meta.glob<string>('/src/assets/brands/**/*.svg', { query: '?raw', import: 'default', eager: true });
const vectorUrls = import.meta.glob<string>('/src/assets/brands/**/*.svg', { query: '?url', import: 'default', eager: true });

export interface BrandMark {
  id: string;
  name: string;
  /** Its entry on /marques (the brand's own site is linked from there). */
  href: string;
  external: boolean;
  /** colour: drawn in its own colours rather than redrawn in the ink colour. */
  logo?: { src: string; /** For the home page (see above). */ small: string; alt: string; ratio: number; colour: boolean };
}

/** The URL to serve and the logo's width over height. Undefined if the file is missing. */
async function logoFile(src: string): Promise<{ url: string; small: string; ratio: number } | undefined> {
  const key = `/src/assets/${src}`;
  const raster = rasters[key]?.default;
  if (raster) {
    const image = await getImage({ src: raster, format: 'webp', quality: 90, height: Math.min(LOGO_HEIGHT, raster.height) });
    const ratio = raster.width / raster.height;
    const small = await getImage({ src: raster, format: 'webp', quality: 90, height: Math.min(smallHeight(ratio), raster.height) });
    return { url: image.src, small: small.src, ratio };
  }
  const svg = vectors[key];
  if (svg) {
    // The proportions come from the viewBox, or from width and height.
    const vb = svg.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    const w = vb ? +vb[1] : +(svg.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i)?.[1] ?? 0);
    const h = vb ? +vb[2] : +(svg.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i)?.[1] ?? 0);
    if (w > 0 && h > 0) return { url: vectorUrls[key], small: vectorUrls[key], ratio: w / h };
  }
  console.warn(`[marques] Logo introuvable : src/assets/${src}. Le nom de la marque est affiché à la place.`);
  return undefined;
}

export async function getBrandMarks(): Promise<BrandMark[]> {
  const brands = published(await getCollection('brands')).sort((a, b) => a.data.order - b.data.order);
  return Promise.all(brands.map(async (b) => {
    const file = b.data.logo ? await logoFile(b.data.logo.src) : undefined;
    return {
      id: b.id,
      name: b.data.name,
      href: `/marques#${b.id}`,
      external: false,
      logo: b.data.logo && file ? { src: file.url, small: file.small, alt: b.data.logo.alt, ratio: file.ratio, colour: b.data.logo.colour } : undefined,
    };
  }));
}
