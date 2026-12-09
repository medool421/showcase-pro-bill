# Pro Billard: website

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
| `PUBLIC_DEMO_MODE` | `true` by default: shows the "version de travail" notice, the "À fournir" markers and unanswered FAQ entries, includes entries marked `"sample": true`, and simulates the quote form when no endpoint is set. Set to `false` for launch: all of these disappear. |
| `PUBLIC_QUOTE_ENDPOINT` | The URL the quote form posts its JSON to (the function that emails and stores the lead). Without it, and outside demo mode, the form shows its failure message. |

## Where things are

| Path | What |
| --- | --- |
| `src/styles/tokens.css`, `src/styles/ub.css` | Generated from the design system. Do not edit: change the design system, then run `npm run sync:ds`. |
| `src/styles/site.css` | Page layout: containers, sections, grids, hero, footer. |
| `src/components/` | The design-system components as Astro components (same markup and classes), and `QuoteForm.tsx`. |
| `brand/` | The company's logo and favicon as supplied: `logo-dark.svg` (white lettering, dark theme), `logo-light.svg` (black lettering, light theme), `favicon.svg`. They are several MB each, so the site serves small PNGs made from them (`public/logo-dark.png`, `logo-light.png`, `favicon-64.png`, `apple-touch-icon.png`): after replacing one, run `npm run build:logo`. |
| `src/data/company.json` | Phone, WhatsApp, e-mail, address, hours. Empty fields are not shown anywhere: fill them once the company confirms them. |
| `src/content/` | Ranges, products, references, client types (Solutions), brands and FAQ as JSON. The shapes in `src/content.config.ts` match the Sanity schema planned next, so the pages will not change when the content moves to the CMS. |
| `src/lib/room.ts` | The room planner on Solutions: playing surface plus one cue length on every side, shared between neighbouring tables. |
| `src/components/ToProvide.astro` | The "À fournir" marker: lists facts the company still has to supply on a page. Demo mode only. |

## Pages

Home, Tables, product pages (`/tables/<model>`, `/equipements/<model>`), Solutions and one page per client type (`/solutions/hotels`…), Sur-mesure, Services, Réalisations (with a filter by client type), À propos, Marques, FAQ, Contact, Demander un devis, and the 404.

## Content rules

- Every model, measurement and reference in `src/content/` is an example (`"sample": true`). Replace them with the real catalogue and with references the clients have agreed to.
- Real photographs only. Until a photo exists, the frame shows an empty slot that says what to shoot.
- No prices: every model is "sur devis".
- Never invent a fact (history, address, delivery area, warranty, brand). Leave it out and list it in a `ToProvide` marker; FAQ questions without a confirmed answer are `"pending": true`.
- Client types are Hôtel, Salle de jeux, Café, Club. Add one only once a real client of that type exists.
- French numbers with a no-break space before the unit: `2,54 × 1,27 m`.

## Product URLs

Billiard tables live at `/tables/<model>`, equipment at `/equipements/<model>`. The file name in `src/content/products/` is the `<model>` part.
