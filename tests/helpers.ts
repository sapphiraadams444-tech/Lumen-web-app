import { createApp } from '../server/app';

/** A tiny cookie-keeping client around app.request(), one per simulated browser. */
export function client() {
  const app = createApp();
  let cookie = '';
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(`http://localhost/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        origin: 'http://localhost',
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) {
      const m = /lumen_session=([^;]*)/.exec(set);
      if (m) cookie = m[1] ? `lumen_session=${m[1]}` : '';
    }
    const text = await res.text();
    let json: any;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, json, headers: res.headers };
  };
  return {
    get: (p: string, h?: Record<string, string>) => call('GET', p, undefined, h),
    post: (p: string, b?: unknown) => call('POST', p, b ?? {}),
    patch: (p: string, b: unknown) => call('PATCH', p, b),
    put: (p: string, b: unknown) => call('PUT', p, b),
    del: (p: string, b?: unknown) => call('DELETE', p, b),
  };
}

export const today = () => new Date().toISOString().slice(0, 10);
let n = 0;
export const opBase = () => ({ id: crypto.randomUUID(), at: new Date(Date.now() + n++).toISOString(), day: today() });
