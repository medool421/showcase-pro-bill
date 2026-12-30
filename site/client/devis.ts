// The script of the admin's devis and settings pages (worker/admin/devis-views.ts), bundled into
// public/admin-assets/devis.js by scripts/build-admin.mjs. That file is public: it holds no price and no company detail.

import { computeTotals, formatAmount, parseAmount, plainAmount, toHt, totalsProblem, type PriceMode, type Remise } from '../src/lib/money';
import type { DevisDoc } from '../src/lib/devis-doc';
import { addOne, choicesFor, partsOf, textOf, withPack, type PackChoice, EXTRAS, extrasOf, isLabelOf, isTable, labelWith, type ExtraChoices, type TableExtras } from '../src/lib/table-extras';

// A page brought back by the Back button holds a form number already used: load it again.
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector);
const $$ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => [...root.querySelectorAll<T>(selector)];
const nbsp = (centimes: number) => formatAmount(centimes, '\u00a0') + '\u00a0DH';

/** Sends a small form. Throws when it was not accepted, also when the sign-in has expired (Access answers with a redirect). */
async function post(path: string, values: Record<string, string>, keepalive = false): Promise<void> {
  const res = await fetch(path, { method: 'POST', body: new URLSearchParams({ form_id: crypto.randomUUID(), ...values }), redirect: 'manual', keepalive });
  if (res.status !== 204) throw new Error('refused: ' + res.status);
}

const toBase64 = (data: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(data);
});

// --- A draft: lines and live totals ----------------------------------------------------------------------------------

