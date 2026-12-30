// The devis in the D1 database (migrations/0002_devis.sql): companies, price list, devis, their PDFs and history.
// Same rules as leads.ts: bound parameters only, and a form sent twice is refused by its form_id.
// A devis is a draft until validated. It then has a number, a private link and a copy of the company's details, and
// nothing in it changes any more: changing it means a new version.

import { normalizePhone } from '../src/lib/phone';
import { computeTotals, formatPercent, amountInWords, printedLines, type LineInput, type PriceMode, type Remise, type RemiseType, type Totals } from '../src/lib/money';
import { DEFAULT_LOGO, markOf, type CompanyDetails, type DevisDoc } from '../src/lib/devis-doc';
import { fold, once, phoneSearch, PAGE_SIZE, type Database, type Lead } from './leads';

// --- Companies -----------------------------------------------------------------------------------------------------

export interface CompanyForm extends CompanyDetails { validity_days: number; terms: string; first_number: number }
export interface Company extends CompanyForm { id: number; first_year: number; logo_id: number | null; cachet_id: number | null }
/** What a validated devis keeps of its company. */
export interface CompanyCopy extends CompanyDetails { logo_id: number | null; cachet_id: number | null }

export const DETAILS = ['name', 'address', 'city', 'phone', 'email', 'rc', 'patente', 'tax_id', 'cnss', 'ice', 'bank', 'rib', 'color'] as const;
const FORM = [...DETAILS, 'validity_days', 'terms', 'first_number'] as const;

export const listCompanies = async (db: Database) => (await db.prepare('SELECT * FROM companies ORDER BY id').all<Company>()).results;
export const getCompany = (db: Database, id: number) => db.prepare('SELECT * FROM companies WHERE id = ?').bind(id).first<Company>();

export async function saveCompany(db: Database, formId: string, id: number | null, c: CompanyForm): Promise<number> {
  const now = new Date().toISOString();
  const values = FORM.map((k) => c[k]);
  if (id !== null) {
    // The first number counts from the year it is set. Saving the page without touching it changes nothing.
    await db.prepare(`UPDATE companies SET ${FORM.map((k) => k + ' = ?').join(', ')}, first_year = CASE WHEN first_number = ? THEN first_year ELSE ? END, updated_at = ? WHERE id = ?`)
      .bind(...values, c.first_number, yearOf(now), now, id).run();
    return id;
  }
  await once(db, [
    db.prepare(`INSERT INTO companies (form_id, created_at, updated_at, first_year, ${FORM.join(', ')}) VALUES (?, ?, ?, ?, ${FORM.map(() => '?').join(', ')})`)
      .bind(formId, now, now, yearOf(now), ...values),
  ]);
  return (await db.prepare('SELECT id FROM companies WHERE form_id = ?').bind(formId).first<{ id: number }>())!.id;
}

export type ImageKind = 'logo' | 'cachet';

/** Saves a logo or cachet as a new row, or takes the current one off (`data` null). Older devis keep theirs. */
export async function setImage(db: Database, formId: string, companyId: number, kind: ImageKind, data: string | null): Promise<void> {
  const column = kind === 'logo' ? 'logo_id' : 'cachet_id';
  if (data === null) {
    await db.prepare(`UPDATE companies SET ${column} = NULL WHERE id = ?`).bind(companyId).run();
    return;
  }
  await once(db, [
    db.prepare('INSERT INTO company_images (form_id, company_id, created_at, data) VALUES (?, ?, ?, ?)').bind(formId, companyId, new Date().toISOString(), data),
    db.prepare(`UPDATE companies SET ${column} = (SELECT id FROM company_images WHERE form_id = ?) WHERE id = ?`).bind(formId, companyId),
  ]);
}

export const getImage = async (db: Database, id: number) => (await db.prepare('SELECT data FROM company_images WHERE id = ?').bind(id).first<{ data: string }>())?.data ?? null;

// --- Price list ----------------------------------------------------------------------------------------------------

/** `price`: TTC in centimes, null when it is typed on each devis. */
export interface PriceItem { id: number; name: string; price: number | null; active: number }

