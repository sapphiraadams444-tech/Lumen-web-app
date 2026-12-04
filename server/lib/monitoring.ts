import { env } from '../env';
import { log } from './log';

/**
 * Minimal Sentry reporter over the public "store" envelope endpoint (no SDK, keeps the
 * function small). Enabled only when SENTRY_DSN is set. Never sends request bodies or cookies.
 */
export function captureException(err: Error, context: Record<string, unknown> = {}) {
  // Never throw from the error path (e.g. when the configuration itself is what failed).
  let dsn: string | undefined;
  try {
    dsn = env().SENTRY_DSN;
  } catch {
    return;
  }
  if (!dsn) return;
  try {
    const u = new URL(dsn);
    const projectId = u.pathname.replace('/', '');
    const key = u.username;
    const endpoint = `${u.protocol}//${u.host}/api/${projectId}/store/?sentry_version=7&sentry_key=${key}`;
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        event_id: crypto.randomUUID().replace(/-/g, ''),
        timestamp: Date.now() / 1000,
        platform: 'node',
        level: 'error',
        environment: env().NODE_ENV,
        exception: { values: [{ type: err.name, value: err.message, stacktrace: undefined }] },
        extra: context,
      }),
    }).catch(() => undefined);
  } catch (e) {
    log.warn('monitoring.failed', { error: (e as Error).message });
  }
}
