/* Keeps a copy of this page so it opens without a connection.
   The network comes first. If the whole page has not arrived after a short wait, the copy is
   used and the download goes on in the background, so the next visit has the new version. */
'use strict';
const CACHE = 'ccarf-tutor-v1';
const FILES = ['./', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const WAIT = 3000;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  // Other sites can share this address (name.github.io), so remove only our own old copies.
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(n => n.startsWith('ccarf-tutor-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url), scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const name = url.pathname.slice(scope.pathname.length);
  const isPage = name === '' || name === 'index.html';
  if (!isPage && !FILES.includes(name)) return;
  event.respondWith(serve(event, isPage ? scope.href : url.origin + url.pathname));
});

async function serve(event, address) {
  const cache = await caches.open(CACHE);
  const copy = await cache.match(address);
  const fresh = fetch(address, { cache: 'no-cache' }).then(async response => {
    if (!response.ok) throw new Error('status ' + response.status);
    const tag = response.headers.get('etag');
    if (copy && tag && tag === copy.headers.get('etag')) {
      if (response.body) response.body.cancel().catch(() => {});
      return copy;
    }
    // put() ends when the whole file has arrived. A full storage must not stop the page.
    try { await cache.put(address, response.clone()); } catch { /* no copy this time */ }
    return response;
  });
  if (!copy) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return Promise.race([fresh, new Promise(done => { setTimeout(done, WAIT, copy); })]).catch(() => copy);
}
