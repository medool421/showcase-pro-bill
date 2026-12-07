# PhotoFrame

The frame for every photograph on the site, with a fixed ratio so nothing shifts while it loads, and an honest empty slot until a real photo exists.

## Use

- Products at `ratio="4/3"`, installed venues at `3/2`, heroes at `16/9`.
- With no `src`, it shows an empty viewfinder: four corner marks, a line drawing of a 9-foot table seen from above (its diamond sights at the real spacing, in `brass-text`), “Photo réelle à fournir”, the hint, and the format to deliver in the lower corner (“Format 4:3”). That is the correct state for a missing photo: never fill it with stock.
- Write `alt` in French and say what and where: “Table Club 9 pieds, finition noyer, dans l'atelier de Casablanca”.
- Set `priority` on the hero image only; everything else lazy-loads.

## Props

- `src`, `srcSet`, `sizes`, `width`, `height`, `alt`: the image, ideally AVIF or WebP at 1× and 2×.
- `ratio`: `4/3` (default), `3/2`, `16/9`, `1/1`.
- `caption`: optional line under the frame, in `ink-muted`.
- `hint`: replaces the line under “Photo réelle à fournir” in the empty slot (for example “Vue d'ensemble de la salle, prise depuis l'entrée”). Slots under 360px wide drop the hint and keep the drawing, the note and the format.
- `priority`: eager loading with high fetch priority.

## Don't

- Don't crop a table so its pockets or legs are cut on a product photo.
- Don't put text, logos or filters on a photo.
