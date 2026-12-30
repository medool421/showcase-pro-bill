// The optional price and stock of a table, a ball set or a cloth, as the content gives them (see offer.ts).
import { z } from 'astro/zod';

export const STOCK = {
  'en-stock': { label: 'En stock', schema: 'InStock' },
  'sur-commande': { label: 'Sur commande', schema: 'BackOrder' },
  rupture: { label: 'Rupture de stock', schema: 'OutOfStock' },
} as const;

/** The fields in the content (Sanity: ../studio/schemas/shared.ts). The price is in dirhams, taxes included. */
export const offerFields = {
  price: z.number().positive().optional(),
  /** What the price is for, e.g. "pour une table 7FT". */
  priceFor: z.string().optional(),
  stock: z.enum(['en-stock', 'sur-commande', 'rupture']).optional(),
};

/** A table's: its sold-out state is `outOfStock`, which wins over `stock`. */
export const tableOfferFields = {
  price: offerFields.price,
  /** The price is the lowest one: "À partir de". */
  priceFrom: z.boolean().default(false),
  /** What the price holds or not, e.g. "Livraison et installation non comprises". */
  priceNote: z.string().optional(),
  stock: z.enum(['en-stock', 'sur-commande']).optional(),
};
export interface Offer { price?: number; priceFor?: string; priceFrom?: boolean; priceNote?: string; stock?: keyof typeof STOCK }
