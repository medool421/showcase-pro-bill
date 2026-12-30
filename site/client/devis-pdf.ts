// Draws a devis or a facture as an A4 PDF, in the layout of the company's factures. Runs in the browser: the free Cloudflare plan
// leaves the Worker too little computing time for it. Measures are in points, from the top left of the page.

import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib';
import { formatAmount } from '../src/lib/money';
import { MARK_NAME, printable, type DevisDoc } from '../src/lib/devis-doc';
import { listOf, splitLabel } from '../src/lib/table-extras';

const W = 595.28, H = 841.89;
const LEFT = 45, RIGHT = W - 45, WIDTH = RIGHT - LEFT;
/** Nothing but the footer goes below this. */
const BOTTOM = H - 98;
/** Right edges of the number columns, and where the label column ends. */
const COL = { qty: 375, unit: 459, total: RIGHT - 10, labelEnd: 340 };

const toColor = (hex: string): RGB => rgb(...(([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number]));
// The light theme's brass, brass-text, line and surface (src/styles/tokens.css). Titles and bars take the company's own colour.
const GOLD = toColor('#c9a35b'), GOLD_TEXT = toColor('#7d5d20'), RULE = toColor('#ded6c9'), PANEL = toColor('#f8f5ef');
const GREY = rgb(0.42, 0.42, 0.42), BLACK = rgb(0.07, 0.07, 0.07), WHITE = rgb(1, 1, 1);
/** 45 833.33: the space must be one the font has. */
const amount = (c: number) => formatAmount(c, ' ');

interface Options { font: PDFFont; size: number; color?: RGB; align?: 'left' | 'right' | 'center' }

/** Cuts a text into lines that fit a width. A word longer than the line is cut too. */
export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of printable(text).split('\n')) {
    let line = '';
    for (let word of paragraph.split(/ +/)) {
      if (line && font.widthOfTextAtSize(line + ' ' + word, size) > width) { lines.push(line); line = ''; }
      while (font.widthOfTextAtSize(word, size) > width) {
        let n = word.length - 1;
        while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = line ? line + ' ' + word : word;
    }
    lines.push(line);
  }
  return lines;
}

