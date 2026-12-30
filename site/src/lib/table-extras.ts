// What a table is sold with, on a devis or a facture: its cloth, its balls, other accessories. They are optional, have no
// price of their own (the table's includes them), and are saved in the line's label: "Table de pool Rasson Ironman, 7FT,
// avec tapis CPBA Competition + billes Aramith Casino, pool anglais + 4 queues". So the client's page shows them and the
// database needs nothing more. The PDF lists them on a page of their own (client/devis-pdf.ts). Used by the form's script too
// (client/devis.ts).

import { accessoryKind, feetOf } from './price-groups';

/** A cloth or a set of balls of the site, by the game it is for. `feet`: the table sizes it is for. Empty: all. */
export interface ExtraChoice { name: string; snooker: boolean; billard: boolean; feet: number[] }

/** The two with a list of their own. Each word also starts the item in the label. */
export const EXTRAS = ['tapis', 'billes'] as const;
export type Extra = (typeof EXTRAS)[number];
/** /admin-assets/accessoires.json (src/pages/admin-assets/accessoires.json.ts). */
export type ExtraChoices = Record<Extra, ExtraChoice[]>;
/** What was chosen with a table. Empty: nothing. */
export type TableExtras = Record<Extra | 'autres', string>;

const WITH = ', avec ', AND = ' + ';

/** Tables have their size in their name. A cloth or balls of the price list are not tables, even with a size. */
export const isTable = (name: string) => feetOf(name) > 0 && !accessoryKind(name);

/** The label is this table's, alone or with its accessories. */
export const isLabelOf = (label: string, table: string) => label === table || (isTable(table) && label.startsWith(table + WITH));

/** The cloths or the balls made for that table: same game, same size. */
export const choicesFor = (table: string, all: ExtraChoice[]) => {
  const feet = feetOf(table), snooker = /snooker/i.test(table);
  return all.filter((c) => (snooker ? c.snooker : c.billard) && (!c.feet.length || c.feet.includes(feet)));
};

/** A line's table, apart from what it is sold with (null: nothing, or not a table). */
export function splitLabel(label: string): { table: string; extras: TableExtras | null } {
  const i = label.indexOf(WITH), table = i < 0 ? label : label.slice(0, i);
  return i < 0 || !isTable(table) ? { table: label, extras: null } : { table, extras: extrasOf(label, table) };
}

/** "4 queues + 1 triangle", one by one. */
export const listOf = (autres: string) => autres.split('+').map((s) => s.trim()).filter(Boolean);

/** The price list's own cloths and balls, besides the site's. A name that says no game or no size is for all. */
export const ownChoice = (name: string): ExtraChoice => ({
  name: name.replace(/^(?:tapis|draps?|(?:(?:jeux?|sets?) (?:de )?)?billes?)\s+/i, ''),
  snooker: /snooker/i.test(name) || !/billard|pool/i.test(name), billard: /billard|pool/i.test(name) || !/snooker/i.test(name),
  feet: feetOf(name) ? [feetOf(name)] : [],
});

/** The parts in one text, as in a pack. */
export const textOf = (x: TableExtras) => [...EXTRAS.map((k) => x[k] && `${k} ${x[k]}`), x.autres].filter(Boolean).join(AND);

/** A pack of /admin/reglages. Its title says the tables it is for: "Pack snooker", "Pack billard 7FT". */
export interface PackChoice extends ExtraChoice { items: string }
export const packChoice = ({ title, items }: { title: string; items: string }): PackChoice => ({ ...ownChoice(title), name: title, items });

/** The table's accessories with that pack: its cloth and balls only if it has some, its other accessories in place of the others. */
export function withPack(now: TableExtras, items: string): TableExtras {
  const pack = partsOf(items);
  return { tapis: pack.tapis || now.tapis, billes: pack.billes || now.billes, autres: pack.autres };
}

/** Adds one of an accessory: "1 × Canne de snooker", then "2 × Canne de snooker". */
export function addOne(autres: string, name: string): string {
  const items = listOf(autres), i = items.findIndex((s) => s === name || s.replace(/^\d+ × /, '') === name);
  if (i < 0) items.push('1 × ' + name);
  else items[i] = `${(parseInt(items[i], 10) || 1) + 1} × ${name}`;
  return items.join(AND);
}

export function labelWith(table: string, x: TableExtras): string {
  const items = textOf(x);
  return table + (items && WITH + items);
}

export const extrasOf = (label: string, table: string) => partsOf(label.slice(table.length + WITH.length));

/** "tapis CPBA Competition + 2 × Canne de billard", in its parts. */
export function partsOf(text: string): TableExtras {
  const items = text.split('+').map((s) => s.trim()).filter(Boolean);
  const take = (k: Extra) => {
    const i = items.findIndex((s) => s.startsWith(k + ' '));
    return i < 0 ? '' : items.splice(i, 1)[0].slice(k.length + 1);
  };
  return { tapis: take('tapis'), billes: take('billes'), autres: items.join(AND) };
}