/** The accessories the list starts with. Each is added once: its form_id stays, so a renamed or hidden one does not come back. */
const FIRST_ACCESSORIES = ['Canne de billard', 'Canne de snooker', 'Boîte de craie', 'Porte-cannes', 'Triangle', 'Brosse à tapis', 'Housse de protection'];
/** The packs it starts with. Their content is only a proposal, to be changed in /admin/reglages. */
const FIRST_PACKS = [
  'Pack billard essentiel : 2 × Canne de billard + 1 × Boîte de craie + 1 × Triangle',
  'Pack billard complet : 4 × Canne de billard + 1 × Boîte de craie + 1 × Triangle + 1 × Porte-cannes + 1 × Brosse à tapis + 1 × Housse de protection',
  'Pack snooker essentiel : 2 × Canne de snooker + 1 × Boîte de craie + 1 × Triangle',
  'Pack snooker complet : 4 × Canne de snooker + 1 × Boîte de craie + 1 × Triangle + 1 × Porte-cannes + 1 × Brosse à tapis + 1 × Housse de protection',
];
const FIRST_ITEMS = [...FIRST_ACCESSORIES.map((name, i) => ({ name, id: 'accessoire-' + i })), ...FIRST_PACKS.map((name, i) => ({ name, id: 'pack-' + i }))];

export async function listPrices(db: Database, activeOnly = false): Promise<PriceItem[]> {
  const read = async () => (await db.prepare('SELECT id, name, price, active, form_id FROM price_list ORDER BY position, id').all<PriceItem & { form_id: string | null }>()).results;
  let all = await read();
  const has = new Set(all.map((p) => p.form_id)), missing = FIRST_ITEMS.filter((a) => !has.has(a.id));
  if (missing.length) {
    await db.batch(missing.map((a) => db.prepare('INSERT OR IGNORE INTO price_list (form_id, name) VALUES (?, ?)').bind(a.id, a.name)));
    all = await read();
  }
  return all.filter((p) => p.active || !activeOnly).map(({ id, name, price, active }) => ({ id, name, price, active }));
}

export async function savePrices(db: Database, items: PriceItem[]): Promise<void> {
  // One value for the whole list: D1 takes 100 values per query at most.
  await db.prepare(`UPDATE price_list SET name = j.name, price = j.price, active = j.active
    FROM (SELECT value ->> 'id' AS id, value ->> 'name' AS name, value ->> 'price' AS price, value ->> 'active' AS active FROM json_each(?)) AS j WHERE price_list.id = j.id`)
    .bind(JSON.stringify(items)).run();
}

export async function addPrice(db: Database, formId: string, name: string, price: number | null): Promise<void> {
  await once(db, [db.prepare('INSERT INTO price_list (form_id, name, price) VALUES (?, ?, ?)').bind(formId, name, price)]);
}

// --- Devis ---------------------------------------------------------------------------------------------------------

export type DevisState = 'brouillon' | 'valide' | 'remplace';

/** What the form of a draft holds. */
export interface DevisForm {
  company_id: number;
  client_name: string; client_ice: string; client_address: string; client_phone: string; client_email: string;
  price_mode: PriceMode; validity_days: number; terms: string; remise_type: RemiseType; remise_value: number;
  lines: LineInput[];
}
export interface Devis extends Omit<DevisForm, 'lines'> {
  id: number; lead_id: number | null; previous_id: number | null; state: DevisState;
  year: number | null; number: number | null; version: number;
  created_at: string; updated_at: string; issued_at: string | null; sent_at: string | null; first_seen_at: string | null;
  lines: string; total_ht: number; total_tva: number; total_ttc: number; token: string | null; company: string | null;
}
export interface DevisEvent { id: number; at: string; kind: 'valide' | 'whatsapp' | 'partage' | 'email' | 'vu'; detail: string }
export type DevisRow = Pick<Devis, 'id' | 'state' | 'year' | 'number' | 'version' | 'client_name' | 'total_ttc' | 'created_at' | 'issued_at' | 'sent_at' | 'first_seen_at'>;

const ROW = 'id, state, year, number, version, client_name, total_ttc, created_at, issued_at, sent_at, first_seen_at';
const TZ = 'Africa/Casablanca';
const DAY = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TZ });
export const dayOf = (iso: string) => DAY.format(new Date(iso));
export const yearOf = (iso: string) => Number(dayOf(iso).slice(-4));
/** The last day the devis holds, at any hour of that day. */
const lastDay = (d: Pick<Devis, 'validity_days'>, from: string) => new Date(Date.parse(from) + d.validity_days * 86_400_000).toISOString();