export async function drawDevis(doc: DevisDoc, images: { logo?: Uint8Array | null; cachet?: Uint8Array | null; mark?: Uint8Array | null }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const [regular, bold, italic, boldItalic] = await Promise.all([StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique].map((f) => pdf.embedFont(f)));
  const [logo, cachet, mark] = await Promise.all([images.logo, images.cachet, images.mark].map((i) => (i ? pdf.embedJpg(i) : null)));
  const main = toColor(doc.company.color);
  const c = doc.company;
  const bill = doc.kind === 'facture';
  const title = (bill ? 'Facture' : 'Devis') + (doc.number ? ' ' + doc.number : '');
  pdf.setTitle(printable(`${title} - ${c.name}`));
  pdf.setAuthor(printable(c.name));
  pdf.setLanguage('fr-FR');

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0; // from the top

  const text = (s: string, x: number, top: number, { font, size, color = BLACK, align = 'left' }: Options) => {
    const t = printable(s);
    const w = align === 'left' ? 0 : font.widthOfTextAtSize(t, size);
    page.drawText(t, { x: align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, y: H - top - size * 0.75, size, font, color });
  };
  const rect = (x: number, top: number, width: number, height: number, color: RGB, border?: RGB) =>
    page.drawRectangle({ x, y: H - top - height, width, height, color, ...(border && { borderColor: border, borderWidth: 0.75 }) });
  const rule = (x1: number, x2: number, top: number, color: RGB, thickness = 0.75) => page.drawLine({ start: { x: x1, y: H - top }, end: { x: x2, y: H - top }, thickness, color });
  const picture = (img: PDFImage, x: number, top: number, maxW: number, maxH: number, right = false) => {
    const k = Math.min(maxW / img.width, maxH / img.height);
    const width = img.width * k, height = img.height * k;
    page.drawImage(img, { x: right ? x - width : x, y: H - top - height, width, height });
    return height;
  };

  const addPage = () => {
    page = pdf.addPage([W, H]);
    pages.push(page);
    y = 45;
    if (pages.length > 1) {
      text(c.name, LEFT, y, { font: bold, size: 9, color: main });
      text(title, RIGHT, y, { font: regular, size: 9, color: GREY, align: 'right' });
      rule(LEFT, RIGHT, y + 16, GOLD);
      y += 34;
    }
  };
  const need = (height: number) => { if (y + height > BOTTOM) { addPage(); return true; } return false; };

  // --- Header
  addPage();
  let logoBottom = 60;
  if (logo) logoBottom = 30 + picture(logo, LEFT - 4, 30, 214, 118);
  else {
    const lines = wrap(c.name, bold, 20, 260);
    lines.forEach((l, i) => text(l, LEFT, 56 + i * 24, { font: bold, size: 20, color: main }));
    logoBottom = 56 + lines.length * 24;
  }
  text(bill ? 'FACTURE' : 'DEVIS', RIGHT, 58, { font: bold, size: 24, color: main, align: 'right' });
  rule(RIGHT - 60, RIGHT, 81, GOLD, 1.5);
  text(doc.number ? 'N°  ' + doc.number : 'BROUILLON', RIGHT, 92, { font: doc.number ? regular : bold, size: 10.5, align: 'right' });
  text(`${c.city ? c.city + ', le' : 'Le'} ${doc.date}`, RIGHT, 107, { font: italic, size: 9.5, color: GREY, align: 'right' });
  text(bill ? (/\d/.test(doc.due) ? 'À payer au plus tard le ' : 'Payable ') + doc.due : `Valable jusqu’au ${doc.validUntil}`, RIGHT, 121, { font: italic, size: 9.5, color: GREY, align: 'right' });
  if (doc.reference) text(doc.reference, RIGHT, 135, { font: italic, size: 9.5, color: GREY, align: 'right' });
  y = Math.max(logoBottom, doc.reference ? 146 : 136) + 14;
  rule(LEFT, RIGHT, y, GOLD);
  y += 22;

  // --- Client
  const boxW = 300, boxX = (W - boxW) / 2;
  const names = wrap(doc.client.name || ' ', bold, 14, boxW - 30);
  const about = [doc.client.ice && { t: 'ICE : ' + doc.client.ice, f: bold }, ...wrap(doc.client.address, regular, 8.5, boxW - 30).filter(Boolean).map((t) => ({ t, f: regular })), doc.client.phone && { t: 'Tél : ' + doc.client.phone, f: regular }].filter((l) => !!l);
  const boxH = 32 + names.length * 17 + about.length * 12 + 6;
  rect(boxX, y, boxW, boxH, PANEL, RULE);
  rect(boxX, y + 10, 3, boxH - 20, main);
  text(bill ? 'FACTURÉ À' : 'DEVIS POUR', W / 2, y + 12, { font: bold, size: 7.5, color: GOLD_TEXT, align: 'center' });
  names.forEach((l, i) => text(l, W / 2, y + 29 + i * 17, { font: bold, size: 14, color: main, align: 'center' }));
  about.forEach((l, i) => text(l.t, W / 2, y + 32 + names.length * 17 + i * 12, { font: l.f, size: 8.5, align: 'center' }));
  y += boxH + 22;

  // --- Lines
  const tableHead = () => {
    rect(LEFT, y, WIDTH, 25, main);
    const o = { font: bold, size: 8.5, color: WHITE };
    text('DÉSIGNATION', LEFT + 12, y + 9.5, o);
    text('QTÉ', COL.qty, y + 9.5, { ...o, align: 'right' });
    text('P.U HT', COL.unit, y + 9.5, { ...o, align: 'right' });
    text('TOTAL HT', COL.total, y + 9.5, { ...o, align: 'right' });
    y += 25;
  };
  tableHead();
  const lines = doc.totals.lines.map((l) => ({ ...l, ...splitLabel(l.label) }));
  lines.forEach((l, i) => {
    const label = wrap(l.table, regular, 9.5, COL.labelEnd - LEFT - 12);
    const height = 17 + label.length * 12 + (l.extras ? 12 : 0);
    if (need(height)) tableHead();
    label.forEach((s, k) => text(s, LEFT + 12, y + 11 + k * 12, { font: regular, size: 9.5 }));
    if (l.extras) text('Accessoires compris, voir la page Accessoires', LEFT + 12, y + 11 + label.length * 12, { font: italic, size: 8, color: GREY });
    text(l.qty ? String(l.qty).padStart(2, '0') : '-', COL.qty - (l.qty ? 4 : 7.5), y + 11, { font: regular, size: 9.5, align: 'right' });
    text(amount(l.unitHt), COL.unit, y + 11, { font: regular, size: 9.5, align: 'right' });
    text(amount(l.totalHt), COL.total, y + 11, { font: bold, size: 9.5, align: 'right' });
    y += height;
    const last = i === lines.length - 1;
    rule(LEFT, RIGHT, y, last ? main : RULE, last ? 1.2 : 0.75);
  });

  // --- Payment and bank on the left, totals on the right: never split over two pages
  const t = doc.totals;
  const rows: [string, string][] = [
    ...(doc.remiseLabel ? ([['SOUS-TOTAL HT', amount(t.grossHt)], [doc.remiseLabel, '- ' + amount(t.remiseHt)]] as [string, string][]) : []),
    ['TOTAL HT', amount(t.ht)], ['TVA 20 %', amount(t.tva)],
  ];
  const totalsX = 330;
  const left = [
    doc.payment && { head: 'MODE DE RÈGLEMENT', lines: [doc.payment] },
    doc.terms && { head: 'CONDITIONS DE PAIEMENT', lines: wrap(doc.terms, regular, 9, totalsX - LEFT - 24) },
    (c.bank || c.rib) && { head: 'COORDONNÉES BANCAIRES', lines: wrap([c.bank, c.rib && 'RIB : ' + c.rib].filter(Boolean).join('\n'), regular, 9, totalsX - LEFT - 24) },
  ].filter((b) => !!b);
  const leftH = left.reduce((n, b) => n + 14 + b.lines.length * 12 + 10, 0);
  need(16 + Math.max(rows.length * 20 + 34, leftH));
  y += 16;
  let leftY = y + 6;
  for (const b of left) {
    text(b.head, LEFT, leftY, { font: bold, size: 8, color: GREY });
    b.lines.forEach((l, i) => text(l, LEFT, leftY + 14 + i * 12, { font: regular, size: 9 }));
    leftY += 14 + b.lines.length * 12 + 10;
  }
  for (const [name, value] of rows) {
    text(name, totalsX + 10, y + 6, { font: bold, size: 8.5, color: GREY });
    text(value + ' DH', COL.total, y + 5.5, { font: regular, size: 10, align: 'right' });
    y += 20;
    rule(totalsX, RIGHT, y, RULE);
  }
  y += 4;
  rect(totalsX, y, RIGHT - totalsX, 26, main);
  rect(totalsX, y + 26, RIGHT - totalsX, 2, GOLD);
  text('TOTAL TTC', totalsX + 10, y + 9, { font: bold, size: 10, color: WHITE });
  text(amount(t.ttc) + ' DH', COL.total, y + 8, { font: bold, size: 12, color: WHITE, align: 'right' });
  y = Math.max(y + 28, leftY - 10);

  // --- In words
  const words = wrap(doc.words, boldItalic, 11, WIDTH - 24);
  const wordsH = 26 + words.length * 14;
  need(20 + wordsH);
  y += 20;
  rect(LEFT, y, WIDTH, wordsH, PANEL, RULE);
  text(bill ? 'Arrêtée la présente facture à la somme de :' : 'Arrêté le présent devis à la somme de :', LEFT + 12, y + 10, { font: regular, size: 8.5, color: GREY });
  words.forEach((l, i) => text(l, LEFT + 12, y + 24 + i * 14, { font: boldItalic, size: 11, color: main }));
  y += wordsH;

  // --- Signature
  need(20 + 100);
  const signTop = y + 20;
  text('LA DIRECTION', RIGHT, signTop, { font: bold, size: 9, color: main, align: 'right' });
  rule(RIGHT - 110, RIGHT, signTop + 14, GOLD);
  if (cachet) picture(cachet, RIGHT, signTop + 20, 155, 78, true);

  // --- What the tables are sold with, on a page of its own
  const equipped = lines.filter((l) => l.extras);
  if (equipped.length) {
    addPage();
    y += 6;
    text('ACCESSOIRES', LEFT, y, { font: bold, size: 18, color: main });
    rule(LEFT, LEFT + 60, y + 21, GOLD, 1.5);
    text('Fournis avec les tables et compris dans leur prix.', LEFT, y + 31, { font: italic, size: 9.5, color: GREY });
    y += 58;
    for (const l of equipped) {
      const { tapis, billes, autres } = l.extras!;
      const items = ([['TAPIS', [tapis]], ['BILLES', [billes]], ['AUTRES', listOf(autres)]] as [string, string[]][])
        .map(([name, all]) => ({ name, text: all.filter(Boolean).flatMap((s) => wrap(s, regular, 10, WIDTH - 124)) })).filter((r) => r.text.length);
      const name = wrap(l.table + (l.qty > 1 ? ` (quantité : ${l.qty})` : ''), bold, 10.5, WIDTH - 24);
      const head = 14 + name.length * 13;
      need(head + items.reduce((n, r) => n + 12 + r.text.length * 14, 0));
      rect(LEFT, y, WIDTH, head, PANEL);
      rect(LEFT, y, 3, head, main);
      name.forEach((s, k) => text(s, LEFT + 12, y + 8 + k * 13, { font: bold, size: 10.5 }));
      y += head;
      for (const r of items) {
        text(r.name, LEFT + 12, y + 8, { font: bold, size: 8, color: GREY });
        r.text.forEach((s, k) => text(s, LEFT + 112, y + 7 + k * 14, { font: regular, size: 10 }));
        y += 12 + r.text.length * 14;
        rule(LEFT, RIGHT, y, RULE);
      }
      y += 18;
    }
  }

  // --- On every page: footer, page number, draft mark
  const legal = [c.rc && 'RC N° ' + c.rc, c.patente && 'Patente N° ' + c.patente, c.tax_id && 'IF N° ' + c.tax_id, c.cnss && 'CNSS N° ' + c.cnss, c.ice && 'ICE : ' + c.ice].filter(Boolean).join('  –  ');
  const contact = [c.address, c.phone && 'Tél : ' + c.phone].filter(Boolean).join('   |   ');
  const fit = (s: string, size: number) => { let k = size; while (k > 5 && regular.widthOfTextAtSize(printable(s), k) > WIDTH) k -= 0.25; return k; };
  pages.forEach((p, i) => {
    page = p;
    rule(LEFT, RIGHT, H - (mark ? 88 : 60), GOLD);
    if (mark) picture(mark, W / 2 - (mark.width * 28) / mark.height / 2, H - 83, W, 28);
    text(mark ? MARK_NAME : c.name, W / 2, H - 52, { font: bold, size: 8.5, color: main, align: 'center' });
    text(contact, W / 2, H - 40, { font: regular, size: fit(contact, 7.5), color: GREY, align: 'center' });
    text(legal, W / 2, H - 29, { font: regular, size: fit(legal, 7.5), color: GREY, align: 'center' });
    if (pages.length > 1) text(`${i + 1} / ${pages.length}`, RIGHT, H - 18, { font: regular, size: 7.5, color: GREY, align: 'right' });
    if (!doc.number) p.drawText('BROUILLON', { x: 120, y: 250, size: 72, font: bold, color: GREY, opacity: 0.14, rotate: degrees(45) });
  });
  return pdf.save();
}
