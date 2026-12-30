// The Cloudflare Worker that serves the site. Cloudflare serves the static pages in dist/ (npm run build) by itself;
// the pages, /api/*, /admin and /d/* reach this code first (run_worker_first in wrangler.jsonc): the quote form's
// endpoint, the company's private pages, the clients' links to their devis, and the countdown before the opening.

import { handleAdmin, type AdminEnv } from './admin';
import { handleDevis, type DevisEnv } from './devis';
import { beforeLaunch, type LaunchEnv } from './launch';
import { handlePublicDevis, type PublicDevisEnv } from './public-devis';

interface Env extends DevisEnv, AdminEnv, PublicDevisEnv, LaunchEnv {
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
    // Before the opening, the countdown in place of the pages (/api/ addresses keep the site's 404 page).
    if (!pathname.startsWith('/api/')) {
      const countdown = await beforeLaunch(request, env);
      if (countdown) return countdown;
    }
    const answer = await env.ASSETS.fetch(request);
    // /billard/ -> /billard: Cloudflare calls this redirect temporary (307), which leaves search engines unsure which of
    // the two addresses to keep. It is a permanent one.
    if (answer.status === 307) return new Response(null, { status: 301, headers: answer.headers });
    return answer;
  },
};
