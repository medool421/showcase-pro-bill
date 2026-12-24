/* The factures, their payments and their PDFs. Applied once by hand in the Cloudflare D1 console (see README), and */
/* locally with: npm run db:local. Until then the rest of /admin works, and Factures says it is not switched on. */
/* Every amount is a whole number of centimes. */

CREATE TABLE factures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id TEXT NOT NULL UNIQUE,
  devis_id INTEGER REFERENCES devis (id) ON DELETE SET NULL, /* empty: written without a devis */
  company_id INTEGER NOT NULL REFERENCES companies (id),
  state TEXT NOT NULL, /* brouillon, valide, annulee */
  year INTEGER, /* year and number: empty until validated */
  number INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  issued_at TEXT,
  sent_at TEXT,
  client_name TEXT NOT NULL DEFAULT '',
  client_ice TEXT NOT NULL DEFAULT '',
  client_address TEXT NOT NULL DEFAULT '',
  client_phone TEXT NOT NULL DEFAULT '',
  client_email TEXT NOT NULL DEFAULT '',
  price_mode TEXT NOT NULL DEFAULT 'ttc', /* as in devis */
  due_days INTEGER NOT NULL DEFAULT 0, /* 0: due on receipt */
  payment_method TEXT NOT NULL DEFAULT '', /* printed on the facture */
  terms TEXT NOT NULL DEFAULT '',
  remise_type TEXT NOT NULL DEFAULT 'dh', /* only from an old devis that had one */
  remise_value INTEGER NOT NULL DEFAULT 0,
  lines TEXT NOT NULL DEFAULT '[]', /* JSON: [{ label, qty, price }] */
  total_ht INTEGER NOT NULL DEFAULT 0,
  total_tva INTEGER NOT NULL DEFAULT 0,
  total_ttc INTEGER NOT NULL DEFAULT 0,
  token TEXT UNIQUE, /* the client's private link, given at validation */
  company TEXT, /* JSON: the company's details and image ids as they were at validation */
  search TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX factures_number ON factures (company_id, year, number);
/* A devis is billed once; a cancelled facture may be replaced. */
CREATE UNIQUE INDEX factures_devis ON factures (devis_id) WHERE state <> 'annulee' AND devis_id IS NOT NULL;

CREATE TABLE facture_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id TEXT NOT NULL UNIQUE,
  facture_id INTEGER NOT NULL REFERENCES factures (id) ON DELETE CASCADE,
  day TEXT NOT NULL, /* 2026-12-24 */
  amount INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT ''
);
CREATE INDEX facture_payments_facture ON facture_payments (facture_id);

CREATE TABLE facture_pdfs (
  facture_id INTEGER PRIMARY KEY REFERENCES factures (id) ON DELETE CASCADE,
  pdf TEXT NOT NULL /* base64 */
);

CREATE TABLE facture_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  facture_id INTEGER NOT NULL REFERENCES factures (id) ON DELETE CASCADE,
  form_id TEXT UNIQUE,
  at TEXT NOT NULL,
  kind TEXT NOT NULL, /* valide, whatsapp, partage, email, paiement, retrait, annule */
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX facture_events_facture ON facture_events (facture_id, id);
