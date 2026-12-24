// The admin's pages, as HTML. Every value goes through html`…`, which escapes it.

import { hasWhatsapp, telHref, whatsappHref } from '../../src/lib/phone';
import { CLIENT_TYPES, PROJECTS, QUOTE_LABELS, QUOTE_MAX } from '../../src/lib/quote';
import { html, type Html } from '../html';
import type { DevisRow, leadDevisHistory } from '../devis-db';
import type { FactureRow } from '../factures-db';
import { devisItem, describeDevis } from './devis-views';
import { factureItem } from './factures-views';
import { SOURCES, STATUSES, type Lead, type LeadEvent, type NewLead, type Status } from '../leads';

const label = (pairs: readonly (readonly [string, string])[], k: string) => pairs.find(([v]) => v === k)?.[1] ?? k;

/** What to ask on the phone: fills the notes until something is written. */
export const NOTES_TEMPLATE = ['Nombre de tables', 'Modèle(s)', 'Couleur du tapis', 'Accessoires', 'Étage / accès', 'Délai'].map((l) => l + ' : ').join('\n');

const TZ = 'Africa/Casablanca';
const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ });
const FULL_DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: TZ });
export const when = (iso: string) => html`<time datetime="${iso}" title="${FULL_DATE.format(new Date(iso))}">${DATE.format(new Date(iso))}</time>`;
/** "il y a 3 h", up to a week; the date after that. */
export function ago(iso: string): Html {
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  const text = min < 1 ? 'à l’instant' : min < 60 ? `il y a ${min} min` : min < 1440 ? `il y a ${Math.floor(min / 60)} h` : min < 10_080 ? `il y a ${Math.floor(min / 1440)} j` : '';
  return text ? html`<time datetime="${iso}" title="${FULL_DATE.format(new Date(iso))}">${text}</time>` : when(iso);
}

export const formId = () => html`<input type="hidden" name="form_id" value="${crypto.randomUUID()}">`;
const titleOf = (l: Lead) => l.societe || l.nom;

/** The menu. Icons are drawn here: the page may load no other image than the site's. */
const MENU = [
  ['demandes', '/admin', 'Demandes', html`<path d="M4 13V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M4 13h4l1.5 3h5L16 13h4"/>`],
  ['devis', '/admin/devis', 'Devis', html`<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4"/>`],
  ['factures', '/admin/factures', 'Factures', html`<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>`],
  ['reglages', '/admin/reglages', 'Réglages', html`<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>`],
] as const;
export type Section = (typeof MENU)[number][0];

/** `script`: the address of the page's script. `section`: the menu's entry the page belongs to. */
export function layout(title: string, body: Html, { nav = true, script = '', section = '' as Section | '' } = {}): Html {
  return html`<!doctype html>
<html lang="fr" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>${title} · Pro Billard</title>
<link rel="icon" href="/favicon.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Jost:wght@400..600&display=swap">
<link rel="stylesheet" href="/admin/admin.css">
${script && html`<script src="${script}" type="module"></script>`}
</head>
<body>
<header class="bar" data-theme="dark">
<a class="bar__brand" href="/admin"><img src="/mark-dark.png" alt="">Pro Billard</a>
${nav && html`<a class="btn btn--small btn--primary" href="/admin/nouvelle" aria-label="Nouvelle demande">Nouvelle<span class="bar__more"> demande</span></a>
<nav class="menu" aria-label="Administration">${MENU.map(([k, href, name, icon]) => html`<a href="${href}"${k === section && html` aria-current="true"`}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${name}</a>`)}</nav>`}
</header>
<main>
${body}
</main>
</body>
</html>`;
}

export function messagePage(title: string, text: string, back = true): Html {
  return layout(title, html`<div class="panel narrow"><h1>${title}</h1><p>${text}</p>${back && html`<p><a href="/admin">Retour aux demandes</a></p>`}</div>`, { nav: back });
}

// --- The list ------------------------------------------------------------------------------------------------------

