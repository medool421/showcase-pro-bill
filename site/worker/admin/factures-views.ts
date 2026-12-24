// The admin's pages for the factures. The draft's form, the totals and the PDF's script are those of the devis.

import { formatAmount, MAX_LINES, plainAmount, splitServices } from '../../src/lib/money';
import type { DevisDoc } from '../../src/lib/devis-doc';
import { hasWhatsapp, whatsappHref } from '../../src/lib/phone';
import { linesOf, remiseOf, type Company, type PriceItem } from '../devis-db';
import { factureNumber, isoDay, PAYMENT_METHODS, standingOf, type Facture, type FactureEvent, type FactureRow, type Filter, type Payment, type Standing } from '../factures-db';
import { html, type Html } from '../html';
import { dh, draftForm, field, SCRIPT, summary, type DraftErrors, type Typed } from './devis-views';
import { ago, formId, layout, when } from './views';

const IN = { section: 'factures' } as const;
export interface FactureTyped extends Typed { payment_method: string; order_number: string }
export type FactureErrors = DraftErrors & { payment_method?: string };

export const factureName = (f: Pick<Facture, 'number' | 'year'>) => (f.number ? 'Facture ' + factureNumber(f) : 'Brouillon de facture');
const STANDINGS: Record<Standing, [string, string]> = {
  brouillon: ['Brouillon', ''], annulee: ['Annulée', ''], payee: ['Payée', ' badge--good'], partielle: ['Payée en partie', ' badge--going'], retard: ['En retard', ' badge--late'], a_payer: ['À payer', ' badge--todo'],
};
const badge = (f: FactureRow | Facture, place = '') => {
  const [text, tone] = STANDINGS[standingOf(f)];
  return html`<span class="${place}badge${tone}">${text}</span>`;
};

export const factureItem = (f: FactureRow, withClient = false): Html => html`<li class="lead"><a class="lead__open lead__open--devis" href="/admin/factures/${f.id}">
<span class="lead__name">${factureName(f)}${withClient && f.client_name && ' · ' + f.client_name}</span>
<span class="lead__amount">${dh(f.total_ttc)}</span>
<span class="lead__meta">${ago(f.issued_at ?? f.created_at)}</span>
${badge(f, 'lead__state ')}
</a></li>`;

const FILTERS: [Filter, string][] = [['', 'Toutes'], ['a_payer', 'À payer'], ['payees', 'Payées'], ['brouillons', 'Brouillons']];

export function factureListPage(p: { factures: FactureRow[]; more: boolean; owed: number; page: number; search: string; filter: Filter }): Html {
  const here = (n: number, filter = p.filter, q = p.search) => '/admin/factures' + (String(new URLSearchParams({ ...(q && { q }), ...(filter && { etat: filter }), ...(n > 1 && { page: String(n) }) })).replace(/^(?=.)/, '?'));
  return layout('Factures', html`
<div class="head"><h1>Factures</h1>
<form class="search" action="/admin/factures" role="search">
<label class="sr" for="q">Rechercher une facture</label>
<input id="q" name="q" type="search" value="${p.search}" placeholder="Numéro (12/26) ou client" maxlength="100">
<button class="btn">Rechercher</button>
</form></div>
<div class="owed"><p><span class="muted">Reste à encaisser</span><br><strong>${dh(p.owed)}</strong></p>
<form method="post" action="/admin/factures/nouvelle" autocomplete="off">${formId()}<button class="btn">Facture sans devis</button></form></div>
<nav class="filters" aria-label="Afficher">${FILTERS.map(([k, name]) => html`<a class="btn btn--small" href="${here(1, k, '')}"${!p.search && k === p.filter && html` aria-current="page"`}>${name}</a>`)}</nav>
${p.search && html`<p>Résultats pour « ${p.search} »</p>`}
${p.factures.length ? html`<ul class="leads leads--page">${p.factures.map((f) => factureItem(f, true))}</ul>` : html`<p class="panel muted">${p.search ? 'Aucune facture ne correspond.' : p.filter ? 'Aucune facture ici.' : 'Aucune facture. Ouvrez un devis validé, puis « Créer la facture ».'}</p>`}
${(p.page > 1 || p.more) && html`<nav class="pages" aria-label="Pages">${p.page > 1 && html`<a href="${here(p.page - 1)}">Plus récentes</a>`}${p.more && html`<a href="${here(p.page + 1)}">Plus anciennes</a>`}</nav>`}`, IN);
}

