// Gate in front of every page and file.
// • Not signed in: pages go to /login and API calls get 401. Only the login page and the few
//   public files it needs (styles, icons, the lock-screen look) load.
// • Signed in: opening /login takes you straight back to your workspace, so the lock screen
//   never shows while you are signed in. Only the Log out button signs you out.
import { readSession, cookieFrom } from './lib/session.js';

export const config = {
  matcher: '/((?!login\\.js$|style\\.css$|api/login$|api/lock$|robots\\.txt$|manifest\\.json$|icon\\.svg$|sw\\.js$|loadbar\\.js$|icons/.*).*)',
};

const noStore = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive' };
const isLogin = (p) => p === '/login' || p === '/login.html';

// Only send people to a page on this site (never to another site through ?next=).
function safeNext(raw) {
  const n = String(raw || '/');
  return /^\/(?!\/)[^\s\\]*$/.test(n) && !isLogin(n.split('?')[0]) ? n : '/';
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const session = await readSession(cookieFrom(request.headers.get('cookie')), process.env);

  if (isLogin(url.pathname)) {
    if (!session) return; // show the lock screen
    return new Response(null, { status: 302, headers: { ...noStore, location: safeNext(url.searchParams.get('next')) } });
  }

  if (session) return; // signed in: carry on

  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Not signed in' }), { status: 401, headers: { ...noStore, 'content-type': 'application/json' } });
  }
  const next = url.pathname === '/' ? '' : `?next=${encodeURIComponent(url.pathname + url.search)}`;
  return new Response(null, { status: 302, headers: { ...noStore, location: `/login${next}` } });
}
