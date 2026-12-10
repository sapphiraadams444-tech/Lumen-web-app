/* Lumen service worker. GENERATED at build time from scripts/sw-template.js (precache list and version filled in). */
const VERSION = '__VERSION__';
const SHELL = `lumen-shell-${VERSION}`;
const MEDIA = 'lumen-media-v1';
const PRECACHE = __PRECACHE__;

// Install: store the whole app (every screen's code, fonts, icons) so it opens with no signal.
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const existed = (await caches.keys()).includes(SHELL);
      try {
        const cache = await caches.open(SHELL);
        await cache.addAll(PRECACHE);
        await self.skipWaiting();
      } catch (error) {
        // An incomplete install must not masquerade as the previous working version.
        if (!existed) await caches.delete(SHELL);
        throw error;
      }
    })(),
  );
});

// Activate: keep this version and the one before it (an open tab may still lazy-load an old chunk).
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // CacheStorage.keys() is in creation order. Version hashes are not chronological.
      const keys = (await caches.keys()).filter((k) => k.startsWith('lumen-shell-') && k !== SHELL);
      await Promise.all(keys.slice(0, -1).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

function usableAsset(request, response) {
  if (!response || !response.ok) return false;
  const path = new URL(request.url).pathname;
  const type = (response.headers.get('content-type') || '').split(';')[0].trim();
  if (/\.m?js$/.test(path)) return /^(application|text)\/(javascript|ecmascript)$/.test(type);
  if (path.endsWith('.css')) return type === 'text/css';
  return type !== 'text/html';
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL);
  const current = await cache.match(request, { ignoreSearch: false });
  if (usableAsset(request, current)) return current;
  const hit = await caches.match(request, { ignoreSearch: false });
  if (usableAsset(request, hit)) return hit;
  let res;
  try {
    res = await fetch(request);
  } catch {
    return Response.error();
  }
  if (res.ok && !usableAsset(request, res)) return new Response('', { status: 502 });
  if (res.ok && request.method === 'GET') {
    await cache.put(request, res.clone()).catch(() => undefined);
  }
  return res;
}

/** Keep the HTML and page chunks from the same installed build, including offline. */
async function appShell(event) {
  const cache = await caches.open(SHELL);
  const cached = (await cache.match('/index.html')) || (await caches.match('/index.html'));
  // A new worker atomically installs its HTML AND chunks. Replacing just this HTML
  // with the next deploy's page can strand an offline tab with missing page files.
  event.waitUntil(self.registration.update().catch(() => undefined));
  if (cached) {
    return cached;
  }
  return (await fetch('/index.html', { cache: 'no-store' }).catch(() => null)) || new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain' } });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // API responses are private and live: never cached here (the app keeps its own offline copy in IndexedDB).
  if (url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    event.respondWith(appShell(event));
    return;
  }
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/favicon.svg'
  ) {
    event.respondWith(cacheFirst(req));
    return;
  }
  // Downloaded lesson media.
  event.respondWith(
    caches
      .open(MEDIA)
      .then((c) => c.match(req))
      .then((hit) => hit || fetch(req))
      // No signal and not downloaded: a clean network error for the page, not an uncaught rejection here.
      .catch(() => Response.error()),
  );
});

/* ── Background sync: send queued progress even if the app was closed before the signal came back. ── */

function idbOpen() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('lumen');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function idbAll(db, store) {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(store)) return resolve([]);
    const r = db.transaction(store, 'readonly').objectStore(store).getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function idbDelete(db, store, keys) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    keys.forEach((k) => tx.objectStore(store).delete(k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function pushOutbox() {
  // An open tab does the sync itself (it also refreshes the screen).
  const tabs = await self.clients.matchAll({ type: 'window' });
  if (tabs.length) {
    tabs.forEach((c) => c.postMessage({ type: 'lumen-sync' }));
    return;
  }
  const session = await fetch('/api/auth/session', { credentials: 'same-origin' }).then((r) => r.json());
  const email = session && session.user && session.user.email;
  if (!email) return; // signed out: the work stays queued for when they log in
  const db = await idbOpen();
  // Only this learner's queued work is sent with this learner's session.
  const queued = (await idbAll(db, 'outbox'))
    .filter((q) => q.account === email)
    .sort((a, b) => a.seq - b.seq)
    .slice(0, 200);
  if (!queued.length) return;
  const res = await fetch('/api/sync/push', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ops: queued.map((q) => q.op) }),
  });
  if (!res.ok) throw new Error(`sync ${res.status}`); // the browser retries later
  const { results } = await res.json();
  const retry = new Set(results.filter((r) => r.reason === 'server_error_retry').map((r) => r.id));
  await idbDelete(
    db,
    'outbox',
    queued.filter((q) => !retry.has(q.id)).map((q) => q.id),
  );
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'lumen-sync') event.waitUntil(pushOutbox());
});
