// POST /api/devis: receives the quote form's JSON, checks it, saves the request in the database, then emails it to the
// company and confirms it to the client. Called by the Worker in worker/index.ts. Settings are in the Worker
// (Settings > Variables and secrets); for local runs, in .dev.vars. See the README.

import company from '../src/data/company.json';
import { hasWhatsapp, telHref, whatsappHref } from '../src/lib/phone';
import { CLIENT_TYPES, PROJECTS, QUOTE_LABELS, QUOTE_MAX, isClientType, isProject, validateQuote, type QuoteKey, type QuoteValues } from '../src/lib/quote';
import { sendEmail, type BrevoEnv } from './brevo';
import { esc } from './html';
import { confirmedRecently, createLead, markEmailSent, type Database } from './leads';
import { canonicalOrigin } from './origin';

export interface DevisEnv extends BrevoEnv {
  /** Who receives the leads. Several addresses are separated by commas. */
  QUOTE_TO?: string;
  /** The D1 database (wrangler.jsonc). */
  DB?: Database;
  /** Cloudflare's rate limiter (wrangler.jsonc). Counts per location, so the limit is approximate. */
  DEVIS_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

/** Far more than the longest valid request (about 4 KB of text). */
const MAX_BODY = 16_384;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/** `later` keeps the Worker running after the answer, for the emails. */
export async function handleDevis(request: Request, env: DevisEnv, later: (work: Promise<unknown>) => void): Promise<Response> {
  const url = new URL(request.url);
  // Only the site's own pages may post here.
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json(403, { ok: false });
  if (!(request.headers.get('Content-Type') ?? '').includes('application/json')) return json(415, { ok: false });
  if (await tooMany(request, env)) return json(429, { ok: false });

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json(413, { ok: false });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return json(400, { ok: false });
  }

  // The spam trap is filled: answer as if it worked, and keep nothing.
  if (str(body.website)) return json(200, { ok: true });

  const lead = readLead(body);
  if (!lead) return json(400, { ok: false });
  const errors = validateQuote(lead.values);
  if (Object.keys(errors).length) return json(400, { ok: false, errors });

  const saved = await save(env.DB, lead, formId(body.id));
  // This very form was already received (the visitor tried again after a cut connection).
  if (saved && !saved.created) return json(200, { ok: true });

  const site = canonicalOrigin(url);
  const notify = () => sendEmail(env, { ...buildEmail(lead, new Date(), site, saved?.id), to: (env.QUOTE_TO ?? '').split(',').map((s) => s.trim()).filter(Boolean), tag: 'devis' });

  // Not saved: the email is the only copy, so the visitor's answer depends on it.
  if (!saved) return (await notify()) ? json(200, { ok: true }) : json(502, { ok: false });

  // Saved: nothing can be lost any more, so the visitor does not wait for the emails.
  const { DB: db } = env;
  later((async () => {
    try {
      if (await notify()) await markEmailSent(db!, saved.id);
      const { email } = lead.values;
      // Once a day per address at most, so the form cannot be used to flood someone's mailbox.
      if (email && !(await confirmedRecently(db!, email, saved.id))) await sendEmail(env, buildConfirmation(email));
    } catch (e) {
      console.error('devis: after saving request ' + saved.id, e);
    }
  })());
  return json(200, { ok: true });
}

