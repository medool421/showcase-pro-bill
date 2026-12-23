/* The devis: the companies that issue them, the price list, the devis and their PDFs. Applied once by hand in the */
/* Cloudflare D1 console, before the push that needs it (see README), and locally with: npm run db:local */
/* Every amount is a whole number of centimes. */

CREATE TABLE companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '', /* "Casablanca, le 28/11/2026" */
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '', /* clients' replies go there */
  rc TEXT NOT NULL DEFAULT '',
  patente TEXT NOT NULL DEFAULT '',
  tax_id TEXT NOT NULL DEFAULT '', /* IF */
  cnss TEXT NOT NULL DEFAULT '',
  ice TEXT NOT NULL DEFAULT '',
  bank TEXT NOT NULL DEFAULT '',
  rib TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#0f4d2a',
  validity_days INTEGER NOT NULL DEFAULT 10,
  terms TEXT NOT NULL DEFAULT '',
  first_number INTEGER NOT NULL DEFAULT 1, /* the first devis number, in first_year only: every other year starts at 1 */
  first_year INTEGER NOT NULL DEFAULT 0,
  logo_id INTEGER, /* company_images */
  cachet_id INTEGER
);

CREATE TABLE company_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id TEXT NOT NULL UNIQUE,
  company_id INTEGER NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  data TEXT NOT NULL /* JPEG, base64. Never changed: a new image is a new row, so an old devis keeps the one it was made with */
);

CREATE TABLE price_list (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id TEXT UNIQUE,
  name TEXT NOT NULL,
  price INTEGER, /* TTC. Empty: typed on each devis */
  position INTEGER NOT NULL DEFAULT 1000,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE devis (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id TEXT NOT NULL UNIQUE,
  lead_id INTEGER REFERENCES leads (id) ON DELETE SET NULL, /* a deleted request keeps its numbered devis; its drafts are deleted by worker/leads.ts */
  company_id INTEGER NOT NULL REFERENCES companies (id),
  previous_id INTEGER REFERENCES devis (id) ON DELETE SET NULL, /* the version this one replaces */
  state TEXT NOT NULL, /* brouillon, valide, remplace */
  year INTEGER, /* year and number: empty until validated */
  number INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  issued_at TEXT,
  sent_at TEXT,
  first_seen_at TEXT, /* when the client first opened the link */
  client_name TEXT NOT NULL DEFAULT '',
  client_ice TEXT NOT NULL DEFAULT '',
  client_address TEXT NOT NULL DEFAULT '',
  client_phone TEXT NOT NULL DEFAULT '',
  client_email TEXT NOT NULL DEFAULT '',
  price_mode TEXT NOT NULL DEFAULT 'ttc', /* ttc, ht: how the prices in lines were typed */
  validity_days INTEGER NOT NULL DEFAULT 10,
  terms TEXT NOT NULL DEFAULT '',
  remise_type TEXT NOT NULL DEFAULT 'dh', /* dh (centimes), pct (hundredths of a percent) */
  remise_value INTEGER NOT NULL DEFAULT 0,
  lines TEXT NOT NULL DEFAULT '[]', /* JSON: [{ label, qty, price }] */
  total_ht INTEGER NOT NULL DEFAULT 0,
  total_tva INTEGER NOT NULL DEFAULT 0,
  total_ttc INTEGER NOT NULL DEFAULT 0,
  token TEXT UNIQUE, /* the client's private link, given at validation */
  company TEXT, /* JSON: the company's details and image ids as they were at validation */
  search TEXT NOT NULL DEFAULT '' /* client name, phone, email: lower case, no accents */
);
CREATE UNIQUE INDEX devis_number ON devis (company_id, year, number, version);
CREATE UNIQUE INDEX devis_one_draft ON devis (previous_id) WHERE state = 'brouillon' AND previous_id IS NOT NULL;
CREATE INDEX devis_lead ON devis (lead_id);

CREATE TABLE devis_pdfs (
  devis_id INTEGER PRIMARY KEY REFERENCES devis (id) ON DELETE CASCADE,
  pdf TEXT NOT NULL /* base64 */
);

CREATE TABLE devis_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  devis_id INTEGER NOT NULL REFERENCES devis (id) ON DELETE CASCADE,
  form_id TEXT UNIQUE,
  at TEXT NOT NULL,
  kind TEXT NOT NULL, /* valide, whatsapp, partage, email, vu */
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX devis_events_devis ON devis_events (devis_id, id);

/* The models on the site, without prices: they are typed in /admin/reglages. The discontinued one starts hidden. */
INSERT INTO price_list (name, position, active) VALUES
  ('Table de pool Rasson Apollo II, 7FT', 10, 1),
  ('Table de pool Rasson Vanquish, 7FT', 20, 1),
  ('Table de pool Rasson Ironman, 7FT', 30, 1),
  ('Table de pool Rasson Apollo, 7FT', 40, 0),
  ('Table de pool Supreme Winner, 7FT', 50, 1),
  ('Table de pool Supreme Match, 7FT', 60, 1),
  ('Table de pool Rasson OX II, 9FT', 70, 1),
  ('Table de pool Joy Q8, 9FT', 80, 1),
  ('Table de pool Joy Q7, 9FT', 90, 1),
  ('Table de snooker Rasson Magnum II, 12FT', 100, 1),
  ('Table de snooker Rasson Strong II, 12FT', 110, 1),
  ('Table de snooker Rasson Sword II, 12FT', 120, 1),
  ('Table de snooker Xing Pai S101-12S, 12FT', 130, 1),
  ('Table de snooker Xing Pai S105-12S, 12FT', 140, 1),
  ('Table de snooker Xing Pai S106-12S, 12FT', 150, 1),
  ('Table de snooker Xing Pai S107-10S, 10FT', 160, 1);
