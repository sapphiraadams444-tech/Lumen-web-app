import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

/**
 * Generates /sw.js at build time: the template in scripts/sw-template.js plus the list of
 * every built file (all route chunks, CSS) and public file (fonts, icons, manifest) to
 * precache, and a version hash so a new deploy replaces the old cache.
 */
export function serviceWorker(): Plugin {
  const root = path.resolve(import.meta.dirname, '..');
  return {
    name: 'lumen-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const publicDir = path.join(root, 'public');
      const walk = (dir: string): string[] =>
        fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
      const publicFiles = walk(publicDir)
        .map((f) => '/' + path.relative(publicDir, f).split(path.sep).join('/'))
        // The handwriting model is an optional download (see src/features/studio/mfr), never precached.
        .filter((f) => !f.startsWith('/_') && !f.startsWith('/models/') && !f.startsWith('/media/') && f !== '/sw.js' && !f.includes('apple-touch-icon'));
      const built = Object.keys(bundle)
        .filter((f) => !f.endsWith('.map') && !f.endsWith('.wasm') && f !== 'index.html')
        .map((f) => `/${f}`);
      const list = ['/index.html', ...built, ...publicFiles];
      const template = fs.readFileSync(path.join(root, 'scripts/sw-template.js'), 'utf8');
      const version = createHash('sha256').update(template).update(list.join('\n')).digest('hex').slice(0, 12);
      const source = template
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(list, null, 0));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
