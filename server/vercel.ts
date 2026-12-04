import { getRequestListener } from '@hono/node-server';
import { createApp } from './app';

/**
 * Vercel Function entry. scripts/vercel-output.mjs bundles this file (and everything it imports)
 * into one ES module, so Node never has to resolve the source's extensionless imports, and routes
 * every /api/* path (any depth) to it. Node.js runtime: the Neon WebSocket pool and node:crypto need it.
 */
const app = createApp();
export default getRequestListener(app.fetch);
