import { env } from '../../env';
import { ProviderError, type AiProvider } from '../types';

/** Google Gemini generateContent over fetch. */
export const gemini: AiProvider = {
  id: 'gemini',
  configured: () => !!env().GEMINI_API_KEY,
  model: () => env().GEMINI_MODEL,
  async call(req) {
    const last = req.messages.length - 1;
    const contents = req.messages.map((m, i) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }, ...(i === last && req.image ? [{ inlineData: { mimeType: req.image.mimeType, data: req.image.data } }] : [])],
    }));
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:generateContent`, {
        method: 'POST',
        signal: req.signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env().GEMINI_API_KEY! },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents,
          generationConfig: {
            maxOutputTokens: req.maxTokens,
            temperature: req.temperature,
            ...(req.json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      });
    } catch (err) {
      throw new ProviderError(`gemini network: ${(err as Error).name}`, 0, (err as Error).name !== 'AbortError');
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ProviderError(`gemini ${res.status}: ${body.slice(0, 200)}`, res.status, res.status === 429 || res.status >= 500);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text) throw new ProviderError(`gemini empty response (${data.candidates?.[0]?.finishReason ?? 'none'})`, 502, true);
    return { text, inputTokens: data.usageMetadata?.promptTokenCount ?? 0, outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0 };
  },
};
