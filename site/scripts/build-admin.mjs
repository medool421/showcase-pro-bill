// Bundles the script of the admin's devis pages (client/) into public/admin-assets/, which is not committed. Runs by
// itself before `npm run dev` and `npm run build`. The PDF part is a file of its own, loaded only when a PDF is made.

import { rm } from 'node:fs/promises';
import { build } from 'esbuild';

await rm('public/admin-assets', { recursive: true, force: true });
await build({
  entryPoints: ['client/devis.ts'],
  outdir: 'public/admin-assets',
  bundle: true,
  splitting: true,
  format: 'esm',
  minify: true,
  target: ['es2020', 'safari15'],
  legalComments: 'none',
  logLevel: 'warning',
});
