// The admin's addresses for the devis and the settings: /admin/devis…, /admin/reglages…, /admin/images/… The sign-in, the
// Origin check and the headers are handled before, in index.ts.

import { deliveryTo, MAX_LABEL, MAX_LINES, MAX_PRICE, MAX_QTY, parseAmount, plainAmount, SERVICES, totalsProblem, type LineInput } from '../../src/lib/money';
import { printable, unprintable } from '../../src/lib/devis-doc';
import { ACCESSORY_KINDS, nameIn, packName } from '../../src/lib/price-groups';
import { sendEmail, type BrevoEnv } from '../brevo';
import {
  addPrice, claimEmail, companyOf, createDraft, deleteDraft, DETAILS, devisHistory, docOf, emailDone, getCompany, getDevis, getImage, getPdf, hasPdf, listCompanies, listDevis,
  listPrices, logSent, newVersion, nextVersion, lastNumber, numberOf, saveCompany, saveDraft, savePdf, savePrices, setImage, totalsOf, validateDraft,
  type Company, type CompanyForm, type Devis, type DevisForm, type PriceItem,
} from '../devis-db';
import { buildDevisEmail } from '../devis-email';
import { factureOfDevis } from '../factures-db';
import type { Html } from '../html';
import { getLead, type Database } from '../leads';
import { cityNamed, OTHER_CITY } from './cities';
import { checkPage, companyPage, companyTyped, deleteDraftPage, devisListPage, devisPage, draftPage, emailPage, EMPTY_COMPANY, settingsPage, typedOf, NOTHING_ADDED, type AddedPrices, type CompanyTyped, type DraftErrors, type Typed } from './devis-views';
import { messagePage } from './views';

/** Decoded size of a stored image or PDF. The page reduces images well below this. */
const MAX_IMAGE = 200 * 1024;
const MAX_PDF = 1200 * 1024;
/** The only forms allowed to be bigger than the others: base64 is a third larger than the file. */
export const bodyLimit = (path: string) => (/^\/admin\/(?:devis|factures)\/\d+\/pdf$/.test(path) ? MAX_PDF * 1.5 : /^\/admin\/reglages\/societes\/\d+\/image$/.test(path) ? MAX_IMAGE * 1.5 : 0);

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isBase64 = (s: string) => s.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(s);
const sizeOf = (base64: string) => (base64.length * 3) / 4;
/** "JVBERi0" is "%PDF-" in base64. */
export const isPdf = (s: string) => isBase64(s) && s.startsWith('JVBERi0') && sizeOf(s) <= MAX_PDF;
export const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

export interface Context {
  db: Database;
  env: BrevoEnv;
  path: string;
  url: URL;
  origin: string;
  isGet: boolean;
  form: URLSearchParams;
  formId: string;
  headers: Record<string, string>;
  page(status: number, body: Html): Response;
  goTo(path: string): Response;
  notFound(): Response;
}

