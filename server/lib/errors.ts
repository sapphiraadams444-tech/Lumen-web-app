/** Errors with an HTTP status and a stable machine code the client can switch on. */
export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 402 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 502 | 503,
    public code: string,
    message?: string,
    public details?: unknown,
  ) {
    super(message ?? code);
  }
}

export const badRequest = (code: string, msg?: string, details?: unknown) => new HttpError(400, code, msg, details);
export const unauthorized = () => new HttpError(401, 'unauthorized', 'Please log in.');
export const forbidden = () => new HttpError(403, 'forbidden', 'You do not have access to this.');
export const notFound = (what = 'resource') => new HttpError(404, 'not_found', `${what} not found`);
