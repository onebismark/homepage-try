// POST /api/login {passphrase} → sets the sign-in cookie.
// Wrong guesses are logged (as a hash of the address, never the address itself) and lock
// guessing for 15 minutes: 5 wrong tries from one address, or 25 from everywhere together.
import { send, readBody, db, dbReady, sameSiteJson, isSecure } from '../lib/server.js';
import { checkPassphrase, makeSession, sessionCookie, passphrase } from '../lib/session.js';

const WINDOW_MIN = 15;
const PER_IP = 5;
const OVERALL = 25;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function ipHash(req) {
  const ip = String(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim();
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`hp-login|${ip}`));
  return [...new Uint8Array(d)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!sameSiteJson(req, res)) return;
  if (!passphrase(process.env)) return send(res, 503, { error: 'The passphrase is not set up on the server yet.' });

  const ip = await ipHash(req);
  const since = new Date(Date.now() - WINDOW_MIN * 60000).toISOString();
  if (dbReady()) {
    try {
      const recent = await db(`hp_login_attempts?select=ip_hash&at=gte.${since}&limit=${OVERALL}`);
      if (recent.filter((r) => r.ip_hash === ip).length >= PER_IP || recent.length >= OVERALL) {
        return send(res, 429, { error: `Too many wrong tries. Wait ${WINDOW_MIN} minutes and try again.` });
      }
    } catch {}
  }

  const body = await readBody(req);
  const typed = typeof body.passphrase === 'string' ? body.passphrase.slice(0, 500) : '';
  if (!(await checkPassphrase(typed, process.env))) {
    if (dbReady()) { try { await db('hp_login_attempts', { method: 'POST', prefer: 'return=minimal', body: { ip_hash: ip } }); } catch {} }
    await wait(700);
    return send(res, 401, { error: 'That passphrase is not right.' });
  }

  res.setHeader('set-cookie', sessionCookie(await makeSession(process.env), isSecure(req)));
  return send(res, 200, { ok: true });
}
