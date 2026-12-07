// Site-wide settings and navigation. Everything here is French; Arabic and English come later.

/** Demo mode: shows the sample-content notice, includes entries marked `sample`, and simulates the quote form without an endpoint. Off with PUBLIC_DEMO_MODE=false. */
export const DEMO = import.meta.env.PUBLIC_DEMO_MODE !== 'false';
/** Where the quote form posts its JSON. Empty until the serverless function exists. */
export const QUOTE_ENDPOINT: string = import.meta.env.PUBLIC_QUOTE_ENDPOINT || '';
/** The company's phone number. Empty until confirmed: never invent one. */
export const PHONE: string = import.meta.env.PUBLIC_PHONE || '';

export const SITE_NAME = 'L’Univers du Billard';

export interface NavItem { label: string; href: string }

export const MAIN_NAV: NavItem[] = [
  { label: 'Tables', href: '/tables' },
  { label: 'Solutions', href: '/solutions' },
  { label: 'Sur-mesure', href: '/sur-mesure' },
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
  if (path.startsWith('/equipements')) return '/tables';
  return [...MAIN_NAV, ...SUPPORT_NAV].find((it) => path === it.href || path.startsWith(it.href + '/'))?.href;
}

/** Drops sample entries outside demo mode, so example content can never reach the real site. */
export function published<T extends { data: { sample?: boolean } }>(entries: T[]): T[] {
  return DEMO ? entries : entries.filter((e) => !e.data.sample);
}

/** French phone number to a tel: href. */
export function telHref(phone: string): string {
  return 'tel:' + phone.replace(/[^+\d]/g, '');
}
