Pro Billard supplies professional billiard tables and game-room equipment to hotels, salles de jeux, cafés and clubs, from Casablanca. The site sells to professionals only, by proof and by quote: real tables, real venues, one short form. Everything here serves that. The look is a hotel bar after dark: a warm near-black room (`surface` in Salle), the tables lit from above, brushed `brass` fittings for the one action that matters, solid `walnut` and deep cloth green (`baize`) as materials, and an elegant serif for every title.

## Content fundamentals

- **French first.** Write every string in French; Arabic (right to left) and English come later, so keep labels short and never set text inside an image.
- **Vouvoiement, plain and exact.** Speak to a buyer who runs a venue: what the table is made of, what it measures, who installed it, where. No superlatives, no exclamation marks, no emoji.
- **Sentence case everywhere**, nav and buttons included: “Demander un devis”, “Voir la fiche”, “Télécharger la fiche technique”. Never tracked capitals.
- **No prices.** Every product ends in a quote. Write “Sur devis” where a price would sit, or nothing.
- **Buttons start with a verb**: Demander un devis, Voir la fiche, Voir la réalisation, Envoyer la demande.
- **Numbers in French format**: decimal comma, a no-break space before the unit, × between dimensions. “2,54 × 1,27 m”, “ardoise 25 mm”, “9 pieds (2,54 × 1,27 m)”, “1 200 kg”.
- **Names as the site structure gives them**, spelled exactly:
  - Main navigation: Tables · Solutions · Sur-mesure · Services · Réalisations · À propos, then the button Demander un devis.
  - Supporting pages: Marques, FAQ, Contact.
  - Billiard ranges: Club & Pool, Compétition & Snooker, Sur-mesure professionnel.
  - Second range, always shown below billiards: Équipements de salle de jeux (baby-foot, air hockey, tennis de table, shuffleboard, bornes d'arcade).
  - Whole-room projects: Aménagement complet. For architects and interior designers: Espace professionnels.
  - Client types on Solutions: Hôtels, Salles de jeux, Cafés, Clubs. Add a type only once a real client of that type exists.
- **Proof, never invented.** A reference names a real venue, its city and what was installed. Until the owner confirms one, leave it out. Never write a testimonial, a client count or a rating that nobody gave.

## Visual foundations

### Colour

- **Salle is the default.** Set pages on `surface` (warm near-black) with `ink` (warm ivory) text and `ink-muted` for metadata. Alternate sections with `surface-alt`.
- **Jour for long reading.** Put `data-theme="light"` on a section (the spec sheet, FAQ, legal pages) and every token inside switches to the ivory values. Never hand-pick colours for a light section.
- `brass` fills the primary button and nothing else, and the primary button always means Demander un devis: one per view, plus the one in the header. Its label is `on-brass`. As text, brass is `brass-text`: range labels, links, the active nav item.
- `baize` and `walnut` are materials, not interface colours: large blocks, the cover, an occasional full-width band behind a title. Never text, never a control.
- `danger` is for form errors only, always with a written message and the alert glyph.
- Keep the palette quiet. A page shows ink, ivory and brass; green and wood appear only where the table itself would.

### Type

- **Cormorant Garamond** (Google Fonts, 500 and 600, roman and italic) for every title, name and label that should feel engraved: `display`, `title`, `heading`, `range`, `figure`. **Noto Naskh Arabic** follows it in the stack.
- **Jost** (Google Fonts, 400–600) for everything read or tapped: `lead`, `body`, `small`, `label`. **Noto Kufi Arabic** follows it in the stack.
- Never set Cormorant under 20px: it is a display face. Never set Jost above 20px.
- `range` (italic serif in `brass-text`) is the only label style: ranges, client types, spec groups. There are no pills, badges or capitals.
- Give titles room: `display` sits with `space-32` above it on laptops; a `title` has `space-12` below it before its content.
- Set measurements in tabular figures (`font-variant-numeric: tabular-nums`) wherever they line up in a column.
- Cormorant draws old-style numerals by default, so a “9” drops below the line. Every serif style and serif component sets lining figures (`font-variant-numeric: lining-nums`), so “Club 9 pieds” and “2,54 × 1,27 m” sit level. Keep it when you set the serif yourself.

### Layout and spacing

- Generous by default. Section padding is `space-16` on phones, `space-24` on laptops, `space-32` on wide screens. Cards sit `space-8` apart, `space-12` on wide screens.
- Photographs and bands run the full width. Content sits inside `container` (1280px) with a side gutter of `space-4`, `space-8` from 900px.
- No boxes. Cards are a photo with text under it; groups are separated by space and hairlines (`line`), never by borders around them or shadows under them.
- Mobile first. Everything tapped is at least `tap` (44px). Grids stack under 600px; keep two columns at 720px where they fit.
- Write CSS with logical properties (`margin-inline-start`, `padding-inline`, `inset-inline-end`) so that `dir="rtl"` mirrors the layout without new styles.

### Photography

Real photography is the main proof of quality, and stock images are banned. The dark ground is there to make photos glow, so they carry the page.

- Three subjects only: the workshop (hands, slate, cloth, wood), the tables (whole, then details: pockets, rails, sights, levelling), and installed venues.
- Light like the room: tables lit from above, warm, with real shadows around them. No flash, no filters, no added vignettes.
- Product photos are 4:3, venue photos 3:2, the hero 16:9 or full-bleed.
- Every image has French alt text that says what and where: “Six tables Club 8 pieds dans la salle de jeux d'un hôtel, Marrakech”.
- Until a real photo exists, use `PhotoFrame` with no `src`. It shows an empty viewfinder: four corner marks in `line-strong`, a line drawing of a 9-foot table with its diamond sights in `brass-text`, “Photo réelle à fournir”, a hint naming the shot, and the format to deliver (“Format 4:3”). Never fill it with stock.
- Deliver AVIF or WebP at 1×/2×, set width and height, and lazy-load everything below the first screen.

### Lines, radii, depth

- Hairlines (`line`) separate rows and sections; `line-strong` marks controls (field underlines, chip and button edges). A single 1px `brass` rule may sit under a spec sheet title.
- Corners are crisp: `radius-sm` (2px) for buttons and chips, `radius-md` (4px) for photographs. `radius-full` is for ball discs only.
- No shadows anywhere. Depth comes from the ground changing (`surface` → `surface-alt`) and from photography.

### States and motion

- Hover warms things toward brass: nav items and card titles turn `brass-text`, the secondary button fills with `ink`, arrows slide 4px, photos scale to 103% over 600ms.
- The current section carries a diamond sight in `brass-text`, the table's own position marker: under the label in the header, at the end of the row in the mobile menu. Use the sight only to mean “you are here” (and, three at a time, “in progress”).
- Focus is always visible: a 2px gap in `surface`, then a solid 2px `focus` ring, the colour of `ink` (ivory in Salle, ink in Jour), so it stands clear of the brass button; form fields thicken their underline to 2px in `focus`. Never remove it.
- While a request runs, the button stays at full colour and three diamond sights light in turn (`busy`); its label says what is happening, “Envoi en cours”. Disabled is 50% opacity with the cursor `not-allowed`, for an action that cannot be taken at all.
- Motion stays slow and small: 200ms colour changes, the 600ms photo scale, the menu opening, the header sliding out of view and back (200ms), the busy sights. All of it turns off under `prefers-reduced-motion`. No autoplay carousels.

## Logo and iconography

- **The logo** (Logos group): “Pro” over “Billard” in heavy lettering, an 8-ball for the “o” and a yellow star behind it. It comes in two versions: white lettering on Salle (`logo-dark`), black lettering on Jour (`logo-light`). Use the one that matches the surface underneath; never recolour either, add a plate behind it, or set the name in type in its place. In the header it is 48px high (40px under 1040px), with at least `space-4` clear around it.
- **The logo's yellow and black belong to the logo.** They are not interface colours: buttons, links and accents keep `brass`, and nothing else on the page picks up the star's yellow.
- **Small sizes** (favicon, home-screen icon) use the icon, the 8-ball and star without the name, which is unreadable under 32px. The home-screen version sits on the Jour surface, because iOS fills transparency with black. On a dark browser tab the black ball fades; a version with a thin white ring around the ball would fix it.
- **Files:** use the 1600px PNGs and the 512px icon as masters. The company's SVGs wrap PNG images rather than vector shapes; ask for true vector versions before print or signage.
- **No icon set has been supplied.** The components draw seven 24px stroke glyphs inline (menu, close, arrow, chevron, download, check, alert) at a 1.5px stroke in `currentColor`. For more, use Lucide at the same stroke and size. This is a stand-in until the brand has its own set. No emoji.

## Page patterns

- **Header** (`SiteHeader`): the logo, the six main sections in Jost, the brass Demander un devis button, a hairline underneath. It is sticky, and it steps aside while reading: past the first 240px, scrolling down slides it up out of view and any scroll up brings it back, so Demander un devis is always one scroll up away. Over the footer it stays hidden, since the footer repeats every link and the quote button. It always shows at the top of the page, while its menu or a brand list is open, and when keyboard focus is inside it. The button stays visible at every width whenever the header shows; under 1040px the sections move into a full-screen menu set in large serif, with Marques, FAQ, Contact and the phone number at its foot.
- **Home**: a full-bleed hero photograph with the `display` title in its quiet corner, then the three billiard ranges, then Réalisations, then equipment, then the quote form.
- **Product page**: `display` title, a 4:3 `PhotoFrame`, the key `figure`, a `SpecTable` in a Jour section with the datasheet download, and a closing section with the quote button.
- **Range page** (Tables, Équipements): a grid of `ProductCard`, three columns on laptops, two at 720px, one on phones. Billiards first; equipment is a separate, quieter section below.
- **Réalisations**: `ReferenceCard` two per row on laptops, photo first, with the client type and city on each.
- **Solutions**: one short page per client type, with only the references of that type.
- **Demander un devis**: `QuoteForm` on `surface-alt`, on its own page and at the foot of product pages. Four required fields; everything else is optional.

## Quality bar

- Lighthouse 90 or more on mobile. Load two families in one Google Fonts request, only the weights listed above, with `display=swap` and a `preconnect` to fonts.gstatic.com. No layout shift: reserve space for every image and for the header.
- Text contrast at least 4.5:1 and control lines at least 3:1 in both themes; every pair named in a token's usage note meets it.
- `lang="fr"` on the page, a real `<label>` on every field, the form usable with the keyboard alone.
