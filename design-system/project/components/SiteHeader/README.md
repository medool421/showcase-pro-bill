# SiteHeader

The sticky site header: the logo, the six main sections and the brass Demander un devis button, which stays visible at every width.

## Use

- One per page, at the top, outside the main content. It sits on `surface` with a hairline underneath, no shadow.
- Pass `current` with the href or label of the section the page belongs to; it is marked with `aria-current`, set in `brass-text` and carries a diamond sight: under the label in the bar, at the end of its row in the menu.
- The header responds to its own width, not the window's: under 1040px the sections move into a full-screen menu set in large serif, opened by the Menu button; under 380px the button reads “Devis” (its accessible name stays “Demander un devis”).
- The menu ends with the supporting pages (Marques, FAQ, Contact) and, when you pass `phone`, a tap-to-call number. Opening it moves focus to the first section; Escape closes it and returns focus to the Menu button; tabbing past its last link closes it.
- The logo links home. It is 48px high, 40px once the header is under 1040px. Both versions are in the markup and the theme picks one (white lettering in Salle, black in Jour), so switching theme swaps it with no reload. Pass `logoDarkSrc` and `logoLightSrc` with the site's own copies.

## Props

- `current`: href or label of the active section.
- `items`: `{label, href}[]`, defaulting to Tables, Solutions, Sur-mesure, Services, Réalisations, À propos. Change the order only with the site structure.
- `secondaryItems`: `{label, href}[]` for the foot of the menu, defaulting to Marques, FAQ, Contact.
- `phone`: the number shown at the foot of the menu as a `tel:` link. Leave it out until the real number is confirmed.
- `quoteHref` (default `/devis`), `homeHref` (default `/`).
- `logoDarkSrc`, `logoLightSrc`: the two logo image URLs, defaulting to the 160px PNGs in Logos.
- `defaultOpen`: start with the menu open (documentation only).

## Don't

- Don't add a seventh section, a search field or language switch to the bar without checking it still fits at 1040px. Marques, FAQ and Contact belong in the site footer and the foot of the mobile menu, not in the bar.
- Don't hide the quote button on phones.
