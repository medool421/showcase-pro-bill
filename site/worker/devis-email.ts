// The email that brings a devis or a facture to the client: a few lines, the PDF attached, and the private link.

import { formatAmount } from '../src/lib/money';
import type { DevisDoc } from '../src/lib/devis-doc';
import type { Email } from './brevo';
import { html } from './html';

export function buildDevisEmail({ doc, to, link, pdf }: { doc: DevisDoc; to: string; link: string; pdf: { name: string; content: string } }): Email {
  const { company: c } = doc;
  const total = formatAmount(doc.totals.ttc) + ' DH TTC';
  const contact = [c.phone && 'au ' + c.phone, c.email && 'par e-mail à ' + c.email].filter(Boolean).join(' ou ');
  const reach = contact ? `Une question ? Joignez-nous ${contact}.` : '';
  const bill = doc.kind === 'facture';
  const what = bill ? 'facture' : 'devis';
  const intro = bill
    ? `Voici votre facture n° ${doc.number}, d’un montant de ${total}, ${/\d/.test(doc.due) ? 'à payer au plus tard le' : 'payable'} ${doc.due}. Vous la trouverez en pièce jointe.`
    : `Voici votre devis n° ${doc.number}, d’un montant de ${total}, valable jusqu’au ${doc.validUntil}. Vous le trouverez en pièce jointe.`;
  return {
    to: [to],
    fromName: c.name,
    replyTo: c.email ? { email: c.email, name: c.name } : undefined,
    subject: `Votre ${what} n° ${doc.number} - ${c.name}`,
    text: ['Bonjour,', '', intro, '', (bill ? 'La' : 'Le') + ' voir en ligne : ' + link, '', reach, '', 'Cordialement,', c.name].join('\n'),
    html: html`<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f8f5ef;font:16px/24px Arial,Helvetica,sans-serif;color:#17130e">
<div style="max-width:560px;margin:0 auto;padding:28px;background:#ffffff;border-top:4px solid #c9a35b">
<p style="margin:0 0 16px">Bonjour,</p>
<p style="margin:0 0 20px">${intro}</p>
<p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;padding:12px 20px;background:${c.color};color:#ffffff;text-decoration:none;font-weight:bold">Voir ${bill ? 'la facture' : 'le devis'}</a></p>
${reach && html`<p style="margin:0 0 16px">${reach}</p>`}
<p style="margin:0">Cordialement,<br><strong>${c.name}</strong></p>
</div></body></html>`.value,
    tag: what + '-client',
    attachment: pdf,
  };
}
