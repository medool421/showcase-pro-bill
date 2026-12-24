// The company's private pages at /admin: the list of quote requests, one page per request, and a form to add one by
// hand. The devis and the settings are in devis-routes.ts, the factures in factures-routes.ts. Plain HTML forms: every accepted POST answers 303, so refreshing or going back never sends a form again, and
// each form carries a one-time number (form_id) that the database refuses the second time.

import { isClientType, isProject, QUOTE_MAX } from '../../src/lib/quote';
import { isSignedIn, teamOrigin, type AccessEnv } from '../access';
import type { Html } from '../html';
import {
  countByStatus, createLead, deleteLead, getLead, isStatus, leadHistory, listLeads, logNoAnswer, sameNumber, saveNotes, setStatus, SOURCES,
  type Database, type Lead, type Source,
} from '../leads';
import { canonicalOrigin } from '../origin';
import type { BrevoEnv } from '../brevo';
import { devisOfLead, leadDevisHistory } from '../devis-db';
import { bodyLimit, handleDevisAdmin } from './devis-routes';
import { facturesOfLead } from '../factures-db';
import { handleFacturesAdmin } from './factures-routes';
import css from './admin.css';
import { NOTES_JS } from './notes-script';
import tokens from '../../src/styles/tokens.css';
import { EMPTY_MANUAL, NOTES_TEMPLATE, deletePage, leadPage, listPage, messagePage, newLeadPage, type ManualErrors, type ManualLead } from './views';

export interface AdminEnv extends AccessEnv, BrevoEnv {
  DB?: Database;
}

/** Longest accepted notes, in characters. */
export const NOTES_MAX = 10_000;
/** Far more than the longest valid form. */
const MAX_BODY = 65_536;

