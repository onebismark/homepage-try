// GET /api/lock → how the lock (passphrase) screen looks: picture or letters, title, line
// under it and footer. Open to everyone, because the lock screen shows before sign-in, so it
// only ever returns these few display settings. You change them in edit mode on the homepage.
import { send, db, dbReady } from '../lib/server.js';

const DEFAULTS = { avatarText: 'LB', image: '', title: '', subtitle: 'Enter your passphrase to open your workspace', footer: 'Private · you stay signed in on this device until you log out' };
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const text = (v, max, d) => (typeof v === 'string' ? v.slice(0, max) : d);

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  let v = {};
  if (dbReady()) {
    try { const rows = await db('hp_settings?key=eq.lock&select=value'); v = (rows[0] && rows[0].value) || {}; } catch {}
  }
  send(res, 200, {
    avatarText: text(v.avatarText, 3, DEFAULTS.avatarText),
    image: typeof v.image === 'string' && v.image.length < 60000 && IMAGE.test(v.image) ? v.image : '',
    title: text(v.title, 60, DEFAULTS.title),
    subtitle: text(v.subtitle, 120, DEFAULTS.subtitle),
    footer: text(v.footer, 120, DEFAULTS.footer),
  });
}
