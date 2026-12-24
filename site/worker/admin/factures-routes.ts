// The admin's addresses for the factures: /admin/factures… and the button on a devis. As devis-routes.ts.

import { parseAmount, totalsProblem } from '../../src/lib/money';
import { getCompany, getDevis, listCompanies, listPrices, numberOf, totalsOf, type Company } from '../devis-db';
import { sendEmail } from '../brevo';
import { buildDevisEmail } from '../devis-email';
import {
  addPayment, cancelFacture, claimFactureEmail, createFacture, deleteFacture, factureAgain, factureCompany, factureDoc, factureEmailDone, factureFromDevis, factureHistory, factureNumber,
  facturePdf, getFacture, hasFacturePdf, isMissing, isoDay, listFactures, logFactureSent, nextNumber, PAYMENT_METHODS, paymentsOf, removePayment, saveFacture, saveFacturePdf, validateFacture,
  type Facture, type Filter,
} from '../factures-db';
import { bytes, checkDraft, EMAIL, isPdf, readDraft, type Context } from './devis-routes';
import { factureCheckPage, factureDraftPage, factureEmailPage, factureEndPage, factureListPage, facturePage, notReadyPage, typedFacture, type FactureErrors, type PaymentTyped } from './factures-views';
import { printable } from '../../src/lib/devis-doc';

const isMethod = (s: string) => (PAYMENT_METHODS as readonly string[]).includes(s);

/** Null when the address is not one of these pages. */
export async function handleFacturesAdmin(c: Context): Promise<Response | null> {
  if (!/^\/admin\/(?:factures(?:\/|$)|devis\/\d{1,15}\/facture$)/.test(c.path)) return null;
  try {
    return await route(c);
  } catch (e) {
    if (isMissing(e)) return c.page(503, notReadyPage());
    throw e;
  }
}

