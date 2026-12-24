// The client's page for one devis (or one facture), at /d/<token>: the total, the dates and the PDF. The token is the only key: it is
// random, given at validation, and never listed anywhere. The title and the preview hold no name and no price, because
// WhatsApp and others read them to show the link.

import { formatAmount } from '../src/lib/money';
import { DEFAULT_LOGO } from '../src/lib/devis-doc';
import { telHref } from '../src/lib/phone';
import { isOwner, type AccessEnv } from './access';
import { companyOf, dayOf, devisByToken, docOf, getImage, getPdf, isExpired, markSeen } from './devis-db';
import { factureByToken, factureCompany, factureNumber, facturePdf } from './factures-db';
import { html, type Html } from './html';
import type { Database } from './leads';
import { canonicalOrigin } from './origin';

export interface PublicDevisEnv extends AccessEnv {
  DB?: Database;
}

const CSS = `*{box-sizing:border-box}body{margin:0;background:#f8f5ef;color:#17130e;font:17px/26px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
main{max-width:520px;margin:0 auto;padding:24px 16px 64px}.card{padding:28px 24px;border-top:4px solid #c9a35b;background:#fff;border-radius:8px}
.logo{display:block;max-width:200px;max-height:120px;margin:0 0 24px}h1{margin:0;font-size:26px;line-height:32px}p{margin:8px 0;overflow-wrap:anywhere}
.total{margin:24px 0 0;font-size:30px;line-height:36px;font-weight:700;font-variant-numeric:tabular-nums}.muted{color:#5d5448}
.notice{margin:20px 0 0;padding:14px 16px;border-left:4px solid #b3261e;background:#fbeceb}
.btn{display:block;margin:24px 0 0;padding:14px 20px;border-radius:6px;background:#17130e;color:#fff;font-weight:600;text-align:center;text-decoration:none}
.btn+.btn{margin-top:10px;background:#fff;color:#17130e;box-shadow:inset 0 0 0 1px #8a7f6f}a:focus-visible{outline:3px solid #7d5d20;outline-offset:2px}footer{margin-top:20px;font-size:15px;line-height:22px;text-align:center}`;

/** Tells the site the page was really looked at: a preview made by an app never stays visible for two seconds. */
const VIEW_JS = `(()=>{let t;const go=()=>{clearTimeout(t);if(!document.hidden)t=setTimeout(()=>{document.removeEventListener('visibilitychange',go);fetch(location.pathname.replace(/\\/$/,'')+'/vu',{method:'POST'}).catch(()=>{})},2000)};document.addEventListener('visibilitychange',go);go()})()`;

