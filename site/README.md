# L’Univers du Billard: website

Astro (static pages) with a single React island, the quote form. The styles come from the design system in `../design-system/project`; this folder holds only page layout.

## Run it

```powershell
npm install
npm run dev
```

The site opens at http://localhost:4321. `npm run build` writes the static site to `dist/`.

## Settings (`.env`)

Copy `.env.example` to `.env`. Every setting is optional during development.

| Variable | Effect |
| --- | --- |
| `PUBLIC_DEMO_MODE` | `true` by default: shows the "version de travail" notice, includes entries marked `"sample": true`, and simulates the quote form when no endpoint is set. Set to `false` for launch: sample entries and the notice disappear. |
| `PUBLIC_QUOTE_ENDPOINT` | The URL the quote form posts its JSON to (the function that emails and stores the lead). Without it, and outside demo mode, the form shows its failure message. |
| `PUBLIC_PHONE` | The company's phone number, shown in the mobile menu, the footer and beside the form. Leave it empty until it is confirmed. |

## Where things are

| Path | What |
| --- | --- |
| `src/styles/tokens.css`, `src/styles/ub.css` | Generated from the design system. Do not edit: change the design system, then run `npm run sync:ds`. |
| `src/styles/site.css` | Page layout: containers, sections, grids, hero, footer. |
| `src/components/` | The design-system components as Astro components (same markup and classes), and `QuoteForm.tsx`. |
| `src/content/` | Ranges, products and references as JSON. The shapes in `src/content.config.ts` match the Sanity schema planned next, so the pages will not change when the content moves to the CMS. |
| `src/pages/[page].astro` | Pages still to build (Solutions, Sur-mesure, Services, Réalisations, À propos, Marques, FAQ, Contact): each says what it will hold. |

## Content rules

- Every model, measurement and reference in `src/content/` is an example (`"sample": true`). Replace them with the real catalogue and with references the clients have agreed to.
- Real photographs only. Until a photo exists, the frame shows an empty slot that says what to shoot.
- No prices: every model is "sur devis".
- French numbers with a no-break space before the unit: `2,54 × 1,27 m`.

## Product URLs

Billiard tables live at `/tables/<model>`, equipment at `/equipements/<model>`. The file name in `src/content/products/` is the `<model>` part.
