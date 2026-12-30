// Content collections. Tables, brands, balls, cloths and installations are edited in Sanity (../studio) once sanity.json
// has a project ID: scripts/pull-content.mjs then writes them to src/content-cms before each build, and they are read
// there. Without one, they are read in src/content. The FAQ and the Solutions pages always live in src/content.
// The shapes match ../studio/schemas: change both together. Entries marked `sample: true` are placeholders: they show
// only in demo mode (see src/lib/site.ts) and must be replaced by the real catalogue and confirmed references.
import { existsSync } from 'node:fs';
import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { offerFields, tableOfferFields } from './lib/offer-fields';

const DIR = existsSync('src/content-cms/products') ? 'src/content-cms' : 'src/content';

const image = z.object({
  src: z.string(),
  alt: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** True for a photo with a transparent background (a cut-out product shot): its frame shows no colour behind it. */
  cutout: z.boolean().optional(),
});

/** A table's photo, with its cloth's layer when it has its own (see clothTint) and the colour the cloth has on it. */
const tableImage = image.extend({ tint: z.string().optional(), clothColour: z.string().optional() });

const spec = z.object({ label: z.string(), value: z.string() });

/** The four client types the site names. Add one only once a real client of that type exists. */
const clientType = z.enum(['Hôtel', 'Salle de jeux', 'Café', 'Club']);

/** The kinds of table the catalogue lists. A type gets its filter and its category page once one product of it is published. */
export const tableType = z.enum(['pool', 'snooker']);

/** Whether the table takes a coin mechanism: fitted as standard, available as an option, or not available. */
export const coinMechanism = z.enum(['serie', 'option', 'non']);

/**
 * The spec fields every product page lists, all optional. A value the company has not given stays empty and the site
 * is left out of the page ("À confirmer" in demo mode): fill one in only from the company or the manufacturer's official site, never from memory.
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

/** One professional table. The catalogue groups products by type, size and brand: "Pool 7FT Rasson". */
const products = defineCollection({
  loader: glob({ pattern: '*.json', base: `./${DIR}/products` }),
  schema: z.object({
    /** The model name without the brand: "Apollo". */
    name: z.string(),
    brand: reference('brands'),
    type: tableType,
    /** Nominal size in feet: 7 for a 7-foot pool table. */
    sizeFeet: z.number().int().positive(),
    /** The maker no longer builds it: the card says so, and the brand intro leaves it out. */
    discontinued: z.boolean().default(false),
    /** One or two sentences, only once the company has supplied them. */
    summary: z.string().optional(),
    /** At most three, shown on the card. */
    keySpecs: z.array(spec).max(3).default([]),
    compare: compare.default({}),
    coinMechanism: coinMechanism.optional(),
    /** How the coin mechanism takes payment, shown on the "Monnayeur" line instead of the label above: "Jeton ou argent". */
    coinModes: z.array(z.enum(['jeton', 'argent'])).min(1).optional(),
    /** The kind of coin mechanism offered: "mécanique" is added to the line ("En option, mécanique"). */
    coinKind: z.enum(['mecanique', 'electronique']).optional(),
    /** The full datasheet on the product page, grouped. */
    specSections: z.array(z.object({ title: z.string(), rows: z.array(spec).min(1) })).default([]),
    images: z.array(tableImage).default([]),
    datasheet: z.object({ href: z.string(), meta: z.string() }).optional(),
    /** Without a price, the table is "Sur devis". */
    ...tableOfferFields,
    /** The line next to the quote button. Defaults to "Sur devis, selon la finition et la quantité" without a price, to nothing with one. */
    quoteNote: z.string().optional(),
    /** A "Best-seller" badge on the product's card and page. */
    bestSeller: z.boolean().default(false),
    /** A "Rupture de stock" badge on the product's card and page; the quote button stays. */
    outOfStock: z.boolean().default(false),
    /** Cloth colour preview on the product page: a layer in public/ (the cloth's shading in grey, transparent elsewhere,
        same 4:3 framing as the first photo) and the colour the photo shows. The other photos carry their own layer
        (images[].tint); so does the first one when `src` is absent. */
    clothTint: z.object({
      src: z.string().optional(),
      /** The colours offered: "standard" (CLOTH_COLOURS) or "us", the American pool colours (CLOTH_COLOURS_US). */
      palette: z.enum(['standard', 'us']).default('standard'),
      /** The id, in that palette, of the colour the photo shows. */
      default: z.string(),
    }).optional(),
    order: z.number().int().default(0),
    sample: z.boolean().default(false),
  }),
});

