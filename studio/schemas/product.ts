// A table. Same fields as the `products` collection in site/src/content.config.ts: change both together, and the query
// in site/scripts/lib/cms.mjs.
import { defineArrayMember, defineField, defineType } from 'sanity';
import { brandField, orderField, photos, slugField, spec, tableOfferFields } from './shared';

const COMPARE = [
  ['playingSurface', 'Surface de jeu', 'Ex. 1,98 × 0,99 m'],
  ['outerSize', 'Encombrement', 'Ex. 2,24 × 1,25 m'],
  ['slate', 'Ardoise', 'Ex. 1 pièce, 19 mm'],
  ['cushions', 'Bandes', 'Profil et caoutchouc'],
  ['cloth', 'Drap', 'Matière et coloris'],
  ['ballReturn', 'Retour des billes', 'Ex. retour central'],
  ['weight', 'Poids', 'Ex. environ 300 kg'],
];
const noCoin = ({ document }: any) => !['serie', 'option'].includes(document?.coinMechanism);

export const product = defineType({
  name: 'product', title: 'Table', type: 'document',
  groups: [{ name: 'main', title: 'Essentiel', default: true }, { name: 'specs', title: 'Fiche technique' }, { name: 'more', title: 'Options' }],
  fields: [
    defineField({ name: 'name', title: 'Modèle', type: 'string', group: 'main', description: 'Sans la marque : « Apollo ».', validation: (r) => r.required() }),
    { ...brandField, group: 'main' },
    { ...slugField(async (doc: any, { getClient }: any) => {
      const brand = doc.brand?._ref ? await getClient({ apiVersion: '2025-02-19' }).fetch('*[_id == $id][0].slug.current', { id: doc.brand._ref }) : '';
      return `${brand ?? ''} ${doc.name ?? ''}`;
    }), group: 'main' },
    { ...photos('La première est la photo principale ; les suivantes s’affichent sur la page de la table. Le mieux : fond transparent (PNG ou WebP), 2000 px de large ou plus. Le site recadre lui-même les photos à fond transparent.'), group: 'main' },
    defineField({ name: 'summary', title: 'Présentation', type: 'text', rows: 3, group: 'main', description: 'Une ou deux phrases.' }),
    defineField({ name: 'type', title: 'Type', type: 'string', group: 'main', options: { list: [{ title: 'Pool', value: 'pool' }, { title: 'Snooker', value: 'snooker' }], layout: 'radio' }, validation: (r) => r.required() }),
    defineField({ name: 'sizeFeet', title: 'Taille (pieds)', type: 'number', group: 'main', description: '7 pour une table 7FT.', validation: (r) => r.required().integer().positive() }),
    ...tableOfferFields.map((f) => ({ ...f, group: 'main' })),
    defineField({ name: 'bestSeller', title: 'Best-seller', type: 'boolean', group: 'main', initialValue: false, description: 'Affiche le badge. Le grand bandeau de l’accueil est réglé à la main pour certaines tables seulement.' }),
    defineField({ name: 'outOfStock', title: 'Rupture de stock', type: 'boolean', group: 'main', initialValue: false }),
    { ...orderField, group: 'main' },

    defineField({ name: 'keySpecs', title: 'Caractéristiques sur la carte (3 au plus)', type: 'array', group: 'specs', of: [spec], validation: (r) => r.max(3) }),
    defineField({
      name: 'compare', title: 'Caractéristiques principales', type: 'object', group: 'specs',
      description: 'Laissez vide ce qui n’est pas confirmé par la marque.',
      fields: COMPARE.map(([name, title, placeholder]) => defineField({ name, title, type: 'string', placeholder })),
    }),
    defineField({
      name: 'specSections', title: 'Fiche technique détaillée', type: 'array', group: 'specs',
      of: [defineArrayMember({
        type: 'object', name: 'specSection', title: 'Groupe',
        fields: [
          defineField({ name: 'title', title: 'Titre du groupe', type: 'string', validation: (r) => r.required() }),
          defineField({ name: 'rows', title: 'Lignes', type: 'array', of: [spec], validation: (r) => r.required().min(1) }),
        ],
      })],
    }),

    defineField({ name: 'discontinued', title: 'N’est plus fabriquée', type: 'boolean', group: 'more', initialValue: false }),
    defineField({ name: 'coinMechanism', title: 'Monnayeur', type: 'string', group: 'more', options: { list: [{ title: 'De série', value: 'serie' }, { title: 'En option', value: 'option' }, { title: 'Non disponible', value: 'non' }], layout: 'radio' } }),
    defineField({ name: 'coinKind', title: 'Type de monnayeur', type: 'string', group: 'more', hidden: noCoin, options: { list: [{ title: 'Mécanique', value: 'mecanique' }, { title: 'Électronique', value: 'electronique' }], layout: 'radio' } }),
    defineField({ name: 'coinModes', title: 'Paiement', type: 'array', group: 'more', hidden: noCoin, of: [defineArrayMember({ type: 'string' })], options: { list: [{ title: 'Jeton', value: 'jeton' }, { title: 'Argent', value: 'argent' }] } }),
    defineField({ name: 'quoteNote', title: 'Mention près du bouton « Demander un devis »', type: 'string', group: 'more', placeholder: 'Sur devis, selon la finition et la quantité' }),
    defineField({ name: 'datasheet', title: 'Fiche technique (PDF)', type: 'file', group: 'more', options: { accept: 'application/pdf' } }),
    // `src` is a cloth layer drawn to fit one exact photo (site/public/tapis/), `photo` that photo's fingerprint. Any other
    // photo uses the one drawn for it in site/scripts/cloth-layers/, or one the site makes (site/scripts/lib/table-photo.mjs).
    defineField({
      name: 'clothTint', title: 'Aperçu des couleurs du tapis', type: 'object', group: 'more', readOnly: true, hidden: ({ value }) => !value,
      description: 'Réglage technique. Pour une nouvelle photo, le site retrouve le tapis tout seul s’il est gris ou de couleur vive (bleu, vert, turquoise) et si le fond est transparent. Avec un tapis noir, ou quand le site n’est pas sûr, la photo s’affiche sans le choix des couleurs.',
      fields: ['src', 'palette', 'default', 'photo'].map((name) => defineField({ name, type: 'string' })),
    }),
  ],
  orderings: [{ title: 'Ordre d’affichage', name: 'order', by: [{ field: 'order', direction: 'asc' }] }],
  preview: { select: { title: 'name', subtitle: 'brand.name', media: 'images.0' } },
});
