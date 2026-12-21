// Page set-up under Astro's ClientRouter (layouts/Base.astro). The router swaps the page's body instead of loading a
// new document, so a script that wires up elements must run again for every page, and whatever it hung on window,
// document or a media query must be let go when the page is replaced: otherwise each visit adds another copy.
//
// onPage(name, setup) runs setup on the page shown now and again after every navigation; the signal it gets aborts
// when that page is swapped out. Pass it to listeners that outlive the page's elements ({ signal }), and use it to
// stop timers and observers. Listeners on the page's own elements go away with them and need nothing.
//
// Astro inlines most component scripts in the page body, and the router re-executes those after each swap; larger
// ones load as files and run once. Both kinds end up here: a script that runs again only replaces its setup (same
// name), and each page runs every setup once. A setup must therefore do nothing on a page without its elements.

type Setup = (signal: AbortSignal) => void;
interface Registry { setups: Map<string, Setup>; controller: AbortController; swapping: boolean }

const KEY = '__pbPageSetups';

function registry(): Registry {
  const w = window as unknown as Record<string, Registry | undefined>;
  const existing = w[KEY];
  if (existing) return existing;
  const reg: Registry = { setups: new Map(), controller: new AbortController(), swapping: false };
  // The order of a navigation: before-swap, swap, after-swap, the new page's scripts, page-load.
  document.addEventListener('astro:before-swap', () => { reg.controller.abort(); reg.controller = new AbortController(); });
  document.addEventListener('astro:after-swap', () => { reg.swapping = true; });
  document.addEventListener('astro:page-load', () => {
    // On the first visit page-load comes at window load: the setups have already run, as their scripts ran.
    if (!reg.swapping) return;
    reg.swapping = false;
    for (const [name, setup] of reg.setups) run(name, setup, reg.controller.signal);
  });
  w[KEY] = reg;
  return reg;
}

function run(name: string, setup: Setup, signal: AbortSignal) {
  // One broken set-up must not stop the others.
  try { setup(signal); } catch (error) { console.error(`${name}:`, error); }
}

export function onPage(name: string, setup: Setup) {
  const reg = registry();
  reg.setups.set(name, setup);
  // First visit: run now, without waiting for window load (every image). After a swap, page-load runs it.
  if (!reg.swapping) run(name, setup, reg.controller.signal);
}
