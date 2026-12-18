// POST /api/logout → removes the sign-in cookie from this browser.
import { send, sameSiteJson, isSecure } from '../lib/server.js';
import { clearCookie } from '../lib/session.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!sameSiteJson(req, res)) return;
  res.setHeader('set-cookie', clearCookie(isSecure(req)));
  return send(res, 200, { ok: true });
}
