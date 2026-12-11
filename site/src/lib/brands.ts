// The brands shown as logos (home "Marques" section, /marques). A logo is an SVG in src/assets/brands/; its
// proportions are read from the file so every logo can be drawn at the same height. A brand without a logo, or whose
// file is missing, is drawn as its name in the display serif.
import { getCollection } from 'astro:content';
import { published } from './site';

const sources = import.meta.glob<string>('/src/assets/brands/*.svg', { query: '?raw', import: 'default', eager: true });
const urls = import.meta.glob<string>('/src/assets/brands/*.svg', { query: '?url', import: 'default', eager: true });

export interface BrandMark {
  id: string;
  name: string;
  /** The brand's own site when the CMS has one, else its entry on /marques. */
  href: string;
  external: boolean;
  /** colour: drawn in its own colours rather than redrawn in the ink colour. */
  logo?: { src: string; alt: string; ratio: number; colour: boolean };
}

/** The file's URL and its width over height (from the viewBox, or width and height). Undefined if the file is missing. */
function svgFile(src: string): { url: string; ratio: number } | undefined {
  const key = `/src/assets/${src}`;
  const svg = sources[key];
  if (!svg) {
    console.warn(`[marques] Logo introuvable : src/assets/${src}. Le nom de la marque est affiché à la place.`);
    return undefined;
  }
  const vb = svg.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  const w = vb ? +vb[1] : +(svg.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i)?.[1] ?? 0);
  const h = vb ? +vb[2] : +(svg.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i)?.[1] ?? 0);
  return w > 0 && h > 0 ? { url: urls[key], ratio: w / h } : undefined;
}

export async function getBrandMarks(): Promise<BrandMark[]> {
  const brands = published(await getCollection('brands')).sort((a, b) => a.data.order - b.data.order);
  return brands.map((b) => {
    const file = b.data.logo ? svgFile(b.data.logo.src) : undefined;
    return {
      id: b.id,
      name: b.data.name,
      href: b.data.website ?? `/marques#${b.id}`,
      external: Boolean(b.data.website),
      logo: b.data.logo && file ? { src: file.url, alt: b.data.logo.alt, ratio: file.ratio, colour: b.data.logo.colour } : undefined,
    };
  });
}
