// POST /api/devis: receives the quote form's JSON, checks it, and emails the lead to the company through Brevo.
// A Cloudflare Pages Function: Cloudflare deploys everything in functions/ next to the static site in dist/.
// Settings are in the Pages project (Settings > Variables and secrets); for local runs, in .dev.vars. See the README.

import { CLIENT_TYPES, PROJECTS, QUOTE_LABELS, QUOTE_MAX, isClientType, isProject, validateQuote, type QuoteKey, type QuoteValues } from '../../src/lib/quote';

interface Env {
  /** Brevo API key (SMTP & API > API keys). A secret. */
  BREVO_API_KEY?: string;
  /** Who receives the leads. Several addresses are separated by commas. */
  QUOTE_TO?: string;
  /** The sender: an address Brevo has verified, ideally on the company's own domain. */
  QUOTE_FROM?: string;
  QUOTE_FROM_NAME?: string;
  /** "true": log the email instead of sending it. For local testing only. */
  QUOTE_DRY_RUN?: string;
  /** Optional KV namespace: when bound, every lead is also kept there, so none is lost if the email fails. */
  LEADS?: { put(key: string, value: string): Promise<void> };
}
interface Context { request: Request; env: Env; waitUntil(p: Promise<unknown>): void }

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
/** Far more than the longest valid request (about 4 KB of text). */
const MAX_BODY = 16_384;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export const onRequestPost = async ({ request, env }: Context): Promise<Response> => {
  // Only the site's own pages may post here.
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json(403, { ok: false });
  if (!(request.headers.get('Content-Type') ?? '').includes('application/json')) return json(415, { ok: false });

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

  // The spam trap is filled: answer as if it worked, and send nothing.
  if (str(body.website)) return json(200, { ok: true });

  const lead = readLead(body);
  if (!lead) return json(400, { ok: false });
  const errors = validateQuote(lead.values);
  if (Object.keys(errors).length) return json(400, { ok: false, errors });

  const at = new Date();
  const site = new URL(request.url).origin;
  const email = buildEmail(lead, at, site);

  if (env.LEADS) {
    try {
      await env.LEADS.put(`lead:${at.toISOString()}:${crypto.randomUUID()}`, JSON.stringify({ at: at.toISOString(), ...lead.values, modele: lead.modele, page: lead.page }));
    } catch (e) {
      console.error('devis: could not store the lead', e);
    }
  }

  if (env.QUOTE_DRY_RUN === 'true') {
    console.log('devis (dry run, not sent):\n' + JSON.stringify(email, null, 2));
    return json(200, { ok: true });
  }

  const to = (env.QUOTE_TO ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!env.BREVO_API_KEY || !env.QUOTE_FROM || !to.length) {
    console.error('devis: BREVO_API_KEY, QUOTE_FROM and QUOTE_TO must all be set');
    return json(503, { ok: false });
  }

  const res = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: env.QUOTE_FROM, name: env.QUOTE_FROM_NAME || 'Site Pro Billard' },
      to: to.map((address) => ({ email: address })),
      ...(email.replyTo && { replyTo: email.replyTo }),
      subject: email.subject,
      htmlContent: email.html,
      textContent: email.text,
      tags: ['devis'],
    }),
  });
  if (!res.ok) {
    console.error(`devis: Brevo answered ${res.status}: ${(await res.text()).slice(0, 500)}`);
    return json(502, { ok: false });
  }
  return json(200, { ok: true });
};

// ---------------------------------------------------------------------------------------------------------------

interface Lead { values: QuoteValues; modele: string; page: string }

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');

/** Keeps only the known fields, as clean strings. Null when a field has the wrong shape or is too long. */
function readLead(b: Record<string, unknown>): Lead | null {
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
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ');

function buildEmail({ values: v, modele, page }: Lead, at: Date, site: string) {
  const when = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Casablanca' }).format(at);
  const typeLabel = label(CLIENT_TYPES, v.type);
  const projets = v.projets.map((p) => label(PROJECTS, p)).join(', ');
  const telHref = 'tel:' + v.telephone.replace(/[^+\d]/g, '');

  // [label, plain text, html]. Empty optional fields are left out.
  const rows: [string, string, string][] = [];
  const add = (l: string, text: string, html = esc(text)) => { if (text) rows.push([l, text, html]); };
  add(QUOTE_LABELS.societe, v.societe);
  add(QUOTE_LABELS.type, typeLabel);
  add(QUOTE_LABELS.nom, v.nom);
  add(QUOTE_LABELS.telephone, v.telephone, `<a href="${esc(telHref)}">${esc(v.telephone)}</a>`);
  add(QUOTE_LABELS.email, v.email, `<a href="mailto:${esc(v.email)}">${esc(v.email)}</a>`);
  add(QUOTE_LABELS.ville, v.ville);
  add('Type de table', projets);
  add('Modèle', modele);
  add('Page', page && site + page, page && `<a href="${esc(site + page)}">${esc(page)}</a>`);

  const subject = oneLine(`Demande de devis : ${v.societe} (${typeLabel}${v.ville ? ', ' + v.ville : ''})`);
  const text = [
    `Nouvelle demande de devis reçue le ${when}.`, '',
    ...rows.map(([l, t]) => `${l} : ${t}`),
    ...(v.message ? ['', `${QUOTE_LABELS.message} :`, v.message] : []),
    '', `Rappeler ${v.nom} au ${v.telephone}.`,
  ].join('\n');

  const cell = 'padding:6px 16px 6px 0;vertical-align:top;';
  const html = `<!doctype html><html lang="fr"><body style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">
<p>Nouvelle demande de devis reçue le ${esc(when)}.</p>
<table role="presentation" style="border-collapse:collapse">
${rows.map(([l, , h]) => `<tr><th align="left" style="${cell}color:#666;font-weight:normal">${esc(l)}</th><td style="${cell}">${h}</td></tr>`).join('\n')}
</table>
${v.message ? `<p style="margin-top:20px;color:#666">${esc(QUOTE_LABELS.message)}</p><p style="white-space:pre-wrap;margin-top:0">${esc(v.message)}</p>` : ''}
<p style="margin-top:24px"><a href="${esc(telHref)}" style="display:inline-block;padding:10px 18px;background:#1a1a1a;color:#fff;text-decoration:none;border-radius:4px">Rappeler ${esc(v.nom)}</a></p>
</body></html>`;

  const replyTo = v.email ? { email: v.email, name: oneLine(v.nom) } : undefined;
  return { subject, text, html, replyTo };
}
