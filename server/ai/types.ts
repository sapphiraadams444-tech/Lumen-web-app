export interface AiMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiImage {
  /** Base64 without the data: prefix. */
  data: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
}

export interface ProviderRequest {
  model: string;
  system: string;
  messages: AiMessage[];
  json: boolean;
  maxTokens: number;
  temperature: number;
  image?: AiImage;
  signal: AbortSignal;
}

export interface ProviderResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public status: number,
    /** Worth retrying on the same provider (rate limit, overload, network). */
    public retryable: boolean,
    /** When the provider said how long to wait (rate limits). */
    public retryAfterMs?: number,
  ) {
    super(message);
  }
}

export interface AiProvider {
  id: 'openai' | 'gemini' | 'openrouter';
  configured(): boolean;
  model(kind: 'text' | 'vision'): string;
  call(req: ProviderRequest): Promise<ProviderResponse>;
}
