// Local photos live in src/assets/photos/. Content entries point at one with a src like
// "photos/solutions/hotels.jpg"; this turns it into resized, web-ready files with a srcset.
// Any other src (an absolute URL, later a Sanity image) is passed through unchanged.
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';

export interface Photo { src: string; alt: string; width: number; height: number; srcset?: string; sizes?: string }

const files = import.meta.glob<{ default: ImageMetadata }>('/src/assets/photos/**/*.{jpg,jpeg,png,webp}', { eager: true });
const WIDTHS = [640, 960, 1280, 1920, 2560];

export async function resolvePhoto(image: Photo | undefined, sizes = '100vw'): Promise<Photo | undefined> {
  if (!image || !image.src.startsWith('photos/')) return image;
  const file = files[`/src/assets/${image.src}`];
  if (!file) throw new Error(`Photo introuvable : src/assets/${image.src}`);
  const meta = file.default;
  const widths = WIDTHS.filter((w) => w < meta.width).concat(meta.width);
  const out = await getImage({ src: meta, widths, format: 'webp', quality: 80 });
  return { src: out.src, srcset: out.srcSet.attribute, sizes, alt: image.alt, width: meta.width, height: meta.height };
}

/** A local photo by path, for pages that don't read it from content. */
export const localPhoto = (path: string, alt: string, sizes?: string) =>
  resolvePhoto({ src: `photos/${path}`, alt, width: 1, height: 1 }, sizes);