export async function handlePublicDevis(request: Request, env: PublicDevisEnv): Promise<Response> {
  const url = new URL(request.url);
  const origin = canonicalOrigin(url);
  const isGet = request.method === 'GET' || request.method === 'HEAD';
  if (url.origin !== origin) return isGet ? Response.redirect(origin + url.pathname, 302) : new Response(null, { status: 403 });

  const headers = {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self' data:; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  };
  const file = (body: string, type: string) => new Response(body, { headers: { ...headers, 'Content-Type': type + '; charset=utf-8' } });
  const page = (status: number, title: string, body: Html, script = false) => new Response(html`<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${title}</title><meta property="og:title" content="${title}"><meta property="og:type" content="website"><link rel="icon" href="data:,"><link rel="stylesheet" href="/d/devis.css">${script && html`<script src="/d/vu.js" defer></script>`}</head>
<body><main>${body}</main></body></html>`.value, { status, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
  const notFound = () => page(404, 'Devis introuvable', html`<div class="card"><h1>Devis introuvable</h1><p>Ce lien n’est pas complet ou n’existe plus. Ouvrez-le de nouveau depuis le message reçu, ou contactez-nous.</p></div>`);

  /** The page of a facture: same address, no "Vu". */
  const facturePage = async (token: string, what = ''): Promise<Response> => {
    const db = env.DB!, f = await factureByToken(db, token);
    if (!f || what === 'devis.pdf') return notFound();
    const company = await factureCompany(db, f), number = factureNumber(f);
    if (what === 'logo') {
      const data = company.logo_id ? await getImage(db, company.logo_id) : null;
      return data ? new Response(bytes(data), { headers: { ...headers, 'Content-Type': 'image/jpeg' } }) : notFound();
    }
    const gone = f.state === 'annulee';
    const pdf = gone ? null : await facturePdf(db, f.id);
    if (what) return pdf ? new Response(bytes(pdf), { headers: { ...headers, 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="Facture-${number.replace(/\W+/g, '-')}.pdf"` } }) : notFound();
    return page(200, 'Facture - ' + company.name, html`<div class="card"><img class="logo" src="${company.logo_id ? `/d/${token}/logo` : DEFAULT_LOGO}" alt="${company.logo_id ? company.name : 'Pro Billard'}">
${gone
        ? html`<h1>Facture annulée</h1><p>La facture n° ${number} a été annulée. Contactez-nous si vous avez une question.</p>`
        : html`<h1>Facture n° ${number}</h1>
<p>${f.client_name}</p>
<p class="total">${formatAmount(f.total_ttc, '\u00a0')} DH TTC</p>
<p class="muted">Du ${dayOf(f.issued_at!)}</p>
${pdf ? html`<a class="btn" href="/d/${token}/facture.pdf">Ouvrir la facture (PDF)</a>` : html`<p class="notice">Le PDF est en préparation. Rouvrez ce lien dans quelques minutes.</p>`}`}
${company.phone && html`<a class="btn" href="${telHref(company.phone)}">Appeler ${company.name}</a>`}</div><footer class="muted">${[company.name, company.address, company.phone].filter(Boolean).join(' · ')}</footer>`);
  };

  if (isGet && url.pathname === '/d/devis.css') return file(CSS, 'text/css');
  if (isGet && url.pathname === '/d/vu.js') return file(VIEW_JS, 'text/javascript');

  const [, token, what] = /^\/d\/([\w-]{22})(?:\/((?:devis|facture)\.pdf|logo|vu))?\/?$/.exec(url.pathname) ?? [];
  if (!token || !env.DB) return notFound();
  const db = env.DB;
  try {
    if (!isGet) {
      if (request.method !== 'POST' || what !== 'vu') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
      if (request.headers.get('Origin') === origin && !(await isOwner(request, env))) await markSeen(db, token);
      return new Response(null, { status: 204, headers });
    }
    const d = await devisByToken(db, token);
    if (what === 'vu') return notFound();
    if (!d) return await facturePage(token, what);
    if (what === 'facture.pdf') return notFound();
    const company = await companyOf(db, d);
    const doc = docOf(d, company);

    if (what === 'logo') {
      const data = company.logo_id ? await getImage(db, company.logo_id) : null;
      return data ? new Response(bytes(data), { headers: { ...headers, 'Content-Type': 'image/jpeg' } }) : notFound();
    }
    const title = 'Devis - ' + company.name;
    const contact = html`${company.phone && html`<a class="btn" href="${telHref(company.phone)}">Appeler ${company.name}</a>`}`;
    const logo = html`<img class="logo" src="${company.logo_id ? `/d/${token}/logo` : DEFAULT_LOGO}" alt="${company.logo_id ? company.name : 'Pro Billard'}">`;
    const foot = html`<footer class="muted">${[company.name, company.address, company.phone].filter(Boolean).join(' · ')}</footer>`;

    if (d.state === 'remplace') {
      return page(what ? 410 : 200, title, html`<div class="card">${logo}<h1>Ce devis a été remplacé</h1><p>Une version plus récente du devis n° ${doc.number} a été préparée. Contactez-nous si vous ne l’avez pas reçue.</p>${contact}</div>${foot}`);
    }
    const pdf = await getPdf(db, d.id);
    if (what === 'devis.pdf') {
      if (!pdf) return notFound();
      return new Response(bytes(pdf), { headers: { ...headers, 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="Devis-${doc.number.replace(/\W+/g, '-')}.pdf"` } });
    }
    return page(200, title, html`<div class="card">${logo}
<h1>Devis n° ${doc.number}</h1>
<p>${doc.client.name}</p>
<p class="total">${formatAmount(d.total_ttc, '\u00a0')} DH TTC</p>
<p class="muted">Du ${doc.date}, valable jusqu’au ${doc.validUntil}</p>
${isExpired(d) && html`<p class="notice">Ce devis n’est plus valable. Contactez-nous pour le mettre à jour.</p>`}
${pdf ? html`<a class="btn" href="/d/${token}/devis.pdf">Ouvrir le devis (PDF)</a>` : html`<p class="notice">Le PDF est en préparation. Rouvrez ce lien dans quelques minutes.</p>`}
${contact}</div>${foot}`, true);
  } catch (e) {
    // The path holds the client's key: it stays out of the log.
    console.error('client devis: ' + (what ?? 'page'), e);
    return page(500, 'Devis', html`<div class="card"><h1>Un instant</h1><p>Le devis n’a pas pu être chargé. Réessayez dans quelques minutes.</p></div>`);
  }
}

const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
