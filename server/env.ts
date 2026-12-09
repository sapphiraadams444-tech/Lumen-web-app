import { z } from 'zod';

/**
 * Server configuration, validated once at start-up. Secrets are read here only and never
 * sent to the browser (the client bundle cannot import server/).
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Neon connection string. Unset in development → embedded PGlite in .data/pglite. */
  DATABASE_URL: z.string().url().optional(),
  PGLITE_DIR: z.string().default('.data/pglite'),
  /** Public origin, used in password-reset and certificate links. */
  APP_URL: z.string().url().default('http://localhost:5173'),

  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_VISION_MODEL: z.string().default('gpt-4o-mini'),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  /** OpenRouter: one key for many models, including free ones (good for development). */
  OPENROUTER_API_KEY: z.string().min(1).optional(),
  OPENROUTER_MODEL: z.string().default('google/gemma-4-26b-a4b-it:free'),
  OPENROUTER_VISION_MODEL: z.string().default('google/gemma-4-26b-a4b-it:free'),
  /** Tried in order by OpenRouter when the main model is rate-limited or down (free models often are). */
  OPENROUTER_FALLBACK_MODELS: z.string().default('google/gemma-4-31b-it:free,nvidia/nemotron-3.5-super-vl:free'),
  /** Comma list, first is preferred. Providers without a key are skipped. */
  AI_PROVIDER_ORDER: z.string().default('openai,gemini,openrouter'),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  AI_DAILY_REQUESTS_PER_USER: z.coerce.number().int().positive().default(60),
  AI_DAILY_TOKENS_PER_USER: z.coerce.number().int().positive().default(60000),
  /** Per-learner bursts, on top of the daily limits. One assistant message uses 2 model calls; these count messages. */
  AI_USER_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(6),
  AI_USER_REQUESTS_PER_HOUR: z.coerce.number().int().positive().default(40),
  /**
   * Site-wide model calls per minute for each provider, shared by every learner, so Lumen stays under the
   * provider's own quota and answers "busy, try in N seconds" instead of failing. 0 = no cap.
   * OpenRouter free models allow about 20 a minute for the whole account; keep a little headroom.
   */
  OPENROUTER_REQUESTS_PER_MINUTE: z.coerce.number().int().nonnegative().default(18),
  GEMINI_REQUESTS_PER_MINUTE: z.coerce.number().int().nonnegative().default(0),
  OPENAI_REQUESTS_PER_MINUTE: z.coerce.number().int().nonnegative().default(0),

  /** 'test' simulates successful payments (never allowed in production). 'disabled' refuses paid enrolment. */
  PAYMENTS_MODE: z.enum(['test', 'disabled']).default('test'),

  /** Optional: Resend API key for password-reset email. Without it, reset links are logged (dev only). */
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('Lumen <no-reply@lumen.local>'),

  SENTRY_DSN: z.string().url().optional(),
  /** Seed the "Amina" demo learner. */
  SEED_DEMO: z.enum(['true', 'false']).default('true'),
  /** First admin account created by `npm run db:seed` (password from ADMIN_PASSWORD). */
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(12).optional(),
});

export type Env = z.infer<typeof schema>;

/** The server's settings are missing or invalid: an operator problem, reported as 503 with the setting names only. */
export class ConfigError extends Error {
  constructor(
    message: string,
    public settings: string[],
  ) {
    super(message);
    this.name = 'ConfigError';
  }
}

let cached: Env | undefined;
export function env(): Env {
  if (cached) return cached;
  const raw: Record<string, string | undefined> = { ...process.env };
  const live = raw.NODE_ENV === 'production' || raw.VERCEL_ENV === 'production';
  // On Vercel, links in emails and certificates use the deployment's own address unless APP_URL is set.
  if (!raw.APP_URL && raw.VERCEL_PROJECT_PRODUCTION_URL) raw.APP_URL = `https://${raw.VERCEL_PROJECT_PRODUCTION_URL}`;
  // The demo learner's password is public (README): never create it on a live site unless asked for explicitly.
  if (!raw.SEED_DEMO && live) raw.SEED_DEMO = 'false';
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ConfigError(
      `Invalid server environment: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      parsed.error.issues.map((i) => i.path.join('.')),
    );
  }
  const e = parsed.data;
  if (e.NODE_ENV === 'production' && !e.DATABASE_URL) throw new ConfigError('DATABASE_URL is required in production', ['DATABASE_URL']);
  if (e.NODE_ENV === 'production' && e.PAYMENTS_MODE === 'test' && process.env.ALLOW_TEST_PAYMENTS_IN_PRODUCTION !== 'true') {
    // Never simulate payments on a real deployment by accident.
    e.PAYMENTS_MODE = 'disabled';
  }
  cached = e;
  return e;
}

/** Tests reset configuration between cases. */
export function resetEnvCache() {
  cached = undefined;
}
