// The pictures of the pages' own sections: the home photo, the Solutions pages, À propos and Services. They are changed in
// Sanity ("Images du site"); scripts/pull-content.mjs writes them to src/content-cms/site-images.json. A picture that is
// not there falls back to the one in the code, or to an empty frame when there has never been one.
import type { Photo } from './photos';
import { COMPANY } from './site';

type Hero = Photo & { srcPortrait?: string };
interface SiteImages { hero?: Hero; heroPhone?: string; about?: Photo; services?: Photo; solutions?: Record<string, Photo> }

const files = import.meta.glob<SiteImages>('/src/content-cms/site-images.json', { import: 'default', eager: true });
export const SITE_IMAGES: SiteImages = Object.values(files)[0] ?? {};

/** srcPortrait: the phone's version. Without a photo at all, the hero shows the table drawing. */
export const HERO: Hero | undefined = SITE_IMAGES.hero
  ?? (COMPANY.heroPhoto && { ...COMPANY.heroPhoto, srcPortrait: SITE_IMAGES.heroPhone ?? COMPANY.heroPhoto.srcPortrait });

export const solutionImage = (s: { id: string; data: { image?: Photo } }): Photo | undefined => SITE_IMAGES.solutions?.[s.id] ?? s.data.image;
