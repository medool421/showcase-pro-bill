// The quote requests in the D1 database (migrations/0001_leads.sql): every read and write goes through here.
// Values are always bound parameters. A change and its history line are written in one batch(), which D1 runs as a
// transaction: when a form is sent twice, its form_id is refused and nothing of the second one is kept.

import { normalizePhone } from '../src/lib/phone';

/** The part of Cloudflare's D1 API used here. */
export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<{ meta: { changes: number } }[]>;
}

export const STATUSES = [
  ['a_appeler', 'À appeler'], ['pas_de_reponse', 'Pas de réponse'], ['en_cours', 'En cours'],
  ['devis_envoye', 'Devis envoyé'], ['accepte', 'Accepté'], ['perdu', 'Perdu'],
] as const;
export type Status = (typeof STATUSES)[number][0];
export const isStatus = (s: unknown): s is Status => STATUSES.some(([k]) => k === s);

/** How a request reached the company. Those typed in the admin are any but "site". */
export const SOURCES = [['site', 'Site'], ['telephone', 'Téléphone'], ['whatsapp', 'WhatsApp'], ['autre', 'Autre']] as const;
export type Source = (typeof SOURCES)[number][0];

export interface NewLead {
  source: Source;
  societe: string; type: string; nom: string; phone: string; email: string; ville: string;
  projets: string[]; modele: string; page: string; message: string;
}
export interface Lead extends Omit<NewLead, 'projets'> {
  id: number; created_at: string; updated_at: string; status: Status; phone_norm: string; projets: string;
  notes: string; notes_updated_at: string | null; email_sent: number;
}
export interface LeadEvent { id: number; at: string; kind: 'cree' | 'appel' | 'statut' | 'notes'; detail: string }

/** Lower case without accents, so "cafe" finds "Café". */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const isDuplicate = (e: unknown) => /UNIQUE constraint failed: \w+\.form_id/.test(String(e));

/** Runs a batch. False when the form was already received: nothing is written then. Any other error is thrown. */
export async function once(db: Database, statements: Statement[]): Promise<{ meta: { changes: number } }[] | false> {
  try {
    return await db.batch(statements);
  } catch (e) {
    if (isDuplicate(e)) return false;
    throw e;
  }
}

