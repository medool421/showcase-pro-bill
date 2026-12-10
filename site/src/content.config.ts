// Content collections. The shapes match the Sanity schema planned for later, so swapping the loaders for a
// Sanity loader keeps every page unchanged. Entries marked `sample: true` are placeholders: they show only in
// demo mode (see src/lib/site.ts) and must be replaced by the real catalogue and confirmed references.
import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

const image = z.object({
  src: z.string(),
  alt: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

const spec = z.object({ label: z.string(), value: z.string() });

/** The four client types the site names. Add one only once a real client of that type exists. */
const clientType = z.enum(['Hôtel', 'Salle de jeux', 'Café', 'Club']);

/** The kinds of table the catalogue lists. A type gets its filter and its category page once one product of it is published. */
export const tableType = z.enum(['pool', 'snooker']);

/** Whether the table takes a coin mechanism: fitted as standard, available as an option, or not available. */
export const coinMechanism = z.enum(['serie', 'option', 'non']);

/**
 * The fields the comparison table shows, all optional. A value the company has not given stays empty and the site
 * shows "À confirmer": never fill one in from memory or from another site.
 */
const compare = z.object({
  playingSurface: z.string(),
  outerSize: z.string(),
  slate: z.string(),
  cushions: z.string(),
  cloth: z.string(),
  ballReturn: z.string(),
  weight: z.string(),
}).partial();

/** One professional table. The catalogue groups products by type, size and brand: "Pool 7 pieds Rasson". */
const products = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/products' }),
  schema: z.object({
    /** The model name without the brand: "Apollo". */
    name: z.string(),
    brand: reference('brands'),
    type: tableType,
    /** Nominal size in feet: 7 for a 7-foot pool table. */
    sizeFeet: z.number().int().positive(),
    /** One or two sentences, only once the company has supplied them. */
    summary: z.string().optional(),
    /** At most three, shown on the card. */
    keySpecs: z.array(spec).max(3).default([]),
    compare: compare.default({}),
    coinMechanism: coinMechanism.optional(),
    /** The full datasheet on the product page, grouped. */
    specSections: z.array(z.object({ title: z.string(), rows: z.array(spec).min(1) })).default([]),
    images: z.array(image).default([]),
    datasheet: z.object({ href: z.string(), meta: z.string() }).optional(),
    /** The line next to the quote button. Defaults to "Sur devis, selon la finition et la quantité". */
    quoteNote: z.string().optional(),
    order: z.number().int().default(0),
    sample: z.boolean().default(false),
  }),
});

/** Installations, published only once the client has agreed to be named. */
const references = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/references' }),
  schema: z.object({
    venue: z.string(),
    clientType,
    city: z.string(),
    year: z.number().int(),
    installed: z.string(),
    images: z.array(image).default([]),
    order: z.number().int().default(0),
    sample: z.boolean().default(false),
  }),
});

/** One short Solutions page per client type, with only the references of that type. */
const solutions = defineCollection({
  loader: file('src/content/solutions.json'),
  schema: z.object({
    name: z.string(),
    clientType,
    /** The value the quote form uses for this type. */
    formType: z.enum(['hotel', 'salle', 'cafe', 'club']),
    order: z.number().int(),
    intro: z.string(),
    needs: z.array(z.object({ title: z.string(), text: z.string() })).min(1),
    /** A common set-up for this kind of venue, as advice rather than a promise. */
    typical: z.string(),
    image: image.optional(),
  }),
});

/**
 * Brands the company distributes, shown in the home page's "Marques" section and on /marques.
 * logo: an SVG in src/assets/brands/, written "brands/rasson.svg" (one colour is enough: the site redraws it in
 * ivory). Until the file exists, leave logo out and set logoNote to "logo à fournir": the site shows the brand name
 * as a wordmark instead.
 */
const brands = defineCollection({
  loader: file('src/content/brands.json'),
  schema: z.object({
    name: z.string(),
    country: z.string().optional(),
    categories: z.array(z.string()).default([]),
    description: z.string().optional(),
    website: z.url().optional(),
    logo: z.object({
      src: z.string().regex(/^brands\/[\w-]+\.svg$/, 'Un fichier SVG dans src/assets/brands/'),
      alt: z.string(),
    }).optional(),
    logoNote: z.literal('logo à fournir').optional(),
    order: z.number().int().default(0),
    sample: z.boolean().default(false),
  }),
});

/** Questions and answers. An entry marked pending has no confirmed answer yet: it shows only in demo mode. */
const faq = defineCollection({
  loader: file('src/content/faq.json'),
  schema: z.object({
    group: z.enum(['Projet et devis', 'Livraison et installation', 'Entretien']),
    question: z.string(),
    answer: z.string().default(''),
    link: z.object({ label: z.string(), href: z.string() }).optional(),
    order: z.number().int(),
    pending: z.boolean().default(false),
  }),
});

export const collections = { products, references, solutions, brands, faq };
