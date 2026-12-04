# Lumen

Find it fast, start it today, finish it with momentum, even on 3G.

An offline-first learning platform: a React PWA with a Hono API, Postgres (Neon) via Drizzle, and an AI layer (OpenAI or Gemini) that only ever recommends real courses.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173: app + API. A local Postgres (PGlite) is created and seeded in .data/
npm test           # API, sync, simulator, maths checker and solar-world tests
npm run lint       # includes the "no hard-coded strings" i18n rule
npm run build      # type check + production build into dist/ (with the service worker)
npm start          # production-like server: dist/ + API on http://localhost:4173 (own database in .data/pglite-start)
npm run loadtest -- --users 100   # against a running `npm start`
```

No `.env` is needed locally. Copy `.env.example` to `.env.local` to add AI keys, an admin account or a Neon database.

Demo learner (local and demo deployments only): `amina.yusuf@example.com` / `lumen-demo`, or the "Fill in demo details" button on the log-in page.

## Where things live

| Path | What |
|---|---|
| `server/` | API (Hono): routes, services, AI orchestration (`server/ai`), Drizzle schema and seed (`server/db`) |
| `server/vercel.ts` + `scripts/vercel-output.mjs` | The API as one bundled Vercel Function (prebuilt `.vercel/output`) |
| `drizzle/` | SQL migrations (`npm run db:generate` after changing `server/db/schema.ts`) |
| `src/state/learner.tsx` | Local-first learner state, outbox and sync |
| `src/offline/` | IndexedDB, lesson packages, service worker registration |
| `scripts/sw-template.js` | The service worker (precache list injected at build) |
| `src/features/` | Screens, including Studio, Worlds, Labs, Admin and the Arduino simulator |
| `src/design/tokens.ts` | Design tokens. Tailwind reads these and nothing else |
| `src/locales/en.json` | Every UI string. Keys are typed, so a missing key fails the build |

## Deploy

Vercel, with a Neon database. Step by step, environment variables, test results and known limitations: [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md).
