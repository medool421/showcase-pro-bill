// Site-wide settings and navigation. Everything here is French; Arabic and English come later.

/** Demo mode: shows the sample-content notice, includes entries marked `sample`, and simulates the quote form without an endpoint. Off with PUBLIC_DEMO_MODE=false. */
export const DEMO = import.meta.env.PUBLIC_DEMO_MODE !== 'false';
/** Where the quote form posts its JSON. Empty until the serverless function exists. */
export const QUOTE_ENDPOINT: string = import.meta.env.PUBLIC_QUOTE_ENDPOINT || '';
import company from '../data/company.json';

/** Company details from src/data/company.json. Empty fields are not shown: never invent a value. */
export const COMPANY = company as {
  city: string; phone: string; whatsapp: string; email: string; instagram?: string;
  address: string[]; hours: { days: string; time: string }[]; mapUrl: string;
  /** The home hero photo. Without it the hero shows the table drawing. */
  heroPhoto?: { src: string; srcPortrait?: string; alt: string; width: number; height: number };
  /** Not shown anywhere until confirmed marks them true. */
  yearsExperience?: number | null; deliveryArea?: string | null;
  /** Facts the company has checked. Unconfirmed ones are marked in demo mode and left out of the live home page. */
  confirmed?: { address?: boolean; hours?: boolean; whatsapp?: boolean; yearsExperience?: boolean; deliveryArea?: boolean };
};
export const PHONE = COMPANY.phone;

export const SITE_NAME = 'Pro Billard';

/** links: the entry opens a list of these instead of being a plain link (Accessoires). */
export interface NavItem { label: string; href: string; links?: NavItem[] }

export const SNOOKER_HREF = '/snooker';

export const MAIN_NAV: NavItem[] = [
  { label: 'Billard', href: '/billard' },
  /** /snooker is always built: "sur demande" until a snooker model is published. */
  { label: 'Snooker', href: SNOOKER_HREF },
  /** A list, not a page: its href only marks the menu as current on the accessory pages. */
  { label: 'Accessoires', href: '/billes', links: [{ label: 'Billes de billard', href: '/billes' }, { label: 'Tapis de billard', href: '/tapis' }] },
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

/** French phone number to a tel: href. */
export function telHref(phone: string): string {
  return 'tel:' + phone.replace(/[^+\d]/g, '');
}

/** Moroccan number to a WhatsApp link (06… becomes 2126…). */
export function whatsappHref(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return 'https://wa.me/' + (digits.startsWith('0') ? '212' + digits.slice(1) : digits);
}

/** The table types the quote form offers to tick (its "projet" field), and the establishment types: see lib/quote.ts. */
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
