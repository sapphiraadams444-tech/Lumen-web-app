import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    environment: 'node',
    // Each file gets a fresh in-memory Postgres (PGlite) migrated and seeded from scratch.
    pool: 'forks',
    testTimeout: 60_000,
    hookTimeout: 120_000,
    env: { NODE_ENV: 'test', PAYMENTS_MODE: 'test', SEED_DEMO: 'true', AI_DAILY_REQUESTS_PER_USER: '5' },
  },
});
