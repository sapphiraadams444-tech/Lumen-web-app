# Lumen: implementation record

Status legend: `[x]` built and verified (test or browser) · `[~]` built, partly verified or limited · `[ ]` not done · `[!]` blocked on a credential or decision only the owner can provide.

Last verified: 3 December 2026, on Windows 11, Node 26, in the Claude desktop app's Chromium browser pane.

## 1. Audit (what existed before this work)

| Area | Finding |
|---|---|
| Framework | Vite 8 + React 19 + TypeScript 6 SPA, react-router 8 (lazy page chunks), Tailwind 3 with tokens in `src/design/tokens.ts`, i18next with en/ha/yo/ig. |
| Backend | None. No API, database, auth or server code. |
| Data | 15 mock courses in `src/data/courses.ts`; lesson bodies generated at runtime. |
| State | Whole learner kept in localStorage. Mock auth: any credentials opened the demo learner. |
| Assistant | Rule-based intent matcher (offline) and AI assistant (online) with course cards, fee cards, enrol-from-chat, "how do I…" answers from a checked app guide, and general questions. Lumen has no human advisors; the Help centre is Ask Lumen plus FAQs. |
| Downloads / offline | Simulated progress timer; `navigator.onLine` banner. No service worker, manifest or IndexedDB. |
| Certificates | Issued in the browser with `Math.random()` ids. |

The design, components and navigation were kept. Changes to the frontend connect it to real functionality; new screens reuse the existing components and tokens.

## 2. Architecture