/** Shown while the tables of migrations/0003_factures.sql are not in the database. */
export const notReadyPage = (): Html => layout('Factures', html`<div class="panel narrow"><h1>Factures</h1>
<p>Cette partie n’est pas encore activée : il manque ses tables dans la base de données.</p>
<p>Dans Cloudflare, ouvrez <strong>Storage &amp; databases</strong>, <strong>D1</strong>, <strong>probillard-leads</strong>, puis <strong>Console</strong>. Collez-y le contenu du fichier <strong>site/migrations/0003_factures.sql</strong> et exécutez-le une seule fois.</p>
<p>Les demandes et les devis fonctionnent normalement.</p></div>`, IN);

export function typedFacture(f: Facture): FactureTyped {
  const { lines, livraison, installation, city } = splitServices(linesOf(f));
  return {
    company_id: String(f.company_id), client_name: f.client_name, client_ice: f.client_ice, client_address: f.client_address, client_phone: f.client_phone, client_email: f.client_email,
    price_mode: f.price_mode, validity_days: String(f.due_days), terms: f.terms, payment_method: f.payment_method, order_number: f.order_number ?? '',
    livraison: livraison ? plainAmount(livraison.price) : '', installation: installation ? plainAmount(installation.price) : '', livraison_ville: city,
    lines: lines.slice(0, MAX_LINES).map((l) => ({ label: l.label, qty: String(l.qty), price: plainAmount(l.price) })),
  };
}

const crumbOf = (f: Facture, devisNumber: string) => (f.devis_id ? html`<a href="/admin/devis/${f.devis_id}">Devis ${devisNumber}</a>` : html`<a href="/admin/factures">Factures</a>`);

export function factureDraftPage(f: Facture, devisNumber: string, companies: Company[], prices: PriceItem[], v: FactureTyped, errors: FactureErrors): Html {
  const own = '/admin/factures/' + f.id;
  return layout('Brouillon de facture', html`
<p class="crumb">${crumbOf(f, devisNumber)}</p>
<h1>Nouvelle facture</h1>
${Object.keys(errors).length > 0 && html`<p class="notice notice--warn" role="alert">La facture n’est pas encore enregistrée : corrigez les champs indiqués.</p>`}
${draftForm({
    own, companies, prices, v, errors, fixedCompany: !!f.devis_id, remise: remiseOf(f), note: 'La facture montre toujours les prix HT, la TVA et le total TTC.',
    days: html`${f.order_number !== undefined && field(errors, 'order_number', 'N° de bon de commande', v.order_number, 40, html``, 'Facultatif. Celui du client, s’il en a donné un.')}
${field(errors, 'validity_days', 'À payer sous, en jours', v.validity_days, 3, html`inputmode="numeric"`, '0 : payable à réception.')}
<div class="field"><label for="f-payment_method">Mode de règlement</label><select id="f-payment_method" name="payment_method"><option value="">Non précisé</option>${PAYMENT_METHODS.map((m) => html`<option${m === v.payment_method && html` selected`}>${m}</option>`)}</select></div>`,
  })}
<p class="danger"><a href="${own}/supprimer">Supprimer ce brouillon</a></p>`, { script: SCRIPT, ...IN });
}

/** `next`: the number it will get, null when it is the company's first of the year and the number is to be chosen. */
export function factureCheckPage(f: Facture, doc: DevisDoc, p: { problems: { text: string; href: string }[]; advice: string[]; next: number | null; first: string; error: string }): Html {
  const own = '/admin/factures/' + f.id;
  return layout('Vérifier la facture', html`
<p class="crumb"><a href="${own}">Modifier le brouillon</a></p>
<h1>Vérifier la facture</h1>
<p>Pour <strong>${doc.client.name || '(sans nom)'}</strong>, au nom de <strong>${doc.company.name}</strong>. ${doc.due.startsWith('à') ? 'Payable ' + doc.due : 'À payer au plus tard le ' + doc.due}.</p>
<div class="stack stack--page split split--right">
<section class="panel"><h2>Contenu</h2>
${summary(doc)}
${doc.reference && html`<p>${doc.reference}</p>`}
${doc.payment && html`<p>Mode de règlement : ${doc.payment}</p>`}
${doc.terms && html`<p class="pre">${doc.terms}</p>`}</section>
<section class="panel"><h2>Validation</h2>
<div data-devis="${f.id}" data-base="${own}" data-draft-pdf>
<p class="row"><a class="btn" data-open-pdf target="_blank" hidden>Voir l’aperçu PDF</a><span class="muted small" data-pdf-status role="status">Préparation de l’aperçu…</span></p>
</div>
${p.advice.length > 0 && html`<div class="notice">${p.advice.map((a) => html`<p>${a}</p>`)}</div>`}
${p.problems.length
    ? html`<div class="notice notice--warn"><p>Avant de valider :</p><ul>${p.problems.map((x) => html`<li><a href="${x.href}">${x.text}</a></li>`)}</ul></div>`
    : html`<div class="notice"><p>${p.next && html`Elle aura le numéro <strong>${p.next}</strong>. `}Une facture validée est verrouillée et garde son numéro. En cas d’erreur, il faudra l’annuler et en refaire une.</p></div>
<form method="post" action="${own}/valider" autocomplete="off">${formId()}<input type="hidden" name="seen" value="${f.updated_at}">
${p.next === null && field({ first: p.error }, 'first', 'Numéro de cette facture', p.first, 6, html`inputmode="numeric"`, 'Première facture de l’année ici. Si vous en avez déjà fait ailleurs cette année, mettez le numéro qui suit la dernière. Les suivantes continueront toutes seules.')}
<div class="actions"><button class="btn btn--primary">Valider la facture</button>
<a class="btn" href="${own}">Modifier</a></div></form>`}</section>
</div>`, { script: SCRIPT, ...IN });
}

