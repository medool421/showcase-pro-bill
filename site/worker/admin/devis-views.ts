// The admin's pages for the devis, the companies that issue them and the price list. The script client/devis.ts adds the
// live totals and draws the PDF; it finds its elements by their data- attributes.

import { hasWhatsapp, whatsappHref } from '../../src/lib/phone';
import { formatAmount, MAX_LABEL, MAX_LINES, plainAmount, SERVICES, splitServices, type Remise, type ServiceKey } from '../../src/lib/money';
import { DEFAULT_COLOR, type DevisDoc } from '../../src/lib/devis-doc';
import { ACCESSORY_KINDS, accessoryKind, groupsOf, packOf, type AccessoryKind } from '../../src/lib/price-groups';
import { ownChoice, packChoice } from '../../src/lib/table-extras';
import { isExpired, linesOf, numberOf, type Company, type Devis, type DevisEvent, type DevisRow, type PriceItem } from '../devis-db';
import { html, type Html } from '../html';
import { CITIES, cityIn, OTHER_CITY } from './cities';
import type { FactureRow } from '../factures-db';
import { factureItem } from './factures-views';
import { ago, formId, layout, when } from './views';

export const SCRIPT = '/admin-assets/devis.js';
const NBSP = '\u00a0';
/** "100 000.00 DH", never cut at the end of a line. */
export const dh = (centimes: number) => formatAmount(centimes, NBSP) + NBSP + 'DH';
const nameOf = (d: Pick<Devis, 'number' | 'year' | 'version' | 'state'>) => (d.number ? 'Devis ' + numberOf(d) : 'Brouillon de devis');

const EVENTS: Record<DevisEvent['kind'], string> = { valide: 'validé', whatsapp: 'ouvert dans WhatsApp pour envoi', partage: 'PDF partagé', email: 'envoyé par e-mail', vu: 'ouvert par le client' };
export const describeDevis = (e: Pick<DevisEvent, 'kind' | 'detail'> & Pick<Devis, 'number' | 'year' | 'version'>) => `Devis ${numberOf(e)} ${EVENTS[e.kind]}${e.detail && ' à ' + e.detail}`;

function stateOf(d: DevisRow): string {
  if (d.state === 'brouillon') return 'Brouillon';
  if (d.state === 'remplace') return 'Remplacé';
  return d.first_seen_at ? 'Vu par le client' : d.sent_at ? 'Envoyé' : 'Validé, pas encore envoyé';
}

const toneOf = (d: DevisRow) => (d.state === 'valide' ? (d.first_seen_at ? ' badge--good' : d.sent_at ? ' badge--going' : ' badge--todo') : '');

export function devisItem(d: DevisRow, withClient = false): Html {
  return html`<li class="lead"><a class="lead__open lead__open--devis" href="/admin/devis/${d.id}">
<span class="lead__name">${nameOf(d)}${withClient && d.client_name && ' · ' + d.client_name}</span>
<span class="lead__amount">${dh(d.total_ttc)}</span>
<span class="lead__meta">${ago(d.issued_at ?? d.created_at)}</span>
<span class="lead__state badge${toneOf(d)}">${stateOf(d)}</span>
</a></li>`;
}

export function devisListPage(p: { devis: DevisRow[]; more: boolean; page: number; search: string }): Html {
  const here = (n: number) => '/admin/devis?' + new URLSearchParams({ ...(p.search && { q: p.search }), page: String(n) });
  return layout('Devis', html`
<div class="head"><h1>Devis</h1>
<form class="search" action="/admin/devis" role="search">
<label class="sr" for="q">Rechercher un devis</label>
<input id="q" name="q" type="search" value="${p.search}" placeholder="Numéro (12/26) ou client" maxlength="100">
<button class="btn">Rechercher</button>
</form></div>
${p.search && html`<p>Résultats pour « ${p.search} »</p>`}
${p.devis.length ? html`<ul class="leads leads--page">${p.devis.map((d) => devisItem(d, true))}</ul>` : html`<p class="panel muted">${p.search ? 'Aucun devis ne correspond.' : 'Aucun devis. Ouvrez une demande, puis « Créer un devis ».'}</p>`}
${(p.page > 1 || p.more) && html`<nav class="pages" aria-label="Pages">${p.page > 1 && html`<a href="${here(p.page - 1)}">Plus récents</a>`}${p.more && html`<a href="${here(p.page + 1)}">Plus anciens</a>`}</nav>`}`, { section: 'devis' });
}

// --- A draft -------------------------------------------------------------------------------------------------------

/** The draft's form as typed, so nothing is lost when something in it is wrong. */
export interface Typed {
  company_id: string; client_name: string; client_ice: string; client_address: string; client_phone: string; client_email: string;
  price_mode: string; validity_days: string; terms: string;
  /** Prices of the services. Empty: not on the devis. */
  livraison: string; installation: string;
  /** The delivery's city, shown on the devis. */
  livraison_ville: string;
  lines: { label: string; qty: string; price: string }[];
}
export type DraftErrors = Partial<Record<Exclude<keyof Typed, 'lines'> | `line${number}`, string>>;

