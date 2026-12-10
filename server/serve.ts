/**
 * Production-like local server: the built app (dist/) and the API on one origin, like Vercel.
 * Used for the offline/PWA test (the service worker only registers in production builds) and
 * for the load test. `npm run build && npm start` → http://localhost:4173
 */
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { createApp } from './app';
import { loadLocalEnv } from './loadEnv';

loadLocalEnv();
// PGlite is single-process: keep this server's local database apart from `npm run dev`'s.
process.env.PGLITE_DIR ??= '.data/pglite-start';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(here, '../dist');
const PORT = Number(process.env.PORT ?? 4173);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt; charset=utf-8',
};

/** Same caching rules as vercel.json: hashed assets forever, the shell and service worker never. */
function cacheControl(rel: string) {
  if (rel.startsWith('assets/') || rel.startsWith('fonts/')) return 'public, max-age=31536000, immutable';
  if (rel === 'sw.js' || rel === 'index.html' || rel.endsWith('.webmanifest')) return 'no-cache';
  return 'public, max-age=3600';
}

async function file(rel: string) {
  const full = path.resolve(DIST, rel);
  if (!full.startsWith(DIST)) return null; // no path traversal
  try {
    const s = await stat(full);
    if (!s.isFile()) return null;
    return { body: await readFile(full), type: TYPES[path.extname(full)] ?? 'application/octet-stream', rel };
  } catch {
    return null;
  }
}

const api = createApp();
const site = new Hono();
site.all('/api/*', (c) => api.fetch(c.req.raw));
site.get('*', async (c) => {
  const rel = decodeURIComponent(new URL(c.req.url).pathname).replace(/^\/+/, '');
  // Missing code/model files are real 404s, never HTML cached as a JS/WASM asset.
  const asset = rel && (await file(rel));
  if (!asset && /^(assets|fonts|icons|models)\//.test(rel)) return c.notFound();
  const hit = asset || (await file('index.html'));
  if (!hit) return c.text('Run `npm run build` first.', 500);
  return new Response(new Uint8Array(hit.body), { headers: { 'Content-Type': hit.type, 'Cache-Control': cacheControl(hit.rel) } });
});

serve({ fetch: site.fetch, port: PORT }, (info) => {
  console.log(`Lumen running at http://localhost:${info.port} (database: ${process.env.DATABASE_URL ? 'Neon' : 'local PGlite'})`);
});
