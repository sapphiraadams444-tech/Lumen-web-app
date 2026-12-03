import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Local development only: reads .env.local then .env into process.env. Variables that are
 * already set (for example by Vercel or the shell) always win. Vercel never needs these files.
 */
export function loadLocalEnv(root = process.cwd()) {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(root, name);
    if (!existsSync(file)) continue;
    const vars = parseEnv(readFileSync(file, 'utf8'));
    for (const [k, v] of Object.entries(vars)) {
      if (process.env[k] === undefined && v !== '') process.env[k] = v;
    }
  }
}
