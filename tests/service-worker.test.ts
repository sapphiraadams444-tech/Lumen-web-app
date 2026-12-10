import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { isPageLoadFailure } from '../src/lib/pageLoad';

const origin = 'https://lumen.test';
const key = (request: string | Request) => typeof request === 'string' ? new URL(request, origin).href : request.url;

function serviceWorker() {
  const stores = new Map<string, Map<string, Response>>();
  const handlers = new Map<string, (event: any) => void>();
  const fetch = vi.fn(async () => new Response('new page', { headers: { 'content-type': 'text/html' } }));
  const update = vi.fn(async () => {});
  const skipWaiting = vi.fn(async () => {});
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const data = stores.get(name)!;
      return {
        match: async (request: string | Request) => data.get(key(request))?.clone(),
        put: async (request: string | Request, response: Response) => { data.set(key(request), response.clone()); },
        addAll: async (requests: string[]) => {
          const responses = await Promise.all(requests.map(() => fetch()));
          if (responses.some((response) => !response.ok)) throw new Error('incomplete install');
          requests.forEach((request, i) => data.set(key(request), responses[i]));
        },
      };
    },
    match: async (request: string | Request) => {
      for (const data of stores.values()) if (data.has(key(request))) return data.get(key(request))!.clone();
    },
  };
  const self = { location: { origin }, registration: { update }, clients: { claim: async () => {} }, skipWaiting,
    addEventListener: (name: string, listener: (event: any) => void) => handlers.set(name, listener) };
  const source = readFileSync('scripts/sw-template.js', 'utf8').replace('__VERSION__', 'current').replace('__PRECACHE__', JSON.stringify(['/index.html', '/assets/studio.js']));
  runInNewContext(source, { self, caches, fetch, Response, URL });
  const lifecycle = async (name: string) => {
    let pending: Promise<unknown>;
    handlers.get(name)!({ waitUntil: (promise: Promise<unknown>) => { pending = promise; } });
    await pending!;
  };
  const request = async (path: string, navigate = false) => {
    let response: Promise<Response>;
    const work: Promise<unknown>[] = [];
    handlers.get('fetch')!({ request: { url: origin + path, method: 'GET', mode: navigate ? 'navigate' : 'cors' },
      respondWith: (promise: Promise<Response>) => { response = promise; }, waitUntil: (promise: Promise<unknown>) => work.push(promise) });
    const result = await response!;
    await Promise.all(work);
    return result;
  };
  return { stores, caches, fetch, update, skipWaiting, lifecycle, request };
}

describe('versioned offline page files', () => {
  it('retains the previous installed build in creation order, not hash order', async () => {
    const sw = serviceWorker();
    await sw.caches.open('lumen-shell-zz-older');
    await sw.caches.open('lumen-shell-aa-previous');
    await sw.caches.open('lumen-mfr-v1');
    await sw.caches.open('lumen-shell-current');
    await sw.lifecycle('activate');
    expect([...sw.stores.keys()]).toEqual(['lumen-shell-aa-previous', 'lumen-mfr-v1', 'lumen-shell-current']);
  });

  it('keeps installed HTML paired with its downloaded chunks when an update exists', async () => {
    const sw = serviceWorker();
    const cache = await sw.caches.open('lumen-shell-current');
    await cache.put('/index.html', new Response('installed HTML'));
    const response = await sw.request('/studio', true);
    expect(await response.text()).toBe('installed HTML');
    expect(await (await cache.match('/index.html'))!.text()).toBe('installed HTML');
    expect(sw.fetch).not.toHaveBeenCalled();
    expect(sw.update).toHaveBeenCalledOnce();
  });

  it('serves a previous tab’s lazy studio chunk when the network is unavailable', async () => {
    const sw = serviceWorker();
    const old = await sw.caches.open('lumen-shell-previous');
    await old.put('/assets/studio-old.js', new Response('old studio', { headers: { 'content-type': 'text/javascript' } }));
    sw.fetch.mockRejectedValue(new Error('offline'));
    expect(await (await sw.request('/assets/studio-old.js')).text()).toBe('old studio');
    expect(sw.fetch).not.toHaveBeenCalled();
  });

  it('ignores a cached HTML fallback and recovers the real JavaScript', async () => {
    const sw = serviceWorker();
    const old = await sw.caches.open('lumen-shell-previous');
    await old.put('/assets/studio.js', new Response('<html>wrong</html>', { headers: { 'content-type': 'text/html' } }));
    sw.fetch.mockResolvedValue(new Response('studio code', { headers: { 'content-type': 'text/javascript' } }));
    expect(await (await sw.request('/assets/studio.js')).text()).toBe('studio code');
    sw.fetch.mockRejectedValue(new Error('offline'));
    expect(await (await sw.request('/assets/studio.js')).text()).toBe('studio code');
  });

  it('never caches a 200 HTML page as a missing JavaScript file', async () => {
    const sw = serviceWorker();
    expect((await sw.request('/assets/missing.js')).status).toBe(502);
    expect(await sw.caches.match('/assets/missing.js')).toBeUndefined();
  });

  it('cleans up an incomplete install and leaves the working build and model intact', async () => {
    const sw = serviceWorker();
    await sw.caches.open('lumen-shell-previous');
    await sw.caches.open('lumen-mfr-v1');
    sw.fetch.mockResolvedValue(new Response('missing chunk', { status: 404 }));
    await expect(sw.lifecycle('install')).rejects.toThrow('incomplete install');
    expect([...sw.stores.keys()]).toEqual(['lumen-shell-previous', 'lumen-mfr-v1']);
    expect(sw.skipWaiting).not.toHaveBeenCalled();
  });
});

describe('page load error messages', () => {
  it.each(['Failed to fetch dynamically imported module: /assets/studio.js', 'Importing a module script failed.', 'Loading chunk 3 failed', 'Unable to preload CSS for /assets/studio.css'])(
    'recognizes a page-file failure: %s', (message) => expect(isPageLoadFailure(new TypeError(message))).toBe(true),
  );
  it('does not label an unrelated programming error as a connection failure', () => {
    expect(isPageLoadFailure(new Error('Cannot read properties of undefined'))).toBe(false);
  });
});