1. **One repo, one API.** A Hono app (`server/`) runs as a single Vercel Function in production (`server/vercel.ts`, bundled by `scripts/vercel-output.mjs` into Vercel's prebuilt output, with every `/api/*` path routed to it), inside the Vite dev server in development, and under `server/serve.ts` for local production testing.
2. **Neon Postgres + Drizzle.** `DATABASE_URL` set → Neon serverless driver. Not set → embedded PGlite (Postgres in WASM) under `.data/`, migrated and seeded on first use. Same schema (36 tables) and migrations (`drizzle/`).
3. **Local-first learner state.** Every learner change is applied on the device at once (`src/state/reducer.ts`), stored as an operation with a UUID in an IndexedDB outbox, and pushed to `POST /api/sync/push`. The server ignores op ids it has already applied (idempotent), recomputes progress, and is the only place certificates are issued. The device then pulls `GET /api/me/state` and re-applies anything still pending.
4. **AI behind one orchestration layer** (`server/ai`): OpenAI and Gemini adapters, ordered fallback, timeouts, retries, JSON-schema validated output, prompt versions, per-user daily request and token limits, token/cost/latency logging (`ai_usage`), saved conversations. The assistant retrieves real courses from the database and the model can only choose among them. Without keys or network, the client uses the rule-based assistant and says so.
5. **Deterministic checking.** Studio steps are checked with math.js (root comparison for equations, numeric equivalence sampling for expressions, and a moved-term test for sign errors). The solar world is a deterministic hour-by-hour energy model. AI only explains; it never decides what is correct.
6. **Hand-written service worker** (`scripts/sw-template.js`) with a precache list injected at build time by `scripts/vite-sw-plugin.ts`.

## 3. Checklist

### Foundation
- [x] Environment validated with Zod (`server/env.ts`); `.env.example`; `.env.local` loader for local runs (`server/loadEnv.ts`)
- [x] Drizzle schema and SQL migration; `npm run db:generate` reports no drift
- [x] Neon / PGlite switch, migration runner, seed (catalogue, demo learner, first admin from `ADMIN_EMAIL`/`ADMIN_PASSWORD`)
- [x] Register, log in, log out, sessions (httpOnly, SameSite=Lax, Secure in production), scrypt (N=2^17) hashing *(API tests; browser log-in)*
- [~] Password recovery: hashed single-use tokens, 30-minute expiry, pages built. Email delivery needs `RESEND_API_KEY` `[!]`; without it the link is only logged in development. Not exercised end to end.
- [x] Roles (learner/admin), server-side authorisation, rate limits, CSRF origin check *(API tests)*
- [x] Users can only reach their own notes, conversations, progress and simulator saves *(API test "keeps notes private")*
- [~] Structured JSON logs and request ids. Sentry reporter built; needs `SENTRY_DSN` `[!]`

### Core learning
- [x] Catalogue API with search, filters, pagination, ETag/304; the app replaces its bundled catalogue with the live one and caches it
- [x] Enrolment: free courses enrol at once and work offline; paid courses go through the payments service with idempotency keys and instalment plans *(API tests; browser)*
- [x] Sync: lesson open/complete, quiz results, notes, evidence, simulator saves, onboarding, weekly goal *(API test; browser offline round trip)*
- [x] Progress, streaks and certificates computed on the server; a lesson completed offline shows a provisional certificate until sync *(API test)*
- [x] Public certificate verification page `/verify/:id`
- [x] Lesson notes: saved on the device, synced, offline edits keep both sides of a conflict *(API test; browser: offline edit synced as version 2 with no false conflict)*
- [x] Admin screen `/admin`: courses (publish/draft/archive), learners (role, disable), lesson JSON editor with video URL, AI usage. Server enforces the role. *(browser: non-admin sees "Admins only"; API test blocks non-admins)* The admin views were not exercised with an admin account in the browser.

### AI
- [x] Provider abstraction, fallback, timeouts, retries, usage limits and logging (code); refusal without keys *(API test)*
- [!] Real model calls: no OpenAI or Gemini key was provided, so no AI response has been tested
- [~] Assistant, tutor (`/ai/tutor`), Teach It Back, studio hint, handwriting recognition, world supervisor: endpoints built; client pages show honest "not switched on" / "needs internet" states *(browser)*. No lesson-tutor panel in the UI yet.
- [x] Learning paths: real courses only, anything else labelled "Supplement: not a Lumen course". Works without AI using keyword rules *(API test; browser)*
- [x] Personal Learning Memory: mastery per skill and noticed mistakes, visible at `/learning-profile`, clearable, personalisation switch in settings *(browser: Worlds evidence appeared after sync)*

### Offline (top priority)
- [x] Installable PWA: manifest, icons (incl. maskable), apple-touch-icon
- [x] Service worker: 66-file precache, app shell served offline, `/api` never cached, hashed assets cache-first *(browser: page reload with the server stopped)*
- [x] IndexedDB: outbox, lesson packages, notes, kv
- [x] Real downloads: lesson packages stored on the device with measured sizes, remove, Wi-Fi-only respected, persistent-storage request *(browser: 2.6 KB lesson saved and opened with the server stopped)*
- [x] Sync on reconnect, tab focus and every 60 s; idempotent; conflict copies for notes *(browser)*
- [~] Background Sync (`lumen-sync`) registered when a push fails. The Chromium pane used for testing has Background Sync disabled, so this path is unverified; the triggers above cover it
- [x] Connection and sync status in Settings (pending count, last synced, "Sync now"); offline banner on every screen
- [x] Lite Mode data-saved counter uses the hosted video's measured file size. Three Data Analysis videos are bundled; videos are excluded from automatic precaching.

### Arduino (Engineering category)
- [x] "Arduino from Zero" course, 19 lessons in 6 modules, original content and branding
- [x] Lesson tabs (overview, wiring, code, specs, practice), SVG diagrams, exercises with hints and solutions, labels for offline / simulator / internet / hardware
- [x] Offline sketch simulator (documented C++ subset, virtual time, pins, PWM, servo, LCD, serial monitor) *(6 tests run every course sketch; browser)*
- [x] Interactive 3D bench: full screen, free camera (drag to orbit, Shift/right-drag or two fingers to move, scroll or pinch to zoom, tilt buttons and R/F keys). Learners can unplug a part's signal wire (it hangs loose in 3D), plug it back, move a part to another pin, change an LED's colour, remove parts and add new ones (LED, RGB LED, button, knob, light and temperature sensors, buzzer, servo, distance sensor, LCD) while the sketch runs. The sketch sees what real hardware would: an unplugged output stays dark, an unplugged analog sensor floats and reads noise, an unplugged distance sensor times out, an unplugged button is never pressed. The bench resets to the lesson's parts on request; changes are not saved between visits *(4 tests for part placement; browser at desktop and phone sizes)*

### Signature features
- [x] Live Learning Studio `/studio`: typed or handwritten rows, pen/eraser chalkboard, step checking on the device, first error circled, 3 levels of local hints, saved per exercise *(7 tests; browser, online and with the server stopped)*. AI hint and handwriting reading need an AI key `[!]`
- [x] Studio infinite board: write anywhere like on paper; strokes are grouped into lines in the order each line was started (numbered on the board), so several questions on one sheet and work in columns keep their sequence. One finger, mouse or pen writes; two fingers pan and pinch-zoom (with a stylus, one finger pans); wheel pans, Ctrl/⌘+wheel zooms; pen, eraser, move, undo, zoom, fit, clear and full screen controls along the bottom. Full screen shows the question, the board, the live reading and Submit. Ink is kept on the device per exercise *(4 tests for line grouping; browser at desktop and phone sizes)*
- [x] Studio handwriting pack: optional ~47 MB download (Pix2Text MFR 1.5 int8 ONNX + onnxruntime-web WASM) kept in Cache Storage, run in a Web Worker, reads each row as LaTeX (fractions, powers, roots, integrals, limits) on the device and offline; Submit asks the AI only when the model is unsure or the checker cannot read a row *(browser: download, live reading, fraction and integral rows, Submit → OpenRouter fallback)*. The model files (31.7 MB) are committed in `public/models/mfr/` and deploy with the site; `npm run models:fetch` regenerates them, and `VITE_MFR_MODEL_URL` can point at R2/a CDN instead. They are never precached: a student downloads them only by tapping the button. The step checker only verifies algebra rows; calculus rows are read but not checked on the device.
- [x] Learning Worlds `/worlds`: "Power a rural clinic" playable end to end (load, panels, battery, cloudy-day test, budget), evidence to the learning profile; other worlds listed as Coming soon *(3 tests; browser)*
- [~] Teach It Back `/teach-back`: built; needs an AI key `[!]`
- [x] Practice labs hub `/labs` (sidebar item; on phones via Settings)
- [x] Study groups: Coming soon page, no dead controls

### Payments
- [~] Test provider only (`PAYMENTS_MODE=test`, card `4000 0000 0000 0002` declines). Forced to `disabled` in production unless `ALLOW_TEST_PAYMENTS_IN_PRODUCTION=true`. No real provider was integrated, as instructed, because no credentials were provided `[!]`

## 4. Environment variables

All are server-only; none reach the browser. See `.env.example`.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Production | Neon pooled connection string. Empty → local PGlite |
| `APP_URL` | Production | Public origin for reset and certificate links |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` | Optional | Enables AI features (either or both) |
| `OPENAI_MODEL`, `OPENAI_VISION_MODEL`, `GEMINI_MODEL`, `AI_PROVIDER_ORDER` | Optional | Model choice and fallback order |
| `AI_TIMEOUT_MS`, `AI_DAILY_REQUESTS_PER_USER`, `AI_DAILY_TOKENS_PER_USER` | Optional | Limits (defaults 20000, 60, 60000) |
| `PAYMENTS_MODE` | Optional | `test` or `disabled` |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional | Password-reset email |
| `SENTRY_DSN` | Optional | Error reporting |
| `SEED_DEMO` | Optional | `false` in production to skip the public demo learner |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First deploy | Creates or promotes the first admin during `db:seed` |

## 5. Deployment (Vercel + Neon)

Nothing has been deployed. Steps for the owner:

1. Create a Neon project; copy the pooled connection string.
2. Import the repository in Vercel (framework: Vite; `vercel.json` sets the build to `npm run vercel-build`, output `dist`).
3. Set `DATABASE_URL`, `APP_URL`, `SEED_DEMO=false`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, plus any optional keys, for Production (and Preview with a Neon branch if wanted).
4. Deploy. `vercel-build` runs `db:migrate`, `db:seed` (idempotent upserts) and `build`.
5. Check `https://<domain>/api/health` reports `database.driver: "neon"`.
6. Log in as the admin, open `/admin`, and add video URLs to lessons as they are hosted.

`vercel.json` routes `/api/*` to the function, serves `sw.js` and the manifest uncached, and sends every other path to the SPA. Netlify is no longer supported (`public/_redirects` predates the API).

## 6. Test results

| Check | Result |
|---|---|
| `tsc -b` (app, node, server projects) | Pass |
| `eslint .` | Pass, 0 problems |
| `npm test` | 29 tests in 4 files pass: API (13: health, catalogue, auth, CSRF, end-to-end enrol → offline → sync → certificate, payments idempotency, data isolation, note conflicts, admin guard, AI-off behaviour, rules learning path), Arduino simulator (6), Studio checker (7), solar world (3) |
| `npm run build` | Pass. Main chunk 596 KB (193 KB gzip); Studio chunk 665 KB (188 KB gzip, math.js) |

**Browser offline test** (production build on `npm start`, Chromium pane):

1. Logged in as the demo learner. Service worker active and controlling; 66 files precached.
2. Enrolled in Arduino (free) and downloaded lesson `m2/w2l1` (2.6 KB measured).
3. Stopped the server completely (`fetch('/api/health')` → network error).
4. Reloaded the lesson URL: app shell from the service worker, lesson from IndexedDB, all tabs work.
5. Marked the lesson complete: the op was queued in the outbox.
6. Opened a lesson that was not downloaded: "This lesson isn't downloaded" with a link to Downloads.
7. Studio (step checked, "Answer: x = 5") and Worlds loaded and worked with no server.
8. Restarted the server: the outbox emptied and the server showed `m2/w2l1` completed.
9. Notes: edited a synced note with the server stopped, reconnected: server has the new text as version 2, one note.

Not covered: real airplane mode on a phone (stopping the server leaves `navigator.onLine` true, so "needs internet" labels used the online wording), installation to a home screen, Background Sync.

**Load test** (`npm run loadtest`, 100 virtual learners, each with its own client IP, against `npm start` on the local single-process PGlite database):

| Scenario | Requests | Errors | Latency |
|---|---|---|---|
| Sign-up burst: 100 registrations at the same instant | 100 | 0 | p50 8.6 s, p95 16 s (scrypt hashing on 4 threads) |
| Study rounds back to back, no pauses | 2,500 | 0 | p50 ≈ 1.1 s, p95 ≈ 1.7 s at 85 req/s (queueing on the one database process) |
| Study rounds with ~2 s between actions | 2,000 | 0 | p50 39–69 ms, p95 163–221 ms at 40 req/s |

This measures the code path, not production capacity: production runs on Vercel Functions (scale out) with Neon (pooled Postgres), which could not be tested without credentials.

## 7. Known limitations

- No AI key, Neon database, payment provider, email provider, R2 bucket or Sentry DSN was provided; those paths are built but unverified against the real services.
- Three original Data Analysis videos from [Gemini Notebook](https://notebook.google.com/notebook/b25d44c3-b2ba-4dec-b611-da14a6ab3639) are bundled in `public/media/lessons/data-analysis-beginners/` and registered with measured sizes and durations in `src/data/lessonMedia.ts`: What data analysts actually do (5:26), Sorting, filtering and totals (6:35), and Pick the right chart (4:59). The supplied MP4s retain their original 720p video and audio, with metadata moved to the start for progressive playback. Learner-facing notes remain available without loading the videos.
- Unrecorded video lessons show "Video coming soon" and their notes, and are honestly sized (0.1 MB). Bundled media is excluded from automatic service-worker precaching. The Data Analysis lessons have original offline notes.
- Paid courses are marked "Coming soon" throughout discovery and course details; new paid enrolments are rejected by the API. Free courses stay open, and existing learner records are preserved. The release policy lives in `src/shared/courseAvailability.ts`.
- File uploads (R2) are not implemented; nothing in the app currently needs uploads.
- Hausa, Yoruba and Igbo files translate about 95 of 1,457 strings (true before this work too); everything else falls back to English.
- The main bundle includes the course data and all locales (193 KB gzip). The service worker precaches about 1.7 MB once, in the background.
- `clientIp` trusts `x-real-ip`/`x-forwarded-for`, which Vercel sets. Behind another proxy, configure it to overwrite these headers.
- `npm run dev` and `npm start` use separate local databases, because PGlite allows one process per folder.
- Teach It Back, AI hints, handwriting reading and the world supervisor need AI keys. Without them, these features show a clear disabled state.

## 8. Coming soon (labelled in the app, no dead controls)

- Study groups (`/study-groups`)
- More Learning Worlds (listed from the `learning_worlds` table with "Coming soon")
- Lesson videos (per lesson, until hosted)
- Real card/transfer payments (paid enrolment shows "payments unavailable" when disabled)

## 9. Production readiness checklist

- [ ] Neon database created; `DATABASE_URL` set in Vercel `[!]`
- [ ] `SEED_DEMO=false`; `ADMIN_EMAIL`/`ADMIN_PASSWORD` set for the first deploy, then the password changed `[!]`
- [ ] `APP_URL` set to the real domain
- [ ] `RESEND_API_KEY` and a verified sender domain, so password reset works `[!]`
- [ ] At least one AI key; review daily limits and cost in `/admin` → AI usage `[!]`
- [ ] Payment provider chosen and integrated with verified test keys before enabling paid courses `[!]`
- [ ] `SENTRY_DSN` set `[!]`
- [ ] Lesson videos hosted and URLs added in `/admin`
- [ ] Run the load test against a preview deployment on Neon
- [ ] Test install and airplane mode on a real Android phone
- [x] Secrets only in server env; client bundle imports nothing from `server/`
- [x] Migrations are versioned SQL; the build applies them before deploy
- [x] Rate limits on auth, sync, enrolment and AI
