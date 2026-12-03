import { handle } from 'hono/vercel';
import { createApp } from '../server/app';

/**
 * Vercel Function: every /api/* request goes to the one Hono app (fewer cold starts than
 * one function per route). Node.js runtime: PGlite/Neon WebSocket pool and node:crypto need it.
 */
export const config = { runtime: 'nodejs', maxDuration: 30 };

const app = createApp();
export default handle(app);