function draft(form: HTMLFormElement) {
  const box = $('[data-lines]', form)!, totals = $('[data-totals]', form)!, template = $<HTMLTemplateElement>('[data-line-template]', form)!;
  const adder = $('[data-adder]', form)!, addButton = $<HTMLButtonElement>('[data-add]', adder)!;
  const rows = () => $$('[data-line]', box);
  const input = (row: ParentNode, name: string) => $<HTMLInputElement>(`[name="${name}"]`, row)!;
  const mode = () => (new FormData(form).get('price_mode') as PriceMode);
  /** Only on a facture made from an old devis that had one. */
  const remise: Remise = { type: form.dataset.remiseType === 'pct' ? 'pct' : 'dh', value: Number(form.dataset.remise ?? 0) };
  let made = 0;
  /** The price list's own cloths and balls, and the site's once loaded. */
  let choices: ExtraChoices = JSON.parse(form.dataset.choices!);

  const packs: PackChoice[] = JSON.parse(form.dataset.packChoices!);

  function show() {
    const m = mode();
    for (const el of $$('[data-mode-name]', form)) el.textContent = m.toUpperCase();
    for (const el of $$('[data-remove]', box)) el.hidden = false;
    adder.hidden = rows().length >= Number(box.dataset.max);
    const lines = rows().map((r) => ({ label: input(r, 'line_label').value.trim(), qty: Number(input(r, 'line_qty').value), price: parseAmount(input(r, 'line_price').value) }))
      .concat($$<HTMLInputElement>('[data-service]', form).map((el) => ({ label: el.dataset.service!, qty: 1, price: parseAmount(el.value) })))
      .filter((l): l is { label: string; qty: number; price: number } => l.price !== null && Number.isInteger(l.qty) && l.qty > 0);
    const t = computeTotals(lines, m, remise);
    totals.hidden = !lines.length;
    totals.replaceChildren(...([
      ...(remise.value ? [['Remise HT', -t.remiseHt]] : []), ['Total HT', t.ht], ['TVA 20 %', t.tva], ['Total TTC', t.ttc],
    ] as [string, number][]).map(([name, n], i, all) => {
      const div = document.createElement('div');
      if (i === all.length - 1) div.className = 'strong';
      for (const s of [name, nbsp(n)]) div.append(Object.assign(document.createElement('span'), { textContent: s }));
      return div;
    }));
    const problem = lines.length ? totalsProblem(t) : '';
    if (problem) totals.append(Object.assign(document.createElement('p'), { className: 'error', textContent: problem }));
  }

  function add(label: string, price: string): HTMLElement {
    const row = (template.content.cloneNode(true) as DocumentFragment).firstElementChild as HTMLElement;
    const id = 'n' + made++;
    for (const el of $$('[id]', row)) el.id = el.id.replace(/x$/, id);
    for (const el of $$<HTMLLabelElement>('label', row)) el.htmlFor = el.htmlFor.replace(/x$/, id);
    input(row, 'line_label').value = label;
    input(row, 'line_price').value = price;
    box.append(row);
    pickOf(row);
    return row;
  }

  /** Sets a line's list on what the line says. A text that is not in the list was written by hand: its field shows. */
  function pickOf(row: HTMLElement, free = false) {
    const pick = $<HTMLSelectElement>('[data-pick]', row)!, label = input(row, 'line_label'), text = label.value.trim();
    const i = text && !free ? [...pick.options].findIndex((o) => !!o.value && isLabelOf(text, o.value)) : -1;
    const own = free || (!!text && i < 0);
    pick.hidden = false;
    pick.selectedIndex = own ? [...pick.options].findIndex((o) => 'free' in o.dataset) : Math.max(0, i);
    label.hidden = !own;
    extrasFields(row, own ? '' : pick.value, text);
  }

  /** Under a table, the cloths and the balls made for it. One that is not in the list was written by hand: its field shows. */
  function extrasFields(row: HTMLElement, table: string, text: string) {
    const shown = isTable(table), chosen = extrasOf(shown ? text : '', table);
    $('[data-with]', row)!.hidden = !shown;
    for (const k of EXTRAS) {
      const select = $<HTMLSelectElement>(`[data-extra="${k}"]`, row)!, names = shown ? choicesFor(table, choices[k]).map((c) => c.name) : [], own = !!chosen[k] && !names.includes(chosen[k]);
      select.replaceChildren(new Option('Non précisé', ''), ...names.map((n) => new Option(n, n)), new Option('Écrire moi-même…', ''));
      select.options[select.options.length - 1].dataset.free = '';
      select.selectedIndex = own ? select.options.length - 1 : names.indexOf(chosen[k]) + 1;
      ownField(row, k).hidden = !own;
      ownField(row, k).value = own ? chosen[k] : '';
    }
    ownField(row, 'autres').value = chosen.autres;
    const offered = shown ? choicesFor(table, packs) as PackChoice[] : [];
    $('[data-packs]', row)!.hidden = !offered.length;
    $('[data-pack]', row)!.replaceChildren(new Option('Choisir un pack…', ''), ...offered.map((p) => new Option(p.name, p.items)));
    markPack(row);
  }
  /** Shows the pack the table has, if its accessories are exactly those of one. */
  function markPack(row: HTMLElement) {
    const select = $<HTMLSelectElement>('[data-pack]', row)!, now = chosenIn(row);
    select.selectedIndex = Math.max(0, [...select.options].findIndex((o) => !!o.value && textOf(withPack(now, o.value)) === textOf(now)));
  }
  const chosenIn = (row: HTMLElement): TableExtras => {
    const of = (k: (typeof EXTRAS)[number]) => $<HTMLSelectElement>(`[data-extra="${k}"]`, row)!.value || ownField(row, k).value.trim();
    return { tapis: of('tapis'), billes: of('billes'), autres: ownField(row, 'autres').value.replace(/\s+/g, ' ').trim() };
  };
  const ownField = (row: HTMLElement, k: keyof TableExtras) => $<HTMLInputElement>(`[data-extra-own="${k}"]`, row)!;

  /** Writes the table and what it is sold with in the line's text. */
  function writeExtras(row: HTMLElement) {
    input(row, 'line_label').value = labelWith($<HTMLSelectElement>('[data-pick]', row)!.value, chosenIn(row));
    markPack(row);
  }

  form.addEventListener('input', show);
  form.addEventListener('change', show);
  box.addEventListener('click', (e) => {
    const row = (e.target as Element).closest('[data-remove]')?.closest('[data-line]');
    if (!row) return;
    row.remove();
    if (!rows().length) add('', '');
    show();
    addButton.focus();
  });
  box.addEventListener('change', (e) => {
    const pick = (e.target as Element).closest<HTMLSelectElement>('[data-pick]');
    if (!pick) return;
    const row = pick.closest<HTMLElement>('[data-line]')!, option = pick.selectedOptions[0], label = input(row, 'line_label'), price = input(row, 'line_price');
    if ('free' in option.dataset) {
      // The name chosen before stays, to be completed ("..., drap bleu").
      pickOf(row, true);
      label.focus();
      return;
    }
    const before = label.value.trim(), ttc = option.dataset.price ? Number(option.dataset.price) : null;
    label.value = option.value;
    pickOf(row);
    // The price of the table chosen before is not this one's.
    if (ttc !== null) price.value = plainAmount(mode() === 'ht' ? toHt(ttc) : ttc);
    else if (before) price.value = '';
    show();
    if (option.value) (price.value ? input(row, 'line_qty') : price).focus();
  });
  box.addEventListener('change', (e) => {
    const select = (e.target as Element).closest<HTMLSelectElement>('[data-extra]');
    if (!select) return;
    const row = select.closest<HTMLElement>('[data-line]')!, own = ownField(row, select.dataset.extra as (typeof EXTRAS)[number]);
    own.hidden = !('free' in select.selectedOptions[0].dataset);
    own.value = '';
    writeExtras(row);
    if (!own.hidden) own.focus();
  });
  box.addEventListener('change', (e) => {
    const select = (e.target as Element).closest<HTMLSelectElement>('[data-pack]');
    if (!select) return;
    const row = select.closest<HTMLElement>('[data-line]')!;
    if (select.value) input(row, 'line_label').value = labelWith($<HTMLSelectElement>('[data-pick]', row)!.value, withPack(chosenIn(row), select.value));
    pickOf(row);
  });
  box.addEventListener('change', (e) => {
    const select = (e.target as Element).closest<HTMLSelectElement>('[data-extra-add]');
    if (!select?.value) return;
    const row = select.closest<HTMLElement>('[data-line]')!, others = ownField(row, 'autres');
    others.value = addOne(others.value, select.value);
    select.selectedIndex = 0; // ready for another one
    writeExtras(row);
  });
  box.addEventListener('input', (e) => {
    const own = (e.target as Element).closest('[data-extra-own]');
    if (own) writeExtras(own.closest<HTMLElement>('[data-line]')!);
  });
  addButton.addEventListener('click', () => {
    const row = add('', '');
    show();
    $<HTMLSelectElement>('[data-pick]', row)!.focus();
  });
  const city = $<HTMLSelectElement>('[data-city]', form)!, otherCity = $<HTMLInputElement>('[data-city-other]', form)!;
  city.addEventListener('change', () => {
    otherCity.hidden = city.value !== 'autre';
    if (!otherCity.hidden) otherCity.focus();
  });
  // Enter moves on instead of sending a half-filled devis.
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); });
  for (const row of rows()) pickOf(row);
  show();
  // Without the lists, the cloth and the balls can still be written by hand.
  fetch('/admin-assets/accessoires.json').then((res) => (res.ok ? (res.json() as Promise<ExtraChoices>) : Promise.reject(new Error('accessoires: ' + res.status)))).then((list) => {
    for (const k of EXTRAS) choices[k] = [...list[k], ...choices[k].filter((own) => !list[k].some((c) => c.name === own.name))];
    for (const row of rows()) if (!$('[data-with]', row)!.hidden) pickOf(row);
  }).catch((e) => console.error(e));
}

