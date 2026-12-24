// The factures in the D1 database (migrations/0003_factures.sql): same rules as the devis (devis-db.ts), except that a
// validated facture has no second version. It is cancelled, keeps its number, and another one is made.

import { amountInWords, computeTotals, formatAmount, formatPercent, printedLines, type LineInput } from '../src/lib/money';
import { DEFAULT_LOGO, markOf, type DevisDoc } from '../src/lib/devis-doc';
import { copyOf, dayOf, getCompany, newToken, numberOf, remiseOf, searchText, searchWhere, totalsOf, yearOf, type Company, type CompanyCopy, type Devis, type DevisForm } from './devis-db';
import { once, PAGE_SIZE, type Database } from './leads';

export const PAYMENT_METHODS = ['Virement', 'Chèque', 'Espèces', 'Carte bancaire', 'Effet'] as const;
export type FactureState = 'brouillon' | 'valide' | 'annulee';

export interface FactureForm extends Omit<DevisForm, 'validity_days' | 'remise_type' | 'remise_value'> { due_days: number; payment_method: string; order_number: string }
export interface Facture extends Omit<FactureForm, 'lines' | 'order_number'>, Pick<Devis, 'remise_type' | 'remise_value'> {
  id: number; devis_id: number | null; state: FactureState; year: number | null; number: number | null;
  created_at: string; updated_at: string; issued_at: string | null; sent_at: string | null;
  lines: string; total_ht: number; total_tva: number; total_ttc: number; token: string | null; company: string | null;
  /** The client's bon de commande. Undefined until migrations/0004 has been applied: the field is then left out. */
  order_number?: string;
  /** The sum of its payments. */
  paid: number;
}
export type FactureRow = Pick<Facture, 'id' | 'state' | 'year' | 'number' | 'client_name' | 'total_ttc' | 'created_at' | 'issued_at' | 'due_days' | 'paid'>;
export interface Payment { id: number; day: string; amount: number; method: string }
export interface FactureEvent { id: number; at: string; kind: 'valide' | 'whatsapp' | 'partage' | 'email' | 'paiement' | 'retrait' | 'annule'; detail: string }

const PAID = '(SELECT COALESCE(SUM(p.amount), 0) FROM facture_payments AS p WHERE p.facture_id = factures.id)';
const ROW = `id, state, year, number, client_name, total_ttc, created_at, issued_at, due_days, ${PAID} AS paid`;

/** The tables are made by hand in the Cloudflare console: until then, the pages that only mention factures go on without them. */
export const isMissing = (e: unknown) => /no such table: (?:main\.)?facture/.test(String(e));
async function orElse<T>(work: Promise<T>, none: T): Promise<T> {
  try {
    return await work;
  } catch (e) {
    if (isMissing(e)) return none;
    throw e;
  }
}

/** "12/26". Empty for a draft. */
export const factureNumber = (f: Pick<Facture, 'number' | 'year'>) => numberOf({ ...f, version: 1 });
/** 2026-12-24, in Morocco. */
export const isoDay = (iso: string) => dayOf(iso).split('/').reverse().join('-');
const dueDay = (f: Pick<Facture, 'due_days'>, from: string) => new Date(Date.parse(from) + f.due_days * 86_400_000).toISOString();

export type Standing = 'brouillon' | 'annulee' | 'payee' | 'partielle' | 'retard' | 'a_payer';
export function standingOf(f: Pick<Facture, 'state' | 'paid' | 'total_ttc' | 'issued_at' | 'due_days'>, now = new Date().toISOString()): Standing {
  if (f.state !== 'valide') return f.state;
  if (f.paid >= f.total_ttc) return 'payee';
  if (f.due_days && isoDay(now) > isoDay(dueDay(f, f.issued_at!))) return 'retard';
  return f.paid ? 'partielle' : 'a_payer';
}

export const getFacture = (db: Database, id: number) => db.prepare(`SELECT *, ${PAID} AS paid FROM factures WHERE id = ?`).bind(id).first<Facture>();
export const factureByToken = (db: Database, token: string) => orElse(db.prepare(`SELECT *, ${PAID} AS paid FROM factures WHERE token = ? AND state <> 'brouillon'`).bind(token).first<Facture>(), null);
/** The facture of a devis, unless it was cancelled. */
export const factureOfDevis = (db: Database, devisId: number) => orElse(db.prepare(`SELECT ${ROW} FROM factures WHERE devis_id = ? AND state <> 'annulee'`).bind(devisId).first<FactureRow>(), null);
export const facturesOfLead = (db: Database, leadId: number) =>
  orElse(db.prepare(`SELECT ${ROW} FROM factures WHERE devis_id IN (SELECT id FROM devis WHERE lead_id = ?) ORDER BY id DESC LIMIT 50`).bind(leadId).all<FactureRow>().then((r) => r.results), []);

