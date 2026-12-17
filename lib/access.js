// Checks the Cloudflare Access token that Cloudflare adds to every request it lets through.
// Used by the page gate (middleware.js) and by every API route, so nothing is served
// unless the request really came through Cloudflare Access. Fails closed: missing settings,
// a missing token or a bad token all mean "no".
//
// Settings (Vercel → Project → Settings → Environment Variables):
//   CF_ACCESS_TEAM_DOMAIN  e.g. lordbismark.cloudflareaccess.com
//   CF_ACCESS_AUD          the "Application Audience (AUD) Tag" of the Access application
//   ALLOWED_EMAIL          optional: only these emails may in (comma-separated), even if the Access policy allows more

const KEY_CACHE_MS = 60 * 60 * 1000;
let cache = { url: '', keys: [], at: 0 };

function b64urlBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const readJson = (part) => JSON.parse(new TextDecoder().decode(b64urlBytes(part)));

export function teamDomain(env) {
  return String(env.CF_ACCESS_TEAM_DOMAIN || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

async function signingKeys(env, fresh) {
  const url = env.CF_ACCESS_CERTS_URL || `https://${teamDomain(env)}/cdn-cgi/access/certs`;
  if (!fresh && cache.url === url && Date.now() - cache.at < KEY_CACHE_MS && cache.keys.length) return cache.keys;
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const body = await res.json();
  cache = { url, keys: Array.isArray(body.keys) ? body.keys : [], at: Date.now() };
  return cache.keys;
}

/** Returns the token's claims (email, exp…) when it is valid, otherwise null. */
export async function verifyAccess(token, env) {
  try {
    const team = teamDomain(env);
    const aud = String(env.CF_ACCESS_AUD || '').trim();
    if (!token || !team || !aud) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = readJson(parts[0]);
    if (header.alg !== 'RS256' || !header.kid) return null;

    let jwk = (await signingKeys(env, false)).find((k) => k.kid === header.kid);
    if (!jwk) jwk = (await signingKeys(env, true)).find((k) => k.kid === header.kid);
    if (!jwk) return null;

    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;

    const claims = readJson(parts[1]);
    const now = Math.floor(Date.now() / 1000);
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(aud)) return null;
    if (claims.iss !== `https://${team}`) return null;
    if (typeof claims.exp !== 'number' || claims.exp < now) return null;
    if (typeof claims.nbf === 'number' && claims.nbf > now + 60) return null;
    const allowed = String(env.ALLOWED_EMAIL || '').toLowerCase().split(',').map((e) => e.trim()).filter(Boolean);
    if (allowed.length && !allowed.includes(String(claims.email || '').toLowerCase())) return null;
    return claims;
  } catch {
    return null;
  }
}

/** The Access token from the request: the header Cloudflare adds, or the CF_Authorization cookie. */
export function tokenFrom(getHeader) {
  const h = getHeader('cf-access-jwt-assertion');
  if (h) return String(h);
  const cookie = String(getHeader('cookie') || '');
  const m = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}