/** The devis's lines, with those of the services set apart for their own fields. Until there is a delivery, its city is the client's. */
function splitLines(d: Devis): Pick<Typed, 'lines' | ServiceKey | 'livraison_ville'> {
  const { lines, livraison, installation, city } = splitServices(linesOf(d));
  return {
    livraison: livraison ? plainAmount(livraison.price) : '', installation: installation ? plainAmount(installation.price) : '',
    livraison_ville: livraison ? city : cityIn(d.client_address),
    lines: lines.map((l) => ({ label: l.label, qty: String(l.qty), price: plainAmount(l.price) })),
  };
}

/** The delivery's city: one of the list, or "Autre ville…" and a field to write it (shown by client/devis.ts). */
function citySelect(city: string, error = ''): Html {
  const other = !!city && !CITIES.includes(city);
  return html`<div><label for="f-livraison_ville">Ville de livraison</label>
<select id="f-livraison_ville" name="livraison_ville" data-city><option value="">Choisir…</option><option value="${OTHER_CITY}"${other && html` selected`}>Autre ville…</option>${CITIES.map((c) => html`<option${c === city && html` selected`}>${c}</option>`)}</select>
<input class="services__other" name="livraison_autre" value="${other && city}" maxlength="60" placeholder="Écrivez la ville" aria-label="Autre ville de livraison" data-city-other${error && html` aria-invalid="true" aria-describedby="e-livraison_ville"`}${!other && html` hidden`}>
${error && html`<p class="error" id="e-livraison_ville">${error}</p>`}</div>`;
}

export const typedOf = (d: Devis): Typed => ({
  company_id: String(d.company_id), client_name: d.client_name, client_ice: d.client_ice, client_address: d.client_address, client_phone: d.client_phone, client_email: d.client_email,
  price_mode: d.price_mode, validity_days: String(d.validity_days), terms: d.terms,
  ...splitLines(d),
});

/** The choices of a line. The list shows short names; the devis gets the whole one. An accessory is there only with a price: the others come with a table. */
const lineOptions = (prices: PriceItem[]) => html`<option value="">Choisir une table…</option>${groupsOf(prices.filter((p) => p.price !== null || !accessoryKind(p.name))).map(({ title, accessory, items }) => html`<optgroup label="${accessory && 'Accessoires : '}${title}">${items.map((p) => html`<option value="${p.name}" data-price="${p.price}">${p.name.replace(/^Table de (?:pool|snooker|billard) /i, '')}${p.price !== null && ` (${dh(p.price).replace('.00', '')})`}</option>`)}</optgroup>`)}<option value="" data-free>Écrire moi-même…</option>`;

/** What a table is sold with, under its line: client/devis.ts fills the lists and writes the choices in the line's text (src/lib/table-extras.ts). */
/** The accessories to pick one by one: all but the cloths and the balls, which have a list of their own. */
const accessoryOptions = (prices: PriceItem[]) => html`<option value="">Ajouter un accessoire…</option>${groupsOf(prices).filter((g) => g.accessory && g.accessory !== 'tapis' && g.accessory !== 'billes').map((g) => html`<optgroup label="${g.title}">${g.items.map((p) => html`<option>${p.name}</option>`)}</optgroup>`)}`;

const extraFields = (i: number | string, accessories: Html) => html`<div class="line__with" data-with hidden>
<p class="muted small">Vendu avec la table, compris dans son prix (facultatif)</p>
<div class="line__more" data-packs hidden><label for="pack-${i}">Pack</label><select id="pack-${i}" data-pack></select></div>
${([['tapis', 'Tapis', 'Écrivez le tapis'], ['billes', 'Billes', 'Écrivez les billes']] as const).map(([k, name, hint]) => html`<div><label for="${k}-${i}">${name}</label><select id="${k}-${i}" data-extra="${k}"></select><input id="${k}-autre-${i}" maxlength="80" placeholder="${hint}" aria-label="${name}, écrire moi-même" data-extra-own="${k}" hidden></div>`)}
<div class="line__more"><label for="autres-${i}">Autres accessoires</label><select id="ajout-${i}" aria-label="Ajouter un accessoire" data-extra-add>${accessories}</select><textarea id="autres-${i}" rows="1" maxlength="300" placeholder="2 × Canne + 1 × Triangle" data-extra-own="autres"></textarea></div>
</div>`;