/** Saves a request. `created` is false when this form was already saved. */
export async function createLead(db: Database, formId: string, l: NewLead): Promise<{ id: number; created: boolean }> {
  const now = new Date().toISOString();
  const written = await once(db, [
    db.prepare(`INSERT INTO leads (form_id, created_at, updated_at, source, status, societe, type, nom, phone, phone_norm, email, ville, projets, modele, page, message, search)
      VALUES (?, ?, ?, ?, 'a_appeler', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(formId, now, now, l.source, l.societe, l.type, l.nom, l.phone, normalizePhone(l.phone), l.email, l.ville, l.projets.join(','), l.modele, l.page, l.message,
        fold([l.societe, l.nom, l.ville, l.email, l.modele].join(' '))),
    db.prepare(`INSERT INTO lead_events (lead_id, at, kind, detail) SELECT id, ?, 'cree', source FROM leads WHERE form_id = ?`).bind(now, formId),
  ]);
  const row = await db.prepare('SELECT id FROM leads WHERE form_id = ?').bind(formId).first<{ id: number }>();
  if (!row) throw new Error('the request was not saved');
  return { id: row.id, created: written !== false };
}

export async function markEmailSent(db: Database, id: number): Promise<void> {
  await db.prepare('UPDATE leads SET email_sent = 1 WHERE id = ?').bind(id).run();
}

/** Whether another request gave this address in the last 24 hours: it already got its confirmation. */
export async function confirmedRecently(db: Database, email: string, id: number): Promise<boolean> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  return !!(await db.prepare('SELECT 1 AS x FROM leads WHERE email = ? COLLATE NOCASE AND id <> ? AND created_at > ? LIMIT 1').bind(email, id, since).first());
}

export async function countByStatus(db: Database): Promise<Record<Status, number>> {
  const { results } = await db.prepare('SELECT status, COUNT(*) AS n FROM leads GROUP BY status').all<{ status: Status; n: number }>();
  const counts = Object.fromEntries(STATUSES.map(([k]) => [k, 0])) as Record<Status, number>;
  for (const r of results) counts[r.status] = r.n;
  return counts;
}

export const PAGE_SIZE = 50;

/** One page of requests, newest first, and whether more follow. */
export async function listLeads(db: Database, by: { status: Status } | { search: string }, page: number): Promise<{ leads: Lead[]; more: boolean }> {
  let where: string, values: string[];
  if ('status' in by) {
    where = 'status = ?';
    values = [by.status];
  } else {
    const like = (s: string) => '%' + s.replace(/[\\%_]/g, '\\$&') + '%';
    // Every word must be found, in any order.
    const words = fold(by.search).split(/\s+/).filter(Boolean).slice(0, 8);
    where = words.map(() => "search LIKE ? ESCAPE '\\'").join(' AND ') || '1 = 0';
    values = words.map(like);
    const digits = phoneSearch(by.search);
    if (digits) {
      where = `(${where}) OR phone_norm LIKE ?`;
      values.push(like(digits));
    }
  }
  const { results } = await db.prepare(`SELECT * FROM leads WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .bind(...values, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE).all<Lead>();
  return { leads: results.slice(0, PAGE_SIZE), more: results.length > PAGE_SIZE };
}

/** The digits to look for in a normalised number, also from the start of a number ("06 12"). Empty when the search is not a number. */
export function phoneSearch(q: string): string {
  if (!/^[\d\s+().-]+$/.test(q)) return '';
  const digits = q.replace(/\D/g, '');
  if (digits.length < 3) return '';
  const n = normalizePhone(q);
  return n.startsWith('2120') ? '212' + n.slice(4) : n.startsWith('0') ? '212' + n.slice(1) : n;
}

export const getLead = (db: Database, id: number) => db.prepare('SELECT * FROM leads WHERE id = ?').bind(id).first<Lead>();

export async function leadHistory(db: Database, id: number): Promise<LeadEvent[]> {
  return (await db.prepare('SELECT id, at, kind, detail FROM lead_events WHERE lead_id = ? ORDER BY id DESC LIMIT 200').bind(id).all<LeadEvent>()).results;
}

export async function sameNumber(db: Database, lead: Lead): Promise<Lead[]> {
  return (await db.prepare('SELECT * FROM leads WHERE phone_norm = ? AND id <> ? ORDER BY id DESC LIMIT 20').bind(lead.phone_norm, lead.id).all<Lead>()).results;
}

export async function setStatus(db: Database, formId: string, id: number, status: Status): Promise<void> {
  const now = new Date().toISOString();
  await once(db, [
    // Choosing the current status again adds no history line.
    db.prepare(`INSERT INTO lead_events (lead_id, form_id, at, kind, detail) SELECT id, ?, ?, 'statut', ? FROM leads WHERE id = ? AND status <> ?`).bind(formId, now, status, id, status),
    db.prepare('UPDATE leads SET status = ?, updated_at = ? WHERE id = ? AND status <> ?').bind(status, now, id, status),
  ]);
}

/** Logs a call nobody answered. Only a request still to be called changes status: one already in progress stays there. */
export async function logNoAnswer(db: Database, formId: string, id: number): Promise<void> {
  const now = new Date().toISOString();
  await once(db, [
    db.prepare(`INSERT INTO lead_events (lead_id, form_id, at, kind) SELECT id, ?, ?, 'appel' FROM leads WHERE id = ?`).bind(formId, now, id),
    db.prepare(`UPDATE leads SET status = CASE status WHEN 'a_appeler' THEN 'pas_de_reponse' ELSE status END, updated_at = ? WHERE id = ?`).bind(now, id),
  ]);
}

/**
 * Saves the notes if they are still the ones the page was opened with (`base` is their notes_updated_at).
 * False when newer notes exist: nothing is written then.
 */
export async function saveNotes(db: Database, formId: string, id: number, notes: string, base: string | null): Promise<boolean> {
  // Strictly later than the previous save, so two saves in the same millisecond still differ.
  const now = new Date(Math.max(Date.now(), base ? Date.parse(base) + 1 || 0 : 0)).toISOString();
  const written = await once(db, [
    db.prepare(`INSERT INTO lead_events (lead_id, form_id, at, kind) SELECT id, ?, ?, 'notes' FROM leads WHERE id = ? AND notes_updated_at IS ?`).bind(formId, now, id, base),
    db.prepare('UPDATE leads SET notes = ?, notes_updated_at = ?, updated_at = ? WHERE id = ? AND notes_updated_at IS ?').bind(notes, now, now, id, base),
  ]);
  if (written === false || written[1].meta.changes > 0) return true;
  // Nothing matched: either this very form was saved a moment ago (a double tap), or someone saved other notes.
  return !!(await db.prepare('SELECT 1 AS x FROM lead_events WHERE form_id = ?').bind(formId).first());
}

/** Deletes a request, its history (ON DELETE CASCADE) and its devis drafts. Its numbered devis stay, so no number goes missing. */
export async function deleteLead(db: Database, id: number): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM devis WHERE lead_id = ? AND state = 'brouillon'").bind(id),
    db.prepare('DELETE FROM leads WHERE id = ?').bind(id),
  ]);
}