const EVENTS: Record<FactureEvent['kind'], string> = { valide: 'Facture validée', whatsapp: 'Ouverte dans WhatsApp pour envoi', partage: 'PDF partagé', email: 'Envoyée par e-mail à ', paiement: 'Paiement : ', retrait: 'Paiement retiré : ', annule: 'Facture annulée' };

export interface PaymentTyped { amount: string; day: string; method: string; error: string }

export function facturePage(p: { f: Facture; doc: DevisDoc; devisNumber: string; payments: Payment[]; history: FactureEvent[]; hasPdf: boolean; link: string; typed?: PaymentTyped }): Html {
  const { f, doc, payments } = p;
  const own = '/admin/factures/' + f.id;
  const live = f.state === 'valide', left = f.total_ttc - f.paid;
  const mobile = hasWhatsapp(f.client_phone);
  const message = `Bonjour, voici votre facture n° ${doc.number} de ${doc.company.name}, d’un montant de ${formatAmount(f.total_ttc)} DH TTC : ${p.link}`;
  const today = isoDay(new Date().toISOString());
  const t = p.typed ?? { amount: plainAmount(left), day: today, method: f.payment_method || PAYMENT_METHODS[0], error: '' };
  return layout(factureName(f), html`
<p class="crumb">${crumbOf(f, p.devisNumber)}</p>
<h1>${factureName(f)}</h1>
<p class="muted">${f.client_name} · ${dh(f.total_ttc)} TTC · ${doc.company.name} ${badge(f)}</p>
${f.state === 'annulee' && html`<div class="notice notice--warn"><p>Cette facture est annulée. Elle garde son numéro et ne compte plus dans le reste à encaisser.</p>
<form method="post" action="${own}/refaire" autocomplete="off">${formId()}<button class="btn">Refaire une facture corrigée</button></form></div>`}

<div class="stack stack--page split split--right">
<div class="stack">
<section class="panel"><h2>${live ? 'Envoyer au client' : 'PDF'}</h2>
<div data-devis="${f.id}" data-base="${own}" data-what="La facture, elle, est bien enregistrée." data-file="Facture-${doc.number.replace(/\W+/g, '-')}.pdf"${p.hasPdf && html` data-has-pdf`}>
<p class="notice" data-pdf-status role="status"${p.hasPdf && html` hidden`}>Création du PDF…</p>
<div class="actions">
${live && html`${mobile && html`<a class="btn btn--whatsapp" data-needs-pdf data-sent="whatsapp" href="${whatsappHref(f.client_phone, message)}" target="_blank" rel="noopener"${!p.hasPdf && html` hidden`}>WhatsApp</a>`}
<button class="btn btn--primary" type="button" data-share hidden>Partager le PDF</button>
<a class="btn" data-needs-pdf href="${own}/email"${!p.hasPdf && html` hidden`}>E-mail</a>`}
<a class="btn" data-needs-pdf href="${own}/pdf" target="_blank"${!p.hasPdf && html` hidden`}>Voir le PDF</a>
</div>
${live && !mobile && html`<p class="muted small">Pas de bouton WhatsApp : le numéro du client n’est pas un mobile.</p>`}
</div></section>

<section class="panel" id="paiements"><h2>Paiements</h2>
${payments.length > 0 && html`<ul class="plain">${payments.map((x) => html`<li class="item payment"><span>${dh(x.amount)}<br><span class="muted small">${x.day.split('-').reverse().join('/')} · ${x.method}</span></span>
${live && html`<form method="post" action="${own}/retirer" autocomplete="off">${formId()}<input type="hidden" name="payment" value="${x.id}"><button class="btn btn--small" aria-label="Retirer le paiement de ${dh(x.amount)}">Retirer</button></form>`}</li>`)}</ul>`}
${live && html`<div class="totals"><div><span>Payé</span><span>${dh(f.paid)}</span></div><div class="strong"><span>Reste à payer</span><span>${dh(left)}</span></div></div>`}
${live && left > 0 && html`<form class="new" method="post" action="${own}/paiement" autocomplete="off" novalidate>${formId()}
<div class="fields fields--three">
<div class="field"><label for="f-amount">Montant reçu, en DH</label><input id="f-amount" name="amount" value="${t.amount}" inputmode="decimal" maxlength="16"${t.error && html` aria-invalid="true" aria-describedby="e-amount"`}></div>
<div class="field"><label for="f-day">Date</label><input id="f-day" name="day" type="date" value="${t.day}" max="${today}"></div>
<div class="field"><label for="f-method">Mode</label><select id="f-method" name="method">${PAYMENT_METHODS.map((m) => html`<option${m === t.method && html` selected`}>${m}</option>`)}</select></div>
</div>
${t.error && html`<p class="error" id="e-amount" role="alert">${t.error}</p>`}
<div class="row"><button class="btn btn--primary">Ajouter le paiement</button></div></form>`}
</section>

<section class="panel"><h2>Contenu</h2>
${summary(doc)}</section>
</div>
<div class="stack">
<section class="panel"><h2>Détails</h2>
<dl>
<div><dt>Date</dt><dd>${doc.date}</dd></div>
<div><dt>Échéance</dt><dd>${doc.due[0].toUpperCase() + doc.due.slice(1)}</dd></div>
${[['N° de bon de commande', f.order_number], ['Mode de règlement', doc.payment], ['Conditions', doc.terms], ['ICE du client', f.client_ice], ['Adresse', f.client_address], ['Téléphone', f.client_phone], ['E-mail', f.client_email]].map(([k, v]) => v && html`<div><dt>${k}</dt><dd class="pre">${v}</dd></div>`)}
${live && html`<div><dt>Lien du client</dt><dd><a href="${p.link}" target="_blank" rel="noopener">${p.link}</a></dd></div>`}
</dl></section>

<section class="panel"><h2>Historique</h2>
<ul class="plain history">${p.history.map((e) => html`<li><span class="muted">${when(e.at)}</span> ${EVENTS[e.kind]}${e.detail}</li>`)}</ul></section>
</div>
</div>
${live && html`<p class="danger"><a href="${own}/annuler">Annuler cette facture</a></p>`}`, { script: SCRIPT, ...IN });
}

