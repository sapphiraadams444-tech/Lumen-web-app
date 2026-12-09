import { env } from '../../env';
import { ProviderError, type AiProvider } from '../types';

/**
 * OpenRouter: one key for many models (including free ones), over its OpenAI-compatible
 * Chat Completions endpoint. The key is read on the server only (OPENROUTER_API_KEY).
 */
const REASONING_ROOM = 2000;

/** How long OpenRouter asked us to wait: Retry-After (seconds or HTTP date) or X-RateLimit-Reset (epoch ms). */
export function retryAfterMs(headers: Headers, body: string, now = Date.now()): number | undefined {
  const fromReset = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > now ? n - now : undefined;
  };
  const retryAfter = headers.get('retry-after');
  const after = Number(retryAfter);
  if (Number.isFinite(after) && after > 0) return after * 1000;
  if (retryAfter && !Number.isFinite(after)) {
    const until = Date.parse(retryAfter);
    if (Number.isFinite(until) && until > now) return until - now;
  }
  const reset = fromReset(headers.get('x-ratelimit-reset'));
  if (reset) return reset;
  try {
    const meta = (JSON.parse(body) as { error?: { metadata?: { headers?: Record<string, string> } } }).error?.metadata?.headers ?? {};
    return fromReset(meta['X-RateLimit-Reset'] ?? meta['x-ratelimit-reset']);
  } catch {
    return undefined;
  }
}

export const openrouter: AiProvider = {
  id: 'openrouter',
  configured: () => !!env().OPENROUTER_API_KEY,
  model: (kind) => (kind === 'vision' ? env().OPENROUTER_VISION_MODEL : env().OPENROUTER_MODEL),
  async call(req) {
    const last = req.messages.length - 1;
    const messages = [
      { role: 'system', content: req.system },
      ...req.messages.map((m, i) =>
        i === last && req.image
          ? {
              role: m.role,
              content: [
                { type: 'text', text: m.content },
                { type: 'image_url', image_url: { url: `data:${req.image.mimeType};base64,${req.image.data}` } },
              ],
            }
          : m,
      ),
    ];
    let res: Response;
    try {
      res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: req.signal,
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${env().OPENROUTER_API_KEY}`,
          // Optional attribution headers OpenRouter uses for its app listing.
          'HTTP-Referer': env().APP_URL,
          'X-Title': 'Lumen',
        },
        body: JSON.stringify({
          model: req.model,
          // OpenRouter routes to the next model in this list if one is rate-limited or unavailable.
          models: [
            req.model,
            ...env()
              .OPENROUTER_FALLBACK_MODELS.split(',')
              .map((m) => m.trim())
              .filter((m) => m && m !== req.model),
          ],
          messages,
          // Reasoning models (e.g. the Nemotron fallback) spend tokens thinking before they answer,
          // and OpenRouter counts those against max_tokens: leave room so the answer is not cut off.
          max_tokens: req.maxTokens + REASONING_ROOM,
          temperature: req.temperature,
          // Many free models reject response_format; JSON is requested in the prompt instead and
          // validated against the feature's schema by the AI layer (bad JSON → next provider).
          // Reasoning stays internal: Lumen only uses the final answer.
          reasoning: { exclude: true },
        }),
      });
    } catch (err) {
      throw new ProviderError(`openrouter network: ${(err as Error).name}`, 0, (err as Error).name !== 'AbortError');
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const wait = res.status === 429 ? retryAfterMs(res.headers, body) : undefined;
      throw new ProviderError(`openrouter ${res.status}: ${body.slice(0, 200)}`, res.status, res.status === 429 || res.status >= 500, wait);
    }
    const data = (await res.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string | null }; finish_reason?: string | null }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      error?: { message?: string; code?: number };
    };
    // OpenRouter can return 200 with an error object when the upstream model fails.
    if (data.error) throw new ProviderError(`openrouter upstream: ${data.error.message ?? 'error'}`.slice(0, 200), data.error.code ?? 502, true);
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new ProviderError(`openrouter empty response (${data.model ?? req.model}, finish: ${data.choices?.[0]?.finish_reason ?? 'none'})`, 502, true);
    return { text, inputTokens: data.usage?.prompt_tokens ?? 0, outputTokens: data.usage?.completion_tokens ?? 0 };
  },
};
