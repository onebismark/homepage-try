// Checks whether your sites are up, from the server (so the browser's security rules don't get in the way).
//   GET /api/status   → [{ name, url, ok, status, ms }]
// The list comes from the "sites" setting, or the defaults below.
import { guard, send, db, dbReady } from '../lib/server.js';

export const DEFAULT_SITES = [
  { name: 'lordbismark.me', url: 'https://lordbismark.me/' },
  { name: 'CV page', url: 'https://lordbismark.me/cv' },
  { name: 'MX Drive', url: 'https://lordbismark.me/mxdrive' },
  { name: 'Dashboard (ctrl)', url: 'https://ctrl.lordbismark.me/' },
  { name: 'Markmix Digital', url: 'https://markmix-digital.vercel.app/' },
  { name: 'Oscar Wizzy Foundation', url: 'https://oscar-wizzy-foundation.vercel.app/' },
];

function allowed(raw) {
  let u;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  const h = u.hostname;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(':') || !h.includes('.')) return false; // no raw IPs
  return true;
}

async function check(site) {
  const started = Date.now();
  try {
    const r = await fetch(site.url, {
      method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(8000),
      headers: { 'user-agent': 'home.lordbismark.me status check' },
    });
    r.body?.cancel?.();
    const protectedPage = r.status === 401 || r.status === 403;
    return { ...site, ok: r.status < 400 || protectedPage, protected: protectedPage, status: r.status, ms: Date.now() - started };
  } catch (e) {
    return { ...site, ok: false, status: 0, ms: Date.now() - started, error: e?.name === 'TimeoutError' ? 'Timed out' : 'No answer' };
  }
}

export default async function handler(req, res) {
  if (!(await guard(req, res))) return;
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  let sites = DEFAULT_SITES;
  if (dbReady()) {
    try {
      const rows = await db('hp_settings?key=eq.sites&select=value');
      if (rows[0] && Array.isArray(rows[0].value) && rows[0].value.length) sites = rows[0].value;
    } catch {}
  }
  sites = sites
    .filter((s) => s && typeof s.url === 'string' && allowed(s.url))
    .slice(0, 15)
    .map((s) => ({ name: String(s.name || new URL(s.url).hostname).slice(0, 60), url: s.url }));
  send(res, 200, { checked: new Date().toISOString(), sites: await Promise.all(sites.map(check)) });
}
