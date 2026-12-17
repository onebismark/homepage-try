// Who is signed in (from the Cloudflare Access token), for the header.
import { guard, send, dbReady } from '../lib/server.js';

export default async function handler(req, res) {
  const claims = await guard(req, res);
  if (!claims) return;
  send(res, 200, { email: claims.email || '', expires: claims.exp || null, database: dbReady() });
}
