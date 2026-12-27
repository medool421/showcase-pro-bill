// Copies the design system into the site, so ../design-system/project stays the only source of styles.
//   tokens.json          -> src/styles/tokens.css  (compiled the way the design-system page compiles it)
//   components/bundle.css -> src/styles/ub.css     (the Google Fonts @import is dropped: the site serves the fonts itself, src/styles/fonts.css)
// Run after any change to the design system: npm run sync:ds
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ds = resolve(here, '../../design-system/project');
const out = resolve(here, '../src/styles');

const t = JSON.parse(readFileSync(resolve(ds, 'tokens.json'), 'utf8'));
const themes = t.color.themes.map((x) => x.id);
const first = themes[0];
const pick = (v, th) => (typeof v === 'string' ? v : v[th] ?? v[first]);
const alias = (v) => (/^\{(.+)\}$/.test(v) ? `var(--${v.slice(1, -1)})` : v);

let css = `/* ${t.name} — generated from tokens.json by scripts/sync-design-system.mjs. Do not edit: change the design system, then run npm run sync:ds. */\n`;
themes.forEach((th, i) => {
  const sel = i === 0 ? `:root, [data-theme="${th}"]` : `[data-theme="${th}"]`;
  const lines = [...t.color.tokens, ...((t.shadow || {}).tokens || [])].map((k) => `  --${k.name}: ${alias(pick(k.value, th))};`);
  css += `${sel} {\n${lines.join('\n')}\n}\n`;
});
const root = [];
for (const fam of Object.keys(t)) {
  if (['name', 'version', 'color', 'type', 'shadow'].includes(fam)) continue;
  for (const k of t[fam].tokens || []) root.push(`  --${k.name}: ${k.value};`);
}
for (const [k, v] of Object.entries(t.type.families)) root.push(`  --font-${k}: ${v};`);
css += `:root {\n${root.join('\n')}\n}\n`;
for (const g of t.type.groups) {
  for (const s of g.styles) {
    const decl = [
      `font-family: var(--font-${s.family || g.family})`,
      `font-size: ${s.fontSize}`,
      `line-height: ${s.lineHeight}`,
      `font-weight: ${s.fontWeight}`,
      s.fontStyle ? `font-style: ${s.fontStyle}` : null,
      s.letterSpacing ? `letter-spacing: ${s.letterSpacing}` : null,
    ].filter(Boolean);
    css += `.${s.name} { ${decl.join('; ')}; }\n`;
  }
}
writeFileSync(resolve(out, 'tokens.css'), css);

const bundle = readFileSync(resolve(ds, 'components/bundle.css'), 'utf8').replace(/^@import url\([^)]*\);\s*/m, '');
writeFileSync(resolve(out, 'ub.css'), `/* Generated from design-system/project/components/bundle.css by scripts/sync-design-system.mjs. Do not edit. */\n${bundle}`);

console.log(`tokens.css: ${themes.length} themes, ${t.color.tokens.length} colours. ub.css: ${bundle.length} bytes.`);
