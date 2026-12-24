// What the PDF of a devis or a facture shows. The Worker makes this from the database, the admin's page draws it (client/devis-pdf.ts).

import type { Totals } from './money';

/** The company's details as printed. Copied into the devis when it is validated. */
export interface CompanyDetails {
  name: string; address: string; city: string; phone: string; email: string;
  rc: string; patente: string; tax_id: string; cnss: string; ice: string; bank: string; rib: string; color: string;
}

/** What a devis looks like until its company has a colour and a logo of its own in /admin/reglages: Pro Billard's. */
export const DEFAULT_COLOR = '#17130e';
export const DEFAULT_LOGO = '/logo-devis.jpg'; // made by scripts/build-logo.mjs
/** The 8-ball and star, above MARK_NAME in the footer. Another company has only its name there. */
export const markOf = (company: string) => (/pro\s*-?\s*billard/i.test(company) ? '/mark-devis.jpg' : '');
/** The name under that logo. */
export const MARK_NAME = 'Pro Billards SARL';

export interface DevisDoc {
  kind: 'devis' | 'facture';
  /** A facture's: "24/12/2026" or "à réception", "Bon de commande N° 125" (if there is one), "Virement". Empty on a devis. */
  due: string;
  reference: string;
  payment: string;
  /** "12/26" or "12/26 v2". Empty for a draft, which is then marked BROUILLON. */
  number: string;
  /** 28/11/2026 */
  date: string;
  /** Empty on a facture. */
  validUntil: string;
  company: CompanyDetails;
  /** Addresses of the images. The cachet's is empty when there is none. */
  logo: string;
  cachet: string;
  /** The footer's small logo. Empty: only the company's name is written. */
  mark: string;
  client: { name: string; ice: string; address: string; phone: string };
  totals: Totals;
  /** "REMISE 5 %", empty without one. */
  remiseLabel: string;
  terms: string;
  words: string;
}

/** The PDF's fonts hold the letters of Western Europe (Windows-1252): no Arabic, no emoji. */
const EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';

/** Composed accents and plain spaces, so text pasted from anywhere prints. */
export const printable = (s: string) => s.normalize('NFC').replace(/[\u00a0\u2000-\u200a\u202f\t]/g, ' ').replace(/[\u200b-\u200f\u2060\ufeff\ufe0f]/g, '').replace(/[\u2010\u2011\u2212]/g, '-');

/** The first characters of a text that the PDF cannot print. Empty when it can print all of it. */
export function unprintable(s: string): string {
  const bad = [...new Set(printable(s))].filter((c) => !(c === '\n' || (c >= ' ' && c <= '~') || (c >= '\u00a1' && c <= '\u00ff') || EXTRA.includes(c)));
  return bad.slice(0, 8).join('');
}
