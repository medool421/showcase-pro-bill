// The admin's sign-in. Cloudflare Access asks for it in front of probillard.ma/admin and adds a signed token to each
// request. The Worker checks that token itself, because the site also answers on addresses Access does not cover.

import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { isLocal } from './origin';

export interface AccessEnv {
  /** The Zero Trust team's address: "xxx.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN?: string;
  /** The Access application's Audience (AUD) tag. */
  ACCESS_AUD?: string;
  /** "true" opens the admin without a sign-in, on localhost only. For .dev.vars, never for Cloudflare. */
  ADMIN_LOCAL?: string;
}

/** https://xxx.cloudflareaccess.com, however the variable was typed. Empty when it is not set. */
export function teamOrigin(env: AccessEnv): string {
  const host = (env.ACCESS_TEAM_DOMAIN ?? '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();
  if (!host) return '';
  return 'https://' + (host.includes('.') ? host : host + '.cloudflareaccess.com');
}

/** Access's public keys, kept between requests. */
const keySets = new Map<string, JWTVerifyGetKey>();

/** Whether the request carries a valid Access sign-in. Without the two settings, nobody gets in. */
export async function isSignedIn(request: Request, env: AccessEnv, keys?: JWTVerifyGetKey): Promise<boolean> {
  if (env.ADMIN_LOCAL === 'true' && isLocal(new URL(request.url))) return true;
  return isValid(request.headers.get('Cf-Access-Jwt-Assertion'), env, keys);
}

/**
 * Whether this browser is signed in to the admin, on a page Access does not protect (a client's devis). Access keeps
 * its token in a cookie there. Only used to leave the company's own visits out of "Vu".
 */
export async function isOwner(request: Request, env: AccessEnv, keys?: JWTVerifyGetKey): Promise<boolean> {
  return isValid(/(?:^|;\s*)CF_Authorization=([^;]+)/.exec(request.headers.get('Cookie') ?? '')?.[1], env, keys);
}

async function isValid(token: string | null | undefined, env: AccessEnv, keys?: JWTVerifyGetKey): Promise<boolean> {
  const issuer = teamOrigin(env);
  const audience = (env.ACCESS_AUD ?? '').trim();
  if (!issuer || !audience || !token) return false;
  if (!keys) {
    keys = keySets.get(issuer) ?? createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'));
    keySets.set(issuer, keys);
  }
  try {
    await jwtVerify(token, keys, { issuer, audience, algorithms: ['RS256'] });
    return true;
  } catch (e) {
    console.error('admin: sign-in refused', e instanceof Error ? e.message : e);
    return false;
  }
}
