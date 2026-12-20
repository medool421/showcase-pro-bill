// The Cloudflare Worker that serves the site. Cloudflare serves the static pages in dist/ (npm run build) by itself;
// only /api/* reaches this code (run_worker_first in wrangler.jsonc). Today that is the quote form's endpoint.

import { handleDevis, type DevisEnv } from './devis';

interface Env extends DevisEnv {
  /** The static site in dist/, for anything under /api/ this Worker does not handle. */
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/devis' || pathname === '/api/devis/') {
      if (request.method === 'POST') return handleDevis(request, env);
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    // Any other /api/ address: the site's 404 page.
    return env.ASSETS.fetch(request);
  },
};
