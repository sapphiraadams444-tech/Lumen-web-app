import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { generate } from '../server/ai';
import { db, schema } from '../server/db/client';
import { ensureDatabase } from '../server/db/bootstrap';
import { resetEnvCache } from '../server/env';
import { take } from '../server/lib/rateLimit';
import { client } from './helpers';

beforeAll(async () => {
  await ensureDatabase();
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetEnvCache();
  const d = await db();
  await d.delete(schema.rateLimits);
});

const options = { userId: null, feature: 'test', promptVersion: 'test', system: 'Help the learner.', messages: [{ role: 'user' as const, content: 'Hello' }] };

function configureProvider(budget: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T12:00:10Z'));
  vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
  vi.stubEnv('AI_PROVIDER_ORDER', 'openrouter');
  vi.stubEnv('OPENROUTER_REQUESTS_PER_MINUTE', String(budget));
  resetEnvCache();
}

const success = () => new Response(JSON.stringify({ choices: [{ message: { content: 'Hello learner' } }] }));

describe('shared rate limits', () => {
  it('admits only the budget under concurrent requests and recovers in the next window', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T12:00:10Z'));
    const results = await Promise.all(Array.from({ length: 12 }, () => take('concurrent-test', 3, 60)));
    expect(results.filter(r => r.ok)).toHaveLength(3);
    expect(results.filter(r => !r.ok).every(r => r.retryAfterSeconds === 50)).toBe(true);
    expect((await take('other-learner', 3, 60)).ok).toBe(true);
    vi.setSystemTime(new Date('2026-12-09T12:01:00Z'));
    expect((await take('concurrent-test', 3, 60)).ok).toBe(true);
  });

  it('shares the AI burst limit across endpoints and keeps learners separate', async () => {
    vi.stubEnv('AI_USER_REQUESTS_PER_MINUTE', '2');
    resetEnvCache();
    const a = client();
    const b = client();
    expect((await a.post('/auth/register', { name: 'Ada', email: 'limit-a@example.com', password: 'learner-pass-11' })).status).toBe(201);
    expect((await b.post('/auth/register', { name: 'Bayo', email: 'limit-b@example.com', password: 'learner-pass-22' })).status).toBe(201);
    expect((await a.post('/ai/assistant', {})).status).toBe(422);
    expect((await a.post('/ai/tutor', {})).status).toBe(422);
    const blocked = await a.post('/ai/assistant', {});
    expect(blocked.status).toBe(429);
    expect(blocked.json.error.code).toBe('rate_limited');
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await b.post('/ai/assistant', {})).status).toBe(422);
  });

  it('returns busy without another provider call once the site budget is spent', async () => {
    configureProvider(1);
    const fetchMock = vi.fn(async () => success());
    vi.stubGlobal('fetch', fetchMock);
    expect((await generate(options)).text).toBe('Hello learner');
    await expect(generate(options)).rejects.toMatchObject({ status: 429, code: 'ai_busy', details: { retryAfterSeconds: expect.any(Number) } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('waits once for a short provider limit and counts the retry against the budget', async () => {
    configureProvider(2);
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('busy', { status: 429, headers: { 'retry-after': '0.01' } })).mockImplementation(async () => success());
    vi.stubGlobal('fetch', fetchMock);
    expect((await generate(options)).text).toBe('Hello learner');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await expect(generate(options)).rejects.toMatchObject({ status: 429, code: 'ai_busy' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports a long provider wait immediately and suppresses calls during cooldown', async () => {
    configureProvider(18);
    const fetchMock = vi.fn(async () => new Response('busy', { status: 429, headers: { 'retry-after': '30' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(generate(options)).rejects.toMatchObject({ status: 429, code: 'ai_busy', details: { retryAfterSeconds: 30 } });
    await expect(generate(options)).rejects.toMatchObject({ status: 429, code: 'ai_busy' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
