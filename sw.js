// Offline support for My Workspace.
// • The page and its files are kept on this device, so the app still opens without internet.
// • Your notes and to-dos are not stored here: the page keeps those itself and syncs them.
// • Nothing private is cached for someone who is signed out, and logging out clears the cache.
const VERSION = 'v1';
const SHELL = `hp-shell-${VERSION}`;
const PAGES = 'hp-pages';
const FILES = [
  '/style.css', '/script.js', '/data.js', '/workspace.js', '/page.js', '/icons.js', '/loadbar.js',
  '/login', '/login.js', '/manifest.json', '/icon.svg',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/favicon-32.png', '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => Promise.all(FILES.map((f) =>
    fetch(f, { credentials: 'same-origin', redirect: 'manual' })
      .then((r) => (r.ok && r.type !== 'opaqueredirect' ? c.put(f, r) : null))
      .catch(() => null)))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('hp-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
  if (event.data === 'logout') event.waitUntil(Promise.all([caches.delete(PAGES), caches.delete(SHELL)]));
});

const usable = (r) => r && r.ok && r.type === 'basic' && !r.redirected;

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // fonts and others: the browser handles them
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return; // always live

  // Pages: try the network first; offline, show the copy kept on this device.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (usable(res) && (url.pathname === '/' || url.pathname === '/index.html')) {
          const cache = await caches.open(PAGES);
          cache.put('/', res.clone());
        }
        return res;
      } catch {
        const cached = (await caches.match('/', { cacheName: PAGES })) || (await caches.match('/login', { cacheName: SHELL }));
        return cached || new Response('<!doctype html><meta name=viewport content="width=device-width"><title>Offline</title><body style="font-family:system-ui;background:#0A0E1A;color:#E8ECFF;display:grid;place-items:center;height:100vh;margin:0"><p>You are offline. Connect to the internet and try again.</p>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Files: get the latest from the network (so the page and its files always match after an
  // update); if the network fails or takes more than 4 seconds, use the copy on this device.
  event.respondWith((async () => {
    const cache = await caches.open(SHELL);
    const net = fetch(req).then((res) => { if (usable(res)) cache.put(req, res.clone()); return res; });
    const slow = new Promise((r) => setTimeout(r, 4000, null));
    try {
      const first = await Promise.race([net, slow]);
      if (first) return first;
      return (await cache.match(req, { ignoreSearch: true })) || (await net);
    } catch {
      return (await cache.match(req, { ignoreSearch: true })) || new Response('', { status: 504 });
    }
  })());
});
