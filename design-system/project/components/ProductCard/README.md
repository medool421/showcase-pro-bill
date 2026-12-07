# ProductCard

A catalogue card for one table or piece of equipment: a large photo, then the range in italic serif, the name, up to three key specs and “Sur devis”. No box around it; the whole card links to the product page.

## Use

- In range grids: three per row on laptops, two at 720px, one on phones, `space-8` apart (`space-12` on wide screens).
- Billiard ranges get the brass label automatically (Club & Pool, Compétition & Snooker, Sur-mesure professionnel). Equipment categories (Baby-foot, Air hockey…) get the muted label and sit in their own section below the billiards.
- Specs are the three facts a buyer compares: playing area, slate, cushions for tables; playing field, rods and intended use for equipment. Values in French format: “2,54 × 1,27 m”. They sit under a single hairline, rows set apart by space, not ruled one by one.
- On hover the photo scales slightly, the name turns brass and the arrow slides. The card never shows a price and never carries the brass button.

## Props

- `name` (required), `href`, `range`, `tone` (overrides the tone worked out from `range`).
- `image`: `{src, srcSet, sizes, alt, width, height}`. Without `src` the frame shows the empty slot.
- `summary`: optional one line under the name.
- `specs`: `{label, value}[]`, the first three are shown.
- `priceNote` (default “Sur devis”), `moreLabel` (default “Voir la fiche”).

## Don't

- Don't add a border, a background or a shadow to the card.
- Don't add a fourth spec, a rating or a “best seller” label.
- Don't put a second link or button inside the card; the whole card is the link.
