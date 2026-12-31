// /llms.txt: the company in one plain-text page for AI assistants (llmstxt.org), rebuilt from the same data as the site.
// A convention, not a standard: Google says it does not use it. It costs nothing and gives the others the facts in
// French and in English. State only what the site states.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { fullName, getCatalogue, getRealReferences, productHref, type Product } from '../lib/catalogue';
import { absolute, tableKind } from '../lib/seo';
import { COMPANY as c, DEMO, EQUIPPED, SITE_NAME } from '../lib/site';

export const GET: APIRoute = async () => {
  const { products, brands, brandOf } = await getCatalogue();
  const references = await getRealReferences();
  const groups = ['Billard au Maroc', 'Projet et devis', 'Livraison et installation', 'Entretien'];
  const faq = (await getCollection('faq')).filter((e) => !e.data.pending && e.data.answer)
    .sort((a, b) => groups.indexOf(a.data.group) - groups.indexOf(b.data.group) || a.data.order - b.data.order);
  const exclusive = brands.filter((b) => b.data.exclusive).map((b) => b.data.name);
  const names = brands.map((b) => b.data.name).join(', ');
  const cities = [...new Set(references.map((r) => r.data.city))];
  const link = (label: string, path: string, text?: string) => `- [${label}](${absolute(path)})${text ? `: ${text}` : ''}`;
  const table = (p: Product) => link(fullName(p, brandOf(p)), productHref(p), [tableKind(p), p.data.summary].filter(Boolean).join('. '));

  const lines = [
    `# ${SITE_NAME}`, '',
    `> ${SITE_NAME} vend, livre et installe des tables de billard et de snooker professionnelles à ${c.city} et partout au Maroc, pour les clubs, les salles de jeux, les cafés et les hôtels.`
      + (exclusive.length ? ` Distributeur officiel et exclusif de ${exclusive.join(' et ')} au Maroc.` : ''), '',
    `In English: ${SITE_NAME} sells, delivers and installs professional pool, snooker and heyball tables in ${c.city} and throughout Morocco, for clubs, game rooms, cafés and hotels.`
      + (exclusive.length ? ` It is the official and exclusive distributor of ${exclusive.join(' and ')} in Morocco.` : '') + ` Table brands: ${names}. Prices on request.`, '',
    '## Contact', '',
    ...(c.address.length ? [`- Adresse : ${c.address.join(', ')}, Maroc`] : []),
    ...(c.phone ? [`- Téléphone : ${c.phone}`] : []),
    ...(c.whatsapp ? [`- WhatsApp : ${c.whatsapp}`] : []),
    ...(c.email ? [`- E-mail : ${c.email}`] : []),
    ...(c.confirmed?.hours || DEMO ? c.hours.map((h) => `- ${h.days} : ${h.time}`) : []),
    link('Demander un devis', '/devis'), '',
    '## Pages principales', '',
    link('Tables de billard', '/billard'), link('Tables de snooker', '/snooker'), link(`Billard à ${c.city}`, '/billard-casablanca'),
    link('Accessoires', '/accessoires', 'billes et tapis de billard et de snooker'),
    link('Services', '/services', 'livraison, installation, mise à niveau, remplacement du tapis, entretien'),
    link('Réalisations', '/realisations'), link('Marques', '/marques'), link('Équiper un établissement', '/solutions'), link('Quelle table de billard choisir', '/quelle-table-de-billard-choisir'), link('Prix d’une table de billard au Maroc', '/prix-table-billard-maroc'), link('Dimensions des tables et des salles', '/dimensions-table-billard'), link('Questions fréquentes', '/faq'), '',
    '## Tables', '', ...products.filter((p) => !p.data.discontinued).map(table), '',
    ...(references.length ? ['## Clubs équipés au Maroc', '',
      `Plus de ${EQUIPPED.clubs} clubs équipés dans plus de ${EQUIPPED.cities} villes, et des tables déjà livrées ${EQUIPPED.abroad}. Quelques clubs du Maroc :`, '',
      ...cities.map((city) => `- ${city} : ${references.filter((r) => r.data.city === city).map((r) => r.data.venue).join(', ')}`), ''] : []),
    '## Questions fréquentes', '',
    ...faq.flatMap((e) => [`### ${e.data.question}`, '', e.data.answer, '']),
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
