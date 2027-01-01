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
| `PUBLIC_DEMO_MODE` | Off unless set to `true`. On, it shows the "À fournir" and "À confirmer" markers and unanswered FAQ entries, includes entries marked `"sample": true`, and simulates the quote form when no endpoint is set. For work on this site only: never set it to `true` in Cloudflare's build variables, or visitors see all of these. |
| `PUBLIC_QUOTE_ENDPOINT` | The URL the quote form posts its JSON to: `/api/devis` on Cloudflare. Without it, and outside demo mode, the form shows its failure message. |

## Hosting (Cloudflare)

The site is a Cloudflare Worker named `showcase-pro-bill`, built from GitHub on every push to `main`: root directory `site`, build command `npm run build`, deploy command `npx wrangler deploy`. `wrangler.jsonc` tells Cloudflare to serve the static pages in `dist/` and to send `/api/*`, `/admin` and `/d/*` to `worker/index.ts`. Two limits to watch on the free plan: no single file over 25 MiB, and at most 20,000 files.

The Réalisations map comes from `map/maroc.pmtiles` (Morocco, from OpenStreetMap via Protomaps). Cloudflare's static files ignore HTTP Range requests, which the map library needs to read a .pmtiles archive, so `scripts/build-map-tiles.mjs` unpacks it into one file per tile in `public/maps/tiles/` (about 13,000 files, not committed). It runs by itself before `npm run dev` and `npm run build`, and only redoes the work when the archive changes. After replacing the archive, keep the zooms and bounds in `src/components/RealisationsMap.astro` in step with what the script prints.

## Compte à rebours avant l'ouverture