/** "12/26", "12/26 v2". Empty for a draft that has no number yet. */
export const numberOf = (d: Pick<Devis, 'number' | 'year' | 'version'>) => (d.number ? `${d.number}/${String(d.year).slice(-2)}${d.version > 1 ? ' v' + d.version : ''}` : '');
export const linesOf = (d: Pick<Devis, 'lines'>) => JSON.parse(d.lines) as LineInput[];
export const remiseOf = (d: Pick<Devis, 'remise_type' | 'remise_value'>): Remise => ({ type: d.remise_type, value: d.remise_value });
/** A validated devis keeps the amounts it was sent with: when its saved HT is not today's, it was calculated the way used before. */
export function totalsOf(d: Pick<Devis, 'lines' | 'price_mode' | 'remise_type' | 'remise_value' | 'total_ht'> & { state: string }): Totals {
  const t = computeTotals(linesOf(d), d.price_mode, remiseOf(d));
  return d.state === 'brouillon' || t.ht === d.total_ht ? t : computeTotals(linesOf(d), d.price_mode, remiseOf(d), true);
}

export const getDevis = (db: Database, id: number) => db.prepare('SELECT * FROM devis WHERE id = ?').bind(id).first<Devis>();
/** The devis behind a client's link. */
export const devisByToken = (db: Database, token: string) => db.prepare("SELECT * FROM devis WHERE token = ? AND state <> 'brouillon'").bind(token).first<Devis>();

/** The company printed on a devis: today's details for a draft, the ones it was validated with after that. */
export async function companyOf(db: Database, d: Pick<Devis, 'company' | 'company_id'>): Promise<CompanyCopy> {
  if (d.company) return JSON.parse(d.company) as CompanyCopy;
  const c = (await getCompany(db, d.company_id))!;
  return copyOf(c);
}
export const copyOf = (c: Company) => ({ ...Object.fromEntries(DETAILS.map((k) => [k, c[k]])), logo_id: c.logo_id, cachet_id: c.cachet_id }) as CompanyCopy;

export function docOf(d: Devis, c: CompanyCopy): DevisDoc {
  const totals = totalsOf(d);
  const at = d.issued_at ?? new Date().toISOString();
  const { logo_id, cachet_id, ...company } = c;
  const image = (id: number | null) => (id ? '/admin/images/' + id : '');
  return {
    kind: 'devis', due: '', reference: '', payment: '',
    number: numberOf(d.state === 'brouillon' ? { ...d, number: null } : d), date: dayOf(at), validUntil: dayOf(lastDay(d, at)), company,
    logo: image(logo_id) || DEFAULT_LOGO, cachet: image(cachet_id), mark: markOf(company.name),
    client: { name: d.client_name, ice: d.client_ice, address: d.client_address, phone: d.client_phone },
    totals: { ...totals, lines: printedLines(totals.lines) }, remiseLabel: d.remise_value ? 'REMISE' + (d.remise_type === 'pct' ? ' ' + formatPercent(d.remise_value) : '') : '',
    terms: d.terms, words: amountInWords(d.total_ttc) + ' TTC',
  };
}

/** Whether today is past the devis's last day. */
export const isExpired = (d: Devis, now = Date.now()) => {
  const key = (iso: string) => dayOf(iso).split('/').reverse().join('');
  return !!d.issued_at && key(new Date(now).toISOString()) > key(lastDay(d, d.issued_at));
};

