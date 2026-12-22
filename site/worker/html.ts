// HTML for the emails and the admin pages. Values put in an html`…` template are escaped, unless they are html`…` themselves.

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export class Html {
  constructor(readonly value: string) {}
  toString() { return this.value; }
}
type Part = Html | string | number | false | null | undefined | Part[];

const render = (p: Part): string =>
  p instanceof Html ? p.value : Array.isArray(p) ? p.map(render).join('') : p === false || p === null || p === undefined ? '' : esc(String(p));

export function html(strings: TemplateStringsArray, ...parts: Part[]): Html {
  return new Html(strings.reduce((out, s, i) => out + s + (i < parts.length ? render(parts[i]) : ''), ''));
}
