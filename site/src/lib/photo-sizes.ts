// Kept apart from photos.ts, which lists every photo file: a browser script can use these without loading that list.

/** The width a photo takes on the page, for `sizes`, so the browser picks a file no larger than it needs. They follow the
    grids in site.css: three across from 1024px, two from 720px, and a container that stops growing at 1280px. */
export const SIZES = {
  /** .grid--3, one card per row on phones. */
  third: '(min-width: 1280px) 400px, (min-width: 1024px) 33vw, (min-width: 720px) 50vw, 100vw',
  /** .grid--3, two cards per row on phones (the home catalogue, /billard and /snooker). */
  thirdTwoUp: '(min-width: 1280px) 400px, (min-width: 1024px) 33vw, 50vw',
  /** .grid--2 */
  half: '(min-width: 1280px) 600px, (min-width: 720px) 50vw, 100vw',
  /** .grid--2, two cards per row on phones too (/accessoires). */
  halfTwoUp: '(min-width: 1280px) 600px, 50vw',
  /** The main photo of a table or a ball set. */
  main: '(min-width: 1280px) 720px, (min-width: 900px) 58vw, 100vw',
} as const;