async function route(c: Context): Promise<Response> {
  const { db, path, isGet, form, formId, page, goTo, notFound, headers } = c;
  const field = (k: string) => printable((form.get(k) ?? '').replace(/\r\n?/g, '\n')).trim();

  const start = /^\/admin\/devis\/(\d+)\/facture$/.exec(path);
  if (start) {
    const own = '/admin/devis/' + start[1];
    if (isGet) return goTo(own);
    const devis = await getDevis(db, Number(start[1]));
    if (!devis) return notFound();
    const id = await factureFromDevis(db, formId, devis);
    return goTo(id === null ? own : '/admin/factures/' + id);
  }

  if (path === '/admin/factures') {
    if (!isGet) return goTo(path);
    const q = c.url.searchParams, asked = q.get('etat') ?? '';
    const search = (q.get('q') ?? '').trim().slice(0, 100);
    const filter = (['a_payer', 'payees', 'brouillons'].includes(asked) ? asked : '') as Filter;
    const n = Math.max(1, Math.min(1000, Math.trunc(Number(q.get('page'))) || 1));
    return page(200, factureListPage({ ...(await listFactures(db, search, filter, n)), page: n, search, filter }));
  }
  if (path === '/admin/factures/nouvelle') {
    if (isGet) return goTo('/admin/factures');
    const id = await createFacture(db, formId);
    return goTo(id === null ? '/admin/reglages' : '/admin/factures/' + id);
  }

  const [, idText, action = ''] = /^\/admin\/factures\/(\d{1,15})(?:\/(verifier|valider|supprimer|annuler|refaire|paiement|retirer|envoi|email|pdf|donnees))?$/.exec(path) ?? [];
  const f = idText ? await getFacture(db, Number(idText)) : null;
  if (!f) return !isGet && action === 'supprimer' ? goTo('/admin/factures') : notFound();
  const own = '/admin/factures/' + f.id;
  const isDraft = f.state === 'brouillon', live = f.state === 'valide';
  const [company, devis] = await Promise.all([factureCompany(db, f), f.devis_id ? getDevis(db, f.devis_id) : null]);
  const devisNumber = devis ? numberOf(devis) : '';
  const doc = factureDoc(f, company);
  const link = `${c.origin}/d/${f.token}`;

  const check = async (status: number, first = '1', error = '') => {
    const [now, next] = await Promise.all([getCompany(db, f.company_id), nextNumber(db, f.company_id)]);
    return page(status, factureCheckPage(f, doc, { problems: problems(f, now!), advice: advice(f), next, first, error }));
  };
  const show = async (status: number, typed?: PaymentTyped) => {
    const [payments, history, hasPdf] = await Promise.all([paymentsOf(db, f.id), factureHistory(db, f.id), hasFacturePdf(db, f.id)]);
    return page(status, facturePage({ f, doc, devisNumber, payments, history, hasPdf, link, typed }));
  };

  if (isGet) {
    if (action === 'donnees') return new Response(JSON.stringify(doc), { headers: { ...headers, 'Content-Type': 'application/json' } });
    if (action === 'pdf') {
      const pdf = await facturePdf(db, f.id);
      return pdf ? new Response(bytes(pdf), { headers: { ...headers, 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${fileName(f)}"` } }) : notFound();
    }
    if (isDraft) {
      if (action === 'supprimer') return page(200, factureEndPage(f));
      if (action === 'verifier') return check(200);
      if (action) return goTo(own);
      const [companies, prices] = await Promise.all([listCompanies(db), listPrices(db, true)]);
      return page(200, factureDraftPage(f, devisNumber, companies, prices, typedFacture(f), {}));
    }
    if (live && action === 'annuler') return page(200, factureEndPage(f));
    if (live && action === 'email' && (await hasFacturePdf(db, f.id))) return page(200, factureEmailPage(f, doc, f.client_email));
    return action ? goTo(own) : show(200);
  }

  if (isDraft) {
    if (action === '') {
      const typed = { ...readDraft(field, form), payment_method: isMethod(field('payment_method')) ? field('payment_method') : '', order_number: field('order_number').replace(/\s+/g, ' ').slice(0, 40) };
      const companies = await listCompanies(db);
      const checked = checkDraft(f.devis_id ? { ...typed, company_id: String(f.company_id) } : typed, companies, 0);
      const errors: FactureErrors = checked.errors;
      if (!checked.values) return page(422, factureDraftPage(f, devisNumber, companies, await listPrices(db, true), typed, errors));
      const { validity_days, ...values } = checked.values;
      if (!(await saveFacture(db, f, { ...values, due_days: validity_days, payment_method: typed.payment_method, order_number: typed.order_number }))) return goTo(own);
      return goTo(field('suite') === 'verifier' ? own + '/verifier' : f.devis_id ? '/admin/devis/' + f.devis_id : '/admin/factures');
    }
    if (action === 'supprimer') {
      await deleteFacture(db, f.id);
      return goTo('/admin/factures');
    }
    if (action === 'valider') {
      if (problems(f, (await getCompany(db, f.company_id))!).length) return goTo(own + '/verifier');
      const typed = field('first') || '1', first = /^\d{1,6}$/.test(typed) ? Number(typed) : 0;
      if (first < 1) return check(422, typed, 'Un nombre à partir de 1.');
      if (await validateFacture(db, f, field('seen'), first)) return goTo(own);
      const now = await getFacture(db, f.id);
      return goTo(now?.state === 'brouillon' ? own + '/verifier' : own);
    }
    return goTo(own);
  }

  if (action === 'pdf') {
    const pdf = form.get('pdf') ?? '';
    if (!isPdf(pdf)) return new Response(null, { status: 422, headers });
    await saveFacturePdf(db, f.id, pdf);
    return new Response(null, { status: 204, headers });
  }
  if (action === 'refaire') {
    const id = f.state === 'annulee' ? await factureAgain(db, formId, f) : null;
    return goTo(id === null ? own : '/admin/factures/' + id);
  }
  if (!live) return action === 'envoi' ? new Response(null, { status: 422, headers }) : goTo(own);

  if (action === 'envoi') {
    const kind = field('kind');
    if (kind !== 'whatsapp' && kind !== 'partage') return new Response(null, { status: 422, headers });
    await logFactureSent(db, formId, f.id, kind);
    return new Response(null, { status: 204, headers });
  }
  if (action === 'annuler') {
    if (f.paid) return goTo(own + '/annuler');
    await cancelFacture(db, formId, f.id);
    return goTo(own);
  }
  if (action === 'paiement') {
    const t = { amount: field('amount'), day: field('day'), method: isMethod(field('method')) ? field('method') : PAYMENT_METHODS[0] };
    const amount = parseAmount(t.amount), left = f.total_ttc - f.paid;
    // The same form sent twice (a double tap) was already saved.
    if (left <= 0) return goTo(own + '#paiements');
    const day = /^\d{4}-\d{2}-\d{2}$/.test(t.day) && !Number.isNaN(Date.parse(t.day)) && new Date(t.day).toISOString().startsWith(t.day) ? t.day : '';
    const error = !amount ? 'Ce montant n’est pas valide. Exemple : 55 000.' : amount > left ? 'C’est plus que ce qui reste à payer.' : !day ? 'Indiquez la date.' : day > isoDay(new Date().toISOString()) ? 'Cette date est dans le futur.' : day < '2000' ? 'Vérifiez l’année.' : '';
    if (error) return show(422, { ...t, error });
    await addPayment(db, formId, f.id, { amount: amount!, day, method: t.method });
    return goTo(own + '#paiements');
  }
  if (action === 'retirer') {
    await removePayment(db, formId, f.id, Number(field('payment')) || 0);
    return goTo(own + '#paiements');
  }
  if (action === 'email') {
    const to = field('to');
    if (!EMAIL.test(to) || to.length > 160) return page(422, factureEmailPage(f, doc, to, 'Cette adresse e-mail n’est pas valide.'));
    const pdf = await facturePdf(db, f.id);
    if (!pdf || !(await claimFactureEmail(db, formId, f.id, to))) return goTo(own);
    const sent = await sendEmail(c.env, buildDevisEmail({ doc, to, link, pdf: { name: fileName(f), content: pdf } }));
    await factureEmailDone(db, formId, f.id, sent);
    return sent ? goTo(own) : page(502, factureEmailPage(f, doc, to, 'L’e-mail n’est pas parti. Réessayez dans un instant, ou envoyez la facture par WhatsApp.'));
  }
  return goTo(own);
}

const fileName = (f: Facture) => `Facture-${factureNumber(f).replace(/\W+/g, '-')}.pdf`;

/** What stops a facture from being validated: it must carry its company's legal identity. */
function problems(f: Facture, company: Company): { text: string; href: string }[] {
  const own = '/admin/factures/' + f.id, settings = '/admin/reglages/societes/' + company.id;
  const total = totalsProblem(totalsOf(f));
  return [
    !f.client_name && { text: 'Indiquez le nom du client.', href: own },
    total && { text: total, href: own },
    !company.address && { text: `Indiquez l’adresse de ${company.name}.`, href: settings },
    !company.ice && { text: `Indiquez l’ICE de ${company.name}.`, href: settings },
    !company.tax_id && { text: `Indiquez l’IF de ${company.name}.`, href: settings },
  ].filter((p) => !!p);
}

/** What is worth a look, without stopping anything. */
const advice = (f: Facture): string[] => [
  !f.client_ice && 'Pas d’ICE du client. S’il s’agit d’une société, ajoutez-le.',
  !f.client_address && 'Pas d’adresse du client.',
  !f.payment_method && 'Pas de mode de règlement.',
].filter((a) => !!a) as string[];
