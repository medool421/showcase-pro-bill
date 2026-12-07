# ReferenceCard

One installed venue on the Réalisations page: a large 3:2 photo, the client type, the city and year, the venue's name and what was installed.

## Use

- On Réalisations and on each Solutions page (filtered to that client type), two per row on laptops, one on phones.
- Keep them on the default Salle ground, so the photos sit in the dark the way a lit table sits in a dim room. No box around the card.
- Only real venues the owner has confirmed. `installed` lists what was delivered, in one line: “8 tables Club 9 pieds, 4 bornes d'arcade, 2 air hockey”.
- With `href`, the whole card links to the reference's own page.

## Props

- `venue` (required), `href`, `clientType` (Hôtel, Salle de jeux, Café, Club), `city`, `year`, `installed`.
- `image`: `{src, srcSet, sizes, alt, width, height}`.

## Don't

- Don't publish a card without a real photo of the venue; keep it unpublished in the CMS until one exists.
- Don't add quotes, ratings or client logos the venue hasn't agreed to.