/** client/devis.ts shows the list, and hides the text field unless the line is written by hand. */
function lineFields(l: Typed['lines'][number], i: number | string, options: Html, accessories: Html, error = ''): Html {
  return html`<div class="line" data-line>
<div class="line__label"><label for="l-${i}">Désignation</label><select id="s-${i}" aria-label="Désignation" data-pick hidden>${options}</select><input id="l-${i}" name="line_label" value="${l.label}" maxlength="${MAX_LABEL}"></div>
${extraFields(i, accessories)}
<div><label for="q-${i}">Quantité</label><input id="q-${i}" name="line_qty" value="${l.qty}" inputmode="numeric" maxlength="3"></div>
<div><label for="p-${i}">Prix unitaire <span data-mode-name>TTC</span></label><input id="p-${i}" name="line_price" value="${l.price}" inputmode="decimal" maxlength="16"${error && html` aria-invalid="true" aria-describedby="e-line${i}"`}></div>
<button class="btn btn--small line__remove" type="button" data-remove hidden aria-label="Retirer cette ligne">Retirer</button>
${error && html`<p class="error" id="e-line${i}">${error}</p>`}
</div>`;
}

export const field = (errors: Record<string, string | undefined>, k: string, name: string, value: string | number, max: number, attrs: Html | '' = '', hint = '') => html`<div class="field">
<label for="f-${k}">${name}</label>
<input id="f-${k}" name="${k}" value="${value}" maxlength="${max}" ${attrs}${errors[k] && html` aria-invalid="true" aria-describedby="e-${k}"`}>
${hint && html`<p class="muted small">${hint}</p>`}
${errors[k] && html`<p class="error" id="e-${k}">${errors[k]}</p>`}
</div>`;

/** The form of a draft, devis or facture. `days`: the fields before the payment terms. `remise`: kept from an old devis, not changed here. */
export function draftForm(f: { own: string; companies: Company[]; prices: PriceItem[]; v: Typed; errors: DraftErrors; fixedCompany: boolean; note: string; days: Html; remise?: Remise }): Html {
  const { own, companies, v, errors } = f;
  const lines = v.lines.length ? v.lines : [{ label: '', qty: '1', price: '' }];
  const company = companies.find((c) => String(c.id) === v.company_id) ?? companies[0];
  const prices = f.prices.filter((p) => !packOf(p.name)), options = lineOptions(prices), accessories = accessoryOptions(prices);
  const packs = JSON.stringify(f.prices.map((p) => packOf(p.name)).filter((p) => !!p).map(packChoice));
  const kindOf = (kind: AccessoryKind) => prices.filter((p) => accessoryKind(p.name) === kind);
  const ownChoices = JSON.stringify({ tapis: kindOf('tapis').map((p) => ownChoice(p.name)), billes: kindOf('billes').map((p) => ownChoice(p.name)) });
  return html`<form class="new draft" method="post" action="${own}" autocomplete="off" novalidate data-draft data-choices="${ownChoices}" data-pack-choices="${packs}"${!!f.remise?.value && html` data-remise-type="${f.remise.type}" data-remise="${f.remise.value}"`}>
${formId()}
<div class="stack">
${companies.length > 1 && !f.fixedCompany
    ? html`<div class="field"><label for="f-company_id">Société</label><select id="f-company_id" name="company_id">${companies.map((c) => html`<option value="${c.id}"${c.id === company.id && html` selected`}>${c.name}</option>`)}</select></div>`
    : html`<input type="hidden" name="company_id" value="${company.id}"><p class="muted">Au nom de ${company.name}</p>`}

<fieldset class="panel"><legend class="h2">Client</legend>
<div class="fields draft__client">
${field(errors, 'client_name', 'Nom ou société', v.client_name, 120)}
${field(errors, 'client_ice', 'ICE (facultatif)', v.client_ice, 20, html`inputmode="numeric"`)}
${field(errors, 'client_address', 'Adresse ou ville', v.client_address, 160)}
${field(errors, 'client_phone', 'Téléphone', v.client_phone, 30, html`type="tel"`)}
${field(errors, 'client_email', 'E-mail', v.client_email, 160, html`type="email"`)}
</div></fieldset>

<fieldset class="panel"><legend class="h2">Lignes</legend>
<div class="modes" role="group" aria-label="Prix saisis">
<label class="choice"><input type="radio" name="price_mode" value="ttc"${v.price_mode !== 'ht' && html` checked`}> Prix TTC</label>
<label class="choice"><input type="radio" name="price_mode" value="ht"${v.price_mode === 'ht' && html` checked`}> Prix HT</label>
</div>
<p class="muted small">${f.note}</p>
<div data-lines data-max="${MAX_LINES}">${lines.map((l, i) => lineFields(l, i, options, accessories, errors[`line${i}`]))}</div>
<template data-line-template>${lineFields({ label: '', qty: '1', price: '' }, 'x', options, accessories)}</template>
<div class="adder" data-adder hidden><button class="btn" type="button" data-add>Ajouter une ligne</button></div>
</fieldset>

<fieldset class="panel"><legend class="h2">Livraison et installation</legend>
<p class="muted small">Laissez un prix vide pour ne pas l’ajouter. Tapez 0 si c’est offert. La ville apparaît avec la livraison.</p>
<div class="services">${SERVICES.map(([k, label]) => html`<div><label for="f-${k}">${label}, prix <span data-mode-name>TTC</span></label>
<input id="f-${k}" name="${k}" value="${v[k]}" inputmode="decimal" maxlength="16" data-service="${label}"${errors[k] && html` aria-invalid="true" aria-describedby="e-${k}"`}>
${errors[k] && html`<p class="error" id="e-${k}">${errors[k]}</p>`}</div>${k === 'livraison' && citySelect(v.livraison_ville, errors.livraison_ville)}`)}</div>
</fieldset>

</div>
<div class="draft__side"><div class="panel stack">
<div class="totals" data-totals aria-live="polite" hidden></div>

${f.days}
<div class="field"><label for="f-terms">Conditions de paiement</label><textarea id="f-terms" name="terms" rows="2" maxlength="300"${errors.terms && html` aria-invalid="true"`}>
${v.terms}</textarea>${errors.terms && html`<p class="error">${errors.terms}</p>`}</div>

<div class="actions">
<button class="btn btn--primary" name="suite" value="verifier">Vérifier</button>
<button class="btn" name="suite" value="">Enregistrer</button>
</div>
</div></div>
</form>`;
}