export async function factureCompany(db: Database, f: Pick<Facture, 'company' | 'company_id'>): Promise<CompanyCopy> {
  return f.company ? (JSON.parse(f.company) as CompanyCopy) : copyOf((await getCompany(db, f.company_id))!);
}

export function factureDoc(f: Facture, c: CompanyCopy): DevisDoc {
  const totals = totalsOf(f);
  const at = f.issued_at ?? new Date().toISOString();
  const { logo_id, cachet_id, ...company } = c;
  const image = (id: number | null) => (id ? '/admin/images/' + id : '');
  return {
    kind: 'facture', number: factureNumber(f), date: dayOf(at), validUntil: '', due: f.due_days ? dayOf(dueDay(f, at)) : 'à réception', reference: f.order_number ? 'Bon de commande N° ' + f.order_number : '', payment: f.payment_method,
    company, logo: image(logo_id) || DEFAULT_LOGO, cachet: image(cachet_id), mark: markOf(company.name),
    client: { name: f.client_name, ice: f.client_ice, address: f.client_address, phone: f.client_phone },
    totals: { ...totals, lines: printedLines(totals.lines) }, remiseLabel: f.remise_value ? 'REMISE' + (f.remise_type === 'pct' ? ' ' + formatPercent(f.remise_value) : '') : '',
    terms: f.terms, words: amountInWords(f.total_ttc) + ' TTC',
  };
}

const idOf = async (db: Database, formId: string) => (await db.prepare('SELECT id FROM factures WHERE form_id = ?').bind(formId).first<{ id: number }>())?.id ?? null;
const isBilled = (e: unknown) => /UNIQUE constraint failed: factures\.devis_id/.test(String(e));

/** An empty draft. Null when no company has been set up yet. */
export async function createFacture(db: Database, formId: string): Promise<number | null> {
  const c = await db.prepare('SELECT * FROM companies ORDER BY id = (SELECT company_id FROM factures ORDER BY id DESC LIMIT 1) DESC, id LIMIT 1').first<Company>();
  if (!c) return null;
  const now = new Date().toISOString();
  await once(db, [db.prepare("INSERT INTO factures (form_id, company_id, state, created_at, updated_at, terms) VALUES (?, ?, 'brouillon', ?, ?, ?)").bind(formId, c.id, now, now, c.terms)]);
  return idOf(db, formId);
}

/** A draft with all that a validated devis says, or the facture it already has. */
export async function factureFromDevis(db: Database, formId: string, d: Devis): Promise<number | null> {
  const now = new Date().toISOString(), t = computeTotals(JSON.parse(d.lines) as LineInput[], d.price_mode, remiseOf(d));
  try {
    await once(db, [
      db.prepare(`INSERT INTO factures (form_id, devis_id, company_id, state, created_at, updated_at, client_name, client_ice, client_address, client_phone, client_email,
          price_mode, terms, remise_type, remise_value, lines, total_ht, total_tva, total_ttc, search)
        SELECT ?, id, company_id, 'brouillon', ?, ?, client_name, client_ice, client_address, client_phone, client_email,
          price_mode, terms, remise_type, remise_value, lines, ?, ?, ?, search FROM devis WHERE id = ? AND state = 'valide'`)
        .bind(formId, now, now, t.ht, t.tva, t.ttc, d.id),
    ]);
  } catch (e) {
    if (!isBilled(e)) throw e;
  }
  return (await factureOfDevis(db, d.id))?.id ?? null;
}

/** A new draft with what a cancelled facture said, to correct it. */
export async function factureAgain(db: Database, formId: string, f: Facture): Promise<number | null> {
  const now = new Date().toISOString(), order = f.order_number === undefined ? '' : ', order_number';
  try {
    await once(db, [
      db.prepare(`INSERT INTO factures (form_id, devis_id, company_id, state, created_at, updated_at, client_name, client_ice, client_address, client_phone, client_email,
          price_mode, due_days, payment_method, terms, remise_type, remise_value, lines, total_ht, total_tva, total_ttc, search${order})
        SELECT ?, devis_id, company_id, 'brouillon', ?, ?, client_name, client_ice, client_address, client_phone, client_email,
          price_mode, due_days, payment_method, terms, remise_type, remise_value, lines, total_ht, total_tva, total_ttc, search${order} FROM factures WHERE id = ? AND state = 'annulee'`)
        .bind(formId, now, now, f.id),
    ]);
  } catch (e) {
    if (!isBilled(e)) throw e;
    return (await factureOfDevis(db, f.devis_id!))?.id ?? null;
  }
  return idOf(db, formId);
}