async function tooMany(request: Request, env: DevisEnv): Promise<boolean> {
  try {
    return !!env.DEVIS_LIMIT && !(await env.DEVIS_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' })).success;
  } catch (e) {
    // A broken limiter must not cost a request.
    console.error('devis: rate limiter', e);
    return false;
  }
}

/** Null when the request could not be saved: it then travels by email only. */
async function save(db: Database | undefined, { values: v, modele, page }: QuoteRequest, id: string) {
  if (!db) {
    console.error('devis: no database (DB) is bound');
    return null;
  }
  try {
    return await createLead(db, id, { source: 'site', societe: v.societe, type: v.type, nom: v.nom, phone: v.telephone, email: v.email, ville: v.ville, projets: v.projets, modele, page, message: v.message });
  } catch (e) {
    console.error('devis: could not save the request', e);
    return null;
  }
}

/** The form's own number, so that sending it twice counts once. */
const formId = (x: unknown) => (typeof x === 'string' && /^[\w-]{16,64}$/.test(x) ? x : crypto.randomUUID());

// ---------------------------------------------------------------------------------------------------------------

interface QuoteRequest { values: QuoteValues; modele: string; page: string }

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');

/** Keeps only the known fields, as clean strings. Null when a field has the wrong shape or is too long. */
function readLead(b: Record<string, unknown>): QuoteRequest | null {
  const keys: QuoteKey[] = ['societe', 'type', 'nom', 'telephone', 'email', 'ville', 'message'];
  const values = { projets: [], website: '' } as unknown as QuoteValues;
  for (const k of keys) {
    if (b[k] !== undefined && typeof b[k] !== 'string') return null;
    const v = str(b[k]);
    if (v.length > QUOTE_MAX[k]) return null;
    values[k] = v;
  }
  if (values.type && !isClientType(values.type)) return null;
  if (b.projets !== undefined && !Array.isArray(b.projets)) return null;
  values.projets = [...new Set(((b.projets as unknown[]) ?? []).filter(isProject))];

  const modele = str(b.modele);
  const page = str(b.page);
  if (modele.length > 200 || page.length > 200) return null;
  return { values, modele, page: page.startsWith('/') ? page : '' };
}

const label = (pairs: readonly (readonly [string, string])[], k: string) => pairs.find(([v]) => v === k)?.[1] ?? k;
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ');

/** The company's email. `id` is the request's number in the admin, when it could be saved. */
function buildEmail({ values: v, modele, page }: QuoteRequest, at: Date, site: string, id?: number) {
  const when = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Casablanca' }).format(at);
  // Only known when the visitor came from a page about one type of venue: the form does not ask.
  const typeLabel = label(CLIENT_TYPES, v.type);
  const projets = v.projets.map((p) => label(PROJECTS, p)).join(', ');
  const call = telHref(v.telephone);
  const whatsapp = hasWhatsapp(v.telephone) ? whatsappHref(v.telephone) : '';
  const open = id ? `${site}/admin/demandes/${id}` : '';

  // [label, plain text, html]. Empty optional fields are left out.
  const rows: [string, string, string][] = [];
  const add = (l: string, text: string, html = esc(text)) => { if (text) rows.push([l, text, html]); };
  add(QUOTE_LABELS.societe, v.societe);
  add(QUOTE_LABELS.type, typeLabel);
  add(QUOTE_LABELS.nom, v.nom);
  add(QUOTE_LABELS.telephone, v.telephone, `<a href="${esc(call)}">${esc(v.telephone)}</a>`);
  add(QUOTE_LABELS.email, v.email, `<a href="mailto:${esc(v.email)}">${esc(v.email)}</a>`);
  add(QUOTE_LABELS.ville, v.ville);
  add('Type de table', projets);
  add('Modèle', modele);
  add('Page', page && site + page, page && `<a href="${esc(site + page)}">${esc(page)}</a>`);

  const about = [typeLabel, v.ville].filter(Boolean).join(', ');
  const subject = oneLine(`Demande de devis : ${v.societe}${about && ` (${about})`}`);
  const text = [
    `Nouvelle demande de devis reçue le ${when}.`, '',
    ...rows.map(([l, t]) => `${l} : ${t}`),
    ...(v.message ? ['', `${QUOTE_LABELS.message} :`, v.message] : []),
    '', `Appeler ${v.nom} au ${v.telephone}.`,
    ...(whatsapp ? [`WhatsApp : ${whatsapp}`] : []),
    ...(open ? [`Ouvrir la demande : ${open}`] : ['Cette demande n’a pas pu être enregistrée dans la liste : gardez cet e-mail.']),
  ].join('\n');

  const button = (href: string, text: string, colour: string, ink = '#fff') =>
    `<a href="${esc(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 18px;background:${colour};color:${ink};text-decoration:none;border-radius:4px">${esc(text)}</a>`;
  const cell = 'padding:6px 16px 6px 0;vertical-align:top;';
  const html = `<!doctype html><html lang="fr"><body style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">
<p>Nouvelle demande de devis reçue le ${esc(when)}.</p>
<table role="presentation" style="border-collapse:collapse">
${rows.map(([l, , h]) => `<tr><th align="left" style="${cell}color:#666;font-weight:normal">${esc(l)}</th><td style="${cell}">${h}</td></tr>`).join('\n')}
</table>
${v.message ? `<p style="margin-top:20px;color:#666">${esc(QUOTE_LABELS.message)}</p><p style="white-space:pre-wrap;margin-top:0">${esc(v.message)}</p>` : ''}
<p style="margin-top:24px">${button(call, `Appeler ${v.nom}`, '#17130e')}${whatsapp && button(whatsapp, 'WhatsApp', '#c9a35b', '#16120b')}${open && button(open, 'Ouvrir la demande', '#7d5d20')}</p>
${open ? '' : '<p style="color:#a3301d">Cette demande n’a pas pu être enregistrée dans la liste : gardez cet e-mail.</p>'}
</body></html>`;

  const replyTo = v.email ? { email: v.email, name: oneLine(v.nom) } : undefined;
  return { subject, text, html, replyTo };
}

/** The client's confirmation. It repeats nothing typed in the form, so the form cannot be used to send someone a message. */
function buildConfirmation(to: string) {
  const paragraphs = [
    'Bonjour,',
    'Nous avons bien reçu votre demande de devis. Notre équipe vous appelle pour préciser votre besoin (modèles, quantités, livraison), puis établit votre devis.',
    `Pour nous joindre : ${company.phone} ou ${company.email}.`,
    'Pro Billard',
  ];
  const note = 'Vous n’avez rien demandé ? Quelqu’un a sans doute saisi votre adresse par erreur : ignorez cet e-mail.';
  return {
    to: [to],
    tag: 'devis-confirmation',
    fromName: 'Pro Billard',
    replyTo: { email: company.email, name: 'Pro Billard' },
    subject: 'Votre demande de devis est bien reçue',
    text: [...paragraphs, note].join('\n\n'),
    html: `<!doctype html><html lang="fr"><body style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">
${paragraphs.map((p) => `<p>${esc(p)}</p>`).join('\n')}
<p style="margin-top:24px;color:#666;font-size:13px">${esc(note)}</p>
</body></html>`,
  };
}