export function draftPage(d: Devis, companies: Company[], prices: PriceItem[], v: Typed, errors: DraftErrors): Html {
  const own = '/admin/devis/' + d.id;
  return layout('Brouillon de devis', html`
<p class="crumb">${d.lead_id ? html`<a href="/admin/demandes/${d.lead_id}">Retour à la demande</a>` : html`<a href="/admin/devis">Devis</a>`}</p>
<h1>${d.version > 1 ? `Nouvelle version (v${d.version})` : 'Nouveau devis'}</h1>
${d.previous_id && html`<p class="muted">Le devis déjà envoyé reste valable tant que cette version n’est pas validée.</p>`}
${d.remise_value > 0 && html`<p class="notice notice--warn">Ce devis avait une remise. Elle sera enlevée à l’enregistrement : vérifiez les prix.</p>`}
${Object.keys(errors).length > 0 && html`<p class="notice notice--warn" role="alert">Le devis n’est pas encore enregistré : corrigez les champs indiqués.</p>`}
${draftForm({
    own, companies, prices, v, errors, fixedCompany: !!d.previous_id, note: 'Le devis montre toujours les prix HT, la TVA et le total TTC.',
    days: field(errors, 'validity_days', 'Validité, en jours', v.validity_days, 3, html`inputmode="numeric"`),
  })}
<p class="danger"><a href="${own}/supprimer">Supprimer ce brouillon</a></p>`, { script: SCRIPT, section: 'devis' });
}

/** The devis's content, as on the PDF. */
export function summary(doc: DevisDoc): Html {
  const t = doc.totals;
  const line = (name: string, value: number, strong = false) => html`<div${strong && html` class="strong"`}><span>${name}</span><span>${dh(value)}</span></div>`;
  return html`<ul class="plain">${t.lines.map((l) => html`<li class="item"><span>${l.label}<br><span class="muted small">${l.qty ? `${l.qty} × ${dh(l.unitHt)} HT` : 'Quantité : -'}</span></span><span>${dh(l.totalHt)}</span></li>`)}</ul>
<div class="totals">
${doc.remiseLabel && html`${line('Sous-total HT', t.grossHt)}${line(doc.remiseLabel[0] + doc.remiseLabel.slice(1).toLowerCase(), -t.remiseHt)}`}
${line('Total HT', t.ht)}${line('TVA 20 %', t.tva)}${line('Total TTC', t.ttc, true)}
</div>`;
}

/** The last look before a draft gets its number. `problems`: what must be filled in first. */
export function checkPage(d: Devis, doc: DevisDoc, problems: { text: string; href: string }[]): Html {
  const own = '/admin/devis/' + d.id;
  return layout('Vérifier le devis', html`
<p class="crumb"><a href="${own}">Modifier le brouillon</a></p>
<h1>Vérifier le devis</h1>
<p>Pour <strong>${doc.client.name || '(sans nom)'}</strong>, au nom de <strong>${doc.company.name}</strong>. Valable jusqu’au ${doc.validUntil}.</p>
<div class="stack stack--page split split--right">
<section class="panel"><h2>Contenu</h2>
${summary(doc)}
${doc.terms && html`<p class="pre">${doc.terms}</p>`}</section>
<section class="panel"><h2>Validation</h2>
<div data-devis="${d.id}" data-draft-pdf>
<p class="row"><a class="btn" data-open-pdf target="_blank" hidden>Voir l’aperçu PDF</a><span class="muted small" data-pdf-status role="status">Préparation de l’aperçu…</span></p>
</div>
${problems.length
    ? html`<div class="notice notice--warn"><p>Avant de valider :</p><ul>${problems.map((p) => html`<li><a href="${p.href}">${p.text}</a></li>`)}</ul></div>`
    : html`<div class="notice"><p>La validation donne son numéro au devis et le verrouille. Pour le changer ensuite, vous ferez une nouvelle version.</p></div>
<div class="actions">
<form method="post" action="${own}/valider" autocomplete="off">${formId()}<input type="hidden" name="seen" value="${d.updated_at}"><button class="btn btn--primary">Valider le devis</button></form>
<a class="btn" href="${own}">Modifier</a>
</div>`}</section>
</div>`, { script: SCRIPT, section: 'devis' });
}

