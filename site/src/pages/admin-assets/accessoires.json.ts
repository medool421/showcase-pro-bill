// The cloths and the balls the admin offers with a table (client/devis.ts): those of /tapis and /billes, so one added in
// Sanity is in the lists after the next build. Public like the rest of /admin-assets: it says nothing the site does not.
import { getBallBrands } from '../../lib/balls';
import { clothsByTable, getClothBrands } from '../../lib/cloths';
import type { ExtraChoices } from '../../lib/table-extras';

export async function GET() {
  const brands = await getClothBrands();
  const { snooker, billard } = clothsByTable(brands);
  const names = (groups: typeof brands) => new Set(groups.flatMap((g) => g.cloths.map((c) => c.fullName)));
  const forSnooker = names(snooker), forBillard = names(billard);
  const list: ExtraChoices = {
    tapis: brands.flatMap((g) => g.cloths).map((c) => ({
      name: c.fullName,
      snooker: forSnooker.has(c.fullName),
      billard: forBillard.has(c.fullName),
      feet: [...(c.specs.find((s) => s.label === 'Tables')?.value ?? '').matchAll(/(\d+)\s*FT/gi)].map((m) => Number(m[1])),
    })),
    billes: (await getBallBrands()).flatMap(({ brand, sets }) => sets.map(({ data }) => {
      const game = (data.game ?? '').toLowerCase(), snooker = game.includes('snooker');
      return { name: data.name.includes(brand.data.name) ? data.name : `${brand.data.name} ${data.name}`, snooker, billard: !snooker || /pool|billard/.test(game), feet: [] };
    })),
  };
  return new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
