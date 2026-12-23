// Served as /admin/notes.js, the script of a request's page. It keeps notes being typed as a draft on the device until the
// saved notes match them, so an expired sign-in or a lost connection never erases them. A draft started from older
// notes is offered, never applied by itself.
export const NOTES_JS = String.raw`(() => {
  // A page brought back by the Back button holds a form number already used: load it again.
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

  const form = document.querySelector('form[data-notes]');
  if (!form) return;
  const box = form.elements.notes;
  const base = form.elements.base.value;
  const key = 'draft:lead:' + form.dataset.notes;
  const clean = (s) => s.replace(/\r\n?/g, '\n').trim();
  const original = box.defaultValue;
  const rejected = 'rejected' in form.dataset;

  const read = () => {
    try {
      const d = JSON.parse(localStorage.getItem(key));
      return d && typeof d.text === 'string' ? d : null;
    } catch { return null; }
  };
  // The draft of an older version, while it waits for "Reprendre" or "Ignorer". Kept next to what is typed meanwhile.
  let older = '';
  // Keeps what is in the box, or nothing when it is what was saved. Rejected notes match no version: if the page is left
  // without saving them, they are offered next to the newer notes.
  const keep = () => {
    const text = rejected || clean(box.value) !== clean(original) ? box.value : '';
    try {
      if (text || older) localStorage.setItem(key, JSON.stringify({ base: rejected ? 'rejected' : base, text, older }));
      else localStorage.removeItem(key);
    } catch { /* storage is off: no draft */ }
  };

  const notice = (text, buttons, draft) => {
    const el = document.createElement('div');
    el.className = 'notice';
    el.setAttribute('role', 'status');
    const p = document.createElement('p');
    p.textContent = text;
    el.append(p);
    if (draft) {
      const pre = document.createElement('pre');
      pre.textContent = draft;
      el.append(pre);
    }
    const row = document.createElement('div');
    row.className = 'row';
    for (const [label, run] of buttons) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn--small';
      b.textContent = label;
      b.addEventListener('click', () => { run(); el.remove(); box.focus(); });
      row.append(b);
    }
    el.append(row);
    form.before(el);
  };

  box.addEventListener('input', keep);
  if (rejected) { older = read()?.older || ''; keep(); return; }

  const draft = read();
  if (!draft) return;
  const current = draft.base === base;
  older = [draft.older, current ? '' : draft.text].filter((t) => t && clean(t) !== clean(original)).join('\n\n');
  if (current && draft.text && clean(draft.text) !== clean(original)) {
    box.value = draft.text;
    notice('Ces notes ne sont pas encore enregistrées : elles ont été gardées sur cet appareil.', [['Revenir aux notes enregistrées', () => { box.value = original; keep(); }]]);
  }
  if (older) {
    notice('Un brouillon plus ancien, jamais enregistré, est resté sur cet appareil :', [
      ['Reprendre', () => { box.value = box.value.trimEnd() + '\n\n' + older; older = ''; keep(); }],
      ['Ignorer', () => { older = ''; keep(); }],
    ], older);
  }
  keep();
})();
`;