// --- The packs of the settings -------------------------------------------------------------------------------------------

/** The list next to a pack adds an accessory to its content. The site's balls and cloths join it once loaded. */
function packRows(section: HTMLElement) {
  const selects = $$<HTMLSelectElement>('[data-pack-add]', section);
  for (const el of selects) el.hidden = false;
  section.addEventListener('change', (e) => {
    const select = (e.target as Element).closest<HTMLSelectElement>('[data-pack-add]');
    if (!select?.value) return;
    const items = $<HTMLTextAreaElement>('[data-pack-items]', select.closest('[data-pack-row]')!)!, now = partsOf(items.value), one = partsOf(select.value);
    // A table has one cloth and one set of balls: a second takes the first's place.
    items.value = textOf(one.autres ? { ...now, autres: addOne(now.autres, select.value) } : { ...now, tapis: one.tapis || now.tapis, billes: one.billes || now.billes });
    select.selectedIndex = 0;
  });
  fetch('/admin-assets/accessoires.json').then((res) => (res.ok ? (res.json() as Promise<ExtraChoices>) : Promise.reject(new Error('accessoires: ' + res.status)))).then((list) => {
    for (const select of selects) for (const [k, label] of [['billes', 'Billes'], ['tapis', 'Tapis']] as const) {
      const group = Object.assign(document.createElement('optgroup'), { label });
      group.append(...list[k].map((c) => new Option(c.name, `${k} ${c.name}`)));
      select.append(group);
    }
  }).catch((e) => console.error(e));
}

// --- The PDF -----------------------------------------------------------------------------------------------------------

/** `base`: the address of the devis or the facture in the admin. */
async function makePdf(base: string): Promise<Blob> {
  const get = async (path: string) => {
    const res = await fetch(path);
    if (!res.ok) throw new Error(path + ': ' + res.status);
    return res;
  };
  const [{ drawDevis }, doc] = await Promise.all([import('./devis-pdf'), get(`${base}/donnees`).then((r) => r.json() as Promise<DevisDoc>)]);
  const [logo, cachet, mark] = await Promise.all([doc.logo, doc.cachet, doc.mark].map(async (path) => (path ? new Uint8Array(await (await get(path)).arrayBuffer()) : null)));
  return new Blob([(await drawDevis(doc, { logo, cachet, mark })) as BlobPart], { type: 'application/pdf' });
}

