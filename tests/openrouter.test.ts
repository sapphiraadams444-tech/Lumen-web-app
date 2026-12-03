import { afterEach, describe, expect, it, vi } from 'vitest';

// A fake key for this test only; the network call is stubbed, nothing leaves the machine.
process.env.OPENROUTER_API_KEY = 'test-openrouter-key';

const { openrouter } = await import('../server/ai/providers/openrouter');

const req = (signal = new AbortController().signal) => ({
  model: 'google/gemma-4-26b-a4b-it:free',
  system: 'Return JSON only.',
  messages: [{ role: 'user' as const, content: 'Hello' }],
  json: true,
  maxTokens: 100,
  temperature: 0.2,
  signal,
});

afterEach(() => vi.unstubAllGlobals());

describe('OpenRouter provider', () => {
  it('is configured from the server env and uses the configured model', () => {
    expect(openrouter.configured()).toBe(true);
    expect(openrouter.model('text')).toBe('google/gemma-4-26b-a4b-it:free');
  });

  it('sends an OpenAI-style request with the key in the header and reads the reply', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ choices: [{ message: { content: ' {"ok":true} ' } }], usage: { prompt_tokens: 12, completion_tokens: 3 } }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const res = await openrouter.call(req());
    expect(res).toEqual({ text: '{"ok":true}', inputTokens: 12, outputTokens: 3 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer test-openrouter-key');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('google/gemma-4-26b-a4b-it:free');
    expect(body.models).toEqual(['google/gemma-4-26b-a4b-it:free', 'google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-super-vl:free']);
    expect(body.messages[0]).toEqual({ role: 'system', content: 'Return JSON only.' });
    expect(body.response_format).toBeUndefined();
  });

  it('marks rate limits as retryable and upstream errors in a 200 body as failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('busy', { status: 429 })),
    );
    await expect(openrouter.call(req())).rejects.toMatchObject({ status: 429, retryable: true });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: { message: 'model overloaded', code: 503 } }), { status: 200 })),
    );
    await expect(openrouter.call(req())).rejects.toMatchObject({ status: 503, retryable: true });
  });
});