/** Installations, published only once the client has agreed to be named. */
const references = defineCollection({
  loader: glob({ pattern: '*.json', base: `./${DIR}/references` }),
  schema: z.object({
    venue: z.string(),
    clientType,
    city: z.string(),
    year: z.number().int(),
    installed: z.string(),
    images: z.array(image).default([]),
    /** The venue's own logo and Instagram page, shown with it under the Réalisations map. */
    logo: image.optional(),
    instagram: z.string().url().optional(),
    /** Its page on Google Maps, for directions. */
    maps: z.string().url().optional(),
    /** Where the venue is, for its pin on the Réalisations map (decimal degrees). Without it, no pin. */
    location: z.object({ lat: z.number().min(20).max(36.5), lng: z.number().min(-17.5).max(-0.5) }).optional(),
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
 * logo: a PNG (transparent background) or a vector SVG in src/assets/brands/, written "brands/rasson.png" (one
 * colour is enough: the site redraws it in ivory). Until the file exists, leave logo out and set logoNote to
 * "logo à fournir": the site shows the brand name as a wordmark instead. colour: true shows the logo in its own
 * colours instead, for a shaded logo that one colour would make unreadable. scripts/build-brand-logo.mjs makes either
 * kind from the brand's image.
 */
const brands = defineCollection({
  loader: file(`${DIR}/brands.json`),
  schema: z.object({
    name: z.string(),
    country: z.string().optional(),
    categories: z.array(z.string()).default([]),
    description: z.string().optional(),
    /** Pro Billard is the brand's exclusive dealer in Morocco: a badge says so on its pages and cards. */
    exclusive: z.boolean().default(false),
    /** Pro Billard's own brand: a badge says so, and it is listed on /billard even before its tables are published. */
    own: z.boolean().default(false),
    logo: z.object({
      src: z.string().regex(/^brands\/(cms\/)?[\w-]+\.(png|svg)$/, 'Un fichier PNG ou SVG dans src/assets/brands/'),
      alt: z.string(),
      colour: z.boolean().default(false),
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
    group: z.enum(['Billard au Maroc', 'Projet et devis', 'Livraison et installation', 'Entretien']),
    question: z.string(),
    answer: z.string().default(''),
    link: z.object({ label: z.string(), href: z.string() }).optional(),
    order: z.number().int(),
    pending: z.boolean().default(false),
  }),
});

/**
 * The cloths a client can choose for a table, shown on /tapis. Each range is one cloth, with its page (/tapis/<brand>/<name>). To add a brand: add it
 * to brands.json (with its logo), then one entry here with its ranges. A colour's hex is only the swatch on screen;
 * leave it out until the brand's colour card gives it, and the swatch shows the name alone.
 */
const cloths = defineCollection({
  loader: file(`${DIR}/cloths.json`),
  schema: z.object({
    brand: reference('brands'),
    /** One or two sentences on the brand's cloths, only once the company has supplied them. */
    description: z.string().optional(),
    ranges: z.array(z.object({
      name: z.string(),
      /** The game the cloth is for, e.g. "Snooker". */
      game: z.string().optional(),
      /** One or two sentences: what the cloth is for, how it plays. */
      note: z.string().optional(),
      /** From the maker only (weight, wool, ball speed). */
      specs: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
      image: z.object({ src: z.string(), alt: z.string(), width: z.number(), height: z.number(), cutout: z.boolean().optional() }).optional(),
      colours: z.array(z.object({
        name: z.string(),
        hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Une couleur #rrggbb').optional(),
      })).default([]),
      ...offerFields,
    })).default([]),
    order: z.number().int().default(0),
  }),
});

/**
 * Billiard ball sets, shown on /billes, grouped by brand. Specs only from the manufacturer's official site; a photo is
 * a "photos/billes/..." file (cutout: true when its background is transparent).
 */
const balls = defineCollection({
  loader: file(`${DIR}/balls.json`),
  schema: z.object({
    brand: reference('brands'),
    name: z.string(),
    /** The game the set is for, e.g. "Pool anglais". */
    game: z.string(),
    summary: z.string(),
    ...offerFields,
    specs: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    image: z.object({ src: z.string(), alt: z.string(), width: z.number(), height: z.number(), cutout: z.boolean().optional() }).optional(),
    order: z.number().int().default(0),
  }),
});

export const collections = { products, references, solutions, brands, faq, cloths, balls };