export function factureEmailPage(f: Facture, doc: DevisDoc, to: string, error = ''): Html {
  const own = '/admin/factures/' + f.id;
  return layout('Envoyer par e-mail', html`<div class="narrow">
<p class="crumb"><a href="${own}">${factureName(f)}</a></p>
<h1>Envoyer par e-mail</h1>
<p>Le client reçoit le PDF en pièce jointe et le lien de la facture. Sa réponse arrive à ${doc.company.email || 'l’adresse d’envoi'}.</p>
<form class="new panel" method="post" action="${own}/email" autocomplete="off" novalidate>
${formId()}
${field({ to: error }, 'to', 'Adresse du client', to, 160, html`type="email"`)}
<div class="actions"><button class="btn btn--primary">Envoyer</button><a class="btn" href="${own}">Annuler</a></div>
</form></div>`, { script: SCRIPT, ...IN });
}

/** Deleting a draft, or cancelling a facture. */
export function factureEndPage(f: Facture): Html {
  const own = '/admin/factures/' + f.id, draft = f.state === 'brouillon';
  return layout(draft ? 'Supprimer' : 'Annuler', html`<div class="panel narrow"><h1>${draft ? 'Supprimer ce brouillon ?' : `Annuler la facture ${factureNumber(f)} ?`}</h1>
<p>${[f.client_name, dh(f.total_ttc) + ' TTC'].filter(Boolean).join(' · ')}</p>
${draft
    ? html`<p>Aucun numéro n’est perdu : un brouillon n’en a pas.</p>`
    : f.paid
      ? html`<p class="notice notice--warn">Cette facture a déjà des paiements. Retirez-les d’abord si vous voulez vraiment l’annuler.</p>`
      : html`<p>Elle reste dans la liste avec son numéro, marquée « Annulée », et vous pourrez en refaire une corrigée. On ne peut pas revenir en arrière.</p>
<p>Si le client l’a déjà reçue, demandez à votre comptable s’il faut aussi un avoir.</p>`}
<div class="actions">
${(draft || !f.paid) && html`<form method="post" action="${own}/${draft ? 'supprimer' : 'annuler'}" autocomplete="off">${formId()}<button class="btn btn--danger">${draft ? 'Supprimer' : 'Annuler la facture'}</button></form>`}
<a class="btn" href="${own}">Retour</a>
</div></div>`, IN);
}
