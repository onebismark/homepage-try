// Shared helpers for the API routes: the Access check, JSON replies and the Supabase connection.
// Supabase is the lordbismark.me project; this site only touches its hp_* tables.
//   SUPABASE_URL               https://<project>.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY  the secret / service_role key (server only, never sent to the browser)
import { verifyAccess, tokenFrom } from './access.js';

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-robots-tag', 'noindex, nofollow, noarchive');
  res.end(JSON.stringify(body));
}

/** Returns the Access claims, or sends 401/403 and returns null. */
export async function guard(req, res) {
  const claims = await verifyAccess(tokenFrom((n) => req.headers[n]), process.env);
  if (!claims) { send(res, 401, { error: 'Not signed in' }); return null; }
  if (req.method !== 'GET') {
    // Writes must be JSON from this site itself.
    const origin = req.headers.origin;
    if (origin) {
      let host = '';
      try { host = new URL(origin).host; } catch {}
      if (host !== req.headers.host) { send(res, 403, { error: 'Wrong origin' }); return null; }
    }
    if (!String(req.headers['content-type'] || '').includes('application/json')) {
      send(res, 415, { error: 'Send JSON' }); return null;
    }
  }
  return claims;
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 300_000) break; chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

export function dbReady() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Calls the Supabase REST API with the service key. */
export async function db(path, { method = 'GET', body, prefer } = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { apikey: key, 'content-type': 'application/json' };
  if (!key.startsWith('sb_')) headers.authorization = `Bearer ${key}`;
  if (prefer) headers.prefer = prefer;
  const res = await fetch(`${process.env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Database said ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