// --- A validated devis ---------------------------------------------------------------------------------------------

export function devisPage(p: { d: Devis; doc: DevisDoc; history: DevisEvent[]; hasPdf: boolean; link: string; next: DevisRow | null; facture: FactureRow | null }): Html {
  const { d, doc } = p;
  const own = '/admin/devis/' + d.id;
  const live = d.state === 'valide';
  const mobile = hasWhatsapp(d.client_phone);
  const message = `Bonjour, voici votre devis n° ${doc.number} de ${doc.company.name}, d’un montant de ${formatAmount(d.total_ttc)} DH TTC, valable jusqu’au ${doc.validUntil} : ${p.link}`;
  return layout(nameOf(d), html`
<p class="crumb">${d.lead_id ? html`<a href="/admin/demandes/${d.lead_id}">Retour à la demande</a>` : html`<a href="/admin/devis">Devis</a>`}</p>
<h1>${nameOf(d)}</h1>
<p class="muted">${d.client_name} · ${dh(d.total_ttc)} TTC · ${doc.company.name}</p>
${!live && html`<p class="notice notice--warn">Ce devis a été remplacé. ${p.next && html`<a href="/admin/devis/${p.next.id}">Ouvrir le ${nameOf(p.next).toLowerCase()}</a>`}</p>`}
${live && p.next && html`<p class="notice">Une nouvelle version est en préparation. Celle-ci reste valable en attendant. <a href="/admin/devis/${p.next.id}">Continuer la nouvelle version</a></p>`}
${live && isExpired(d) && html`<p class="notice notice--warn">Ce devis n’est plus valable depuis le ${doc.validUntil}. Faites une nouvelle version pour prolonger l’offre.</p>`}

<div class="stack stack--page split split--right">
<div class="stack">
<section class="panel"><h2>Envoyer au client</h2>
<div data-devis="${d.id}" data-file="Devis-${doc.number.replace(/\W+/g, '-')}.pdf"${p.hasPdf && html` data-has-pdf`}>
<p class="notice" data-pdf-status role="status"${p.hasPdf && html` hidden`}>Création du PDF…</p>
<div class="actions">
${live && html`${mobile && html`<a class="btn btn--whatsapp" data-needs-pdf data-sent="whatsapp" href="${whatsappHref(d.client_phone, message)}" target="_blank" rel="noopener"${!p.hasPdf && html` hidden`}>WhatsApp</a>`}
<button class="btn btn--primary" type="button" data-share hidden>Partager le PDF</button>
<a class="btn" data-needs-pdf href="${own}/email"${!p.hasPdf && html` hidden`}>E-mail</a>`}
<a class="btn" data-needs-pdf href="${own}/pdf" target="_blank"${!p.hasPdf && html` hidden`}>Voir le PDF</a>
</div>
${live && !mobile && html`<p class="muted small">Pas de bouton WhatsApp : le numéro du client n’est pas un mobile.</p>`}
</div></section>

<section class="panel"><h2>Contenu</h2>
${summary(doc)}</section>
</div>
<div class="stack">
<section class="panel"><h2>Détails</h2>
<dl>
<div><dt>Date</dt><dd>${doc.date}, valable jusqu’au ${doc.validUntil}</dd></div>
${doc.terms && html`<div><dt>Paiement</dt><dd class="pre">${doc.terms}</dd></div>`}
${[['ICE du client', d.client_ice], ['Adresse', d.client_address], ['Téléphone', d.client_phone], ['E-mail', d.client_email]].map(([k, v]) => v && html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}
${live && html`<div><dt>Lien du client</dt><dd><a href="${p.link}" target="_blank" rel="noopener">${p.link}</a></dd></div>`}
</dl></section>

${(p.facture || live) && html`<section class="panel"><h2>Facture</h2>
${p.facture
    ? html`<ul class="leads">${factureItem(p.facture)}</ul>`
    : html`<p>Reprend le client, les tables et les prix de ce devis. Vous la vérifiez avant de la valider.</p>
<form method="post" action="${own}/facture" autocomplete="off">${formId()}<button class="btn btn--primary">Créer la facture</button></form>`}</section>`}

${live && !p.next && html`<section class="panel"><h2>Changer ce devis</h2>
<p>Un devis validé ne change plus. La nouvelle version garde son numéro, et le client continue de voir celle-ci jusqu’à la validation de l’autre.</p>
<form method="post" action="${own}/modifier" autocomplete="off">${formId()}<button class="btn">Faire une nouvelle version</button></form></section>`}

<section class="panel"><h2>Historique</h2>
<ul class="plain history">${p.history.map((e) => html`<li><span class="muted">${when(e.at)}</span> ${EVENTS[e.kind][0].toUpperCase() + EVENTS[e.kind].slice(1)}${e.detail && ' à ' + e.detail}</li>`)}</ul></section>
</div>
</div>`, { script: SCRIPT, section: 'devis' });
}