Until the date in `src/data/launch.json` (`at`, in UTC, which is also Morocco's time), `worker/launch.ts` closes the site: the home address shows the countdown (`src/pages/lancement.astro`) and every other page goes there with a temporary redirect. `/admin`, `/d/*`, `/api/*` and files stay open. The site opens by itself at that time, without a deploy.

- To change the date, edit `at`. `days` is the number of sights on the page's rail, one for each of the last days.
- To see the site before: `/?apercu=<word>` opens it in that browser for 30 days, `/?apercu=fin` closes it again. Only the word's SHA-256 is in `launch.json` (`previewHash`).
- To open earlier, set `at` to a past date. To test: `wrangler dev --var LAUNCH_AT:2020-01-01T00:00:00Z`.

## Demandes de devis

The quote form posts to `/api/devis`, handled by `worker/devis.ts`. It checks the request with the same rules as the form (`src/lib/quote.ts`), silently drops requests whose spam trap is filled, saves the request in the database, then emails it to the company through Brevo and, when the client gave an e-mail, sends them a confirmation (once a day per address at most). If the email fails, the request is still in the list, marked « e-mail non envoyé »; if the database fails, the email still goes out. The form fails only when both do. When the client gave an e-mail, "Répondre" in the mailbox answers the client directly.

Two kinds of settings, both in the Cloudflare dashboard, never in the repository:

- **Build variable** (Settings > Builds > Variables and secrets): `PUBLIC_QUOTE_ENDPOINT=/api/devis`. The form reads it when the site is built. Set it only once Brevo works: without it the form shows its failure message.
- **Runtime variables and secrets** (Settings > Variables and secrets). `keep_vars` in `wrangler.jsonc` stops a deploy from erasing them.

| Variable | Effect |
| --- | --- |
| `BREVO_API_KEY` | Secret. Brevo > SMTP & API > API keys. |
| `QUOTE_TO` | Who receives the leads, comma-separated. |
| `QUOTE_FROM` | The sender, verified in Brevo, on the company's own domain but not one of the receiving mailbox's addresses: `site@probillard.ma` (no mailbox behind it). Sent from `devis@`, Zoho lists every lead as "Me"; Gmail addresses sent through Brevo are often refused. |
| `QUOTE_FROM_NAME` | Optional sender name, `Site Pro Billard` by default. |
| `QUOTE_DRY_RUN` | `true` logs the email instead of sending it. Local testing only. |
| `ACCESS_TEAM_DOMAIN` | The Zero Trust team's address, `xxx.cloudflareaccess.com`. |
| `ACCESS_AUD` | The Access application's Audience (AUD) tag. Without both, `/admin` refuses everyone. |

### The private list (/admin)

`/admin` lists the requests by status, with call and WhatsApp buttons, call notes and a history. It is plain HTML made by `worker/admin/`; the data is in the D1 database `probillard-leads`, read and written only by `worker/leads.ts`. Every page shares one frame (`layout` in `views.ts`): the menu is on the left on computers and at the bottom of the screen on phones; the styles are in `admin.css`.

- **Sign-in**: Cloudflare Access protects `probillard.ma/admin`, and `worker/access.ts` checks its signed token again on every request, because the site also answers on addresses Access does not cover. Those addresses redirect to probillard.ma.
- **Database**: created by hand in the dashboard (Storage & databases > D1), by pasting the files in `migrations/` in its Console, in order; its ID is in `wrangler.jsonc`. Cloudflare's build token cannot change databases, so a later change is a new file in `migrations/`, pasted the same way **before** the push that needs it. Bindings come from `wrangler.jsonc`: one added only in the dashboard is removed by the next deploy.
- **Restoring**: D1 can go back to any minute of the last 7 days (Time Travel).
- **Too many requests**: `ratelimits` in `wrangler.jsonc` allows about 5 requests a minute per visitor. Cloudflare counts per location, so the limit is approximate.

### The devis (/admin/devis)

A devis starts from a request, is checked, then validated: validation gives it the next number and locks it. Changing it afterwards makes a new version (`12/26 v2`), and the client's link to the old one says so once the new one is validated.

- **Private details stay in the database.** This repository is public: company details, RIB, logo, cachet, prices and clients are typed in `/admin/reglages` and never committed.
- **Money** is in whole centimes, in `src/lib/money.ts`, used by both the Worker and the page. The Worker always recalculates the totals.
- **Livraison and Installation** have their own price fields on a draft (`SERVICES` in `src/lib/money.ts`), and the delivery its city (list in `worker/admin/cities.ts`, or written by hand; saved in the label: "Livraison à Agadir"). They are saved as plain lines with those labels, and the devis shows them on one line, with "-" as the quantity (`printedLines`), so renaming one leaves older drafts with an ordinary line.
- **What a table is sold with** (cloth, balls, other accessories) is chosen under its line, optional and without a price of its own: the lists are the site's, for the table's game and size (`/admin-assets/accessoires.json`), or written by hand. It is saved in the line's label ("…, 7FT, avec tapis CPBA Competition + billes…", see `src/lib/table-extras.ts`); the PDF lists it on a second page, "Accessoires".
- **The price list** is shown in categories read from the names (`src/lib/price-groups.ts`): tables by size or make, services, accessories. The first accessories are added to the database by themselves (`FIRST_ACCESSORIES` in `worker/devis-db.ts`). Accessories are offered under each table; one with a price can also be a line of its own. A **pack** is a row of the same table, named "Pack snooker essentiel : 2 × Canne de snooker + 1 × Triangle": chosen under a table, it fills its accessories.
- **Numbers** start again at 1 each year, one series per company. "Premier numéro" applies only to the year it was set in.
- **The PDF** is drawn by the owner's browser (`client/devis-pdf.ts`), because the free plan allows 10 ms of computing per request, then stored in the database and never redrawn. Its fonts have no Arabic letters, so the forms ask for Latin ones. `scripts/build-admin.mjs` bundles `client/` into `public/admin-assets/` (not committed) before `npm run dev` and `npm run build`; those files are public, so nothing private goes in them.
- **The look** is Pro Billard's (near-black, brass, `public/logo-devis.jpg`) until a company has a colour and a logo of its own in `/admin/reglages`. The defaults are in `src/lib/devis-doc.ts`.
- **The client's page** is `/d/<token>`, outside Access: whoever has the link can read that devis. Its preview shows only the company's name. "Vu" is recorded after two seconds on screen, unless the browser is signed in to `/admin`.
- **E-mails** go out through Brevo from `QUOTE_FROM`, with the issuing company's name and its address for replies.

### The factures (/admin/factures)

A facture starts from a validated devis (one per devis) or from nothing, and shares the devis's form, amounts, PDF, client's link (`/d/<token>`) and e-mail. The data is in `worker/factures-db.ts`; its tables are in `migrations/0003_factures.sql`. Until that file has been pasted in the D1 console, Factures says so and the rest of `/admin` works.

- **A validated facture never changes and is never deleted.** A mistake means cancelling it: it keeps its number, and a corrected draft can be made from it.
- **Numbers** are a series of their own, one per company, from 1 each year. The first of the year is typed at validation, for a company that already has some elsewhere; the others follow without a gap.
- **The client's bon de commande** is optional and printed under the date. It needs `migrations/0004_facture_bon_de_commande.sql`; the field is hidden until then.
- **Validation** needs the company's address, ICE and IF.
- **Payments** are recorded on the facture (several are possible, never more than its total). They give its status: à payer, payée en partie, payée, en retard. They are not on the PDF, which is stored at validation.

To try it locally: copy `.dev.vars.example` to `.dev.vars`, set `PUBLIC_QUOTE_ENDPOINT=/api/devis` in `.env`, then run `npm run dev:cloudflare` (the built site with its Worker and a local database, at http://localhost:8788; the list is at /admin). With `QUOTE_DRY_RUN=true` the emails print in the terminal.

## Content (Sanity)

Tables, brands, balls, cloths, installations and the pages' own pictures are edited in the studio (`../studio`, its own `npm install`). The quote requests never go there: the dataset is public, they stay in `/admin`.

- **At each build**, `scripts/pull-content.mjs` reads the published content and writes it as the same JSON as `src/content/`, into `src/content-cms/` (pictures into `src/assets/*/cms/`; none of it is committed). `src/content.config.ts` reads that folder when it exists, so no page knows about Sanity. If Sanity is down, empty or has an invalid address, the build stops and the site online stays as it was.
- **Images du site** is a single document for the home photo, the Solutions pages, À propos and Services (`src/lib/site-images.ts`). A picture left empty there falls back to the one in the code. From one home photo, the computer gets the crop chosen in Sanity and the phone a 4:5 version around the chosen point. To fill it the first time: `npm run content:export -- --site-images` in the studio, then `npx sanity dataset import site-images.ndjson production --missing`.
- **Locally**: `npm run content:pull` brings the current content in for `npm run dev`.
- **Going back**: empty `projectId` in `sanity.json`, and the site is built from `src/content/` again (as it was on the day of the move).
- **Changing a field**: `../studio/schemas`, `scripts/lib/cms.mjs` and `src/content.config.ts` go together.
- **Moving in** (once): `npm run content:export` in the studio, then `npx sanity dataset import content.ndjson production`. `npm run test:roundtrip` checks the whole way there and back without an account.
- **Publishing rebuilds the site** through a Cloudflare deploy hook (the Worker's Settings > Builds > Deploy Hooks) called by a Sanity webhook. The hook's URL is a secret: never in the repository.
- **Table photos** (`scripts/lib/table-photo.mjs`): the product page shows every photo of a table, the first one also on the cards (the second one takes its place under the mouse). A cut-out photo that is not 4:3, or was cropped in Sanity, is framed like the others while the content is pulled; one cropped to a detail stays as cropped.
- **Our own brand** (`own`, Elite Pool): its label reads "Notre marque, fabriquée au Maroc", and it is on `/billard` and in the menu before its first table is published; until then `/billard/elite-pool` asks for a quote in place of the tables.
- **Price and stock of a table** (`price`, `priceFrom` for "À partir de", `priceNote`, `stock`; `outOfStock` wins): optional, "Sur devis" without a price, and then a `ProductModel` for Google instead of a `Product`.
- **Price and stock** of a ball set or a cloth (`price` in DH with taxes, `priceFor`, `stock`): optional, "Sur devis" without a price. They show on the card and the page, and become a `Product` with an `Offer` for Google (`src/lib/offer.ts`), which can then write the price and "En stock" under the result. Only real prices and a stock kept up to date.
- **Cloth colour preview** (`clothTint`): `clothTint.src` is a layer drawn by hand for the main photo (`clothTint.photo`). The other photos of such a table get theirs while the content is pulled, in `public/tapis/cms/`. The layers drawn by hand come first: `scripts/cloth-layers/<any name>.<the photo's sha1>.webp`, the size of the photo as the site shows it (2000 × 1500). They are for the photos the site cannot work out alone: balls or a cue on the cloth, a close-up, a logo printed on a cushion. Without one, the site finds the cloth of a cut-out photo itself: a vivid one by its colour, a grey one by the table's shape (`scripts/lib/grey-cloth.mjs`). When neither is certain (a black cloth, a table seen from very low), that photo is shown without the preview. A replaced or cropped photo no longer uses its hand-drawn layer.

## Search engines and AI assistants

- **Titles and descriptions** are written on each page's `<Base>`; the description is the text Google usually shows. Each page keeps its own.
- **Structured data** (`src/lib/seo.ts`): the company on every page, breadcrumbs, the tables and the FAQ. It comes from `company.json` and the catalogue, and says only what the pages show.
- **`/llms.txt`** gives AI assistants the same facts as plain text, in French with an English summary. It rebuilds itself.
- **`/billard-casablanca`** exists because the company is there. Do not copy it for other cities: Google treats that as spam.
- **`/a-propos`** shows how many clubs and cities the company has equipped and how many brands it distributes (`equipped` in `src/data/company.json`, its own figures: the Réalisations map and `/marques` show only some of them). Its opening photo is the one of Sanity's "Images du site", or an equipped club until there is one. Styles in `src/styles/about.css`.
- **Guides for searches**: `/prix-table-billard-maroc` (what makes the price, never a figure; it describes the quote PDF of `/admin`) and `/quelle-table-de-billard-choisir` (the games side by side). They share `src/styles/guide.css` with the page below.
- **`/dimensions-table-billard`** gives table and room sizes as text. The rooms come from `src/lib/room.ts`, like the planner's; the FAQ and `/billard-casablanca` repeat three of them by hand: change them together.
- **Old addresses and caching**: `public/_redirects` sends `/billards` to `/billard` for good, and `public/_headers` lets browsers keep the files in `/_astro/` for a year and sends the safety headers. Cloudflare reads both; `npm run dev` does not.
- **Photo sizes**: `src/lib/photo-sizes.ts` says how wide a photo is in each grid, so a phone downloads a small file. When a grid in `site.css` changes its number of columns, change it there too.
- **Addresses have no final slash.** `trailingSlash` in `astro.config.mjs` and `html_handling` in `wrangler.jsonc` go together.
- **Hours** in `company.json` are written twice, for visitors and for search engines: change both. `components/Hours.astro` shows the week from `dayOfWeek`, `opens` and `closes` (a day no line names is « Fermé ») and says whether the company is open now, in UTC, Morocco's time since September 2026 (`src/lib/hours.ts`); `closedDates` are the public holidays the company takes off, to complete as it confirms them; `days` and `time` are for `/llms.txt`. Name, address and phone must read the same as on the company's Google Business Profile.

## Where things are

| Path | What |
| --- | --- |
| `src/styles/tokens.css`, `src/styles/ub.css` | Generated from the design system. Do not edit: change the design system, then run `npm run sync:ds`. |
| `src/styles/site.css` | Page layout: containers, sections, grids, hero, footer. |
| `src/components/` | The design-system components as Astro components (same markup and classes), and `QuoteForm.tsx`. |
| `brand/` | The company's logo and favicon as supplied: `logo-dark.svg` (white lettering, dark theme), `logo-light.svg` (black lettering, light theme), `favicon.svg`. They are several MB each, so the site serves small PNGs made from them (`public/logo-dark.png`, `logo-light.png`, `favicon-64.png`, `apple-touch-icon.png`): after replacing one, run `npm run build:logo`. |
| `src/data/company.json` | Phone, WhatsApp, e-mail, address, hours. Empty fields are not shown anywhere: fill them once the company confirms them. |
| `src/content/` | Products, brands, balls, cloths, references, client types (Solutions) and FAQ as JSON. Once Sanity is in use, only Solutions and the FAQ are still read here: see "Content (Sanity)". |
| `sanity.json` | The Sanity project's ID and dataset (neither is a secret), shared by the site and the studio. Empty ID: Sanity is not in use. |
| `../studio/` | The Sanity studio: the editing screens for tables, brands, balls, cloths, installations and the pages' pictures. |
| `src/lib/catalogue.ts` | Catalogue queries: groups (type, size, brand), the spec rows every product page lists, and when Réalisations appears. |
| `src/lib/room.ts` | The room planner on Solutions: playing surface plus one cue length on every side, shared between neighbouring tables. |
| `client/` | Scripts for the private pages: live totals, PDF, sharing, image upload. |
| `src/components/ToProvide.astro` | The "À fournir" marker: lists facts the company still has to supply on a page. Demo mode only. |

## Pages

Home, Billards (`/billard`, a choice of brand; `/tables` redirects there), one page per brand (`/billard/<brand>`), Snooker (`/snooker`, a choice of brand, then `/snooker/<brand>`; `/tables/snooker` redirects there), Accessoires (`/accessoires`, the balls and the cloths, with their brands), Billes (`/billes`, a choice of brand, then `/billes/<brand>` and `/billes/<brand>/<set>`), Tapis (`/tapis`, a choice of brand, then `/tapis/<brand>` and `/tapis/<brand>/<cloth>`), one page per table type (`/tables/pool`), product pages (`/tables/<type>/<model>`), one page per secondary client type (`/solutions/hotels`…, linked from the home chips), Services, Réalisations, À propos, Marques, FAQ, Contact, Demander un devis, Confidentialité et cookies (`/confidentialite`, linked from the footer and the quote form), and the 404.

## The catalogue

- The site lists professional tables for salles de jeux only: pool 7FT (Rasson: Apollo II, Vanquish II, Ironman, plus Apollo and Vanquish marked `discontinued`; Supreme: Winner, Match) and snooker.
- Each product has a brand, a type (`pool` or `snooker`) and a size in feet; the catalogue groups them as "Pool 7FT Rasson".
- A type gets its filter and its page as soon as one product of it is published. Until then snooker shows one card, "Snooker professionnel, gamme complète sur demande", with the quote button.
- Spec fields (`compare`, listed on every product page) and the coin mechanism are optional: an empty one shows "À confirmer" on the site. Never fill one in from memory or from another site.
- Réalisations (home section and navigation) appear once two real installations with a photo exist (not samples).

## Content rules

- References in `src/content/references/` are examples (`"sample": true`). Replace them with references the clients have agreed to.
- Real photographs only. Until a photo exists, the frame shows an empty slot that says what to shoot.
- `/confidentialite` says what the site collects and who receives it; Google Analytics' terms require such a page. When the quote form, Google's tag or a provider (Cloudflare, Brevo) changes, change that page and its date too.
- Table prices: only the ones the company typed in Sanity. A model without one is "sur devis".
- Never invent a fact (history, address, delivery area, warranty, brand). Leave it out and list it in a `ToProvide` marker; FAQ questions without a confirmed answer are `"pending": true`.
- Product specs may come from the company or from the manufacturer's official site (the Rasson specs come from rasson.cn, English pool pages). Write them in French in our own words; never copy a dealer's or a forum's figures.
- Client types are Hôtel, Salle de jeux, Café, Club. Add one only once a real client of that type exists.
- French numbers with a no-break space before the unit: `2,54 × 1,27 m`.

## Product URLs

Tables live at `/tables/<type>/<model>`, for example `/tables/pool/rasson-apollo`. The file name in `src/content/products/` is the `<model>` part.
