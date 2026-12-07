// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static output. The site URL goes in `site` once the domain is known (canonical links, sitemap).
// French only for now; Arabic (right to left) and English come later as locales.
export default defineConfig({
  integrations: [react()],
  redirects: {
    // Equipment pages live at /equipements/<model>; the list itself is a section of /tables.
    '/equipements': '/tables#equipements',
  },
});