export function emailPage(d: Devis, doc: DevisDoc, to: string, error = ''): Html {
  const own = '/admin/devis/' + d.id;
  return layout('Envoyer par e-mail', html`<div class="narrow">
<p class="crumb"><a href="${own}">${nameOf(d)}</a></p>
<h1>Envoyer par e-mail</h1>
<p>Le client reçoit le PDF en pièce jointe et le lien du devis. Sa réponse arrive à ${doc.company.email || 'l’adresse d’envoi'}.</p>
<form class="new panel" method="post" action="${own}/email" autocomplete="off" novalidate>
${formId()}
${field({ to: error }, 'to', 'Adresse du client', to, 160, html`type="email"`)}
<div class="actions"><button class="btn btn--primary">Envoyer</button><a class="btn" href="${own}">Annuler</a></div>
</form></div>`, { script: SCRIPT, section: 'devis' });
}

export function deleteDraftPage(d: Devis): Html {
  return layout('Supprimer', html`<div class="panel narrow"><h1>Supprimer ce brouillon ?</h1>
<p>${[d.client_name, dh(d.total_ttc) + ' TTC'].filter(Boolean).join(' · ')}</p>
<p>${d.previous_id ? 'Le devis déjà validé n’est pas touché : le client peut toujours l’ouvrir.' : 'Aucun numéro n’est perdu : un brouillon n’en a pas.'}</p>
<div class="actions">
<form method="post" action="/admin/devis/${d.id}/supprimer" autocomplete="off">${formId()}<button class="btn btn--danger">Supprimer</button></form>
<a class="btn" href="/admin/devis/${d.id}">Annuler</a>
</div></div>`, { section: 'devis' });
}

// --- Settings ------------------------------------------------------------------------------------------------------

export interface PriceRow { id: number; name: string; price: string; active: boolean }
/** The rows to add something: a table or a service, and an accessory with its category. */
export interface AddedPrices { table: { name: string; price: string }; accessory: { name: string; price: string; kind: AccessoryKind }; pack: { title: string; items: string } }
export const NOTHING_ADDED: AddedPrices = { table: { name: '', price: '' }, accessory: { name: '', price: '', kind: 'cannes' }, pack: { title: '', items: '' } };