/** Saves a draft. False when it is not a draft any more. The company of a devis stays, and so does its remise. */
export async function saveFacture(db: Database, f: Facture, v: FactureForm): Promise<boolean> {
  const t = computeTotals(v.lines, v.price_mode, remiseOf(f)), order = f.order_number === undefined ? [] : [v.order_number];
  const { meta } = await db.prepare(`UPDATE factures SET company_id = CASE WHEN devis_id IS NULL THEN ? ELSE company_id END, client_name = ?, client_ice = ?, client_address = ?, client_phone = ?, client_email = ?,
      price_mode = ?, due_days = ?, payment_method = ?, terms = ?, lines = ?, total_ht = ?, total_tva = ?, total_ttc = ?, search = ?, updated_at = ?${order.length ? ', order_number = ?' : ''}
    WHERE id = ? AND state = 'brouillon'`)
    .bind(v.company_id, v.client_name, v.client_ice, v.client_address, v.client_phone, v.client_email, v.price_mode, v.due_days, v.payment_method, v.terms,
      JSON.stringify(v.lines), t.ht, t.tva, t.ttc, searchText(v.client_name, v.client_phone, v.client_email), new Date().toISOString(), ...order, f.id).run();
  return meta.changes > 0;
}

export async function deleteFacture(db: Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM factures WHERE id = ? AND state = 'brouillon'").bind(id).run();
}

/** The number the next facture gets, or null when the company has none this year: the first one is then chosen by hand. */
export async function nextNumber(db: Database, companyId: number): Promise<number | null> {
  const r = await db.prepare('SELECT MAX(number) AS n FROM factures WHERE company_id = ? AND year = ?').bind(companyId, yearOf(new Date().toISOString())).first<{ n: number | null }>();
  return r?.n ? r.n + 1 : null;
}

/** Numbers a draft and locks it, as validateDraft does for a devis. `first`: its number if it is the company's first of the year. */
export async function validateFacture(db: Database, f: Facture, seen: string, first: number): Promise<boolean> {
  const c = await getCompany(db, f.company_id);
  if (!c) return false;
  const now = new Date().toISOString(), token = newToken(), year = yearOf(now);
  const [updated] = await db.batch([
    db.prepare(`UPDATE factures SET state = 'valide', issued_at = ?, updated_at = ?, token = ?, company = ?, year = ?,
        number = COALESCE((SELECT MAX(o.number) + 1 FROM factures AS o WHERE o.company_id = factures.company_id AND o.year = ?), ?)
      WHERE id = ? AND state = 'brouillon' AND updated_at = ?`)
      .bind(now, now, token, JSON.stringify(copyOf(c)), year, year, first, f.id, seen),
    db.prepare("INSERT INTO facture_events (facture_id, at, kind) SELECT id, ?, 'valide' FROM factures WHERE token = ?").bind(now, token),
  ]);
  return updated.meta.changes > 0;
}

/** Cancels a facture that has no payment. Its number stays taken. */
export async function cancelFacture(db: Database, formId: string, id: number): Promise<void> {
  const now = new Date().toISOString();
  await once(db, [
    db.prepare(`INSERT INTO facture_events (facture_id, form_id, at, kind) SELECT id, ?, ?, 'annule' FROM factures WHERE id = ? AND state = 'valide' AND ${PAID} = 0`).bind(formId, now, id),
    db.prepare(`UPDATE factures SET state = 'annulee', updated_at = ? WHERE id = ? AND state = 'valide' AND ${PAID} = 0`).bind(now, id),
  ]);
}

export type Filter = '' | 'a_payer' | 'payees' | 'brouillons';

