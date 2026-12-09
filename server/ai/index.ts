import { and, eq, gte, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { db, schema } from '../db/client';
import { env } from '../env';
import { HttpError } from '../lib/errors';
import { log } from '../lib/log';
import { take } from '../lib/rateLimit';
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
    // Only answered calls count: retries and provider failures are not the learner's fault.
    .where(and(eq(schema.aiUsage.userId, userId), eq(schema.aiUsage.status, 'ok'), gte(schema.aiUsage.createdAt, since)));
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

/** Site-wide calls per minute allowed for a provider (0 = no cap). */
function siteBudget(id: AiProvider['id']): number {
  const e = env();
  return { openrouter: e.OPENROUTER_REQUESTS_PER_MINUTE, gemini: e.GEMINI_REQUESTS_PER_MINUTE, openai: e.OPENAI_REQUESTS_PER_MINUTE }[id];
}

/** Provider rate-limited us: skip it until this time (per server instance; the shared budget covers the rest). */
const coolingUntil = new Map<string, number>();
/** Longest the server waits in-request for a provider's rate limit to clear before trying the next one. */
const MAX_INLINE_WAIT_MS = 3000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function generate<T = string>(opts: GenerateOptions<T>): Promise<GenerateResult<T>> {
  const providers = providerOrder();
  if (!providers.length) throw new HttpError(503, 'ai_unavailable', 'AI is not configured on this server.');
  if (opts.userId) await enforceLimits(opts.userId);

  const errors: string[] = [];
  // Seconds until some provider frees up, when every provider was busy (null = a real failure happened).
  let busyFor: number | null = null;
  const noteBusy = (seconds: number) => {
    busyFor = busyFor === null ? seconds : Math.min(busyFor, seconds);
  };
  let failed = false;

  for (const p of providers) {
    const cooling = (coolingUntil.get(p.id) ?? 0) - Date.now();
    if (cooling > 0) {
      noteBusy(Math.ceil(cooling / 1000));
      errors.push(`${p.id}: cooling down`);
      continue;
    }
    const model = p.model(opts.image ? 'vision' : 'text');
    for (let attempt = 0; attempt < 2; attempt++) {
      // Shared budget across all learners and server instances, so the provider's own quota isn't exceeded.
      const budget = siteBudget(p.id);
      if (budget > 0) {
        const t = await take(`ai-site:${p.id}`, budget, 60);
        if (!t.ok) {
          noteBusy(t.retryAfterSeconds);
          errors.push(`${p.id}: site budget used (${budget}/min)`);
          break;
        }
      }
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
        const limited = pe?.status === 429;
        await recordUsage({
          userId: opts.userId,
          feature: opts.feature,
          provider: p.id,
          model,
          promptVersion: opts.promptVersion,
          latencyMs: Date.now() - started,
          status: timeout ? 'timeout' : limited ? 'rate_limited' : 'error',
          error: (err as Error).message.slice(0, 300),
        });
        errors.push(`${p.id}: ${(err as Error).message.slice(0, 120)}`);
        if (limited) {
          const wait = pe.retryAfterMs ?? 20_000;
          // A short wait is cheaper than failing: wait it out once, then try again.
          if (attempt === 0 && wait <= MAX_INLINE_WAIT_MS) {
            await sleep(wait + 100);
            continue;
          }
          coolingUntil.set(p.id, Date.now() + wait);
          noteBusy(Math.ceil(wait / 1000));
          break;
        }
        failed = true;
        // Retry the same provider once for transient errors; otherwise move to the next provider.
        if (pe?.retryable && attempt === 0) {
          await sleep(400 + Math.random() * 400);
          continue;
        }
        break;
      }
    }
  }
  log.warn('ai.all_providers_failed', { feature: opts.feature, errors });
  if (busyFor !== null && !failed) {
    const seconds = Math.min(Math.max(busyFor, 5), 120);
    throw new HttpError(429, 'ai_busy', `Lumen's AI is busy right now. Try again in about ${seconds} seconds.`, { retryAfterSeconds: seconds });
  }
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
