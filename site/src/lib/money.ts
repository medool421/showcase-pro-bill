// The devis's amounts: totals, format, and the total in words. Shared by the Cloudflare Worker (which decides) and the
// admin's page (which shows the totals while typing), so no imports. Every amount is a whole number of centimes.

export type PriceMode = 'ttc' | 'ht';
export type RemiseType = 'dh' | 'pct';

/** One line as typed: `price` is the unit price, TTC or HT depending on the devis. */
export interface LineInput { label: string; qty: number; price: number }
/** No longer offered on a new devis; the ones validated with a remise still show it. `value`: centimes for "dh", hundredths of a percent for "pct" (7,5 % is 750). */
export interface Remise { type: RemiseType; value: number }

/** `qty` is 0 only on the services' line made by printedLines. */
export interface DevisLine { label: string; qty: number; unitHt: number; totalHt: number }
export interface Totals {
  lines: DevisLine[];
  /** Sum of the lines, before the remise. */
  grossHt: number;
  remiseHt: number;
  /** grossHt - remiseHt. */
  ht: number;
  tva: number;
  /** Always ht + tva. */
  ttc: number;
}

/** The services with a field of their own on a draft. Each is saved as a plain line with this label (the delivery's may name its city); the devis shows them together (printedLines). */
export const SERVICES = [['livraison', 'Livraison'], ['installation', 'Installation']] as const;
export type ServiceKey = (typeof SERVICES)[number][0];

export const TVA_PERCENT = 20;
export const MAX_PRICE = 1_000_000_000; // 10 000 000 DH
export const MAX_QTY = 999;
export const MAX_LINES = 60;
/** Longest text of a line, in characters: a table and everything it is sold with. */
export const MAX_LABEL = 400;

/** TTC to HT at 20 %, to the nearest centime. */
export const toHt = (ttc: number) => Math.round((ttc * 5) / 6);
/** HT to TTC at 20 %, to the nearest centime. */
export const toTtc = (ht: number) => Math.round((ht * 6) / 5);

/**
 * The devis's totals.
 * TTC prices: the total is exactly the agreed TTC, and the HT is that total without its 20 %. Rounding every unit price can
 * leave the lines a few centimes away from it: spreadCentimes corrects them, so the page still adds up line by line.
 * `perUnit`: how it was done before (rounded unit price times the quantity, the TVA being what remains), for the devis
 * validated then and those with a remise.
 * HT prices: the remise comes off the HT, and the TVA is 20 % of the rest.
 */
export function computeTotals(input: LineInput[], mode: PriceMode, remise: Remise, perUnit = false): Totals {
  const lines = input.map(({ label, qty, price }) => {
    const unitHt = mode === 'ttc' ? toHt(price) : price;
    return { label, qty, unitHt, totalHt: unitHt * qty };
  });
  const typed = input.reduce((n, l) => n + l.price * l.qty, 0);
  if (mode === 'ttc' && !remise.value && !perUnit) spreadCentimes(lines, input, toHt(typed));
  const grossHt = lines.reduce((n, l) => n + l.totalHt, 0);
  const off = remise.type === 'pct' ? Math.round((typed * remise.value) / 10_000) : remise.value;
  if (mode === 'ttc') {
    const ttc = typed - off;
    const remiseHt = toHt(off);
    const ht = grossHt - remiseHt;
    return { lines, grossHt, remiseHt, ht, tva: ttc - ht, ttc };
  }
  const ht = grossHt - off;
  const tva = Math.round((ht * TVA_PERCENT) / 100);
  return { lines, grossHt, remiseHt: off, ht, tva, ttc: ht + tva };
}

/** Makes the lines' totals add up to `ht`: each is rounded once, then a few take one centime, first those of several units, never one that is offered. */
function spreadCentimes(lines: DevisLine[], input: LineInput[], ht: number): void {
  lines.forEach((l, i) => { l.totalHt = toHt(input[i].price * l.qty); });
  let gap = ht - lines.reduce((n, l) => n + l.totalHt, 0);
  for (const l of lines.filter((x) => x.totalHt > 0).sort((a, b) => Number(b.qty > 1) - Number(a.qty > 1) || b.totalHt - a.totalHt)) {
    if (!gap) break;
    l.totalHt += Math.sign(gap);
    gap -= Math.sign(gap);
  }
  for (const l of lines) if (l.qty === 1) l.unitHt = l.totalHt;
}

/** The label of a delivery to a city: "Livraison à Agadir". */
export const deliveryTo = (city: string) => 'Livraison' + (city && ' à ' + city);

/** Takes the services' own lines out of a devis's lines, with the delivery's city. The last one counts when a label comes twice. */
export function splitServices<T extends { label: string; qty: number }>(all: T[]): { lines: T[]; city: string } & Partial<Record<ServiceKey, T>> {
  const lines = [...all];
  const take = (test: RegExp) => {
    const i = lines.findLastIndex((l) => l.qty === 1 && test.test(l.label));
    return i < 0 ? undefined : lines.splice(i, 1)[0];
  };
  const livraison = take(/^Livraison(?: à .+)?$/), installation = take(/^Installation$/);
  return { lines, livraison, installation, city: livraison?.label.slice(deliveryTo(' ').length - 1) ?? '' };
}

