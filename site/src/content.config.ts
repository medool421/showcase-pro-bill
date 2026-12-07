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

/** Billiard ranges and equipment categories: the two levels of the catalogue. */
const ranges = defineCollection({
  loader: file('src/content/ranges.json'),
  schema: z.object({
    name: z.string(),
    kind: z.enum(['billard', 'equipement']),
    order: z.number().int(),
    intro: z.string(),
    image: image.optional(),
  }),
});

const products = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/products' }),
  schema: z.object({
    name: z.string(),
    range: reference('ranges'),
    summary: z.string(),
    /** The one figure that sums the model up, shown large on its page. */
    keyFigure: spec.optional(),
    /** At most three, shown on the card. */
    keySpecs: z.array(spec).max(3),
    specSections: z.array(z.object({ title: z.string(), rows: z.array(spec).min(1) })).default([]),
    images: z.array(image).default([]),
    datasheet: z.object({ href: z.string(), meta: z.string() }).optional(),
    order: z.number().int().default(0),
    sample: z.boolean().default(false),
  }),
});

/** Installations, published only once the client has agreed to be named. */
const references = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/references' }),
  schema: z.object({
    venue: z.string(),
    clientType: z.string(),
    city: z.string(),
    year: z.number().int(),
    installed: z.string(),
    images: z.array(image).default([]),
    order: z.number().int().default(0),
    sample: z.boolean().default(false),
  }),
});

export const collections = { ranges, products, references };
