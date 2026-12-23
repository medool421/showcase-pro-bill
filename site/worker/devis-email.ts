// The email that brings a devis to the client: a few lines, the PDF attached, and the private link.

import { formatAmount } from '../src/lib/money';
import type { DevisDoc } from '../src/lib/devis-doc';
import type { Email } from './brevo';
import { html } from './html';

export function buildDevisEmail({ doc, to, link, pdf }: { doc: DevisDoc; to: string; link: string; pdf: { name: string; content: string } }): Email {
  const { company: c } = doc;
  const total = formatAmount(doc.totals.ttc) + ' DH TTC';
  const contact = [c.phone && 'au ' + c.phone, c.email && 'par e-mail à ' + c.email].filter(Boolean).join(' ou ');
  const reach = contact ? `Une question ? Joignez-nous ${contact}.` : '';
  const intro = `Voici votre devis n° ${doc.number}, d’un montant de ${total}, valable jusqu’au ${doc.validUntil}. Vous le trouverez en pièce jointe.`;
  return {
    to: [to],
    fromName: c.name,
    replyTo: c.email ? { email: c.email, name: c.name } : undefined,
    subject: `Votre devis n° ${doc.number} - ${c.name}`,
    text: ['Bonjour,', '', intro, '', 'Le voir en ligne : ' + link, '', reach, '', 'Cordialement,', c.name].join('\n'),
    html: html`<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f4f5f3;font:16px/24px Arial,Helvetica,sans-serif;color:#1a1a1a">
<div style="max-width:560px;margin:0 auto;padding:28px;background:#ffffff;border-top:4px solid ${c.color}">
<p style="margin:0 0 16px">Bonjour,</p>
<p style="margin:0 0 20px">${intro}</p>
<p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;padding:12px 20px;background:${c.color};color:#ffffff;text-decoration:none;font-weight:bold">Voir le devis</a></p>
${reach && html`<p style="margin:0 0 16px">${reach}</p>`}
<p style="margin:0">Cordialement,<br><strong>${c.name}</strong></p>
</div></body></html>`.value,
    tag: 'devis-client',
    attachment: pdf,
  };
}