export function settingsPage(companies: Company[], prices: PriceRow[], errors: Record<string, string>, added: AddedPrices): Html {
  const groups = groupsOf(prices.filter((p) => !packOf(p.name)));
  const options = accessoryOptions(prices.filter((p) => p.active && !packOf(p.name)).map((p) => ({ id: p.id, name: p.name, price: null, active: 1 })));
  /** A pack's name and content. The list adds to the content (client/devis.ts, which puts the site's balls and cloths in it too). */
  const packFields = (names: [string, string], p: { title: string; items: string }) => html`<input name="${names[0]}" value="${p.title}" maxlength="60" placeholder="Pack snooker 12FT" aria-label="Nom du pack">
<textarea name="${names[1]}" rows="3" maxlength="300" placeholder="2 × Canne de snooker + 1 × Triangle" aria-label="Contenu du pack" data-pack-items>${'\n' + p.items}</textarea>
<select aria-label="Ajouter au pack" data-pack-add hidden>${options}</select>`;
  const row = (p: PriceRow) => html`<li>
<input type="hidden" name="id" value="${p.id}">
<input name="name" value="${p.name}" maxlength="200" aria-label="Désignation">
<input name="price" value="${p.price}" inputmode="decimal" maxlength="16" placeholder="Prix TTC" aria-label="Prix TTC, ${p.name}"${errors['p' + p.id] && html` aria-invalid="true"`}>
<label class="choice"><input type="checkbox" name="active" value="${p.id}"${p.active && html` checked`}> Proposer</label>
${errors['p' + p.id] && html`<p class="error">${errors['p' + p.id]}</p>`}
</li>`;
  const list = (title: string, items: PriceRow[], note: Html | '' = '') => html`<section class="price-group"><h3>${title}</h3>${note}${items.length > 0 && html`<ul class="plain prices">${items.map(row)}</ul>`}</section>`;
  const adder = (k: 'table' | 'accessory', title: string, hint: string, choice: Html | '' = '') => html`<section class="price-group"><h3>${title}</h3>
<div class="prices prices--new">${choice}<input name="new_${k}" value="${added[k].name}" maxlength="200" placeholder="${hint}" aria-label="${title}">
<input name="new_${k}_price" value="${added[k].price}" inputmode="decimal" maxlength="16" placeholder="Prix TTC" aria-label="Prix TTC, ${title.toLowerCase()}"${errors[k] && html` aria-invalid="true"`}>
${errors[k] && html`<p class="error">${errors[k]}</p>`}</div></section>`;
  const save = html`<div class="row"><button class="btn btn--primary">Enregistrer la liste</button></div>`;
  const fromSite: Partial<Record<AccessoryKind, Html>> = {
    billes: html`<p class="muted small">Les billes du site sont déjà proposées dans les devis. Ajoutez seulement celles qui n’y sont pas.</p>`,
    tapis: html`<p class="muted small">Les tapis du site sont déjà proposés dans les devis. Ajoutez seulement ceux qui n’y sont pas.</p>`,
  };
  const packs = html`<section class="price-group" id="packs"><h3>Packs</h3>
<p class="muted small">Un pack remplit les accessoires d’une table en une fois. Son nom dit pour quelles tables : « billard », « snooker », et une taille si besoin (7FT). Séparez les articles par un +.</p>
<ul class="plain packs">${prices.map((p) => ({ ...p, pack: packOf(p.name) })).filter((p) => p.pack).map((p) => html`<li data-pack-row><input type="hidden" name="pack_id" value="${p.id}">
${packFields(['pack_title', 'pack_items'], p.pack!)}
<label class="choice"><input type="checkbox" name="active" value="${p.id}"${p.active && html` checked`}> Proposer</label>
${errors['p' + p.id] && html`<p class="error">${errors['p' + p.id]}</p>`}</li>`)}</ul>
<h3 class="packs__new">Ajouter un pack</h3>
<div class="packs__row" data-pack-row>${packFields(['new_pack', 'new_pack_items'], added.pack)}${errors.pack && html`<p class="error">${errors.pack}</p>`}</div></section>`;
  return layout('Réglages', html`<h1>Réglages</h1>
<div class="stack stack--page">
<section class="panel"><h2>Sociétés</h2>
${companies.length ? html`<ul class="plain">${companies.map((c) => html`<li><a href="/admin/reglages/societes/${c.id}">${c.name}</a></li>`)}</ul>` : html`<p class="muted">Ajoutez la société au nom de laquelle vous faites vos devis.</p>`}
<div class="row"><a class="btn${!companies.length && ' btn--primary'}" href="/admin/reglages/societes/nouvelle">Ajouter une société</a></div>
</section>
<form class="stack stack--page" id="prix" method="post" action="/admin/reglages/prix" autocomplete="off" novalidate>
${formId()}
${Object.keys(errors).length > 0 && html`<p class="notice notice--warn" role="alert">La liste n’est pas enregistrée : corrigez les champs indiqués.</p>`}
<section class="panel"><h2>Liste de prix</h2>
<p class="muted">Prix unitaires TTC. Laissez vide pour saisir le prix sur chaque devis. Changer un prix ici ne change aucun devis déjà fait.</p>
${groups.filter((g) => !g.accessory).map((g) => list(g.title, g.items))}
${adder('table', 'Ajouter une table ou un service', 'Table de pool …, 7FT')}
${save}</section>
<section class="panel" id="accessoires"><h2>Accessoires</h2>
<p class="muted">Proposés sous chaque table du devis, compris dans son prix. Remplissez un prix seulement si vous vendez aussi l’accessoire seul.</p>
${packs}
${ACCESSORY_KINDS.map((k) => ({ ...k, items: groups.find((g) => g.accessory === k.key)?.items ?? [] })).filter((k) => k.items.length || fromSite[k.key]).map((k) => list(k.title, k.items, fromSite[k.key]))}
${adder('accessory', 'Ajouter un accessoire', 'Canne Predator, gant…', html`<select name="new_kind" aria-label="Catégorie">${ACCESSORY_KINDS.map((k) => html`<option value="${k.key}"${k.key === added.accessory.kind && html` selected`}>${k.title}</option>`)}</select>`)}
${save}</section>
</form>
</div>`, { script: SCRIPT, section: 'reglages' });
}

export type CompanyTyped = Record<'name' | 'address' | 'city' | 'phone' | 'email' | 'rc' | 'patente' | 'tax_id' | 'cnss' | 'ice' | 'bank' | 'rib' | 'color' | 'validity_days' | 'terms' | 'first_number', string>;
export const EMPTY_COMPANY: CompanyTyped = {
  name: '', address: '', city: 'Casablanca', phone: '', email: '', rc: '', patente: '', tax_id: '', cnss: '', ice: '', bank: '', rib: '', color: DEFAULT_COLOR,
  validity_days: '10', terms: '30 % à la commande, solde à la livraison.', first_number: '1',
};

