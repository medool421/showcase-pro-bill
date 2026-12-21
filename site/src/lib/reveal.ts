// Scroll reveal: elements marked data-reveal (or the children of a data-reveal-stagger list) rise 18px and fade in, once,
// as they come into view. The motion itself is CSS (site.css, "Reveal"); this only decides when.
//
// Nothing is hidden by the HTML or the CSS alone: an element is hidden here, by this script, and only if it is still
// below the screen. Without JavaScript, or if this fails, everything simply shows. What is already on screen when the
// page opens shows at once, without motion, so the first screen is never held back.
//
// States, in data-reveal: "" (not handled yet), "wait" (hidden, below the screen), "in" (rising now or done), "seen"
// (on screen from the start: shown, no motion).
// A list with data-reveal-stagger: its items that come into view together start 0, 100 and 200ms apart, in reading
// order (a row of three cards), whatever the number of columns. A delay set on the element (Reveal's delay prop, as
// --reveal-delay) is kept.

const STEP = 100; // ms between items of one row
const MAX_STEPS = 2;

export function setUpReveal(signal: AbortSignal) {
  for (const list of document.querySelectorAll<HTMLElement>('[data-reveal-stagger]')) {
    for (const item of list.children) if (item instanceof HTMLElement && !item.hidden) item.dataset.reveal ??= '';
  }
  const items = [...document.querySelectorAll<HTMLElement>('[data-reveal=""]')];
  if (!items.length || matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    const shown = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement)
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const perList = new Map<Element, number>();
    for (const el of shown) {
      observer.unobserve(el);
      const list = el.parentElement?.closest('[data-reveal-stagger]');
      if (list && el.parentElement === list && !el.style.getPropertyValue('--reveal-delay')) {
        const n = perList.get(list) ?? 0;
        perList.set(list, n + 1);
        el.style.setProperty('--reveal-delay', `${Math.min(n, MAX_STEPS) * STEP}ms`);
      }
      el.dataset.reveal = 'in';
    }
  }, { rootMargin: '0px 0px -8% 0px' });

  for (const el of items) {
    // Already on screen (or above it, after a jump to an anchor): leave it shown.
    if (el.getBoundingClientRect().top < innerHeight) { el.dataset.reveal = 'seen'; continue; }
    el.dataset.reveal = 'wait';
    observer.observe(el);
  }
  signal.addEventListener('abort', () => observer.disconnect());
}
