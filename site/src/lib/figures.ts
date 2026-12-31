// The figures' entrance (Figures.astro with animate, À propos): once, when they come into view, each digit rolls up to its
// place like a mechanical scoreboard, one figure after the other. The motion is CSS (Figures.astro); this builds the
// digits' reels, decides when they turn, and puts the plain text back when they stop.
//
// States, in data-figures: "" (hidden by the CSS where JavaScript runs, for 2 s at most: if this script never comes, the
// figures show by themselves), "wait" (hidden, not in view yet), "in" (rolling), "done" (plain text).

/** The digits a reel passes: from 0 up to its own; the last digit makes a full turn first, so that it moves the most. */
const reelDigits = (digit: number, last: boolean) => Array.from({ length: digit + 1 + (last ? 10 : 0) }, (_, i) => i % 10);

/** 65 -> two reels over the hidden digits, which keep the place and stay readable by screen readers. */
function buildReels(count: HTMLElement) {
  const text = count.textContent ?? '';
  count.replaceChildren(...[...text].map((char, i) => {
    const cell = document.createElement('span');
    cell.className = 'figures__digit';
    const kept = document.createElement('span');
    kept.textContent = char;
    const reel = document.createElement('span');
    reel.className = 'figures__reel';
    reel.setAttribute('aria-hidden', 'true');
    const strip = document.createElement('span');
    const digits = reelDigits(Number(char), i === text.length - 1);
    strip.append(...digits.map((d) => { const line = document.createElement('span'); line.textContent = String(d); return line; }));
    // How far up the strip goes to show its last digit.
    strip.style.setProperty('--reel-end', `${(-100 * (digits.length - 1)) / digits.length}%`);
    reel.append(strip);
    cell.append(kept, reel);
    return cell;
  }));
  return text;
}

export function setUpFigures(signal: AbortSignal) {
  const lists = [...document.querySelectorAll<HTMLElement>('[data-figures=""]')];
  if (!lists.length) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
    for (const list of lists) list.dataset.figures = 'done';
    return;
  }

  const play = async (list: HTMLElement) => {
    const counts = [...list.querySelectorAll<HTMLElement>('[data-count]')].map((el) => ({ el, text: buildReels(el) }));
    list.dataset.figures = 'in';
    await Promise.allSettled(list.getAnimations({ subtree: true }).map((a) => a.finished));
    for (const { el, text } of counts) el.textContent = text;
    list.dataset.figures = 'done';
  };
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      void play(entry.target as HTMLElement);
    }
  }, { threshold: 0.5 });
  for (const list of lists) { list.dataset.figures = 'wait'; observer.observe(list); }
  signal.addEventListener('abort', () => observer.disconnect());
}
