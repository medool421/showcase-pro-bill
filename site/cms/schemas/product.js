// Sanity schema for a product, ready for when the CMS is set up. It matches the `products` collection in
// src/content.config.ts field for field, so swapping the JSON loader for a Sanity loader changes no page.
// Plain objects (no import), so this file needs nothing installed until the Sanity studio exists.

const COMPARE_FIELDS = [
  ['playingSurface', 'Surface de jeu', 'Ex. 1,98 × 0,99 m'],
  ['outerSize', 'Encombrement', 'Ex. 2,24 × 1,25 m'],
  ['slate', 'Ardoise', 'Ex. 1 pièce, 19 mm'],
  ['cushions', 'Bandes', 'Profil et caoutchouc'],
  ['cloth', 'Drap', 'Matière et coloris'],
  ['ballReturn', 'Retour des billes', 'Ex. retour central'],
  ['weight', 'Poids', 'Ex. environ 300 kg'],
];

const spec = {
  type: 'object',
  fields: [
    { name: 'label', title: 'Libellé', type: 'string', validation: (r) => r.required() },
    { name: 'value', title: 'Valeur', type: 'string', validation: (r) => r.required() },
  ],
  preview: { select: { title: 'label', subtitle: 'value' } },
};

export const product = {
  name: 'product',
  title: 'Table',
  type: 'document',
  fields: [
    { name: 'name', title: 'Modèle', type: 'string', description: 'Sans la marque : « Apollo ».', validation: (r) => r.required() },
    { name: 'slug', title: 'Adresse', type: 'slug', options: { source: (doc) => `${doc.brand?._ref ?? ''}-${doc.name ?? ''}` }, validation: (r) => r.required() },
    { name: 'brand', title: 'Marque', type: 'reference', to: [{ type: 'brand' }], validation: (r) => r.required() },
    {
      name: 'type', title: 'Type', type: 'string', validation: (r) => r.required(),
      options: { list: [{ title: 'Pool', value: 'pool' }, { title: 'Snooker', value: 'snooker' }], layout: 'radio' },
      description: 'Le filtre et la page du type apparaissent dès qu’une table de ce type est publiée.',
    },
    { name: 'sizeFeet', title: 'Taille (pieds)', type: 'number', validation: (r) => r.required().integer().positive() },
    { name: 'summary', title: 'Présentation', type: 'text', rows: 3, description: 'Une ou deux phrases, seulement à partir d’informations fournies.' },
    { name: 'keySpecs', title: 'Caractéristiques clés (carte)', type: 'array', of: [spec], validation: (r) => r.max(3) },
    {
      name: 'compare', title: 'Comparatif', type: 'object',
      description: 'Laissez vide ce qui n’est pas confirmé : le site affiche « À confirmer ». Ne recopiez jamais une valeur d’un autre site.',
      fields: COMPARE_FIELDS.map(([name, title, placeholder]) => ({ name, title, type: 'string', placeholder })),
    },
    {
      name: 'coinMechanism', title: 'Monnayeur', type: 'string',
      options: { list: [{ title: 'De série', value: 'serie' }, { title: 'En option', value: 'option' }, { title: 'Non disponible', value: 'non' }], layout: 'radio' },
      description: 'Vide = « À confirmer ».',
    },
    {
      name: 'specSections', title: 'Fiche technique détaillée', type: 'array',
      of: [{ type: 'object', fields: [
        { name: 'title', title: 'Groupe', type: 'string', validation: (r) => r.required() },
        { name: 'rows', title: 'Lignes', type: 'array', of: [spec], validation: (r) => r.min(1) },
      ] }],
    },
    {
      name: 'images', title: 'Photos', type: 'array',
      of: [{ type: 'image', options: { hotspot: true }, fields: [{ name: 'alt', title: 'Description', type: 'string', validation: (r) => r.required() }] }],
      description: 'Photos réelles uniquement. Tant qu’un modèle du groupe n’en a pas, le site montre le dessin de la table.',
    },
    { name: 'datasheet', title: 'Fiche technique (PDF)', type: 'file', options: { accept: 'application/pdf' } },
    {
      name: 'quoteNote', title: 'Mention près du bouton « Demander un devis »', type: 'string',
      placeholder: 'Sur devis, selon la finition et la quantité',
    },
    { name: 'order', title: 'Ordre', type: 'number', initialValue: 0 },
  ],
  preview: { select: { title: 'name', subtitle: 'brand.name' } },
};
