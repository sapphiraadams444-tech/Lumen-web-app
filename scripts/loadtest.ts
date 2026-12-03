/**
 * Load test: N concurrent learners against a running Lumen server.
 *   npm run build && npm start            (terminal 1)
 *   npm run loadtest -- --users 100        (terminal 2; --base http://localhost:4173 --rounds 5)
 *
 * Each virtual learner: registers, then repeats a study round (config, catalog with ETag,
 * learner state, a lesson package, and a sync push that enrols, opens and completes a lesson).
 * Every VU sends its own x-real-ip, like separate phones behind Vercel's proxy, so per-IP
 * sign-up limits apply per learner as they would in production.
 * AI endpoints are not exercised (they need provider keys and would only measure the provider).
 */
import { randomUUID } from 'node:crypto';

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const BASE = arg('base', 'http://localhost:4173');
const USERS = Number(arg('users', '100'));
const ROUNDS = Number(arg('rounds', '5'));
/** Average pause between a learner's requests (ms). 0 = back-to-back stress test. */
const THINK = Number(arg('think', '0'));
const pause = () => (THINK ? new Promise((r) => setTimeout(r, Math.random() * 2 * THINK)) : Promise.resolve());
const COURSE = 'arduino-foundations';
const LESSONS = ['m1/w1l1', 'm1/w1l2', 'm2/w2l1', 'm2/w2l2', 'm2/w2l3', 'm3/w3l1', 'm3/w3l2'];

type Sample = { name: string; ms: number; status: number };
const samples: Sample[] = [];

async function call(vu: VU, name: string, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('origin', BASE);
  headers.set('x-real-ip', vu.ip);
  if (vu.cookie) headers.set('cookie', vu.cookie);
  if (init.body) headers.set('content-type', 'application/json');
  const started = performance.now();
  let status: number;
  try {
    const res = await fetch(`${BASE}/api${path}`, { ...init, headers });
    status = res.status;
    const set = res.headers.get('set-cookie');
    const m = set && /lumen_session=([^;]*)/.exec(set);
    if (m) vu.cookie = `lumen_session=${m[1]}`;
    if (name === 'catalog' && res.headers.get('etag')) vu.etag = res.headers.get('etag')!;
    await res.arrayBuffer();
  } catch {
    status = -1;
  }
  samples.push({ name, ms: performance.now() - started, status });
  return status;
}

const now = () => ({ id: randomUUID(), at: new Date().toISOString(), day: new Date().toISOString().slice(0, 10) });

type VU = { cookie: string; ip: string; etag?: string };

/** Phase 1: every learner signs up and enrols at the same moment (worst-case burst). */
async function signUp(n: number): Promise<VU | null> {
  const vu: VU = { cookie: '', ip: `10.${Math.floor(n / 250)}.${n % 250}.${(n * 7) % 250}` };
  const email = `load.${Date.now().toString(36)}.${n}@example.com`;
  const reg = await call(vu, 'register', '/auth/register', { method: 'POST', body: JSON.stringify({ name: `Load ${n}`, email, password: `load-test-${n}-password` }) });
  if (reg !== 201) return null;
  await call(vu, 'enrol (sync_push)', '/sync/push', { method: 'POST', body: JSON.stringify({ ops: [{ ...now(), type: 'enrol_free', courseId: COURSE }] }) });
  return vu;
}

/** Phase 2: all learners study at once, back to back with no think time. */
async function study(vu: VU, n: number) {
  for (let r = 0; r < ROUNDS; r++) {
    const key = LESSONS[(n + r) % LESSONS.length];
    await pause();
    await call(vu, 'config', '/config');
    await pause();
    await call(vu, 'catalog', '/catalog', vu.etag ? { headers: { 'if-none-match': vu.etag } } : {});
    await pause();
    await call(vu, 'state', `/me/state?today=${now().day}`);
    await pause();
    await call(vu, 'lesson', `/lessons/${COURSE}/${key}`);
    await pause();
    await call(vu, 'sync_push', '/sync/push', {
      method: 'POST',
      body: JSON.stringify({
        ops: [
          { ...now(), type: 'lesson_open', courseId: COURSE, lessonKey: key, device: 'phone' },
          { ...now(), type: 'lesson_complete', courseId: COURSE, lessonKey: key, minutes: 12, hour: 19 },
        ],
      }),
    });
  }
}

const pct = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] ?? 0;

async function main() {
  const health = (await fetch(`${BASE}/api/health`).then((r) => r.json()).catch(() => null)) as { ok: boolean; database: { driver: string } } | null;
  if (!health?.ok) throw new Error(`Server not reachable at ${BASE}`);
  console.log(`Load test: ${USERS} concurrent learners × ${ROUNDS} rounds, think time ${THINK} ms, against ${BASE} (database: ${health.database.driver})`);
  const t0 = performance.now();
  const vus = await Promise.all(Array.from({ length: USERS }, (_, i) => signUp(i)));
  const signupSeconds = (performance.now() - t0) / 1000;
  const t1 = performance.now();
  await Promise.all(vus.map((vu, i) => (vu ? study(vu, i) : undefined)));
  const studySeconds = (performance.now() - t1) / 1000;
  const studyCount = samples.filter((s) => !['register', 'enrol (sync_push)'].includes(s.name)).length;
  const seconds = signupSeconds + studySeconds;

  const names = [...new Set(samples.map((s) => s.name))];
  const rows = names.map((name) => {
    const xs = samples.filter((s) => s.name === name);
    const ms = xs.map((s) => s.ms).sort((a, b) => a - b);
    const ok = xs.filter((s) => s.status >= 200 && s.status < 400).length;
    const codes = [...new Set(xs.filter((s) => s.status >= 400 || s.status < 0).map((s) => s.status))].join(',');
    return { endpoint: name, requests: xs.length, ok, errors: xs.length - ok, errorCodes: codes || '-', p50: Math.round(pct(ms, 50)), p95: Math.round(pct(ms, 95)), p99: Math.round(pct(ms, 99)), max: Math.round(ms[ms.length - 1] ?? 0) };
  });
  console.table(rows);
  const total = samples.length;
  const failed = samples.filter((s) => s.status < 200 || s.status >= 400).length;
  console.log(`Sign-up burst: ${USERS} learners in ${signupSeconds.toFixed(1)} s. Study phase: ${studyCount} requests in ${studySeconds.toFixed(1)} s (${(studyCount / studySeconds).toFixed(0)} req/s).`);
  console.log(`Total ${total} requests in ${seconds.toFixed(1)} s (${(total / seconds).toFixed(0)} req/s), errors ${failed} (${((failed / total) * 100).toFixed(2)}%)`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
