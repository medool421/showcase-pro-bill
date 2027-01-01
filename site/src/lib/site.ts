// Site-wide settings and navigation. Everything here is French; Arabic and English come later.

/** Demo mode, for work on this site only: shows what the company still has to supply, includes entries marked `sample`, and simulates the quote form without an endpoint. Off unless PUBLIC_DEMO_MODE=true, so visitors never see these notes by accident. */
export const DEMO = import.meta.env.PUBLIC_DEMO_MODE === 'true';
/** Where the quote form posts its JSON. Empty until the serverless function exists. */
export const QUOTE_ENDPOINT: string = import.meta.env.PUBLIC_QUOTE_ENDPOINT || '';
import company from '../data/company.json';

/** Company details from src/data/company.json. Empty fields are not shown: never invent a value. */
export const COMPANY = company as {
  city: string; phone: string; whatsapp: string; email: string; instagram?: string;
  address: string[]; hours: { days: string; time: string; dayOfWeek?: string[]; opens?: string; closes?: string }[]; mapUrl: string;
  /** Where the Google Maps listing puts it, for search engines. */
  location?: { lat: number; lng: number };
  /** Working days on which it is closed (public holidays), YYYY-MM-DD. */
  closedDates?: string[];
  /** The home hero photo. Without it the hero shows the table drawing. */
  heroPhoto?: { src: string; srcPortrait?: string; alt: string; width: number; height: number };
  /** Not shown anywhere until confirmed marks them true. */
  yearsExperience?: number | null; deliveryArea?: string | null;
  /** All it has equipped, a figure given by the company: more than so many clubs, in more than so many cities, and more
   *  than so many brands distributed. Réalisations and /marques show only some of them, so never count their entries as the total. */
  equipped: { clubs: number; cities: number; brands: number; abroad: string };
  /** Facts the company has checked. Unconfirmed ones are marked in demo mode and left out of the live home page. */
  confirmed?: { address?: boolean; hours?: boolean; whatsapp?: boolean; yearsExperience?: boolean; deliveryArea?: boolean };
};
export const PHONE = COMPANY.phone;
export const EQUIPPED = COMPANY.equipped;
/** The name of the company's Instagram page, "@pro.billard", from its address. */
export const INSTAGRAM_NAME = COMPANY.instagram ? `@${COMPANY.instagram.replace(/\/+$/, '').split('/').pop()}` : '';

export const SITE_NAME = 'Pro Billard';

/** links: the entry also opens a list of these, below its own page (Accessoires). */
export interface NavItem { label: string; href: string; links?: NavItem[] }

export const SNOOKER_HREF = '/snooker';

export const MAIN_NAV: NavItem[] = [
  { label: 'Billard', href: '/billard' },
  /** /snooker is always built: "sur demande" until a snooker model is published. */
  { label: 'Snooker', href: SNOOKER_HREF },
  /** Its own page, and the list of what it holds. */
  { label: 'Accessoires', href: '/accessoires', links: [{ label: 'Billes de billard & snooker', href: '/billes' }, { label: 'Tapis de billard & snooker', href: '/tapis' }] },
  { label: 'Services', href: '/services' },
  { label: 'Réalisations', href: '/realisations' },
  { label: 'À propos', href: '/a-propos' },
];

export const SUPPORT_NAV: NavItem[] = [
  { label: 'Marques', href: '/marques' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Contact', href: '/contact' },
];

export const QUOTE_HREF = '/devis';

/** The main section a path belongs to, for aria-current. */
export function currentSection(pathname: string): string | undefined {
  const path = pathname.replace(/\/+$/, '') || '/';
  // The longest matching href wins, so a deeper href wins over a shorter one.
  return [...MAIN_NAV, ...SUPPORT_NAV]
    .filter((it) => path === it.href || path.startsWith(it.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/** Drops sample entries outside demo mode, so example content can never reach the real site. */
export function published<T extends { data: { sample?: boolean } }>(entries: T[]): T[] {
  return DEMO ? entries : entries.filter((e) => !e.data.sample);
}

export { telHref, whatsappHref } from './phone';

/** The table types a link can send with a quote request (its "projet" value), and the establishment types: see lib/quote.ts. */
import type { ClientTypeValue, QuoteProject } from './quote';
export type { ClientTypeValue, QuoteProject };

/** Quote page with a project (and a client type) chosen in advance. */
export function quoteHref(projet?: QuoteProject, type?: ClientTypeValue): string {
  const q = new URLSearchParams();
  if (projet) q.set('projet', projet);
  if (type) q.set('type', type);
  const qs = q.toString();
  return QUOTE_HREF + (qs ? '?' + qs : '');
}
