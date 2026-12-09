import { describe, expect, it } from 'vitest';
import { retryAfterMs } from '../server/ai/providers/openrouter';

describe('retryAfterMs (OpenRouter 429s)', () => {
  const now = 1_000_000;

  it('reads Retry-After seconds', () => {
    expect(retryAfterMs(new Headers({ 'retry-after': '7' }), '', now)).toBe(7000);
  });

  it('reads Retry-After HTTP dates', () => {
    const until = new Date(now + 7000).toUTCString();
    expect(retryAfterMs(new Headers({ 'retry-after': until }), '', now)).toBe(7000);
  });

  it('reads X-RateLimit-Reset (epoch ms) from the response', () => {
    expect(retryAfterMs(new Headers({ 'x-ratelimit-reset': String(now + 2500) }), '', now)).toBe(2500);
  });

  it('reads the reset time from the error body when the headers lack it', () => {
    const body = JSON.stringify({ error: { code: 429, message: 'Rate limit exceeded: free-models-per-min.', metadata: { headers: { 'X-RateLimit-Reset': String(now + 40_000) } } } });
    expect(retryAfterMs(new Headers(), body, now)).toBe(40_000);
  });

  it('gives up quietly on anything else', () => {
    expect(retryAfterMs(new Headers(), 'not json', now)).toBeUndefined();
    expect(retryAfterMs(new Headers({ 'x-ratelimit-reset': String(now - 5) }), '', now)).toBeUndefined();
  });
});
