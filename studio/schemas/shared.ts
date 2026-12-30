import { defineArrayMember, defineField } from 'sanity';

export const slugify = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The page's address. It becomes a file name and a link on the site: small letters, digits and hyphens only. */
export const slugField = (source: any) => defineField({
  name: 'slug', title: 'Adresse de la page', type: 'slug',
  description: 'Cliquez sur « Générer ». Ne la changez plus ensuite : les liens déjà partagés ne marcheraient plus.',
  options: { source, slugify, maxLength: 80 },
  validation: (r) => r.required().custom((v: any) => !v?.current || /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.current) || 'Seulement des lettres minuscules, des chiffres et des tirets'),
});

export const orderField = defineField({ name: 'order', title: 'Ordre d’affichage', type: 'number', initialValue: 50, description: 'Le plus petit numéro s’affiche en premier.', validation: (r) => r.integer() });

const altField = defineField({
  name: 'alt', title: 'Description de la photo', type: 'string', description: 'Pour Google et les personnes malvoyantes. Ex. : « Table de pool Rasson Apollo II, vue de trois quarts ».',
  validation: (r) => r.custom((v, ctx) => !(ctx.parent as any)?.asset || !!v || 'Décrivez la photo en quelques mots'),
});

export const photo = (name: string, title: string, description?: string) =>
  defineField({ name, title, description, type: 'image', options: { hotspot: true, accept: 'image/jpeg,image/png,image/webp' }, fields: [altField] });

export const photos = (description: string) => defineField({
  name: 'images', title: 'Photos', type: 'array', description,
  of: [defineArrayMember({ type: 'image', options: { hotspot: true, accept: 'image/jpeg,image/png,image/webp' }, fields: [altField] })],
});

/** The price and the stock of a ball set or a cloth (site/src/lib/offer-fields.ts). Without a price the site says "Sur devis". */
export const offerFields = [
  defineField({ name: 'price', title: 'Prix TTC, en DH', type: 'number', description: 'Le vrai prix de vente, sans espace : 1200. Il s’affiche sur le site et dans Google. Vide : « Sur devis ».', validation: (r) => r.positive() }),
  defineField({ name: 'priceFor', title: 'Ce prix est pour', type: 'string', description: 'Pour un tapis, écrivez « pour une table 7FT ». Vide pour un jeu de billes.' }),
  defineField({ name: 'stock', title: 'Disponibilité', type: 'string', description: 'À tenir à jour : Google peut retirer l’affichage si ce n’est pas vrai.',
    options: { list: [{ title: 'En stock', value: 'en-stock' }, { title: 'Sur commande', value: 'sur-commande' }, { title: 'Rupture de stock', value: 'rupture' }], layout: 'radio' } }),
];

/** The price and the stock of a table (tableOfferFields in site/src/lib/offer-fields.ts). "Rupture de stock" is its own field. */
const noPrice = ({ document }: any) => !document?.price;
export const tableOfferFields = [
  defineField({ name: 'price', title: 'Prix, en DH', type: 'number', description: 'Facultatif. Le vrai prix de vente, taxes comprises, sans espace : 35000. Il s’affiche sur le site et peut s’afficher dans Google. Vide : « Sur devis ».', validation: (r) => r.positive() }),
  defineField({ name: 'priceFrom', title: 'Afficher « À partir de »', type: 'boolean', initialValue: false, hidden: noPrice, description: 'À cocher si le prix change selon la finition ou les options. Écrivez alors le prix le plus bas.' }),
  defineField({ name: 'priceNote', title: 'Précision sous le prix', type: 'string', hidden: noPrice, placeholder: 'Livraison et installation non comprises' }),
  defineField({ name: 'stock', title: 'Disponibilité', type: 'string', hidden: ({ document }) => !!document?.outOfStock, description: 'Facultatif. À tenir à jour. Si la table est épuisée, cochez « Rupture de stock ».',
    options: { list: [{ title: 'En stock', value: 'en-stock' }, { title: 'Sur commande', value: 'sur-commande' }], layout: 'radio' } }),
];

/** One line of a datasheet: "Poids" / "225 kg". */
export const spec = defineArrayMember({
  type: 'object', name: 'spec', title: 'Ligne',
  fields: [
    defineField({ name: 'label', title: 'Libellé', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'value', title: 'Valeur', type: 'string', validation: (r) => r.required() }),
  ],
  preview: { select: { title: 'label', subtitle: 'value' } },
});

export const brandField = defineField({ name: 'brand', title: 'Marque', type: 'reference', to: [{ type: 'brand' }], validation: (r) => r.required() });
