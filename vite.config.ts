import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { serviceWorker } from './scripts/vite-sw-plugin';
import { loadLocalEnv } from './server/loadEnv';

/**
 * Runs the API (server/app.ts) inside the Vite dev server, so one `npm run dev` serves the
 * app and /api on the same origin. Server code is loaded through Vite's SSR loader and
 * reloads on change. In production the same app runs as a Vercel Function (api/).
 */
function devApi(): Plugin {
  return {
    name: 'lumen-dev-api',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      loadLocalEnv(server.config.root);
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        try {
          const { getRequestListener } = await import('@hono/node-server');
          const mod = (await server.ssrLoadModule('/server/app.ts')) as typeof import('./server/app');
          const listener = getRequestListener(mod.createApp().fetch);
          await listener(req, res);
        } catch (err) {
          server.ssrFixStacktrace(err as Error);
          next(err);
        }
      });
    },
  };
}

/**
 * Makes the built dist/index.html work when opened directly via file:// (double-click)
 * as well as over HTTP(S): classic <script defer> without type="module" or crossorigin,
 * and relative ./ paths for public assets.
 */
function fileProtocolHtml(): Plugin {
  return {
    name: 'lumen-file-protocol-html',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html) {
      return html
        .replace(/<script\s+type="module"\s+crossorigin\s+src="([^"]+)"\s*><\/script>/g, '<script defer src="$1"></script>')
        .replace(/<link\s+rel="stylesheet"\s+crossorigin\s+href="([^"]+)"\s*\/?>/g, '<link rel="stylesheet" href="$1">')
        .replace(/(href|src)="\/(?!\/)/g, '$1="./');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), devApi(), serviceWorker(), fileProtocolHtml()],
  // ES-module workers: the handwriting worker (src/features/studio/mfr) imports onnxruntime-web.
  worker: { format: 'es' },
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
      },
    },
  },
  server: {
    host: true, // lets you open the dev server from a phone on the same Wi-Fi
  },
  ssr: {
    // PGlite ships WASM + data files that must load from node_modules, not be bundled.
    external: ['@electric-sql/pglite', '@neondatabase/serverless', 'ws'],
  },
});