/** The lines as the devis shows them: the services share the last one, "Livraison et installation à Agadir", whose quantity is 0 (shown as "-"). */
export function printedLines(all: DevisLine[]): DevisLine[] {
  const { lines, livraison, installation, city } = splitServices(all);
  if (!livraison && !installation) return all;
  const total = (livraison?.totalHt ?? 0) + (installation?.totalHt ?? 0);
  const name = livraison && installation ? 'Livraison et installation' : livraison ? 'Livraison' : 'Installation';
  return [...lines, { label: name + (city && ' à ' + city), qty: 0, unitHt: total, totalHt: total }];
}

/** What stops these totals from being sent, in French. Empty when they are fine. */
export function totalsProblem(t: Totals): string {
  if (!t.lines.length) return 'Ajoutez au moins une ligne.';
  if (t.ttc < 0 || t.ht < 0) return 'Le total est négatif.';
  if (t.ttc === 0) return 'Le total est de 0 DH.';
  return '';
}

/** 8333333 → "83 333.33", as on the company's factures. `space` separates the thousands. */
export function formatAmount(centimes: number, space = ' '): string {
  const n = Math.abs(centimes);
  const whole = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+$)/g, space);
  return (centimes < 0 ? '-' : '') + whole + '.' + String(n % 100).padStart(2, '0');
}

/** The same amount as someone would type it: "55000", "45833.33". */
export const plainAmount = (centimes: number) => String(Math.floor(centimes / 100)) + (centimes % 100 ? '.' + String(centimes % 100).padStart(2, '0') : '');

/** 750 → "7,5 %". */
export const formatPercent = (hundredths: number) => String(hundredths / 100).replace('.', ',') + ' %';

/**
 * A typed amount in centimes: "55000", "55 000", "55.000", "45 833,33". Null when it is not an amount.
 * A separator followed by three digits marks thousands; followed by one or two, the centimes.
 */
export function parseAmount(text: string): number | null {
  const s = text.replace(/\s|dhs?\.?$|mad$/gi, '');
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s) ?? /^(\d{1,3}(?:[.,]\d{3})+)(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const n = Number(m[1].replace(/[.,]/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(n) ? n : null;
}

// --- In words --------------------------------------------------------------------------------------------------------

const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

/** 1 to 99. `last`: nothing follows, so "quatre-vingts" takes its s. */
function below100(n: number, last: boolean): string {
  if (n < 20) return UNITS[n];
  if (n < 70) return TENS[Math.floor(n / 10)] + (n % 10 === 0 ? '' : n % 10 === 1 ? ' et un' : '-' + UNITS[n % 10]);
  if (n < 80) return n === 71 ? 'soixante et onze' : 'soixante-' + UNITS[n - 60];
  return n === 80 ? (last ? 'quatre-vingts' : 'quatre-vingt') : 'quatre-vingt-' + UNITS[n - 80];
}

function below1000(n: number, last: boolean): string {
  const h = Math.floor(n / 100), rest = n % 100;
  if (!h) return below100(rest, last);
  return (h === 1 ? 'cent' : UNITS[h] + (rest || !last ? ' cent' : ' cents')) + (rest ? ' ' + below100(rest, last) : '');
}

/** A whole number in French words, up to 999 999 999 999. */
export function inWords(n: number): string {
  if (n === 0) return UNITS[0];
  const parts: string[] = [];
  for (const [size, name] of [[1_000_000_000, 'milliard'], [1_000_000, 'million']] as const) {
    const k = Math.floor(n / size) % 1000;
    // "milliard" and "million" are nouns: "quatre-vingts millions" keeps its s.
    if (k) parts.push(below1000(k, true) + ' ' + name + (k > 1 ? 's' : ''));
  }
  const thousands = Math.floor(n / 1000) % 1000, rest = n % 1000;
  // "mille" is not a noun: "quatre-vingt mille", "deux cent mille".
  if (thousands) parts.push(thousands === 1 ? 'mille' : below1000(thousands, false) + ' mille');
  if (rest) parts.push(below1000(rest, true));
  return parts.join(' ');
}

/** 10000000 → "Cent mille dirhams". */
export function amountInWords(centimes: number): string {
  const dh = Math.floor(centimes / 100), c = centimes % 100;
  // "un million de dirhams", but "un million deux cent mille dirhams".
  const dirhams = inWords(dh) + (dh >= 1_000_000 && dh % 1_000_000 === 0 ? ' de' : '') + (dh > 1 ? ' dirhams' : ' dirham');
  const cents = c ? inWords(c) + (c > 1 ? ' centimes' : ' centime') : '';
  const text = dh || !c ? dirhams + (cents && ' et ' + cents) : cents;
  return text[0].toUpperCase() + text.slice(1);
}