export async function handleAdmin(request: Request, env: AdminEnv): Promise<Response> {
  const url = new URL(request.url);
  const origin = canonicalOrigin(url);
  const isGet = request.method === 'GET' || request.method === 'HEAD';

  // www and workers.dev: the admin has one address, the one Cloudflare Access protects.
  if (url.origin !== origin) return isGet ? Response.redirect(origin + url.pathname + url.search, 302) : new Response(null, { status: 403 });

  // Access answers an expired sign-in with a redirect to its own address: a form must be allowed to follow it there.
  const team = teamOrigin(env);
  const headers = {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
    // Not no-referrer: browsers would then send "Origin: null" with the forms, which are refused below.
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': `default-src 'none'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'${team && ' ' + team}; base-uri 'none'; frame-ancestors 'none'`,
  };
  const page = (status: number, body: Html) => new Response(body.value, { status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
  const file = (body: string, type: string) => new Response(body, { headers: { ...headers, 'Content-Type': type + '; charset=utf-8' } });
  const goTo = (path: string) => new Response(null, { status: 303, headers: { ...headers, Location: origin + path } });
  const notFound = () => page(404, messagePage('Page introuvable', 'Cette demande ou cette page n’existe pas. Elle a peut-être été supprimée.'));

  if (!(await isSignedIn(request, env))) return page(403, messagePage('Accès refusé', 'Cette page est réservée à Pro Billard. Connectez-vous avec l’adresse e-mail autorisée.', false));

  const path = url.pathname.replace(/\/+$/, '');
  if (path === '/admin/admin.css') return file(tokens + css, 'text/css');
  if (path === '/admin/notes.js') return file(NOTES_JS, 'text/javascript');

  if (!isGet && request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
  if (!env.DB) return page(503, messagePage('Base de données absente', 'La base de données n’est pas reliée au site.', false));
  const db = env.DB;

  try {
    let form = new URLSearchParams();
    if (!isGet) {
      // Only the admin's own pages may send a form here. A missing Origin is refused too.
      if (request.headers.get('Origin') !== origin) return page(403, messagePage('Envoi refusé', 'Ce formulaire ne vient pas de l’administration. Rien n’a été enregistré.'));
      const raw = await request.text();
      if (raw.length > (bodyLimit(path) || MAX_BODY)) return page(413, messagePage('Texte trop long', 'Rien n’a été enregistré. Revenez en arrière et raccourcissez le texte.'));
      form = new URLSearchParams(raw);
    }
    const field = (k: string) => (form.get(k) ?? '').replace(/\r\n?/g, '\n').trim();
    const formId = /^[\w-]{16,64}$/.test(field('form_id')) ? field('form_id') : crypto.randomUUID();

    const context = { db, env, path, url, origin, isGet, form, formId, headers, page, goTo, notFound };
    const other = (await handleFacturesAdmin(context)) ?? (await handleDevisAdmin(context));
    if (other) return other;

    if (path === '/admin') {
      if (!isGet) return goTo('/admin');
      const search = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
      const asked = url.searchParams.get('statut');
      const status = isStatus(asked) ? asked : 'a_appeler';
      const n = Math.max(1, Math.min(1000, Math.trunc(Number(url.searchParams.get('page'))) || 1));
      const [counts, list] = await Promise.all([countByStatus(db), listLeads(db, search ? { search } : { status }, n)]);
      return page(200, listPage({ counts, ...list, page: n, search, status }));
    }

    if (path === '/admin/nouvelle') {
      if (isGet) return page(200, newLeadPage(EMPTY_MANUAL, {}));
      const values = readManual(field, form.getAll('projets'));
      const errors = validateManual(values);
      if (Object.keys(errors).length) return page(422, newLeadPage(values, errors));
      const { id } = await createLead(db, formId, { ...values, modele: '', page: '' });
      return goTo('/admin/demandes/' + id);
    }

    const [, idText, action] = /^\/admin\/demandes\/(\d{1,15})(?:\/(statut|appel|notes|supprimer))?$/.exec(path) ?? [];
    const lead = idText ? await getLead(db, Number(idText)) : null;
    if (!lead) return !isGet && action === 'supprimer' ? goTo('/admin') : notFound();
    const own = '/admin/demandes/' + lead.id;
    const show = async (status: number, l: Lead, rejected?: string) => {
      const [history, others, devis, devisHistory, factures] = await Promise.all([leadHistory(db, l.id), sameNumber(db, l), devisOfLead(db, l.id), leadDevisHistory(db, l.id), facturesOfLead(db, l.id)]);
      return page(status, leadPage({ lead: l, history, others, devis, devisHistory, factures, rejected }));
    };

    if (isGet) {
      if (!action) return show(200, lead);
      if (action === 'supprimer') return page(200, deletePage(lead));
      // The address of a form, opened after signing in again: back to the request.
      return goTo(own);
    }
    if (action === 'statut') {
      const status = field('statut');
      if (isStatus(status)) await setStatus(db, formId, lead.id, status);
      return goTo(own);
    }
    if (action === 'appel') {
      await logNoAnswer(db, formId, lead.id);
      return goTo(own);
    }
    if (action === 'supprimer') {
      await deleteLead(db, lead.id);
      return goTo('/admin');
    }
    if (action === 'notes') {
      const notes = field('notes');
      if (notes.length > NOTES_MAX) return page(413, messagePage('Notes trop longues', `Rien n’a été enregistré : ${NOTES_MAX} caractères au plus. Revenez en arrière et raccourcissez le texte.`));
      // Nothing written, or the same text again.
      if (notes === lead.notes || (!lead.notes && notes === NOTES_TEMPLATE.trim())) return goTo(own);
      if (await saveNotes(db, formId, lead.id, notes, field('base') || null)) return goTo(own + '#notes');
      const newer = await getLead(db, lead.id);
      return newer ? show(409, newer, notes) : notFound();
    }
    return notFound();
  } catch (e) {
    console.error('admin: ' + request.method + ' ' + path, e);
    return page(500, messagePage('Erreur', isGet ? 'La base de données n’a pas répondu. Réessayez dans un instant.' : 'La base de données n’a pas répondu : votre modification n’a peut-être pas été enregistrée. Rouvrez la demande pour vérifier.'));
  }
}

function readManual(field: (k: string) => string, projets: string[]): ManualLead {
  const source = field('source');
  const type = field('type');
  return {
    source: source !== 'site' && SOURCES.some(([k]) => k === source) ? (source as Source) : 'telephone',
    nom: field('nom'), societe: field('societe'), phone: field('phone'), email: field('email'), ville: field('ville'), message: field('message'),
    type: isClientType(type) ? type : '',
    projets: [...new Set(projets.filter(isProject))],
  };
}

function validateManual(v: ManualLead): ManualErrors {
  const er: ManualErrors = {};
  const digits = v.phone.replace(/\D/g, '');
  if (!v.nom && !v.societe) er.nom = 'Indiquez un nom ou une société.';
  if (!digits) er.phone = 'Indiquez le numéro du client.';
  else if (digits.length < 9) er.phone = 'Ce numéro semble incomplet. Exemple : 06 12 34 56 78.';
  if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) er.email = 'Cette adresse e-mail n’est pas valide.';
  const max = { nom: QUOTE_MAX.nom, societe: QUOTE_MAX.societe, phone: QUOTE_MAX.telephone, email: QUOTE_MAX.email, ville: QUOTE_MAX.ville, message: QUOTE_MAX.message };
  for (const k of Object.keys(max) as (keyof typeof max)[]) if (v[k].length > max[k]) er[k] = `${max[k]} caractères au plus.`;
  return er;
}