export function companyPage(c: Company | null, v: CompanyTyped, errors: Partial<CompanyTyped>, lastNumber: string): Html {
  const f = (k: keyof CompanyTyped, name: string, max: number, attrs: Html | '' = '', hint = '') => field(errors, k, name, v[k], max, attrs, hint);
  const image = (kind: 'logo' | 'cachet', name: string, id: number | null, hint: string) => html`<div class="panel image" data-image="${kind}">
<h2>${name}</h2>
${id ? html`<img src="/admin/images/${id}" alt="${name} actuel">` : html`<p class="muted small">${kind === 'logo' ? 'Aucune image : les devis portent le logo Pro Billard.' : 'Aucune image.'}</p>`}
<p class="muted small">${hint}</p>
<div class="row"><label class="btn btn--small">Choisir une image<input class="sr" type="file" accept="image/png,image/jpeg,image/webp"></label>
${id && html`<form method="post" action="/admin/reglages/societes/${c!.id}/image" autocomplete="off">${formId()}<input type="hidden" name="kind" value="${kind}"><button class="btn btn--small">Retirer</button></form>`}</div>
<p class="error" data-image-error role="alert" hidden></p>
</div>`;
  return layout(c?.name ?? 'Nouvelle société', html`<div class="narrow">
<p class="crumb"><a href="/admin/reglages">Réglages</a></p>
<h1>${c?.name ?? 'Nouvelle société'}</h1>
<p class="muted">Ces informations sont imprimées sur les devis. Elles restent dans la base de données privée. Les changer ne touche pas aux devis déjà validés.</p>
${Object.keys(errors).length > 0 && html`<p class="notice notice--warn" role="alert">Rien n’est encore enregistré : corrigez les champs indiqués.</p>`}
<form class="new" method="post" action="/admin/reglages/societes/${c?.id ?? 'nouvelle'}" autocomplete="off" novalidate>
${formId()}
<fieldset class="panel"><legend class="h2">Coordonnées</legend><div class="fields fields--two">
${f('name', 'Nom', 80)}${f('address', 'Adresse', 160)}${f('city', 'Ville, pour la date', 60, '', 'Imprimée ainsi : « Casablanca, le 28/11/2026 ».')}
${f('phone', 'Téléphone', 60)}${f('email', 'E-mail', 160, html`type="email"`, 'Les réponses des clients y arrivent.')}
</div></fieldset>
<fieldset class="panel"><legend class="h2">Informations légales et banque</legend><div class="fields fields--two">
${f('ice', 'ICE', 20, html`inputmode="numeric"`)}${f('rc', 'RC', 30)}${f('tax_id', 'IF', 30)}${f('patente', 'Patente', 30)}${f('cnss', 'CNSS', 30)}
${f('bank', 'Banque et agence', 80)}${f('rib', 'RIB', 40, html`inputmode="numeric"`)}
</div></fieldset>
<fieldset class="panel"><legend class="h2">Devis</legend><div class="fields">
${f('validity_days', 'Validité par défaut, en jours', 3, html`inputmode="numeric"`)}
<div class="field"><label for="f-terms">Conditions de paiement par défaut</label><textarea id="f-terms" name="terms" rows="2" maxlength="300"${errors.terms && html` aria-invalid="true"`}>
${v.terms}</textarea>${errors.terms && html`<p class="error">${errors.terms}</p>`}</div>
${f('first_number', 'Premier numéro cette année', 6, html`inputmode="numeric"`, (lastNumber ? `Dernier devis validé : ${lastNumber}. ` : '') + 'Sert seulement si vous avez déjà fait des devis ailleurs cette année. Chaque année recommence à 1.')}
${f('color', 'Couleur', 7, html`type="color"`)}
</div></fieldset>
<div class="row"><button class="btn btn--primary">Enregistrer</button></div>
</form>
${c
    ? html`<section class="stack stack--page" data-company="${c.id}">
${image('logo', 'Logo', c.logo_id, 'De préférence sur fond blanc.')}
${image('cachet', 'Cachet', c.cachet_id, 'Le cachet, avec la signature si vous la voulez sur les devis, sur fond blanc et bien cadré.')}
</section>`
    : html`<p class="muted">Vous ajouterez le logo et le cachet juste après avoir enregistré.</p>`}</div>`, { script: SCRIPT, section: 'reglages' });
}

export const companyTyped = (c: Company): CompanyTyped => ({ ...EMPTY_COMPANY, ...Object.fromEntries((Object.keys(EMPTY_COMPANY) as (keyof CompanyTyped)[]).map((k) => [k, String(c[k])])) });