export async function listFactures(db: Database, search: string, filter: Filter, page: number): Promise<{ factures: FactureRow[]; more: boolean; owed: number }> {
  const { where, values } = searchWhere(search);
  const only = { '': '1 = 1', a_payer: `state = 'valide' AND ${PAID} < total_ttc`, payees: `state = 'valide' AND ${PAID} >= total_ttc`, brouillons: "state = 'brouillon'" }[filter];
  const [list, owed] = await Promise.all([
    db.prepare(`SELECT ${ROW} FROM factures WHERE (${where}) AND ${only} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...values, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE).all<FactureRow>(),
    db.prepare(`SELECT COALESCE(SUM(total_ttc - ${PAID}), 0) AS n FROM factures WHERE state = 'valide'`).first<{ n: number }>(),
  ]);
  return { factures: list.results.slice(0, PAGE_SIZE), more: list.results.length > PAGE_SIZE, owed: owed!.n };
}

// --- Payments ------------------------------------------------------------------------------------------------------

export const paymentsOf = async (db: Database, id: number) =>
  (await db.prepare('SELECT id, day, amount, method FROM facture_payments WHERE facture_id = ? ORDER BY day, id').bind(id).all<Payment>()).results;

/** Never more than what is left to pay, even with two screens open. */
export async function addPayment(db: Database, formId: string, id: number, p: Omit<Payment, 'id'>): Promise<void> {
  await once(db, [
    db.prepare(`INSERT INTO facture_payments (form_id, facture_id, day, amount, method) SELECT ?, id, ?, ?, ? FROM factures WHERE id = ? AND state = 'valide' AND ${PAID} + ? <= total_ttc`)
      .bind(formId, p.day, p.amount, p.method, id, p.amount),
    db.prepare("INSERT INTO facture_events (facture_id, at, kind, detail) SELECT facture_id, ?, 'paiement', ? FROM facture_payments WHERE form_id = ?")
      .bind(new Date().toISOString(), formatAmount(p.amount) + ' DH, ' + p.method.toLowerCase(), formId),
  ]);
}

export async function removePayment(db: Database, formId: string, id: number, paymentId: number): Promise<void> {
  const p = (await paymentsOf(db, id)).find((x) => x.id === paymentId);
  if (!p) return;
  await once(db, [
    db.prepare("INSERT INTO facture_events (facture_id, form_id, at, kind, detail) VALUES (?, ?, ?, 'retrait', ?)").bind(id, formId, new Date().toISOString(), formatAmount(p.amount) + ' DH, ' + p.method.toLowerCase()),
    db.prepare('DELETE FROM facture_payments WHERE id = ? AND facture_id = ?').bind(paymentId, id),
  ]);
}

// --- PDF, sending --------------------------------------------------------------------------------------------------

export const factureHistory = async (db: Database, id: number) =>
  (await db.prepare('SELECT id, at, kind, detail FROM facture_events WHERE facture_id = ? ORDER BY id DESC LIMIT 100').bind(id).all<FactureEvent>()).results;

export const facturePdf = async (db: Database, id: number) => (await db.prepare('SELECT pdf FROM facture_pdfs WHERE facture_id = ?').bind(id).first<{ pdf: string }>())?.pdf ?? null;
export const hasFacturePdf = async (db: Database, id: number) => !!(await db.prepare('SELECT 1 AS x FROM facture_pdfs WHERE facture_id = ?').bind(id).first());

/** The first one stays: what the client received never changes. */
export async function saveFacturePdf(db: Database, id: number, pdf: string): Promise<void> {
  await db.prepare("INSERT INTO facture_pdfs (facture_id, pdf) SELECT id, ? FROM factures WHERE id = ? AND state <> 'brouillon' ON CONFLICT (facture_id) DO NOTHING").bind(pdf, id).run();
}

const markSent = (db: Database, id: number) => db.prepare("UPDATE factures SET sent_at = COALESCE(sent_at, ?) WHERE id = ? AND state = 'valide'").bind(new Date().toISOString(), id);
const sentEvent = (db: Database, formId: string, id: number, kind: 'whatsapp' | 'partage' | 'email', detail: string) =>
  db.prepare("INSERT INTO facture_events (facture_id, form_id, at, kind, detail) SELECT id, ?, ?, ?, ? FROM factures WHERE id = ? AND state = 'valide'").bind(formId, new Date().toISOString(), kind, detail, id);

export async function logFactureSent(db: Database, formId: string, id: number, kind: 'whatsapp' | 'partage'): Promise<void> {
  await once(db, [sentEvent(db, formId, id, kind, ''), markSent(db, id)]);
}
/** Reserves one email before it is sent, so a double tap sends one. */
export const claimFactureEmail = async (db: Database, formId: string, id: number, to: string) => (await once(db, [sentEvent(db, formId, id, 'email', to)])) !== false;
export async function factureEmailDone(db: Database, formId: string, id: number, sent: boolean): Promise<void> {
  if (sent) await markSent(db, id).run();
  else await db.prepare('DELETE FROM facture_events WHERE form_id = ?').bind(formId).run();
}
