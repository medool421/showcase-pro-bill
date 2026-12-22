/** The site's one address for the admin and for links in emails, whichever hostname a request came through. */
const SITE_ORIGIN = 'https://probillard.ma';

export const isLocal = (url: URL) => url.hostname === 'localhost' || url.hostname === '127.0.0.1';

/** https://probillard.ma, or the local address when running on this computer. */
export const canonicalOrigin = (url: URL) => (isLocal(url) ? url.origin : SITE_ORIGIN);
