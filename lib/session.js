// Sign-in with a personal passphrase only you know.
//
// HOME_PASSPHRASE (Vercel environment variable, mark it Sensitive) is the passphrase.
// After a correct passphrase the server gives the browser a signed cookie that lasts
// SESSION_DAYS and is renewed while you use the site, so refreshing never logs you out.
// The signing key comes from the passphrase itself: change the passphrase and every
// device is logged out at once.
//
// Works in both the page gate (Edge) and the API routes (Node): Web Crypto only.

export const COOKIE = 'hp_session';
export const SESSION_DAYS = 30;
const enc = new TextEncoder();

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function fromB64url(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

export function passphrase(env) {
  const p = String(env.HOME_PASSPHRASE || '');
  return p.length >= 8 ? p : '';
}

async function hmacKey(secret, label) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(`home.lordbismark.me|${label}|${secret}`));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** True when `typed` is the passphrase. Compares fixed-length digests so timing gives nothing away. */
export async function checkPassphrase(typed, env) {
  const real = passphrase(env);
  if (!real || typeof typed !== 'string') return false;
  const key = await hmacKey(real, 'compare');
  const [a, b] = await Promise.all([
    crypto.subtle.sign('HMAC', key, enc.encode(typed.normalize('NFC'))),
    crypto.subtle.sign('HMAC', key, enc.encode(real.normalize('NFC'))),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function makeSession(env) {
  const now = Math.floor(Date.now() / 1000);
  const body = b64url(enc.encode(JSON.stringify({ v: 1, iat: now, exp: now + SESSION_DAYS * 86400 })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(passphrase(env), 'session'), enc.encode(body));
  return `${body}.${b64url(sig)}`;
}

/** Returns { iat, exp } for a valid, unexpired session cookie, otherwise null. */
export async function readSession(token, env) {
  try {
    const real = passphrase(env);
    if (!real || !token) return null;
    const [body, sig] = String(token).split('.');
    if (!body || !sig) return null;
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(real, 'session'), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    if (data.v !== 1 || typeof data.exp !== 'number' || data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

export function cookieFrom(cookieHeader) {
  const m = String(cookieHeader || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? m[1] : '';
}

export function sessionCookie(token, secure = true) {
  return `${COOKIE}=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
export function clearCookie(secure = true) {
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