const baseOf = (root: HTMLElement) => root.dataset.base ?? '/admin/devis/' + root.dataset.devis;

async function draftPdf(root: HTMLElement) {
  const link = $<HTMLAnchorElement>('[data-open-pdf]', root)!, status = $('[data-pdf-status]', root)!;
  try {
    link.href = URL.createObjectURL(await makePdf(baseOf(root)));
    link.hidden = false;
    status.textContent = '';
  } catch (e) {
    console.error(e);
    status.textContent = 'L’aperçu n’a pas pu être préparé. Rechargez la page.';
  }
}

async function devis(root: HTMLElement) {
  const base = baseOf(root), status = $('[data-pdf-status]', root)!, share = $<HTMLButtonElement>('[data-share]', root);
  let file: File | undefined;

  const ready = async () => {
    for (const el of $$('[data-needs-pdf]', root)) el.hidden = false;
    status.hidden = true;
    if (!share) return;
    // The file is fetched before the tap: Safari only opens the share menu straight after one.
    const res = await fetch(base + '/pdf');
    if (!res.ok) return;
    file = new File([await res.blob()], root.dataset.file!, { type: 'application/pdf' });
    if (!navigator.canShare?.({ files: [file] })) share.textContent = 'Télécharger le PDF';
    share.hidden = false;
  };
  const make = async () => {
    status.hidden = false;
    status.textContent = 'Création du PDF…';
    try {
      await post(base + '/pdf', { pdf: await toBase64(await makePdf(base)) });
      await ready();
    } catch (e) {
      console.error(e);
      status.textContent = `Le PDF n’a pas pu être créé. ${root.dataset.what ?? 'Le devis, lui, est bien enregistré.'} `;
      const again = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn--small', textContent: 'Créer le PDF' });
      again.addEventListener('click', make);
      status.append(again);
    }
  };

  /** Notes the sending, then shows it once the person is back on the page. */
  const sent = (kind: string) => {
    const done = post(base + '/envoi', { kind }, true).then(() => true, () => false);
    const refresh = async () => { if (!document.hidden && (await done)) location.reload(); };
    document.addEventListener('visibilitychange', refresh);
    return refresh;
  };
  for (const el of $$('[data-sent]', root)) el.addEventListener('click', () => { sent(el.dataset.sent!); });
  share?.addEventListener('click', async () => {
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: file.name });
        await sent('partage')();
      } catch (e) {
        // Closed without choosing anyone: nothing was sent.
        if ((e as Error).name !== 'AbortError') status.textContent = 'Le partage a échoué. Ouvrez le PDF, puis partagez-le.', status.hidden = false;
      }
      return;
    }
    // A download is not a sending: the devis keeps its status.
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });

  if ('hasPdf' in root.dataset) await ready();
  else await make();
}

// --- Logo and cachet --------------------------------------------------------------------------------------------------

const MAX_BYTES = 190 * 1024;

/** Any picture as a small JPEG on white: 600 px wide at most is sharp at the size it is printed. */
async function shrink(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file);
  for (const [side, quality] of [[600, 0.9], [600, 0.8], [600, 0.65], [400, 0.65]]) {
    const k = Math.min(1, side / Math.max(picture.width, picture.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(picture.width * k)), height: Math.max(1, Math.round(picture.height * k)) });
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('too big');
}

function images(section: HTMLElement) {
  for (const box of $$('[data-image]', section)) {
    const input = $<HTMLInputElement>('input[type="file"]', box)!, error = $('[data-image-error]', box)!;
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      error.hidden = true;
      input.disabled = true;
      let step = 'Cette image n’a pas pu être lue. Choisissez un fichier PNG ou JPG.';
      try {
        const data = await toBase64(await shrink(file));
        step = 'L’image n’a pas pu être enregistrée. Rechargez la page, puis réessayez.';
        await post(`/admin/reglages/societes/${section.dataset.company}/image`, { kind: box.dataset.image!, data });
        location.reload();
      } catch (e) {
        console.error(e);
        error.textContent = step;
        error.hidden = false;
        input.disabled = false;
        input.value = '';
      }
    });
  }
}

const form = $<HTMLFormElement>('form[data-draft]'), root = $('[data-devis]'), company = $('[data-company]'), packs = $('#packs');
if (form) draft(form);
if (root) void ('draftPdf' in root.dataset ? draftPdf(root) : devis(root));
if (company) images(company);
if (packs) packRows(packs);
