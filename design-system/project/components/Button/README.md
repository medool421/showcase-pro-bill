# Button

The action control, in three variants: brass `primary` for Demander un devis, a thin ink outline `secondary` for the main step of a section, and underlined-text `ghost` for everything else.

## Use

- `primary` (brass fill) means Demander un devis and nothing else. Use it once per view, besides the one in the header. Its label may be longer (“Envoyer la demande de devis”) but the action is always the quote.
- `secondary` (1px `ink` outline, fills with ink on hover) for the main step of a section: “Découvrir la gamme Club & Pool”, “Voir la fiche”.
- `ghost` (text underlined in brass, with an arrow) for quieter actions: “Voir les réalisations”, downloads, “Nous contacter”.
- Labels start with a verb, in sentence case, in French. An icon always sits beside a label, never alone.
- While a request runs, set `busy` and change the label to say what is happening (“Envoi en cours”). The button keeps its full colour, shows three diamond sights lighting in turn and ignores clicks. Keep `disabled` (50% opacity) for an action that cannot be taken at all.

## Props

- `variant`: `primary` · `secondary` (default) · `ghost`.
- `size`: `md` (48px, default) or `lg` (56px, for heroes and the form submit).
- `href`: renders a link instead of a button. Pass `download` with it for files.
- `icon`: `arrow`, `download`, `check` or `chevron`, placed after the label, or before it with `iconPosition="start"` (downloads).
- `busy`: the in-progress state; sets `aria-busy` and `aria-disabled` and replaces the icon with the sights.
- Any native button or link attribute (`type="submit"`, `disabled`, `aria-*`).

## Don't

- Don't make a second brass button for another action, or an ivory label on brass.
- Don't round the corners beyond `radius-sm`, or add a shadow.
- Don't stretch a button to fill its column on laptops; full width is fine under 600px.
