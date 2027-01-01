// The questions of src/content/faq.json, for /faq and /llms.txt. An answer can hold {prix-tapis} or {prix-billes}:
// the lowest price shown on the site, "dès 750 DH", or {exemple-table}: the table with the lowest price, as a sentence (nothing when
// no table shows one). So the answers follow Sanity. People and AI assistants look for the figure.
import { getCollection } from 'astro:content';
import { getBallBrands } from './balls';
import { getClothBrands } from './cloths';
import { getPricedTables } from './catalogue';
import { cardPrice, fromPrice, noteAfter, tableOffer } from './offer';

export async function getFaq() {
  const [table] = await getPricedTables();
  const prices: Record<string, string> = {
    'prix-tapis': fromPrice((await getClothBrands()).flatMap((g) => g.cloths)),
    'prix-billes': fromPrice((await getBallBrands()).flatMap((g) => g.sets).map((s) => s.data)),
    'exemple-table': table ? `Par exemple, notre ${table.name}, table de ${table.kind} ${table.size}, est ${table.product.data.priceFrom ? 'disponible' : 'à'} ${String(cardPrice(tableOffer(table.product.data))).replace('Dès', 'dès')}${noteAfter(table.product.data)}. ` : '',
  };
  return (await getCollection('faq')).map((e) => ({ ...e, data: { ...e.data, answer: e.data.answer.replace(/\{([\w-]+)\}/g, (all, key) => prices[key] ?? all) } }));
}
