// GET /api/me → sign-in details. Also renews the cookie once a day while you use the site,
// so you stay signed in as long as you keep coming back within 30 days.
import { guard, send, dbReady, isSecure } from '../lib/server.js';
import { makeSession, sessionCookie, SESSION_DAYS } from '../lib/session.js';

export default async function handler(req, res) {
  const session = await guard(req, res);
  if (!session) return;
  let expires = session.exp;
  if (Date.now() / 1000 - session.iat > 86400) {
    res.setHeader('set-cookie', sessionCookie(await makeSession(process.env), isSecure(req)));
    expires = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  }
  send(res, 200, { expires, database: dbReady() });
}
