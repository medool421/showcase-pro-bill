/* The quote requests ("demandes") and their history. Applied once by hand in the Cloudflare D1 console (see README), */
/* and locally with: npm run db:local */

CREATE TABLE leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT, /* AUTOINCREMENT: the number of a deleted request is never given to another one */
  form_id TEXT NOT NULL UNIQUE, /* one per form filled in: the same form sent twice is refused here */
  created_at TEXT NOT NULL, /* all dates: ISO 8601, UTC */
  updated_at TEXT NOT NULL,
  source TEXT NOT NULL, /* site, telephone, whatsapp, autre (worker/leads.ts) */
  status TEXT NOT NULL, /* a_appeler, pas_de_reponse, en_cours, devis_envoye, accepte, perdu */
  societe TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT '',
  nom TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL, /* as typed, for display */
  phone_norm TEXT NOT NULL, /* 212612345678, to compare and search */
  email TEXT NOT NULL DEFAULT '',
  ville TEXT NOT NULL DEFAULT '',
  projets TEXT NOT NULL DEFAULT '', /* pool,snooker */
  modele TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  search TEXT NOT NULL DEFAULT '', /* names, city, email, model: lower case, no accents */
  notes TEXT NOT NULL DEFAULT '',
  notes_updated_at TEXT, /* apart from updated_at, which also moves on a status change */
  email_sent INTEGER NOT NULL DEFAULT 0 /* 1 once the email to the company has gone out */
);
CREATE INDEX leads_status ON leads (status, id);
CREATE INDEX leads_phone ON leads (phone_norm);
CREATE INDEX leads_email ON leads (email);

CREATE TABLE lead_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL REFERENCES leads (id) ON DELETE CASCADE,
  form_id TEXT UNIQUE, /* as in leads, empty when the event does not come from an admin form */
  at TEXT NOT NULL,
  kind TEXT NOT NULL, /* cree, appel, statut, notes */
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX lead_events_lead ON lead_events (lead_id, id);
