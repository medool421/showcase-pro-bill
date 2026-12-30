// The price list (/admin/reglages) in categories: the tables, the services, the accessories. Everything is read from the names
// ("Table de pool Joy Q8, 9FT", "Porte-cannes mural"), so the database has no column for it.

export const feetOf = (name: string) => Number(/(\d+)\s*(?:FT|pieds)\b/i.exec(name)?.[1] ?? 0);

/** The accessories' categories. `start`: put before a name that does not say what it is ("Predator" in Cannes becomes "Canne Predator"). */
export const ACCESSORY_KINDS = [
  { key: 'cannes', title: 'Cannes', start: 'Canne ', test: /^(?:cannes?|queues?)(?!\p{L})/iu },
  { key: 'craies', title: 'Craies', start: 'Craie ', test: /^(?:(?:bo[iî]tes?|lots?|packs?) (?:de )?)?craies?(?!\p{L})/iu },
  { key: 'billes', title: 'Billes', start: 'Billes ', test: /^(?:(?:jeux?|sets?) (?:de )?)?billes?(?!\p{L})/iu },
  { key: 'tapis', title: 'Tapis', start: 'Tapis ', test: /^(?:tapis|draps?)(?!\p{L})/iu },
  { key: 'porte-cannes', title: 'Porte-cannes', start: 'Porte-cannes ', test: /^(?:portes?[- ]?(?:cannes?|queues?)|racks?|r[âa]teliers?)(?!\p{L})/iu },
  { key: 'autres', title: 'Autres accessoires', start: '', test: /^(?:accessoires?|triangles?|cadres?|housses?|b[âa]ches?|gants?|brosses?|[ée]clairages?|lampes?|luminaires?|lustres?|rallonges?|proc[ée]d[ée]s?|chevalets?|r[âa]teaux?|repose|tableaux?|poches?|mouches?)(?!\p{L})/iu },
] as const;
export type AccessoryKind = (typeof ACCESSORY_KINDS)[number]['key'];

/** The makes of snooker tables, in the order of the list. */
const SNOOKER_BRANDS = ['Rasson', 'Xing Pai'];
const SERVICE = /^(?:livraison|installation|transport|(?:d[ée])?montage|d[ée]placement|main d|r[ée]paration|r[ée]entoilage|remplacement|entretien|nettoyage|pose|service|location)/i;

/** Null for a table or a service. A name nothing is known about is an accessory, unless it has a table's size. */
export function accessoryKind(name: string): AccessoryKind | null {
  const kind = ACCESSORY_KINDS.find((k) => k.test.test(name));
  return kind ? kind.key : /^(?:table|snooker|billard)/i.test(name) || feetOf(name) || SERVICE.test(name) || SNOOKER_BRANDS.some((b) => name.toLowerCase().includes(b.toLowerCase())) ? null : 'autres';
}

/** The name an accessory gets when it is added in a category. */
export function nameIn(kind: AccessoryKind, name: string): string {
  const start = ACCESSORY_KINDS.find((k) => k.key === kind)!.start;
  return !name || !start || accessoryKind(name) === kind ? name : start + name;
}

/** A pack is a row of the price list too, named "Pack billard essentiel : 2 × Canne de billard + 1 × Triangle". */
export const packName = (title: string, items: string) => `${title} : ${items}`;
export function packOf(name: string): { title: string; items: string } | null {
  const m = /^(pack(?!\p{L})[^:]*?)\s*:\s*(.*)$/iu.exec(name);
  return m && { title: m[1], items: m[2] };
}

export interface PriceGroup<T> { title: string; accessory: AccessoryKind | null; items: T[] }

/** The pool tables by size, the snooker tables by make, the services, then the accessories. */
export function groupsOf<T extends { name: string }>(prices: T[]): PriceGroup<T>[] {
  const groups = new Map<string, PriceGroup<T> & { rank: number }>();
  for (const p of prices) {
    const accessory = accessoryKind(p.name), at = ACCESSORY_KINDS.findIndex((k) => k.key === accessory), feet = feetOf(p.name);
    const brand = SNOOKER_BRANDS.findIndex((b) => p.name.toLowerCase().includes(b.toLowerCase()));
    const [title, rank]: [string, number] = accessory ? [ACCESSORY_KINDS[at].title, 3000 + at]
      : SERVICE.test(p.name) ? ['Services', 2000]
        : /snooker/i.test(p.name) ? (brand < 0 ? ['Snooker, autres marques', 1999] : ['Snooker ' + SNOOKER_BRANDS[brand], 1000 + brand])
          : feet ? [`Billard ${feet}FT`, feet] : ['Autres tables', 999];
    if (!groups.has(title)) groups.set(title, { title, accessory, rank, items: [] });
    groups.get(title)!.items.push(p);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank);
}
