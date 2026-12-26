// Before the opening (src/data/launch.json) the site is closed: visitors get the countdown page (/lancement) at the home
// address, and every other page sends them there with a temporary redirect, so search engines keep the pages' addresses.
// The site opens by itself at the given time: the check is made on every request, no deploy is needed.
// Left open: files (robots.txt, the sitemap, photos...), and what index.ts handles first (/api, /admin, /d).
//
// To see the site before the opening: /?apercu=<the private word> keeps it open in that browser for 30 days, and
// /?apercu=fin closes it again.

import launch from '../src/data/launch.json';

export interface LaunchEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** For tests only (wrangler dev --var LAUNCH_AT:...): another opening time. */
  LAUNCH_AT?: string;
}

const COUNTDOWN = '/lancement';
const COOKIE = 'apercu';
const NO_STORE = { 'Cache-Control': 'no-store' };

async function isPreviewWord(word: string | null | undefined): Promise<boolean> {
  if (!word) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(word));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('') === launch.previewHash;
}

const redirect = (location: string, cookie?: string) =>
  new Response(null, { status: 302, headers: { Location: location, ...NO_STORE, ...(cookie ? { 'Set-Cookie': cookie } : {}) } });

/** The answer to give instead of the page asked for, or undefined to serve the site as usual. */
export async function beforeLaunch(request: Request, env: LaunchEnv): Promise<Response | undefined> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const open = Date.now() >= Date.parse(env.LAUNCH_AT || launch.at);
  // Once open, the countdown has no page of its own.
  if (open) return path === COUNTDOWN ? redirect('/') : undefined;

  const word = url.searchParams.get(COOKIE);
  if (word === 'fin') return redirect('/', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  if (await isPreviewWord(word)) return redirect('/', `${COOKIE}=${word}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`);

  const file = path.slice(path.lastIndexOf('/') + 1);
  if (file.includes('.') && !file.endsWith('.html')) return undefined;
  const kept = request.headers.get('Cookie')?.match(/(?:^|;\s*)apercu=([^;]+)/)?.[1];
  if (await isPreviewWord(kept)) return undefined;

  if (path !== '/') return redirect('/');
  // A request of its own: the browser's If-None-Match is about the home page.
  const page = await env.ASSETS.fetch(new Request(new URL(COUNTDOWN, url), { method: request.method === 'HEAD' ? 'HEAD' : 'GET' }));
  const headers = new Headers(page.headers);
  headers.delete('ETag');
  headers.set('Cache-Control', 'no-store');
  // The countdown looks for this at zero, to know whether the site is open yet.
  headers.set('X-Lancement', 'attente');
  return new Response(page.body, { status: page.status, headers });
}
