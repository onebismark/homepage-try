// Gate in front of every page and file. Without a valid sign-in cookie, pages go to
// /login and API calls get 401. The login page and the few files it needs stay open.
import { readSession, cookieFrom } from './lib/session.js';

export const config = {
  matcher: '/((?!login$|login\\.html$|login\\.js$|style\\.css$|api/login$|api/lock$|robots\\.txt$|manifest\\.json$|icon\\.svg$|sw\\.js$|loadbar\\.js$|icons/.*).*)',
};

export default async function middleware(request) {
  const session = await readSession(cookieFrom(request.headers.get('cookie')), process.env);
  if (session) return; // signed in: carry on
  const url = new URL(request.url);
  const noStore = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive' };
  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Not signed in' }), { status: 401, headers: { ...noStore, 'content-type': 'application/json' } });
  }
  const next = url.pathname === '/' ? '' : `?next=${encodeURIComponent(url.pathname + url.search)}`;
  return new Response(null, { status: 302, headers: { ...noStore, location: `/login${next}` } });
}
