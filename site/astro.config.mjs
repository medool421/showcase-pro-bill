// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static output. The site URL goes in `site` once the domain is known (canonical links, sitemap).
// French only for now; Arabic (right to left) and English come later as locales.
export default defineConfig({
  integrations: [react()],
  redirects: {
    // Equipment pages live at /equipements/<model>; the list itself is a section of /tables.
    '/equipements': '/billards#equipements',
    // The pool brands' page moved to /billards (the header's Billards link); old links to /tables still land there.
    '/tables': '/billards',
    // Snooker's brand choice moved to /snooker (the header's Snooker link).
    '/tables/snooker': '/snooker',
  },
});
