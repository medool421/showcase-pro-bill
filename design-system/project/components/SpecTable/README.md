# SpecTable

The fiche technique of a product: a serif title over a single brass rule, groups titled in italic serif, rows of label and value on hairlines, and the PDF download underneath.

## Use

- On every product page, in a Jour section (`data-theme="light"`) so the figures read like a printed sheet, and in the Espace professionnels for architects and interior designers.
- Group rows the same way on every product: Dimensions, Plateau, Finitions (tables); Dimensions, Mécanique, Finitions (equipment).
- Values in French format with units: “2,54 × 1,27 m”, “3 pièces, 25 mm”, “environ 450 kg”. Write “environ” for any figure that varies by finish.
- Give the file's type and size in `download.meta`: “PDF, 240 Ko”.

## Props

- `title` (default “Fiche technique”), `model` (the product name, shown at the right of the title).
- `sections`: `{title, rows: {label, value}[]}[]`, or `rows` alone for one untitled group.
- `download`: `{href, label, meta, filename}`. `label` defaults to “Télécharger la fiche technique”.

## Don't

- Don't list marketing claims as specs (“qualité supérieure”); a row is a measurable fact or a material.
- Don't split the table into cards on phones; two columns fit at 360px.
