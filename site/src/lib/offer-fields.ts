// The optional price and stock of a ball set or a cloth, as the content gives them (see offer.ts).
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
export interface Offer { price?: number; priceFor?: string; stock?: keyof typeof STOCK }