export function listPage(p: { counts: Record<Status, number>; leads: Lead[]; more: boolean; page: number; search: string; status: Status }): Html {
  const here = (n: number) => '/admin?' + new URLSearchParams({ ...(p.search ? { q: p.search } : { statut: p.status }), page: String(n) });
  const name = label(STATUSES, p.status);
  return layout(p.search ? 'Recherche' : name, html`
<div class="head"><h1>Demandes</h1>
<form class="search" action="/admin" role="search">
<label class="sr" for="q">Rechercher une demande</label>
<input id="q" name="q" type="search" value="${p.search}" placeholder="Nom, société, ville ou numéro" maxlength="100">
<button class="btn">Rechercher</button>
</form></div>
<nav class="tabs" aria-label="Statuts">
${STATUSES.map(([k, l]) => html`<a href="/admin?statut=${k}"${!p.search && k === p.status && html` aria-current="page"`}><b>${p.counts[k]}</b> ${l}</a>`)}
</nav>
<h2>${p.search ? html`Résultats pour « ${p.search} »` : name}</h2>
${p.leads.length
    ? html`<ul class="leads leads--page">${p.leads.map((l) => row(l, !!p.search))}</ul>`
    : html`<p class="panel muted">${p.search ? 'Aucune demande ne correspond.' : 'Aucune demande dans ce statut.'}</p>`}
${(p.page > 1 || p.more) && html`<nav class="pages" aria-label="Pages">${p.page > 1 && html`<a href="${here(p.page - 1)}">Plus récentes</a>`}${p.more && html`<a href="${here(p.page + 1)}">Plus anciennes</a>`}</nav>`}`, { section: 'demandes' });
}

const TONES: Partial<Record<Status, string>> = { a_appeler: ' badge--todo', en_cours: ' badge--going', devis_envoye: ' badge--going', accepte: ' badge--good' };
const statusBadge = (s: Status) => html`<span class="badge${TONES[s]}">${label(STATUSES, s)}</span>`;

function row(l: Lead, withStatus: boolean): Html {
  const about = [l.societe && l.nom, l.ville, l.modele || projects(l)].filter(Boolean).join(' · ');
  return html`<li class="lead">
<a class="lead__open" href="/admin/demandes/${l.id}">
<span class="lead__name">${titleOf(l)}</span>
${about && html`<span class="lead__about">${about}</span>`}
<span class="lead__meta">${withStatus && html`${statusBadge(l.status)} `}${ago(l.created_at)}${emailMissing(l) && html` · <span class="warn">e-mail non envoyé</span>`}</span>
</a>
<a class="btn btn--call" href="${telHref(l.phone)}" aria-label="Appeler ${titleOf(l)}">Appeler</a>
</li>`;
}

const projects = (l: Lead) => l.projets.split(',').filter(Boolean).map((p) => label(PROJECTS, p)).join(', ');
/** The company's email never went out. The first minute is left alone: it may still be on its way. */
const emailMissing = (l: Lead) => l.source === 'site' && !l.email_sent && Date.now() - Date.parse(l.created_at) > 60_000;

// --- One request ---------------------------------------------------------------------------------------------------

