// The Cloudflare Worker that serves the site. Cloudflare serves the static pages in dist/ (npm run build) by itself;
// only /api/*, /admin and /d/* reach this code (run_worker_first in wrangler.jsonc): the quote form's endpoint, the
// company's private pages, and the clients' links to their devis.

import { handleAdmin, type AdminEnv } from './admin';
import { handleDevis, type DevisEnv } from './devis';
import { handlePublicDevis, type PublicDevisEnv } from './public-devis';

interface Env extends DevisEnv, AdminEnv, PublicDevisEnv {
  /** The static site in dist/, for anything under /api/ this Worker does not handle. */
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/admin' || pathname.startsWith('/admin/')) return handleAdmin(request, env);
    if (pathname.startsWith('/d/')) return handlePublicDevis(request, env);
    if (pathname === '/api/devis' || pathname === '/api/devis/') {
      if (request.method === 'POST') return handleDevis(request, env, (work) => ctx.waitUntil(work));
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    // Any other /api/ address: the site's 404 page.
    return env.ASSETS.fetch(request);
  },
};
