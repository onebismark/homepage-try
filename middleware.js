// Gate in front of every page and file. Only requests that came through Cloudflare Access
// (home.lordbismark.me) get in; the vercel.app address and anything else get a plain "private" page.
import { verifyAccess, tokenFrom } from './lib/access.js';

export const config = { matcher: '/((?!robots\\.txt$).*)' };

export default async function middleware(request) {
  const claims = await verifyAccess(tokenFrom((name) => request.headers.get(name)), process.env);
  if (claims) return; // carry on to the page
  return new Response('This page is private.\n', {
    status: 401,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow, noarchive',
    },
  });
}