/** Starts a draft from a request. Null when no company has been set up yet. */
export async function createDraft(db: Database, formId: string, lead: Lead): Promise<number | null> {
  // The company of the last devis: the one most likely to issue this one too.
  const c = await db.prepare('SELECT * FROM companies ORDER BY id = (SELECT company_id FROM devis ORDER BY id DESC LIMIT 1) DESC, id LIMIT 1').first<Company>();
  if (!c) return null;
  const now = new Date().toISOString();
  const name = lead.societe || lead.nom;
  await once(db, [
    db.prepare(`INSERT INTO devis (form_id, lead_id, company_id, state, created_at, updated_at, client_name, client_address, client_phone, client_email, validity_days, terms, search)
      VALUES (?, ?, ?, 'brouillon', ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(formId, lead.id, c.id, now, now, name, lead.ville, lead.phone, lead.email, c.validity_days, c.terms, searchText(name, lead.phone, lead.email)),
  ]);
  return (await db.prepare('SELECT id FROM devis WHERE form_id = ?').bind(formId).first<{ id: number }>())!.id;
}

export const searchText = (name: string, phone: string, email: string) => fold([name, normalizePhone(phone), email].join(' '));

/** Saves a draft. False when it is not a draft any more: a validated devis never changes. */
export async function saveDraft(db: Database, id: number, f: DevisForm): Promise<boolean> {
  const t = computeTotals(f.lines, f.price_mode, { type: f.remise_type, value: f.remise_value });
  const now = new Date().toISOString();
  const { meta } = await db.prepare(`UPDATE devis SET company_id = CASE WHEN previous_id IS NULL THEN ? ELSE company_id END, client_name = ?, client_ice = ?, client_address = ?, client_phone = ?, client_email = ?,
      price_mode = ?, validity_days = ?, terms = ?, remise_type = ?, remise_value = ?, lines = ?, total_ht = ?, total_tva = ?, total_ttc = ?, search = ?, updated_at = ?
    WHERE id = ? AND state = 'brouillon'`)
    .bind(f.company_id, f.client_name, f.client_ice, f.client_address, f.client_phone, f.client_email, f.price_mode, f.validity_days, f.terms, f.remise_type, f.remise_value,
      JSON.stringify(f.lines), t.ht, t.tva, t.ttc, searchText(f.client_name, f.client_phone, f.client_email), now, id).run();
  return meta.changes > 0;
}

export async function deleteDraft(db: Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM devis WHERE id = ? AND state = 'brouillon'").bind(id).run();
}

export const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * Numbers a draft and locks it. `seen` is the updated_at of the draft that was on screen: a draft changed since is left
 * alone. False when nothing was validated (a double tap, a changed draft, or an earlier version replaced meanwhile).
 */
export async function validateDraft(db: Database, d: Devis, seen: string): Promise<boolean> {
  const c = await getCompany(db, d.company_id);
  if (!c) return false;
  const now = new Date().toISOString(), token = newToken(), year = yearOf(now), t = totalsOf(d);
  const mine = '(SELECT id FROM devis WHERE token = ?)';
  const [updated] = await db.batch([
    // The number is taken inside the one statement that locks the draft, so two of them can never share one.
    d.previous_id === null
      ? db.prepare(`UPDATE devis SET state = 'valide', issued_at = ?, updated_at = ?, token = ?, company = ?, total_ht = ?, total_tva = ?, year = ?, number = MAX(
            COALESCE((SELECT MAX(o.number) FROM devis AS o WHERE o.company_id = devis.company_id AND o.year = ?), 0) + 1,
            COALESCE((SELECT first_number FROM companies WHERE id = devis.company_id AND first_year = ?), 1))
          WHERE id = ? AND state = 'brouillon' AND updated_at = ?`)
        .bind(now, now, token, JSON.stringify(copyOf(c)), t.ht, t.tva, year, year, year, d.id, seen)
      // A new version keeps the number of the one it replaces.
      : db.prepare(`UPDATE devis SET state = 'valide', issued_at = ?, updated_at = ?, token = ?, company = ?, total_ht = ?, total_tva = ?,
            (year, number, version) = (SELECT p.year, p.number, p.version + 1 FROM devis AS p WHERE p.id = devis.previous_id)
          WHERE id = ? AND state = 'brouillon' AND updated_at = ? AND EXISTS (SELECT 1 FROM devis AS p WHERE p.id = devis.previous_id AND p.state = 'valide')`)
        .bind(now, now, token, JSON.stringify(copyOf(c)), t.ht, t.tva, d.id, seen),
    // The version it replaces, only now: until here the client's link kept working.
    db.prepare(`UPDATE devis SET state = 'remplace' WHERE id = (SELECT previous_id FROM devis WHERE token = ?)`).bind(token),
    db.prepare(`INSERT INTO devis_events (devis_id, at, kind) SELECT id, ?, 'valide' FROM devis WHERE id = ${mine}`).bind(now, token),
  ]);
  return updated.meta.changes > 0;
}

/** Starts a new version of a validated devis, or finds the one already started. Null when it was replaced meanwhile. */
export async function newVersion(db: Database, formId: string, d: Devis): Promise<number | null> {
  const now = new Date().toISOString();
  try {
    await once(db, [
      db.prepare(`INSERT INTO devis (form_id, previous_id, state, version, created_at, updated_at, lead_id, company_id, client_name, client_ice, client_address, client_phone, client_email,
          price_mode, validity_days, terms, remise_type, remise_value, lines, total_ht, total_tva, total_ttc, search)
        SELECT ?, id, 'brouillon', version + 1, ?, ?, lead_id, company_id, client_name, client_ice, client_address, client_phone, client_email,
          price_mode, validity_days, terms, remise_type, remise_value, lines, total_ht, total_tva, total_ttc, search FROM devis WHERE id = ? AND state = 'valide'`)
        .bind(formId, now, now, d.id),
    ]);
  } catch (e) {
    // devis_one_draft: a new version is already being written.
    if (!/UNIQUE constraint failed: devis\.previous_id/.test(String(e))) throw e;
  }
  return (await db.prepare("SELECT id FROM devis WHERE previous_id = ? AND state = 'brouillon'").bind(d.id).first<{ id: number }>())?.id ?? null;
}

/** The condition for a search among the devis or the factures: a number ("12/26") or a client. */
export function searchWhere(search: string): { where: string; values: (string | number)[] } {
  let where = '1 = 1';
  const values: (string | number)[] = [];
  const num = /^\s*(?:n°\s*)?(\d{1,6})(?:\s*\/\s*(\d{2}|\d{4}))?\s*$/i.exec(search);
  const like = (s: string) => '%' + s.replace(/[\\%_]/g, '\\$&') + '%';
  if (search) {
    const words = fold(search).split(/\s+/).filter(Boolean).slice(0, 8);
    where = '(' + (words.map(() => "search LIKE ? ESCAPE '\\'").join(' AND ') || '1 = 0') + ')';
    values.push(...words.map(like));
    const digits = phoneSearch(search);
    if (digits) { where += ' OR search LIKE ?'; values.push(like(digits)); }
    if (num) { where += ' OR (number = ?' + (num[2] ? ' AND year % 100 = ?' : '') + ')'; values.push(Number(num[1]), ...(num[2] ? [Number(num[2]) % 100] : [])); }
  }
  return { where, values };
}

/** One page of devis, newest first. */
export async function listDevis(db: Database, search: string, page: number): Promise<{ devis: DevisRow[]; more: boolean }> {
  const { where, values } = searchWhere(search);
  const { results } = await db.prepare(`SELECT ${ROW} FROM devis WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...values, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE).all<DevisRow>();
  return { devis: results.slice(0, PAGE_SIZE), more: results.length > PAGE_SIZE };
}

export const devisOfLead = async (db: Database, leadId: number) =>
  (await db.prepare(`SELECT ${ROW} FROM devis WHERE lead_id = ? ORDER BY id DESC LIMIT 50`).bind(leadId).all<DevisRow>()).results;

/** The version made from this one: a draft, or the devis that replaced it. */
export const nextVersion = (db: Database, id: number) => db.prepare(`SELECT ${ROW} FROM devis WHERE previous_id = ? ORDER BY id DESC LIMIT 1`).bind(id).first<DevisRow>();

/** A company's highest number this year, "131/26". Empty when there is none. */
export async function lastNumber(db: Database, companyId: number): Promise<string> {
  const d = await db.prepare('SELECT number, year, 1 AS version FROM devis WHERE company_id = ? AND year = ? AND number IS NOT NULL ORDER BY number DESC LIMIT 1')
    .bind(companyId, yearOf(new Date().toISOString())).first<Pick<Devis, 'number' | 'year' | 'version'>>();
  return d ? numberOf(d) : '';
}

export const devisHistory = async (db: Database, id: number) =>
  (await db.prepare('SELECT id, at, kind, detail FROM devis_events WHERE devis_id = ? ORDER BY id DESC LIMIT 100').bind(id).all<DevisEvent>()).results;

/** What happened to a request's devis, for the request's own history. */
export const leadDevisHistory = async (db: Database, leadId: number) =>
  (await db.prepare(`SELECT e.at, e.kind, e.detail, d.number, d.year, d.version FROM devis_events AS e JOIN devis AS d ON d.id = e.devis_id WHERE d.lead_id = ? ORDER BY e.id DESC LIMIT 100`)
    .bind(leadId).all<Omit<DevisEvent, 'id'> & Pick<Devis, 'number' | 'year' | 'version'>>()).results;

// --- PDF, sending, views -------------------------------------------------------------------------------------------

export const getPdf = async (db: Database, id: number) => (await db.prepare('SELECT pdf FROM devis_pdfs WHERE devis_id = ?').bind(id).first<{ pdf: string }>())?.pdf ?? null;
export const hasPdf = async (db: Database, id: number) => !!(await db.prepare('SELECT 1 AS x FROM devis_pdfs WHERE devis_id = ?').bind(id).first());

/** Keeps the PDF of a validated devis. The first one stays: what the client received never changes. */
export async function savePdf(db: Database, id: number, pdf: string): Promise<void> {
  await db.prepare("INSERT INTO devis_pdfs (devis_id, pdf) SELECT id, ? FROM devis WHERE id = ? AND state <> 'brouillon' ON CONFLICT (devis_id) DO NOTHING").bind(pdf, id).run();
}

type Channel = 'whatsapp' | 'partage' | 'email';

const sentEvent = (db: Database, formId: string, id: number, kind: Channel, detail: string) =>
  db.prepare("INSERT INTO devis_events (devis_id, form_id, at, kind, detail) SELECT id, ?, ?, ?, ? FROM devis WHERE id = ? AND state = 'valide'").bind(formId, new Date().toISOString(), kind, detail, id);

/** Marks a devis as sent and moves its request to "Devis envoyé". An accepted or lost request keeps its status. */
function sentStatements(db: Database, id: number) {
  const now = new Date().toISOString();
  return [
    db.prepare("UPDATE devis SET sent_at = COALESCE(sent_at, ?) WHERE id = ? AND state = 'valide'").bind(now, id),
    db.prepare(`INSERT INTO lead_events (lead_id, at, kind, detail) SELECT l.id, ?, 'statut', 'devis_envoye' FROM leads AS l JOIN devis AS d ON d.lead_id = l.id
      WHERE d.id = ? AND d.state = 'valide' AND l.status IN ('a_appeler', 'pas_de_reponse', 'en_cours')`).bind(now, id),
    db.prepare(`UPDATE leads SET status = 'devis_envoye', updated_at = ? WHERE status IN ('a_appeler', 'pas_de_reponse', 'en_cours') AND id = (SELECT lead_id FROM devis WHERE id = ? AND state = 'valide')`).bind(now, id),
  ];
}

/** Logs a sending the phone does by itself (WhatsApp, share menu). */
export async function logSent(db: Database, formId: string, id: number, kind: 'whatsapp' | 'partage'): Promise<void> {
  await once(db, [sentEvent(db, formId, id, kind, ''), ...sentStatements(db, id)]);
}

/** Reserves one email before it is sent, so a double tap sends one. False when this form was already received. */
export const claimEmail = async (db: Database, formId: string, id: number, to: string) => (await once(db, [sentEvent(db, formId, id, 'email', to)])) !== false;
export async function emailDone(db: Database, formId: string, id: number, sent: boolean): Promise<void> {
  if (sent) await db.batch(sentStatements(db, id));
  else await db.prepare('DELETE FROM devis_events WHERE form_id = ?').bind(formId).run();
}

/** Notes the first time the client opened the link. */
export async function markSeen(db: Database, token: string): Promise<void> {
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("INSERT INTO devis_events (devis_id, at, kind) SELECT id, ?, 'vu' FROM devis WHERE token = ? AND state = 'valide' AND first_seen_at IS NULL").bind(now, token),
    db.prepare("UPDATE devis SET first_seen_at = ? WHERE token = ? AND state = 'valide' AND first_seen_at IS NULL").bind(now, token),
  ]);
}
