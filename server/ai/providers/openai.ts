import { env } from '../../env';
import { ProviderError, type AiProvider } from '../types';

/** OpenAI Chat Completions over fetch (no SDK: smaller cold starts, one code path for both providers). */
export const openai: AiProvider = {
  id: 'openai',
  configured: () => !!env().OPENAI_API_KEY,
  model: (kind) => (kind === 'vision' ? env().OPENAI_VISION_MODEL : env().OPENAI_MODEL),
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
                { type: 'image_url', image_url: { url: `data:${req.image.mimeType};base64,${req.image.data}`, detail: 'high' } },
              ],
            }
          : m,
      ),
    ];
    let res: Response;
    try {
      res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal: req.signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${env().OPENAI_API_KEY}` },
        body: JSON.stringify({
          model: req.model,
          messages,
          max_tokens: req.maxTokens,
          temperature: req.temperature,
          ...(req.json ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
    } catch (err) {
      throw new ProviderError(`openai network: ${(err as Error).name}`, 0, (err as Error).name !== 'AbortError');
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ProviderError(`openai ${res.status}: ${body.slice(0, 200)}`, res.status, res.status === 429 || res.status >= 500);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new ProviderError('openai empty response', 502, true);
    return { text, inputTokens: data.usage?.prompt_tokens ?? 0, outputTokens: data.usage?.completion_tokens ?? 0 };
  },
};
