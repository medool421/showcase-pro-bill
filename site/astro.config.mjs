// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

// Static output. `site` is the public address, for canonical links (Base.astro) and the sitemap
// (/sitemap-index.xml, given to search engines in public/robots.txt).
// French only for now; Arabic (right to left) and English come later as locales.
export default defineConfig({
  site: 'https://probillard.ma',
  // Addresses have no final slash: in the links, the sitemap and on Cloudflare (html_handling in wrangler.jsonc).
  // Otherwise every link goes through a redirect.
  trailingSlash: 'never',
  // The countdown (/lancement) is shown at the home address (worker/launch.ts), it is not a page of its own.
  integrations: [react(), sitemap({ filter: (page) => !page.endsWith('/lancement') })],
  // MapLibre (the Réalisations map) finds its worker file next to its own code; Vite's dependency bundling in dev
  // would move the code and lose the worker, so it is left as it is.
  vite: { optimizeDeps: { exclude: ['maplibre-gl'] } },
  // Old addresses (/billards) are redirected by Cloudflare: public/_redirects.
});