/** Null when the address is not one of these pages. */
export async function handleDevisAdmin(c: Context): Promise<Response | null> {
  const { db, path, isGet, form, formId, page, goTo, notFound, headers } = c;
  const field = (k: string) => printable((form.get(k) ?? '').replace(/\r\n?/g, '\n')).trim();

  const image = /^\/admin\/images\/(\d{1,12})$/.exec(path);
  if (image) {
    const data = isGet ? await getImage(db, Number(image[1])) : null;
    // An image never changes: the browser may keep it.
    return data ? new Response(bytes(data), { headers: { ...headers, 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' } }) : notFound();
  }

  if (path === '/admin/reglages' || path.startsWith('/admin/reglages/')) return settings(c, field);

  const start = /^\/admin\/demandes\/(\d{1,15})\/devis$/.exec(path);
  if (start) {
    const own = '/admin/demandes/' + start[1];
    if (isGet) return goTo(own);
    const lead = await getLead(db, Number(start[1]));
    if (!lead) return notFound();
    const id = await createDraft(db, formId, lead);
    return goTo(id === null ? '/admin/reglages' : '/admin/devis/' + id);
  }

  if (path === '/admin/devis') {
    if (!isGet) return goTo(path);
    const search = (c.url.searchParams.get('q') ?? '').trim().slice(0, 100);
    const n = Math.max(1, Math.min(1000, Math.trunc(Number(c.url.searchParams.get('page'))) || 1));
    return page(200, devisListPage({ ...(await listDevis(db, search, n)), page: n, search }));
  }

  const [, idText, action = ''] = /^\/admin\/devis\/(\d{1,15})(?:\/(verifier|valider|supprimer|modifier|envoi|email|pdf|donnees))?$/.exec(path) ?? [];
  if (!idText) return path.startsWith('/admin/devis/') ? notFound() : null;
  const d = await getDevis(db, Number(idText));
  if (!d) return !isGet && action === 'supprimer' ? goTo('/admin/devis') : notFound();
  const own = '/admin/devis/' + d.id;
  const back = d.lead_id ? '/admin/demandes/' + d.lead_id : '/admin/devis';
  const isDraft = d.state === 'brouillon';
  const company = await companyOf(db, d);
  const doc = docOf(d, company);
  const link = `${c.origin}/d/${d.token}`;

  if (isGet) {
    if (action === 'donnees') return new Response(JSON.stringify(doc), { headers: { ...headers, 'Content-Type': 'application/json' } });
    if (action === 'pdf') {
      const pdf = await getPdf(db, d.id);
      return pdf ? new Response(bytes(pdf), { headers: { ...headers, 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${fileName(d)}"` } }) : notFound();
    }
    if (isDraft) {
      if (action === 'supprimer') return page(200, deleteDraftPage(d));
      if (action === 'verifier') return page(200, checkPage(d, doc, problems(d, (await getCompany(db, d.company_id))!)));
      if (action) return goTo(own);
      const [companies, prices] = await Promise.all([listCompanies(db), listPrices(db, true)]);
      return page(200, draftPage(d, companies, prices, typedOf(d), {}));
    }
    if (action === 'email' && d.state === 'valide' && (await hasPdf(db, d.id))) return page(200, emailPage(d, doc, d.client_email));
    if (action) return goTo(own);
    const [history, pdf, next, facture] = await Promise.all([devisHistory(db, d.id), hasPdf(db, d.id), nextVersion(db, d.id), factureOfDevis(db, d.id)]);
    return page(200, devisPage({ d, doc, history, hasPdf: pdf, link, next, facture }));
  }

  if (isDraft) {
    if (action === '') {
      const typed = readDraft(field, form);
      const { values, errors } = checkDraft(typed, await listCompanies(db));
      if (!values) {
        const [companies, prices] = await Promise.all([listCompanies(db), listPrices(db, true)]);
        return page(422, draftPage(d, companies, prices, typed, errors));
      }
      if (!(await saveDraft(db, d.id, values))) return goTo(own);
      return goTo(field('suite') === 'verifier' ? own + '/verifier' : back);
    }
    if (action === 'supprimer') {
      await deleteDraft(db, d.id);
      return goTo(back);
    }
    if (action === 'valider') {
      if (problems(d, (await getCompany(db, d.company_id))!).length) return goTo(own + '/verifier');
      if (await validateDraft(db, d, field('seen'))) return goTo(own);
      // Changed on another screen, or validated by the first of two taps.
      const now = await getDevis(db, d.id);
      return goTo(now?.state === 'brouillon' ? own + '/verifier' : own);
    }
    return goTo(own);
  }

  if (action === 'pdf') {
    const pdf = form.get('pdf') ?? '';
    if (!isPdf(pdf)) return new Response(null, { status: 422, headers });
    await savePdf(db, d.id, pdf);
    return new Response(null, { status: 204, headers });
  }
  if (action === 'envoi') {
    const kind = field('kind');
    if (kind !== 'whatsapp' && kind !== 'partage') return new Response(null, { status: 422, headers });
    await logSent(db, formId, d.id, kind);
    return new Response(null, { status: 204, headers });
  }
  if (d.state === 'valide' && action === 'modifier') {
    const id = await newVersion(db, formId, d);
    return goTo(id === null ? own : '/admin/devis/' + id);
  }
  if (d.state === 'valide' && action === 'email') {
    const to = field('to');
    if (!EMAIL.test(to) || to.length > 160) return page(422, emailPage(d, doc, to, 'Cette adresse e-mail n’est pas valide.'));
    const pdf = await getPdf(db, d.id);
    if (!pdf) return goTo(own);
    if (!(await claimEmail(db, formId, d.id, to))) return goTo(own);
    const sent = await sendEmail(c.env, buildDevisEmail({ doc, to, link, pdf: { name: fileName(d), content: pdf } }));
    await emailDone(db, formId, d.id, sent);
    return sent ? goTo(own) : page(502, emailPage(d, doc, to, 'L’e-mail n’est pas parti. Réessayez dans un instant, ou envoyez le devis par WhatsApp.'));
  }
  return goTo(own);
}

const fileName = (d: Devis) => `Devis-${numberOf(d).replace(/\W+/g, '-')}.pdf`;

/** What stops a draft from being validated. A real devis carries its company's legal identity. */
function problems(d: Devis, company: Company): { text: string; href: string }[] {
  const own = '/admin/devis/' + d.id, settings = '/admin/reglages/societes/' + company.id;
  const total = totalsProblem(totalsOf(d));
  return [
    !d.client_name && { text: 'Indiquez le nom du client.', href: own },
    total && { text: total, href: own },
    !company.address && { text: `Indiquez l’adresse de ${company.name}.`, href: settings },
    !company.ice && { text: `Indiquez l’ICE de ${company.name}.`, href: settings },
  ].filter((p) => !!p);
}

export function readDraft(field: (k: string) => string, form: URLSearchParams): Typed {
  const all = (k: string) => form.getAll(k).map((v) => printable(v).trim());
  const qty = all('line_qty'), price = all('line_price');
  return {
    company_id: field('company_id'), client_name: field('client_name'), client_ice: field('client_ice'), client_address: field('client_address'), client_phone: field('client_phone'), client_email: field('client_email'),
    price_mode: field('price_mode') === 'ht' ? 'ht' : 'ttc', validity_days: field('validity_days'), terms: field('terms'),
    livraison: field('livraison'), installation: field('installation'),
    livraison_ville: cityNamed(field(field('livraison_ville') === OTHER_CITY ? 'livraison_autre' : 'livraison_ville')),
    // A line left empty is not a line.
    lines: all('line_label').map((label, i) => ({ label, qty: qty[i] ?? '', price: price[i] ?? '' })).filter((l) => l.label || l.price).slice(0, MAX_LINES),
  };
}

const ONLY_LATIN = (s: string) => (unprintable(s) ? `Le PDF ne peut pas imprimer « ${unprintable(s)} ». Écrivez en lettres latines.` : '');
/** An ICE has 15 digits, a RIB 24; both are often typed with spaces. */
const digitsProblem = (s: string, n: number, name: string) => (s && s.replace(/\D/g, '').length !== n ? `${name} compte ${n} chiffres.` : /[^\d\s.-]/.test(s) ? 'Des chiffres seulement.' : '');

export function checkDraft(v: Typed, companies: Company[], minDays = 1): { values: DevisForm | null; errors: DraftErrors } {
  const errors: DraftErrors = {};
  const max = { client_name: 120, client_address: 160, client_phone: 30, client_email: 160, terms: 300 } as const;
  for (const k of Object.keys(max) as (keyof typeof max)[]) {
    const problem = v[k].length > max[k] ? `${max[k]} caractères au plus.` : ONLY_LATIN(v[k]);
    if (problem) errors[k] = problem;
  }
  const ice = digitsProblem(v.client_ice, 15, 'Un ICE');
  if (ice) errors.client_ice = ice;
  if (v.client_email && !EMAIL.test(v.client_email)) errors.client_email = 'Cette adresse e-mail n’est pas valide.';
  const days = /^\d{1,3}$/.test(v.validity_days) ? Number(v.validity_days) : -1;
  if (days < minDays || days > 365) errors.validity_days = `Entre ${minDays} et 365 jours.`;
  const lines: LineInput[] = v.lines.map((l, i) => {
    const qty = /^\d{1,3}$/.test(l.qty) ? Number(l.qty) : 0;
    const price = parseAmount(l.price);
    const problem = !l.label ? 'Indiquez la désignation.' : l.label.length > MAX_LABEL ? `Désignation : ${MAX_LABEL} caractères au plus.` : ONLY_LATIN(l.label)
      || (qty < 1 || qty > MAX_QTY ? `La quantité va de 1 à ${MAX_QTY}.` : !l.price ? 'Indiquez le prix, ou 0 si c’est offert.' : price === null || price > MAX_PRICE ? 'Ce prix n’est pas valide. Exemple : 55 000.' : '');
    if (problem) errors[`line${i}`] = problem;
    return { label: l.label, qty, price: price ?? 0 };
  });
  const city = v.livraison_ville.length > 60 ? '60 caractères au plus.' : ONLY_LATIN(v.livraison_ville);
  if (v.livraison && city) errors.livraison_ville = city;
  for (const [key, label] of SERVICES) {
    if (!v[key]) continue;
    const price = parseAmount(v[key]);
    if (price === null || price > MAX_PRICE) errors[key] = 'Ce prix n’est pas valide. Exemple : 1 500.';
    else lines.push({ label: key === 'livraison' ? deliveryTo(v.livraison_ville) : label, qty: 1, price });
  }
  const company = companies.find((c) => String(c.id) === v.company_id);
  if (!company) errors.company_id = 'Choisissez la société.';
  if (Object.keys(errors).length || !company) return { values: null, errors };
  return {
    errors,
    values: {
      company_id: company.id, client_name: v.client_name, client_ice: v.client_ice.replace(/\D/g, ''), client_address: v.client_address, client_phone: v.client_phone, client_email: v.client_email,
      price_mode: v.price_mode as DevisForm['price_mode'], validity_days: days, terms: v.terms, remise_type: 'dh', remise_value: 0, lines,
    },
  };
}

// --- Settings ------------------------------------------------------------------------------------------------------

async function settings(c: Context, field: (k: string) => string): Promise<Response> {
  const { db, path, isGet, form, formId, page, goTo, notFound, headers } = c;
  if (path === '/admin/reglages') {
    if (!isGet) return goTo(path);
    const [companies, prices] = await Promise.all([listCompanies(db), listPrices(db)]);
    return page(200, settingsPage(companies, prices.map((p) => ({ ...p, price: p.price === null ? '' : plainAmount(p.price), active: !!p.active })), {}, NOTHING_ADDED));
  }
  if (path === '/admin/reglages/prix') {
    if (isGet) return goTo('/admin/reglages');
    const names = form.getAll('name'), typed = form.getAll('price'), active = new Set(form.getAll('active'));
    const errors: Record<string, string> = {};
    const check = (key: string, name: string, price: string): number | null => {
      const n = price ? parseAmount(price) : null;
      const problem = !name ? 'Indiquez la désignation.' : name.length > 200 ? '200 caractères au plus.' : ONLY_LATIN(name) || (price && (n === null || n > MAX_PRICE) ? 'Ce prix n’est pas valide. Exemple : 55 000.' : '');
      if (problem) errors[key] = problem;
      return n;
    };
    const rows = form.getAll('id').filter((id) => /^\d{1,12}$/.test(id)).slice(0, 500).map((id, i) => ({ id: Number(id), name: printable(names[i] ?? '').trim(), price: (typed[i] ?? '').trim(), active: active.has(id) }));
    const items: PriceItem[] = rows.map((r) => ({ id: r.id, name: r.name, price: check('p' + r.id, r.name, r.price), active: r.active ? 1 : 0 }));
    const kind = ACCESSORY_KINDS.find((k) => k.key === field('new_kind'))?.key ?? 'autres';
    // A pack is known by its first word, and its name ends at the colon.
    const packTitle = (s: string) => { const t = s.replace(/\s*:\s*/g, ' ').trim(); return !t || /^pack(?!\p{L})/iu.test(t) ? t : 'Pack ' + t; };
    const checkPack = (key: string, title: string, items: string): string => {
      const problem = !title ? 'Indiquez le nom du pack.' : title.length > 65 ? 'Le nom du pack est trop long.' : !items ? 'Indiquez le contenu du pack.' : items.length > 300 ? 'Contenu : 300 caractères au plus.' : ONLY_LATIN(title + items);
      if (problem) errors[key] = problem;
      return packName(title, items);
    };
    const oneLine = (s: string) => printable(s).replace(/\s+/g, ' ').trim();
    const packTitles = form.getAll('pack_title'), packItems = form.getAll('pack_items');
    for (const [i, id] of form.getAll('pack_id').slice(0, 100).entries()) {
      if (!/^\d{1,12}$/.test(id)) continue;
      const name = checkPack('p' + id, packTitle(oneLine(packTitles[i] ?? '')), oneLine(packItems[i] ?? ''));
      rows.push({ id: Number(id), name, price: '', active: active.has(id) });
      items.push({ id: Number(id), name, price: null, active: active.has(id) ? 1 : 0 });
    }
    const pack = { title: packTitle(oneLine(field('new_pack'))), items: oneLine(field('new_pack_items')) };
    const newPack = pack.title || pack.items ? checkPack('pack', pack.title, pack.items) : '';
    const added: AddedPrices = { pack, table: { name: field('new_table'), price: field('new_table_price') }, accessory: { name: nameIn(kind, field('new_accessory')), price: field('new_accessory_price'), kind } };
    const more = (['table', 'accessory'] as const).filter((k) => added[k].name || added[k].price).map((k) => ({ k, name: added[k].name, price: check(k, added[k].name, added[k].price) }));
    if (Object.keys(errors).length) return page(422, settingsPage(await listCompanies(db), rows, errors, added));
    if (items.length) await savePrices(db, items);
    for (const a of more) await addPrice(db, `${formId}-${a.k}`, a.name, a.price);
    if (newPack) await addPrice(db, formId + '-pack', newPack, null);
    return goTo('/admin/reglages#prix');
  }

  const [, which, isImage] = /^\/admin\/reglages\/societes\/(nouvelle|\d{1,12})(\/image)?$/.exec(path) ?? [];
  if (!which) return notFound();
  const company = which === 'nouvelle' ? null : await getCompany(db, Number(which));
  if (which !== 'nouvelle' && !company) return notFound();

  if (isImage) {
    if (!company) return notFound();
    const own = '/admin/reglages/societes/' + company.id;
    if (isGet) return goTo(own);
    const kind = field('kind');
    if (kind !== 'logo' && kind !== 'cachet') return notFound();
    const data = form.get('data');
    if (data === null) {
      await setImage(db, formId, company.id, kind, null);
      return goTo(own);
    }
    // "/9j/" starts every JPEG in base64.
    if (!isBase64(data) || !data.startsWith('/9j/') || sizeOf(data) > MAX_IMAGE) return new Response(null, { status: 422, headers });
    await setImage(db, formId, company.id, kind, data);
    return new Response(null, { status: 204, headers });
  }

  const last = company ? await lastNumber(db, company.id) : '';
  if (isGet) return page(200, companyPage(company, company ? companyTyped(company) : EMPTY_COMPANY, {}, last));
  const typed = Object.fromEntries((Object.keys(EMPTY_COMPANY) as (keyof CompanyTyped)[]).map((k) => [k, field(k)])) as CompanyTyped;
  const { values, errors } = checkCompany(typed);
  if (!values) return page(422, companyPage(company, typed, errors, last));
  return goTo('/admin/reglages/societes/' + (await saveCompany(db, formId, company?.id ?? null, values)));
}

function checkCompany(v: CompanyTyped): { values: CompanyForm | null; errors: Partial<CompanyTyped> } {
  const errors: Partial<CompanyTyped> = {};
  for (const k of [...DETAILS, 'terms'] as const) {
    const problem = v[k].length > (k === 'terms' ? 300 : 160) ? 'Ce texte est trop long.' : ONLY_LATIN(v[k]);
    if (problem) errors[k] = problem;
  }
  if (!v.name) errors.name = 'Indiquez le nom.';
  if (v.email && !EMAIL.test(v.email)) errors.email = 'Cette adresse e-mail n’est pas valide.';
  const ice = digitsProblem(v.ice, 15, 'Un ICE'), rib = digitsProblem(v.rib, 24, 'Un RIB');
  if (ice) errors.ice = ice;
  if (rib) errors.rib = rib;
  if (!/^#[0-9a-f]{6}$/i.test(v.color)) errors.color = 'Choisissez une couleur.';
  const days = /^\d{1,3}$/.test(v.validity_days) ? Number(v.validity_days) : 0;
  if (days < 1 || days > 365) errors.validity_days = 'Entre 1 et 365 jours.';
  const first = /^\d{1,6}$/.test(v.first_number) ? Number(v.first_number) : 0;
  if (first < 1) errors.first_number = 'Un nombre à partir de 1.';
  return { errors, values: Object.keys(errors).length ? null : { ...v, validity_days: days, first_number: first } };
}