/** `rejected`: notes that were not saved because newer ones exist. */
export function leadPage({ lead: l, history, others, devis, devisHistory, factures, rejected }: {
  lead: Lead; history: LeadEvent[]; others: Lead[]; devis: DevisRow[]; factures: FactureRow[]; devisHistory: Awaited<ReturnType<typeof leadDevisHistory>>; rejected?: string;
}): Html {
  const lines = [
    ...tidy(history).map((e) => ({ at: e.at, text: describe(e) })),
    ...devisHistory.map((e) => ({ at: e.at, text: describeDevis(e) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const own = `/admin/demandes/${l.id}`;
  const lastCall = history.find((e) => e.kind === 'appel' || e.kind === 'statut');
  const noAnswer = l.status === 'pas_de_reponse' || lastCall?.kind === 'appel';
  const mobile = hasWhatsapp(l.phone);
  const greeting = `Bonjour${l.nom && ' ' + l.nom}, j’ai essayé de vous joindre concernant votre demande de devis${l.societe && ' pour ' + l.societe} chez Pro Billard. À quel moment puis-je vous rappeler ?`;
  const row = (name: string, value: Html | string) => value && html`<div><dt>${name}</dt><dd>${value}</dd></div>`;
  const statuses = STATUSES.filter(([k]) => k !== 'pas_de_reponse' || k === l.status);

  return layout(titleOf(l), html`
<p class="crumb"><a href="/admin?statut=${l.status}">${label(STATUSES, l.status)}</a></p>
<div class="head"><div><h1>${titleOf(l)}</h1>
<p class="muted">${[l.societe && l.nom, l.ville].filter(Boolean).join(' · ')}</p></div>
<div class="actions">
<a class="btn btn--call" href="${telHref(l.phone)}">Appeler</a>
${mobile && !noAnswer && html`<a class="btn btn--whatsapp" href="${whatsappHref(l.phone)}" target="_blank" rel="noopener">WhatsApp</a>`}
<form method="post" action="${own}/appel" autocomplete="off">${formId()}<button class="btn">Pas de réponse</button></form>
</div></div>
${emailMissing(l) && html`<p class="notice notice--warn">L’e-mail de cette demande n’a pas pu être envoyé. Elle n’est que dans cette liste.</p>`}
${noAnswer && html`<section class="notice">
<p>${mobile ? 'Pas de réponse au téléphone. Envoyez un message, il est déjà rédigé :' : 'Pas de réponse au téléphone. Ce numéro n’est pas un mobile : pas de WhatsApp.'}</p>
${mobile && html`<a class="btn btn--whatsapp" href="${whatsappHref(l.phone, greeting)}" target="_blank" rel="noopener">Ouvrir WhatsApp</a>`}
</section>`}

<div class="stack stack--page split">
<div class="stack">
<section class="panel">
<h2>Statut</h2>
<form class="statuses" method="post" action="${own}/statut" autocomplete="off">
${formId()}
${statuses.map(([k, name]) => html`<button class="btn" name="statut" value="${k}"${k === l.status && html` aria-current="true"`}>${name}</button>`)}
</form>
</section>

<section class="panel">
<h2>Demande</h2>
<dl>
${row(QUOTE_LABELS.telephone, html`<a href="${telHref(l.phone)}">${l.phone}</a>`)}
${row(QUOTE_LABELS.email, l.email && html`<a href="mailto:${l.email}">${l.email}</a>`)}
${row(QUOTE_LABELS.nom, l.nom)}
${row(QUOTE_LABELS.societe, l.societe)}
${row(QUOTE_LABELS.type, label(CLIENT_TYPES, l.type))}
${row(QUOTE_LABELS.ville, l.ville)}
${row('Type de table', projects(l))}
${row('Modèle', l.modele)}
${row('Message', l.message && html`<span class="pre">${l.message}</span>`)}
${row('Reçue', html`${when(l.created_at)} (${label(SOURCES, l.source)})`)}
${row('Page', l.page && html`<a href="${l.page}">${l.page}</a>`)}
</dl>
</section>

${others.length > 0 && html`<section class="panel">
<h2>Autres demandes de ce numéro</h2>
<ul class="plain">${others.map((o) => html`<li><a href="/admin/demandes/${o.id}">${titleOf(o)}</a> <span class="muted">${when(o.created_at)} · ${label(STATUSES, o.status)}</span></li>`)}</ul>
</section>`}
</div>
<div class="stack">
<section class="panel">
<h2>Devis</h2>
${devis.length > 0 && html`<ul class="leads">${devis.map((d) => devisItem(d))}</ul>`}
<form method="post" action="${own}/devis" autocomplete="off">${formId()}<div class="row"><button class="btn${!devis.length && ' btn--primary'}">${devis.length ? 'Créer un autre devis' : 'Créer un devis'}</button></div></form>
</section>

${factures.length > 0 && html`<section class="panel">
<h2>Factures</h2>
<ul class="leads">${factures.map((f) => factureItem(f))}</ul>
</section>`}

<section class="panel" id="notes">
<h2>Notes d’appel</h2>
${rejected !== undefined && html`<div class="notice notice--warn" role="alert">
<p><strong>Vos notes ne sont pas enregistrées.</strong> D’autres notes, plus récentes, ont été enregistrées entre-temps :</p>
<pre>${l.notes || '(vides)'}</pre>
<p>Votre version est ci-dessous. L’enregistrer remplace les notes ci-dessus.</p>
</div>`}
<form method="post" action="${own}/notes" autocomplete="off" data-notes="${l.id}"${rejected !== undefined && html` data-rejected`}>
${formId()}
<input type="hidden" name="base" value="${l.notes_updated_at}">
<label class="sr" for="notes-text">Notes, visibles seulement ici</label>
<textarea id="notes-text" name="notes" rows="9" maxlength="10000">
${rejected ?? (l.notes || NOTES_TEMPLATE)}</textarea>
<div class="row"><button class="btn btn--primary">${rejected === undefined ? 'Enregistrer les notes' : 'Enregistrer ma version'}</button>
<span class="muted small">${rejected === undefined && l.notes_updated_at && html`Enregistrées ${ago(l.notes_updated_at)}`}</span></div>
</form>
</section>

<section class="panel">
<h2>Historique</h2>
<ul class="plain history">${lines.map((e) => html`<li><span class="muted">${when(e.at)}</span> ${e.text}</li>`)}</ul>
</section>
</div>
</div>

<p class="danger"><a href="${own}/supprimer">Supprimer cette demande</a></p>`, { script: '/admin/notes.js', section: 'demandes' });
}

/** Several saves of the notes in a row count as one line: the latest. */
const tidy = (history: LeadEvent[]) => history.filter((e, i) => e.kind !== 'notes' || history[i - 1]?.kind !== 'notes');

function describe(e: LeadEvent): string {
  if (e.kind === 'appel') return 'Appel sans réponse';
  if (e.kind === 'notes') return 'Notes modifiées';
  if (e.kind === 'statut') return 'Statut : ' + label(STATUSES, e.detail);
  return e.detail === 'site' ? 'Demande reçue du site' : `Demande ajoutée à la main (${label(SOURCES, e.detail)})`;
}

export function deletePage(l: Lead): Html {
  return layout('Supprimer', html`<div class="panel narrow"><h1>Supprimer cette demande ?</h1>
<p>${[l.societe, l.nom, l.phone].filter(Boolean).join(' · ')}</p>
<p>La demande, ses notes, son historique et ses brouillons de devis disparaissent. Ses devis validés restent dans la liste des devis, et l’e-mail reçu dans votre boîte.</p>
<div class="actions">
<form method="post" action="/admin/demandes/${l.id}/supprimer" autocomplete="off">${formId()}<button class="btn btn--danger">Supprimer</button></form>
<a class="btn" href="/admin/demandes/${l.id}">Annuler</a>
</div></div>`, { section: 'demandes' });
}

// --- A request typed by hand -----------------------------------------------------------------------------------------

export type ManualLead = Omit<NewLead, 'modele' | 'page'>;
export type ManualErrors = Partial<Record<'nom' | 'societe' | 'phone' | 'email' | 'ville' | 'message', string>>;
export const EMPTY_MANUAL: ManualLead = { source: 'telephone', nom: '', societe: '', phone: '', email: '', ville: '', type: '', projets: [], message: '' };

export function newLeadPage(v: ManualLead, errors: ManualErrors): Html {
  const input = (k: keyof ManualErrors, name: string, max: number, attrs: Html | '' = '') => html`<div class="field">
<label for="f-${k}">${name}</label>
<input id="f-${k}" name="${k}" value="${v[k]}" maxlength="${max}" ${attrs}${errors[k] && html` aria-invalid="true" aria-describedby="e-${k}"`}>
${errors[k] && html`<p class="error" id="e-${k}">${errors[k]}</p>`}
</div>`;
  const wrong = Object.keys(errors).length > 0;
  return layout('Nouvelle demande', html`<div class="narrow"><h1>Nouvelle demande</h1>
<p class="muted">Pour un client qui a appelé ou écrit sans passer par le site.</p>
${wrong && html`<p class="notice notice--warn" role="alert">La demande n’est pas encore enregistrée : corrigez les champs indiqués.</p>`}
<form class="new panel" method="post" action="/admin/nouvelle" autocomplete="off" novalidate>
${formId()}
<fieldset><legend>Reçue par</legend>
${SOURCES.filter(([k]) => k !== 'site').map(([k, name]) => html`<label class="choice"><input type="radio" name="source" value="${k}"${k === v.source && html` checked`}> ${name}</label>`)}
</fieldset>
<div class="fields fields--two">
${input('phone', 'Téléphone', QUOTE_MAX.telephone, html`type="tel"`)}
${input('nom', 'Nom', QUOTE_MAX.nom)}
${input('societe', 'Société ou établissement', QUOTE_MAX.societe)}
<div class="field"><label for="f-type">Type d’établissement</label>
<select id="f-type" name="type"><option value="">Non précisé</option>${CLIENT_TYPES.map(([k, name]) => html`<option value="${k}"${k === v.type && html` selected`}>${name}</option>`)}</select></div>
${input('ville', 'Ville', QUOTE_MAX.ville)}
${input('email', 'E-mail', QUOTE_MAX.email, html`type="email"`)}
</div>
<fieldset><legend>Type de table</legend>
${PROJECTS.map(([k, name]) => html`<label class="choice"><input type="checkbox" name="projets" value="${k}"${v.projets.includes(k) && html` checked`}> ${name}</label>`)}
</fieldset>
<div class="field"><label for="f-message">Demande du client</label>
<textarea id="f-message" name="message" rows="4" maxlength="${QUOTE_MAX.message}"${errors.message && html` aria-invalid="true"`}>
${v.message}</textarea>${errors.message && html`<p class="error">${errors.message}</p>`}</div>
<div class="row"><button class="btn btn--primary">Enregistrer la demande</button> <a href="/admin">Annuler</a></div>
</form></div>`, { section: 'demandes' });
}
