/**
 * The one way the browser talks to the Lumen API. Cookies carry the session (httpOnly);
 * no token or secret is ever stored in JavaScript. Every call has a timeout so a weak
 * 3G connection fails fast into the offline path instead of hanging.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

/** No response at all: offline, DNS failure, timeout. Callers fall back to local data. */
export class NetworkError extends Error {
  constructor(public reason: 'offline' | 'timeout' | 'failed') {
    super(`network ${reason}`);
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export async function apiFetch(path: string, opts: Options = {}): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new NetworkError('offline');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), opts.timeoutMs ?? 15_000);
  opts.signal?.addEventListener('abort', () => controller.abort('aborted'));
  try {
    return await fetch(`/api${path}`, {
      method: opts.method ?? 'GET',
      credentials: 'same-origin',
      headers: { ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}), ...opts.headers },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new NetworkError(controller.signal.aborted && controller.signal.reason === 'timeout' ? 'timeout' : 'failed');
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const res = await apiFetch(path, opts);
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // The server answered but not with our JSON. An error status (a host 404/500 page) is a server
    // problem, not "you're offline"; a 200 HTML page is a captive portal or proxy: no real connection.
    if (!res.ok) throw new ApiError(res.status, 'server_unavailable', res.statusText || 'Server error');
    throw new NetworkError('failed');
  }
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'http_error', err?.message ?? res.statusText, err?.details);
  }
  return data as T;
}

export const isNetworkError = (e: unknown): e is NetworkError => e instanceof NetworkError;
