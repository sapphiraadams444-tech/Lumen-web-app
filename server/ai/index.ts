import { and, eq, gte, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { db, schema } from '../db/client';
import { env } from '../env';
import { HttpError } from '../lib/errors';
import { log } from '../lib/log';
import { gemini } from './providers/gemini';
import { openai } from './providers/openai';
import { openrouter } from './providers/openrouter';
import { ProviderError, type AiImage, type AiMessage, type AiProvider } from './types';

/**
 * The single entry point for model calls. Nothing else in the codebase talks to a provider.
 * Responsibilities: provider routing + fallback, timeouts, retries, structured JSON with
 * schema validation, per-user daily limits, and usage/cost logging to ai_usage.
 */

const PROVIDERS: Record<string, AiProvider> = { openai, gemini, openrouter };

/** USD per 1M tokens [input, output], for cost estimates only. Update when prices change. */
const PRICES: Record<string, [number, number]> = {
  'gpt-4o-mini': [0.15, 0.6],
  'gpt-4.1-mini': [0.4, 1.6],
  'gpt-4o': [2.5, 10],
  'gemini-2.5-flash': [0.3, 2.5],
  'gemini-2.0-flash': [0.1, 0.4],
};

export function aiConfigured(): boolean {
  return providerOrder().length > 0;
}

function providerOrder(): AiProvider[] {
  return env()
    .AI_PROVIDER_ORDER.split(',')
    .map((s) => PROVIDERS[s.trim()])
    .filter((p): p is AiProvider => !!p && p.configured());
}

export interface GenerateOptions<T> {
  userId: string | null;
  feature: string;
  promptVersion: string;
  system: string;
  messages: AiMessage[];
  /** Zod schema: the model must return JSON matching it, otherwise the next provider is tried. */
  schema?: z.ZodType<T>;
  maxTokens?: number;
  temperature?: number;
  image?: AiImage;
}

export interface GenerateResult<T> {
  data: T;
  text: string;
  provider: string;
  model: string;
}

async function enforceLimits(userId: string) {
  const d = await db();
  const since = new Date(Date.now() - 86_400_000);
  const [row] = await d
    .select({ n: sql<number>`count(*)::int`, tokens: sql<number>`coalesce(sum(${schema.aiUsage.inputTokens} + ${schema.aiUsage.outputTokens}), 0)::int` })
    .from(schema.aiUsage)
    .where(and(eq(schema.aiUsage.userId, userId), gte(schema.aiUsage.createdAt, since)));
  const e = env();
  if ((row?.n ?? 0) >= e.AI_DAILY_REQUESTS_PER_USER || (row?.tokens ?? 0) >= e.AI_DAILY_TOKENS_PER_USER) {
    throw new HttpError(429, 'ai_daily_limit', 'You have reached today’s AI limit. Lessons, notes and offline practice still work.');
  }
}

async function recordUsage(entry: typeof schema.aiUsage.$inferInsert) {
  try {
    const d = await db();
    await d.insert(schema.aiUsage).values(entry);
  } catch (err) {
    log.error('ai.usage_write_failed', { error: (err as Error).message });
  }
}

function parseJson<T>(text: string, s: z.ZodType<T>): T {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '');
  let value: unknown;
  try {
    value = JSON.parse(cleaned);
  } catch {
    // Some models (often free ones without a JSON mode) add a sentence around the object.
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('model reply is not JSON');
    value = JSON.parse(cleaned.slice(start, end + 1));
  }
  return s.parse(value);
}

export async function generate<T = string>(opts: GenerateOptions<T>): Promise<GenerateResult<T>> {
  const providers = providerOrder();
  if (!providers.length) throw new HttpError(503, 'ai_unavailable', 'AI is not configured on this server.');
  if (opts.userId) await enforceLimits(opts.userId);

  const errors: string[] = [];
  for (const p of providers) {
    const model = p.model(opts.image ? 'vision' : 'text');
    for (let attempt = 0; attempt < 2; attempt++) {
      const started = Date.now();
      try {
        const res = await p.call({
          model,
          system: opts.system,
          messages: opts.messages,
          json: !!opts.schema,
          maxTokens: opts.maxTokens ?? 600,
          temperature: opts.temperature ?? 0.3,
          image: opts.image,
          signal: AbortSignal.timeout(env().AI_TIMEOUT_MS),
        });
        const [pin, pout] = PRICES[model] ?? [0, 0];
        await recordUsage({
          userId: opts.userId,
          feature: opts.feature,
          provider: p.id,
          model,
          promptVersion: opts.promptVersion,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costMicros: Math.round(res.inputTokens * pin + res.outputTokens * pout),
          latencyMs: Date.now() - started,
          status: 'ok',
        });
        const data = opts.schema ? parseJson(res.text, opts.schema) : (res.text as unknown as T);
        return { data, text: res.text, provider: p.id, model };
      } catch (err) {
        const pe = err instanceof ProviderError ? err : null;
        const timeout = (err as Error).name === 'TimeoutError' || (err as Error).name === 'AbortError';
        await recordUsage({
          userId: opts.userId,
          feature: opts.feature,
          provider: p.id,
          model,
          promptVersion: opts.promptVersion,
          latencyMs: Date.now() - started,
          status: timeout ? 'timeout' : 'error',
          error: (err as Error).message.slice(0, 300),
        });
        errors.push(`${p.id}: ${(err as Error).message.slice(0, 120)}`);
        // Retry the same provider once for transient errors; otherwise move to the next provider.
        if (pe?.retryable && attempt === 0) {
          await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
          continue;
        }
        break;
      }
    }
  }
  log.warn('ai.all_providers_failed', { feature: opts.feature, errors });
  throw new HttpError(502, 'ai_failed', 'The AI service is not responding right now.');
}

export async function usageSummary(days = 7) {
  const d = await db();
  const since = new Date(Date.now() - days * 86_400_000);
  return d
    .select({
      feature: schema.aiUsage.feature,
      provider: schema.aiUsage.provider,
      status: schema.aiUsage.status,
      requests: sql<number>`count(*)::int`,
      tokens: sql<number>`coalesce(sum(${schema.aiUsage.inputTokens} + ${schema.aiUsage.outputTokens}),0)::int`,
      costUsd: sql<number>`round(coalesce(sum(${schema.aiUsage.costMicros}),0) / 1000000.0, 4)::float`,
      p95LatencyMs: sql<number>`coalesce(percentile_cont(0.95) within group (order by ${schema.aiUsage.latencyMs}), 0)::int`,
    })
    .from(schema.aiUsage)
    .where(gte(schema.aiUsage.createdAt, since))
    .groupBy(schema.aiUsage.feature, schema.aiUsage.provider, schema.aiUsage.status);
}
