/* The client's order number (bon de commande), printed on the facture when there is one. Applied once by hand in the */
/* Cloudflare D1 console, after 0003. Until then the factures work as before, without that field. */
ALTER TABLE factures ADD COLUMN order_number TEXT NOT NULL DEFAULT '';
