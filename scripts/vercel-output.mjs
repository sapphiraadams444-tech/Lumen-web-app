/**
 * Writes Vercel's prebuilt output (Build Output API v3) after `vite build`:
 *   .vercel/output/static            the app (dist/)
 *   .vercel/output/functions/api.func the API, bundled into one ES module with esbuild
 *   .vercel/output/config.json       routing and headers (replaces vercel.json rewrites/headers)
 *
 * Why: Vercel compiles api/*.ts file by file, and with "type": "module" Node cannot resolve the
 * server's extensionless imports, so the function crashed on load. Its file-based routing also
 * did not send nested paths (/api/auth/register) to a [[...route]] file. One bundle + one route fixes both.
 */
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.vercel', 'output');
const fn = path.join(out, 'functions', 'api.func');

if (!existsSync(path.join(root, 'dist', 'index.html'))) throw new Error('Run `vite build` first: dist/index.html is missing');
rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });

// The handwriting model is served from R2/CDN in production (VITE_MFR_MODEL_URL) if it is large; copied as-is otherwise.
cpSync(path.join(root, 'dist'), path.join(out, 'static'), { recursive: true });

await build({
  entryPoints: [path.join(root, 'server', 'vercel.ts')],
  outfile: path.join(fn, 'index.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: 'linked',
  legalComments: 'none',
  // PGlite is only loaded when DATABASE_URL is unset (local dev); ws's native add-ons are optional.
  external: ['@electric-sql/pglite', 'bufferutil', 'utf-8-validate'],
  // Some bundled CommonJS dependencies call require() for Node built-ins.
  banner: { js: "import { createRequire as __lumenRequire } from 'node:module'; const require = __lumenRequire(import.meta.url);" },
  logLevel: 'warning',
});
writeFileSync(path.join(fn, 'package.json'), JSON.stringify({ type: 'module' }));
writeFileSync(
  path.join(fn, '.vc-config.json'),
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 30 }, null, 2),
);

const immutable = { 'Cache-Control': 'public, max-age=31536000, immutable' };
writeFileSync(
  path.join(out, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        {
          src: '/(.*)',
          headers: { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' },
          continue: true,
        },
        { src: '/assets/(.*)', headers: immutable, continue: true },
        { src: '/fonts/(.*)', headers: immutable, continue: true },
        { src: '/sw\\.js', headers: { 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' }, continue: true },
        { src: '/manifest\\.webmanifest', headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' }, continue: true },
        // Every API path, at any depth, goes to the one function (it sees the original URL).
        { src: '^/api(?:/.*)?$', dest: '/api' },
        { handle: 'filesystem' },
        // Missing files under these folders are real 404s, not the app page.
        { src: '^/(?:assets|fonts|icons|models)/.*$', status: 404 },
        // Single-page app: every other path is a screen in the app.
        { src: '/(.*)', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
);
console.log('Vercel output written to .vercel/output');
