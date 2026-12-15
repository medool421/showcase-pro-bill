// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static output. The site URL goes in `site` once the domain is known (canonical links, sitemap).
// French only for now; Arabic (right to left) and English come later as locales.
export default defineConfig({
  integrations: [react()],
  // The pool catalogue moved from /billards to /billard: old links still land on the right page.
  redirects: {
    '/billards': '/billard',
    '/billards/[brand]': '/billard/[brand]',
    '/billards/[brand]/[model]': '/billard/[brand]/[model]',
  },
});
