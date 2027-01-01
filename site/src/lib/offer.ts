// The price and the stock of a table, a ball set or a cloth, both optional: without a price it stays "Sur devis". They show on the
// card, on the product's page, and in the structured data Google reads to write the price and "En stock" under a result.
// Google accepts them only when the page shows the same, so both come from here.
import { absolute, BUSINESS_ID, type JsonLd } from './seo';
import { STOCK, type Offer } from './offer-fields';

export { STOCK, type Offer };

/** "1 200 DH", or undefined without a price. */
export const priceText = ({ price }: Offer) => price && `${price.toLocaleString('fr-FR', { minimumFractionDigits: price % 1 ? 2 : 0 }).replace(/\s/g, '\u00a0')}\u00a0DH`;

/** On a card: "550 DH", or "Dès 750 DH" when it is a lowest price, or for one size or use only (the page says which). */
export const cardPrice = (o: Offer) => (o.price && (o.priceFor || o.priceFrom) ? `Dès ${priceText(o)}` : priceText(o));

/** What a price holds or not, to follow it in a sentence: ", livraison et installation comprises à Casablanca", or nothing. */
export const noteAfter = ({ priceNote }: Offer) => (priceNote ? `, ${priceNote[0].toLowerCase()}${priceNote.slice(1).replace(/\.$/, '')}` : '');

/** The lowest price of a list, "dès 550 DH", or "sur devis" when none has one. */
export function fromPrice(offers: Offer[]) {
  const prices = offers.flatMap((o) => o.price ?? []);
  return prices.length ? `dès ${priceText({ price: Math.min(...prices) })}` : 'sur devis';
}

/** A table's price and stock: "Rupture de stock" wins over the rest. */
export const tableOffer = ({ price, priceFrom, priceNote, stock, outOfStock }: Omit<Offer, 'priceFor'> & { outOfStock: boolean }): Offer =>
  ({ price, priceFrom, priceNote, stock: outOfStock ? 'rupture' : stock });

/** The offer for Google. A lowest price must not pass for the exact one: it goes in an AggregateOffer. */
export const offersLd = (o: Offer, href: string): JsonLd => ({
  url: absolute(href), priceCurrency: 'MAD', itemCondition: 'https://schema.org/NewCondition',
  ...(o.priceFrom ? { '@type': 'AggregateOffer', lowPrice: o.price } : { '@type': 'Offer', price: o.price }),
  ...(o.stock && { availability: `https://schema.org/${STOCK[o.stock].schema}` }),
  seller: { '@id': BUSINESS_ID },
});

/** The product for Google, only with a price: it refuses a Product without one. The page layout adds the photo. */
export const offerLd = (o: Offer, p: { name: string; description?: string; brand: string; href: string }): JsonLd[] => (o.price ? [{
  '@type': 'Product', name: p.name, url: absolute(p.href),
  ...(p.description && { description: p.description + (o.priceFor ? ` Prix ${o.priceFor}.` : '') }),
  brand: { '@type': 'Brand', name: p.brand },
  offers: offersLd(o, p.href),
}] : []);
