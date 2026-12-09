/* @ds-bundle: {"format":4,"namespace":"UB","components":[{"name":"Button"},{"name":"Tag"},{"name":"PhotoFrame"},{"name":"SiteHeader"},{"name":"ProductCard"},{"name":"SpecTable"},{"name":"ReferenceCard"},{"name":"QuoteForm"}]} */
(function () {
  'use strict';

  function React() { return window.React; }
  function h() { var R = window.React; return R.createElement.apply(R, arguments); }
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(' '); }
  function omit(o, keys) { var r = {}; for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k) && keys.indexOf(k) < 0) r[k] = o[k]; } return r; }
  var idCount = 0;
  function useUid(prefix) {
    var R = React();
    if (R.useId) return prefix + R.useId().replace(/[^A-Za-z0-9_-]/g, '');
    var ref = R.useRef(null);
    if (ref.current === null) { idCount += 1; ref.current = prefix + idCount; }
    return ref.current;
  }

  /* Glyphs: 24px grid, 1.5 stroke, currentColor. A stand-in until the brand has its own set. */
  var ICONS = {
    menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
    close: ['M6 6l12 12', 'M18 6L6 18'],
    arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
    chevron: ['M6 9l6 6 6-6'],
    download: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
    check: ['M5 12.5l4.5 4.5L19 7'],
    alert: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', 'M12 7.5v5', 'M12 16.5h.01']
  };
  function Icon(p) {
    var size = p.size || 20;
    return h('svg', { className: 'ub-icon ub-icon--' + p.name, width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
      (ICONS[p.name] || []).map(function (d, i) { return h('path', { key: i, d: d }); }));
  }

  /* Button */
  function Button(p) {
    var variant = p.variant || 'secondary';
    var size = p.size || 'md';
    var busy = !!p.busy;
    var rest = omit(p, ['variant', 'size', 'icon', 'iconPosition', 'href', 'className', 'children', 'busy']);
    var cls = cx('ub-btn', 'ub-btn--' + variant, 'ub-btn--' + size, busy && 'is-busy', p.className);
    /* Busy keeps full colour and shows three diamond sights lighting in turn; clicks are ignored until it ends. */
    var icon = busy
      ? h('span', { key: 'b', className: 'ub-btn__busy', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))
      : p.icon ? h(Icon, { key: 'i', name: p.icon, size: size === 'lg' ? 22 : 20 }) : null;
    if (busy) {
      rest['aria-busy'] = 'true';
      rest['aria-disabled'] = 'true';
      rest.onClick = function (e) { e.preventDefault(); };
    }
    var label = h('span', { key: 'l', className: 'ub-btn__label' }, p.children);
    var inner = !busy && p.iconPosition === 'start' ? [icon, label] : [label, icon];
    if (p.href) return h('a', Object.assign({ href: p.href, className: cls }, rest), inner);
    return h('button', Object.assign({ type: 'button', className: cls }, rest), inner);
  }

  /* Tag */
  var BILLIARD_RANGES = ['Club & Pool', 'Compétition & Snooker', 'Sur-mesure professionnel', 'Sur-mesure'];
  function Tag(p) {
    return h('span', { className: cx('ub-tag', 'ub-tag--' + (p.tone || 'baize'), p.className) }, p.children);
  }

  /* PhotoFrame */
  /* A 9-foot table seen from above. The bed is 214 × 106 (2:1). Diamond sights sit on the rails at the real pitch,
     an eighth of the bed's length, which on a 2:1 table is also a quarter of its width; the head string and the
     foot spot fall on the second and sixth sights. */
  function TableDrawing() {
    var pockets = [[13, 13], [120, 11], [227, 13], [13, 119], [120, 121], [227, 119]];
    var sights = [];
    [39.75, 66.5, 93.25, 146.75, 173.5, 200.25].forEach(function (x) { sights.push([x, 7], [x, 125]); });
    [39.5, 66, 92.5].forEach(function (y) { sights.push([7, y], [233, y]); });
    return h('svg', { className: 'ub-photo__drawing', viewBox: '0 0 240 132', fill: 'none', stroke: 'currentColor', strokeWidth: 1.25, 'aria-hidden': 'true', focusable: 'false' },
      h('rect', { x: 1, y: 1, width: 238, height: 130, rx: 8 }),
      h('rect', { x: 13, y: 13, width: 214, height: 106, rx: 1 }),
      h('path', { d: 'M66.5 13v106', strokeDasharray: '3 4' }),
      pockets.map(function (c, i) { return h('circle', { key: 'p' + i, cx: c[0], cy: c[1], r: 6 }); }),
      h('circle', { cx: 173.5, cy: 66, r: 2.5, fill: 'currentColor', stroke: 'none' }),
      sights.map(function (s, i) { return h('path', { key: 's' + i, className: 'ub-photo__sight', stroke: 'none', d: 'M' + s[0] + ' ' + (s[1] - 3) + 'l3 3-3 3-3-3z' }); })
    );
  }
  var MARKS = ['ss', 'se', 'es', 'ee'];
  function PhotoFrame(p) {
    var ratio = String(p.ratio || '4/3').replace('/', ' / ');
    var media = p.src
      ? h('img', { src: p.src, srcSet: p.srcSet, sizes: p.sizes, alt: p.alt || '', width: p.width, height: p.height, loading: p.priority ? 'eager' : 'lazy', decoding: 'async', fetchpriority: p.priority ? 'high' : undefined })
      : h('div', { className: 'ub-photo__empty', role: 'img', 'aria-label': 'Emplacement photo' + (p.alt ? ' : ' + p.alt : '') },
          MARKS.map(function (m) { return h('i', { key: m, className: 'ub-photo__mark ub-photo__mark--' + m }); }),
          h(TableDrawing),
          h('span', { className: 'ub-photo__note' }, 'Photo réelle à fournir'),
          h('span', { className: 'ub-photo__hint' }, p.hint || 'Atelier, table ou salle installée. Pas d’image de stock.'),
          h('span', { className: 'ub-photo__format' }, 'Format ' + String(p.ratio || '4/3').replace('/', ':')));
    return h('figure', { className: cx('ub-photo', p.className) },
      h('div', { className: 'ub-photo__frame', style: { aspectRatio: ratio } }, media),
      p.caption ? h('figcaption', null, p.caption) : null);
  }

  /* SiteHeader */
  var NAV = [
    { label: 'Tables', href: '/tables' },
    { label: 'Solutions', href: '/solutions' },
    { label: 'Sur-mesure', href: '/sur-mesure' },
    { label: 'Services', href: '/services' },
    { label: 'Réalisations', href: '/realisations' },
    { label: 'À propos', href: '/a-propos' }
  ];
  var MORE = [
    { label: 'Marques', href: '/marques' },
    { label: 'FAQ', href: '/faq' },
    { label: 'Contact', href: '/contact' }
  ];
  function SiteHeader(p) {
    var R = React();
    var st = R.useState(!!p.defaultOpen), open = st[0], setOpen = st[1];
    var menuId = useUid('ub-menu-');
    var headerRef = R.useRef(null), toggleRef = R.useRef(null), menuRef = R.useRef(null), userOpened = R.useRef(false);
    var items = p.items || NAV;
    var more = p.secondaryItems || MORE;
    R.useEffect(function () {
      if (!open) return undefined;
      /* Opened from the toggle: focus moves to the first section. */
      if (userOpened.current && menuRef.current) { var first = menuRef.current.querySelector('a'); if (first) first.focus(); }
      userOpened.current = false;
      function onKey(e) {
        if (e.key !== 'Escape') return;
        var inside = headerRef.current && headerRef.current.contains(document.activeElement);
        setOpen(false);
        if (inside && toggleRef.current) toggleRef.current.focus();
      }
      document.addEventListener('keydown', onKey);
      return function () { document.removeEventListener('keydown', onKey); };
    }, [open]);
    /* Focus leaving the header (Tab past the last link) closes the menu, so nothing is focused under it. */
    function onBlur(e) { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }
    function close() { setOpen(false); }
    function links(cls) {
      return items.map(function (it) {
        var here = it.href === p.current || it.label === p.current;
        return h('a', { key: it.href, href: it.href, className: cls, 'aria-current': here ? 'page' : undefined, onClick: close }, it.label);
      });
    }
    return h('header', { className: cx('ub-header', p.className), ref: headerRef, onBlur: onBlur },
      h('div', { className: 'ub-header__inner' },
        h('a', { className: 'ub-logo', href: p.homeHref || '/', 'aria-label': 'Pro Billard, accueil' },
          h('img', { className: 'ub-logo__dark', src: p.logoDarkSrc || '/_blob/e983e2144c56d2c80fcb6ab9773c5f17', alt: '', width: 244, height: 160 }),
          h('img', { className: 'ub-logo__light', src: p.logoLightSrc || '/_blob/55b57ed951a8c8e147384d4e9d7532ac', alt: '', width: 244, height: 160 })),
        h('nav', { className: 'ub-nav', 'aria-label': 'Navigation principale' }, links('ub-nav__link')),
        h('div', { className: 'ub-header__actions' },
          h(Button, { variant: 'primary', href: p.quoteHref || '/devis', 'aria-label': 'Demander un devis' },
            h('span', { className: 'ub-long' }, 'Demander un devis'), h('span', { className: 'ub-short' }, 'Devis')),
          h('button', { type: 'button', ref: toggleRef, className: 'ub-header__toggle', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': menuId, onClick: function () { userOpened.current = !open; setOpen(!open); } },
            h(Icon, { name: open ? 'close' : 'menu', size: 24 }),
            h('span', { className: 'ub-sr' }, open ? 'Fermer le menu' : 'Ouvrir le menu')))),
      h('nav', { id: menuId, ref: menuRef, className: 'ub-menu', 'aria-label': 'Menu', hidden: !open },
        h('div', { className: 'ub-menu__list' }, links('ub-menu__link')),
        h('div', { className: 'ub-menu__foot' },
          h('div', { className: 'ub-menu__more' }, more.map(function (it) { return h('a', { key: it.href, href: it.href, onClick: close }, it.label); })),
          p.phone ? h('p', { className: 'ub-menu__phone' }, 'Par téléphone : ', h('a', { className: 'ub-link', href: 'tel:' + String(p.phone).replace(/[^+\d]/g, '') }, p.phone)) : null)));
  }

  /* ProductCard */
  function ProductCard(p) {
    var img = p.image || {};
    var tone = p.tone || (BILLIARD_RANGES.indexOf(p.range) > -1 ? 'baize' : 'neutral');
    return h('article', { className: cx('ub-card', 'ub-product', p.className) },
      h(PhotoFrame, { src: img.src, srcSet: img.srcSet, sizes: img.sizes, alt: img.alt || p.name, width: img.width, height: img.height, ratio: '4/3' }),
      h('div', { className: 'ub-card__body' },
        p.range ? h(Tag, { tone: tone }, p.range) : null,
        h('h3', { className: 'ub-card__title' }, h('a', { href: p.href || '#', className: 'ub-card__link' }, p.name)),
        p.summary ? h('p', { className: 'ub-card__text' }, p.summary) : null,
        p.specs && p.specs.length ? h('dl', { className: 'ub-specs' }, p.specs.slice(0, 3).map(function (s, i) {
          return h('div', { key: i, className: 'ub-specs__row' }, h('dt', null, s.label), h('dd', null, s.value));
        })) : null,
        h('div', { className: 'ub-card__foot' },
          h('span', { className: 'ub-card__price' }, p.priceNote || 'Sur devis'),
          h('span', { className: 'ub-card__more', 'aria-hidden': 'true' }, p.moreLabel || 'Voir la fiche', h(Icon, { name: 'arrow', size: 18 })))));
  }

  /* SpecTable */
  function SpecTable(p) {
    var sections = p.sections || [{ rows: p.rows || [] }];
    var dl = p.download;
    return h('section', { className: cx('ub-spec', p.className), 'aria-label': p.title || 'Fiche technique' },
      h('div', { className: 'ub-spec__head' },
        h('h3', { className: 'ub-spec__title' }, p.title || 'Fiche technique'),
        p.model ? h('span', { className: 'ub-spec__model' }, p.model) : null),
      h('table', { className: 'ub-spec__table' }, sections.map(function (s, si) {
        return h('tbody', { key: si },
          s.title ? h('tr', { className: 'ub-spec__group' }, h('th', { colSpan: 2, scope: 'rowgroup' }, s.title)) : null,
          (s.rows || []).map(function (r, ri) { return h('tr', { key: ri }, h('th', { scope: 'row' }, r.label), h('td', null, r.value)); }));
      })),
      dl ? h(Button, { variant: 'ghost', href: dl.href, download: dl.filename || '', icon: 'download', iconPosition: 'start' },
        dl.label || 'Télécharger la fiche technique',
        dl.meta ? h('span', { className: 'ub-btn__meta' }, ' (' + dl.meta + ')') : null) : null);
  }

  /* ReferenceCard */
  function ReferenceCard(p) {
    var img = p.image || {};
    var where = [p.city, p.year ? 'installé en ' + p.year : null].filter(Boolean).join(', ');
    return h('article', { className: cx('ub-ref', p.className) },
      h(PhotoFrame, { src: img.src, srcSet: img.srcSet, sizes: img.sizes, alt: img.alt || p.venue, width: img.width, height: img.height, ratio: '3/2' }),
      h('div', { className: 'ub-ref__body' },
        h('p', { className: 'ub-ref__meta' }, p.clientType ? h(Tag, { tone: 'baize' }, p.clientType) : null, where ? h('span', null, where) : null),
        h('h3', { className: 'ub-ref__venue' }, p.href ? h('a', { href: p.href, className: 'ub-card__link' }, p.venue) : p.venue),
        p.installed ? h('p', { className: 'ub-ref__installed' }, p.installed) : null));
  }

  /* QuoteForm */
  var CLIENT_TYPES = [['hotel', 'Hôtel'], ['salle', 'Salle de jeux'], ['cafe', 'Café'], ['club', 'Club'], ['autre', 'Autre']];
  var PROJECTS = [['tables', 'Tables de billard'], ['equipements', 'Équipements de salle de jeux'], ['amenagement', 'Aménagement complet']];
  var LABELS = { societe: 'Société ou établissement', type: 'Type d’établissement', nom: 'Nom et prénom', telephone: 'Téléphone', email: 'E-mail', ville: 'Ville', message: 'Votre message' };
  var EMPTY = { societe: '', type: '', nom: '', telephone: '', email: '', ville: '', projets: [], message: '' };

  function validateQuote(x) {
    var er = {};
    if (!String(x.societe).trim()) er.societe = 'Indiquez le nom de votre société ou établissement.';
    if (!x.type) er.type = 'Choisissez le type d’établissement.';
    if (!String(x.nom).trim()) er.nom = 'Indiquez votre nom.';
    var digits = String(x.telephone).replace(/\D/g, '');
    if (!digits) er.telephone = 'Indiquez un numéro pour vous rappeler.';
    else if (digits.length < 9) er.telephone = 'Ce numéro semble incomplet. Exemple : 06 12 34 56 78.';
    if (String(x.email).trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x.email).trim())) er.email = 'Cette adresse e-mail n’est pas valide.';
    return er;
  }

  function QuoteForm(p) {
    var R = React();
    var init = Object.assign({}, EMPTY, p.initialValues || {});
    var sv = R.useState(init), v = sv[0], setV = sv[1];
    var se = R.useState({}), errors = se[0], setErrors = se[1];
    var ss = R.useState('idle'), status = ss[0], setStatus = ss[1];
    var st = R.useState(false), tried = st[0], setTried = st[1];
    var uid = useUid('ubq-');
    var summaryRef = R.useRef(null);

    function set(k, val) {
      var n = Object.assign({}, v); n[k] = val; setV(n);
      if (tried) setErrors(validateQuote(n));
    }
    function toggle(k) {
      var list = v.projets.slice(), i = list.indexOf(k);
      if (i > -1) list.splice(i, 1); else list.push(k);
      set('projets', list);
    }
    function focusSummary() { setTimeout(function () { if (summaryRef.current) summaryRef.current.focus(); }, 0); }
    function submit(ev) {
      ev.preventDefault();
      if (status === 'sending') return;
      setTried(true);
      var er = validateQuote(v); setErrors(er);
      if (Object.keys(er).length) { focusSummary(); return; }
      setStatus('sending');
      Promise.resolve(p.onSubmit ? p.onSubmit(v) : null).then(function () { setStatus('sent'); }, function () { setStatus('failed'); focusSummary(); });
    }
    function reset() { setV(Object.assign({}, EMPTY)); setErrors({}); setTried(false); setStatus('idle'); }

    if (status === 'sent') {
      return h('div', { className: cx('ub-form', 'ub-form--sent', p.className), role: 'status' },
        h('span', { className: 'ub-form__sent-icon' }, h(Icon, { name: 'check', size: 28 })),
        h('h2', { className: 'ub-form__title' }, 'Demande envoyée'),
        h('p', null, p.successMessage || 'Merci. Un conseiller vous rappelle pour préciser votre projet.'),
        h(Button, { variant: 'ghost', onClick: reset }, 'Envoyer une autre demande'));
    }

    function field(k, label, control, opts) {
      opts = opts || {};
      var id = uid + '-' + k, err = errors[k];
      var hintId = id + '-hint', errId = id + '-err';
      var describedBy = [opts.hint ? hintId : null, err ? errId : null].filter(Boolean).join(' ') || undefined;
      return h('div', { className: cx('ub-field', opts.wide && 'ub-field--wide', err && 'is-invalid') },
        h('label', { htmlFor: id, className: 'ub-field__label' }, label, opts.optional ? h('span', { className: 'ub-field__opt' }, ' (facultatif)') : null),
        control({ id: id, 'aria-invalid': err ? 'true' : undefined, 'aria-describedby': describedBy, 'aria-required': opts.optional ? undefined : 'true' }),
        opts.hint ? h('p', { id: hintId, className: 'ub-field__hint' }, opts.hint) : null,
        err ? h('p', { id: errId, className: 'ub-field__error' }, h(Icon, { name: 'alert', size: 18 }), err) : null);
    }
    function input(k, extra) {
      return function (a) {
        return h('input', Object.assign({ className: 'ub-input', name: k, value: v[k], onChange: function (e) { set(k, e.target.value); } }, extra || {}, a));
      };
    }
    var errKeys = Object.keys(errors);
    var summary = null;
    if (status === 'failed') {
      summary = h('div', { className: 'ub-form__summary', role: 'alert', tabIndex: -1, ref: summaryRef },
        h(Icon, { name: 'alert' }),
        h('div', null,
          h('p', { className: 'ub-form__summary-title' }, 'L’envoi n’a pas abouti.'),
          h('p', null, p.phone ? 'Réessayez dans un instant, ou appelez-nous au ' + p.phone + '.' : 'Réessayez dans un instant.')));
    } else if (tried && errKeys.length) {
      summary = h('div', { className: 'ub-form__summary', role: 'alert', tabIndex: -1, ref: summaryRef },
        h(Icon, { name: 'alert' }),
        h('div', null,
          h('p', { className: 'ub-form__summary-title' }, errKeys.length === 1 ? '1 champ à corriger' : errKeys.length + ' champs à corriger'),
          h('ul', null, errKeys.map(function (k) {
            return h('li', { key: k }, h('a', { href: '#' + uid + '-' + k, onClick: function (e) { e.preventDefault(); var el = document.getElementById(uid + '-' + k); if (el) el.focus(); } }, LABELS[k]));
          }))));
    }

    return h('form', { className: cx('ub-form', p.className), noValidate: true, onSubmit: submit, 'aria-labelledby': uid + '-title' },
      h('h2', { id: uid + '-title', className: 'ub-form__title' }, p.title || 'Demander un devis'),
      h('p', { className: 'ub-form__intro' }, p.intro || 'Quatre champs suffisent. Un conseiller vous rappelle pour préciser le reste.'),
      summary,
      h('div', { className: 'ub-form__grid' },
        field('societe', LABELS.societe, input('societe', { autoComplete: 'organization' })),
        field('type', LABELS.type, function (a) {
          return h('div', { className: 'ub-select' },
            h('select', Object.assign({ className: 'ub-input', name: 'type', value: v.type, onChange: function (e) { set('type', e.target.value); } }, a),
              h('option', { value: '' }, 'Choisir'),
              CLIENT_TYPES.map(function (o) { return h('option', { key: o[0], value: o[0] }, o[1]); })),
            h(Icon, { name: 'chevron', size: 20 }));
        }),
        field('nom', LABELS.nom, input('nom', { autoComplete: 'name' })),
        field('telephone', LABELS.telephone, input('telephone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel' }), { hint: 'Fixe ou mobile. C’est le numéro auquel nous vous rappelons.' }),
        field('email', LABELS.email, input('email', { type: 'email', autoComplete: 'email' }), { optional: true }),
        field('ville', LABELS.ville, input('ville', { autoComplete: 'address-level2' }), { optional: true }),
        h('fieldset', { className: 'ub-field ub-field--wide' },
          h('legend', { className: 'ub-field__label' }, 'Votre projet', h('span', { className: 'ub-field__opt' }, ' (facultatif)')),
          h('div', { className: 'ub-chips__list' }, PROJECTS.map(function (o) {
            var on = v.projets.indexOf(o[0]) > -1;
            return h('label', { key: o[0], className: 'ub-chip' },
              h('input', { type: 'checkbox', className: 'ub-sr', name: 'projets', value: o[0], checked: on, onChange: function () { toggle(o[0]); } }),
              h('span', { className: 'ub-chip__face' }, on ? h(Icon, { name: 'check', size: 18 }) : null, o[1]));
          }))),
        field('message', LABELS.message, function (a) {
          return h('textarea', Object.assign({ className: 'ub-input', name: 'message', rows: 4, value: v.message, placeholder: 'Nombre de tables, surface de la salle, délai souhaité', onChange: function (e) { set('message', e.target.value); } }, a));
        }, { optional: true, wide: true })),
      h('div', { className: 'ub-form__actions' },
        h(Button, { variant: 'primary', size: 'lg', type: 'submit', busy: status === 'sending' }, status === 'sending' ? 'Envoi en cours' : 'Envoyer la demande de devis'),
        p.phone ? h('p', { className: 'ub-form__aside' }, 'Ou par téléphone : ', h('a', { className: 'ub-link', href: 'tel:' + String(p.phone).replace(/[^+\d]/g, '') }, p.phone)) : null));
  }

  var api = { Button: Button, Tag: Tag, PhotoFrame: PhotoFrame, SiteHeader: SiteHeader, ProductCard: ProductCard, SpecTable: SpecTable, ReferenceCard: ReferenceCard, QuoteForm: QuoteForm, Icon: Icon, validateQuote: validateQuote };
  window.UB = Object.assign(window.UB || {}, api);
})();
