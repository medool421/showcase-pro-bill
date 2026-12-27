// Local photos live in src/assets/photos/. Content entries point at one with a src like
// "photos/solutions/hotels.jpg"; localImage() finds the imported file so pages can hand it to Astro's <Image>,
// which resizes it into WebP with a srcset. Any other src (an absolute URL, later a Sanity image) stays a plain <img>.
import type { ImageMetadata } from 'astro';

/** cutout: the photo has a transparent background, so its frame shows no colour behind it. */
export interface Photo { src: string; alt: string; width: number; height: number; srcset?: string; sizes?: string; cutout?: boolean;
  /** The part to keep in view when the frame cuts the photo: a CSS object-position. The middle when absent. */
  position?: string }

const files = import.meta.glob<{ default: ImageMetadata }>('/src/assets/photos/**/*.{jpg,jpeg,png,webp}', { eager: true });

/** Widths generated for every local photo, capped at the file's own width by Astro. */
export const PHOTO_WIDTHS = [320, 480, 640, 960, 1280, 1920, 2560];

/** The imported file for a "photos/..." src, or undefined for any other src. Throws if a "photos/..." file is missing. */
export function localImage(src: string | undefined): ImageMetadata | undefined {
  if (!src?.startsWith('photos/')) return undefined;
  const file = files[`/src/assets/${src}`];
  if (!file) throw new Error(`Photo introuvable : src/assets/${src}`);
  return file.default;
}

/** Widths to request for a file: the standard steps below its width, plus its own width. */
export const widthsFor = (meta: ImageMetadata) => PHOTO_WIDTHS.filter((w) => w < meta.width).concat(meta.width);
