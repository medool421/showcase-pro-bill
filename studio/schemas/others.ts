// Brands, balls, cloths and installations. Same fields as their collections in site/src/content.config.ts: change both
// together, and the query in site/scripts/lib/cms.mjs.
import { defineArrayMember, defineField, defineType } from 'sanity';
import { brandField, offerFields, orderField, photo, photos, slugField, spec } from './shared';

export const brand = defineType({
  name: 'brand', title: 'Marque', type: 'document',
  fields: [
    defineField({ name: 'name', title: 'Nom', type: 'string', validation: (r) => r.required() }),
    slugField('name'),
    defineField({ name: 'logo', title: 'Logo', type: 'image', description: 'Sur fond blanc ou transparent. Sans logo, le site écrit le nom de la marque.', options: { accept: 'image/png,image/jpeg,image/webp,image/svg+xml' } }),
    defineField({ name: 'logoColour', title: 'Garder les couleurs du logo', type: 'boolean', initialValue: false, description: 'Désactivé : le site redessine le logo en une seule couleur, claire ou foncée selon l’affichage.' }),
    defineField({ name: 'country', title: 'Pays', type: 'string' }),
    defineField({ name: 'categories', title: 'Ce que la marque fabrique', type: 'array', of: [defineArrayMember({ type: 'string' })], options: { layout: 'tags' }, description: 'Ex. : « Tables de pool ». Écrivez exactement « Billes de billard » pour que la marque apparaisse dans les billes.' }),
    defineField({ name: 'description', title: 'Présentation', type: 'text', rows: 6 }),
    defineField({ name: 'exclusive', title: 'Pro Billard est le distributeur exclusif au Maroc', type: 'boolean', initialValue: false }),
    defineField({ name: 'own', title: 'C’est notre propre marque', type: 'boolean', initialValue: false, description: 'Affiche « Notre marque, fabriquée au Maroc », et la marque sur la page Billard même sans table publiée.' }),
    orderField,
  ],
  preview: { select: { title: 'name', subtitle: 'country', media: 'logo' } },
});

export const ball = defineType({
  name: 'ball', title: 'Jeu de billes', type: 'document',
  fields: [
    defineField({ name: 'name', title: 'Nom', type: 'string', validation: (r) => r.required() }),
    slugField('name'),
    brandField,
    defineField({ name: 'game', title: 'Jeu', type: 'string', description: 'Ex. : « Pool anglais ».', validation: (r) => r.required() }),
    defineField({ name: 'summary', title: 'Présentation', type: 'text', rows: 3, validation: (r) => r.required() }),
    ...offerFields,
    photo('image', 'Photo', 'Le mieux : fond transparent (PNG ou WebP).'),
    defineField({ name: 'specs', title: 'Caractéristiques', type: 'array', of: [spec] }),
    orderField,
  ],
  preview: { select: { title: 'name', subtitle: 'brand.name', media: 'image' } },
});

export const cloth = defineType({
  name: 'cloth', title: 'Tapis', type: 'document',
  fields: [
    brandField,
    defineField({ name: 'description', title: 'Présentation', type: 'text', rows: 3 }),
    defineField({
      name: 'ranges', title: 'Tapis de la marque', type: 'array',
      of: [defineArrayMember({
        type: 'object', name: 'range', title: 'Tapis',
        fields: [
          defineField({ name: 'name', title: 'Nom', type: 'string', validation: (r) => r.required() }),
          defineField({ name: 'game', title: 'Jeu', type: 'string', description: '« Snooker », « Pool anglais »… ou « Snooker et pool » pour les deux. La page Tapis range le tapis d’après ce mot.' }),
          defineField({ name: 'note', title: 'Présentation', type: 'text', rows: 3, description: 'Une ou deux phrases : pour quel jeu, comment roule la bille.' }),
          ...offerFields,
          photo('image', 'Photo', 'Le mieux : fond transparent (PNG ou WebP).'),
          defineField({ name: 'specs', title: 'Caractéristiques', type: 'array', of: [spec] }),
          defineField({
            name: 'colours', title: 'Couleurs', type: 'array',
            of: [defineArrayMember({
              type: 'object', name: 'colour', title: 'Couleur',
              fields: [
                defineField({ name: 'name', title: 'Nom', type: 'string', validation: (r) => r.required() }),
                defineField({ name: 'hex', title: 'Code couleur', type: 'string', placeholder: '#1f6f4a', validation: (r) => r.regex(/^#[0-9a-fA-F]{6}$/, { name: 'code #rrggbb' }) }),
              ],
              preview: { select: { title: 'name', subtitle: 'hex' } },
            })],
          }),
        ],
      })],
    }),
    orderField,
  ],
  preview: { select: { title: 'brand.name', media: 'brand.logo' } },
});

export const installation = defineType({
  name: 'installation', title: 'Réalisation', type: 'document',
  fields: [
    defineField({ name: 'venue', title: 'Nom du club', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'city', title: 'Ville', type: 'string', description: 'Toujours écrite pareil : les clubs d’une même ville sont regroupés sur la carte.', validation: (r) => r.required() }),
    slugField((doc: any) => `${doc.venue ?? ''} ${doc.city ?? ''}`),
    defineField({ name: 'clientType', title: 'Type d’établissement', type: 'string', initialValue: 'Club', options: { list: ['Club', 'Café', 'Hôtel', 'Salle de jeux'] }, validation: (r) => r.required() }),
    defineField({ name: 'location', title: 'Position sur la carte', type: 'geopoint', description: 'Dans Google Maps, clic droit sur le club : les deux nombres sont la latitude et la longitude. Sans position, le club n’est pas sur la carte.',
      validation: (r) => r.custom((v: any) => !v || (v.lat >= 20 && v.lat <= 36.5 && v.lng >= -17.5 && v.lng <= -0.5) || 'Cette position n’est pas au Maroc. La longitude commence par un signe moins.') }),
    defineField({ name: 'maps', title: 'Lien Google Maps', type: 'url' }),
    defineField({ name: 'instagram', title: 'Lien Instagram', type: 'url' }),
    photo('logo', 'Logo', 'Carré de préférence : il s’affiche dans un rond.'),
    photos('Deux ou trois photos de la salle.'),
    defineField({ name: 'installed', title: 'Tables installées', type: 'string', description: 'Ex. : « 7 tables Rasson Ironman, 8 tables Supreme Match ». Une étiquette par virgule.' }),
    defineField({ name: 'year', title: 'Année', type: 'number', initialValue: () => new Date().getFullYear(), description: 'Non affichée, sert au classement.', validation: (r) => r.required().integer() }),
    orderField,
  ],
  preview: { select: { title: 'venue', subtitle: 'city', media: 'logo' } },
});
