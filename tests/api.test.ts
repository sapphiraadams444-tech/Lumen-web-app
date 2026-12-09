import { describe, expect, it } from 'vitest';
import { client, opBase, today } from './helpers';

const LESSONS_DATA = ['m1/w1l1', 'm1/w1l2', 'm1/w1l3', 'm2/w2l1', 'm2/w2l2', 'm3/w3l1', 'm3/w3l2'];

describe('health and catalogue', () => {
  it('reports health with the local database', async () => {
    const c = client();
    const r = await c.get('/health');
    expect(r.status).toBe(200);
    expect(r.json.database.driver).toBe('pglite');
    expect(r.json.ai).toBe(false);
  });

  it('serves the published catalogue with an ETag and 304 revalidation', async () => {
    const c = client();
    const r = await c.get('/catalog');
    expect(r.status).toBe(200);
    expect(r.json.courses.length).toBe(16);
    const arduino = r.json.courses.find((x: any) => x.id === 'arduino-foundations');
    expect(arduino.category).toBe('engineering');
    expect(arduino.modules.flatMap((m: any) => m.lessons).length).toBe(19);
    const again = await c.get('/catalog', { 'if-none-match': r.headers.get('etag')! });
    expect(again.status).toBe(304);
  });

  it('searches with filters and paginates', async () => {
    const c = client();
    const r = await c.get('/courses?q=data&level=beginner&maxWeeks=4');
    expect(r.status).toBe(200);
    expect(r.json.courses.map((x: any) => x.id)).toContain('data-analysis-beginners');
    expect(r.json.courses.every((x: any) => x.durationWeeks <= 4 && x.level === 'beginner')).toBe(true);
    const page = await c.get('/courses?pageSize=5&page=2');
    expect(page.json.courses.length).toBe(5);
    expect(page.json.total).toBe(16);
  });

  it('lets anyone preview a first lesson but not the rest', async () => {
    const c = client();
    expect((await c.get('/lessons/python-basics/m1/w1l1')).status).toBe(200);
    expect((await c.get('/lessons/python-basics/m2/w2l1')).status).toBe(401);
  });
});

describe('auth', () => {
  it('registers, rejects weak passwords and duplicate emails, logs out and in', async () => {
    const c = client();
    expect((await c.post('/auth/register', { name: 'Tunde', email: 'tunde@example.com', password: '12345678' })).status).toBe(422);
    const r = await c.post('/auth/register', { name: 'Tunde Bakare', email: 'Tunde@Example.com', password: 'kola-nut-7' });
    expect(r.status).toBe(201);
    const s = await c.get('/auth/session');
    expect(s.json.user.email).toBe('tunde@example.com');
    const state = await c.get(`/me/state?today=${today()}`);
    expect(state.json.account.name).toBe('Tunde');
    expect(state.json.onboarded).toBe(false);
    expect((await client().post('/auth/register', { name: 'X', email: 'tunde@example.com', password: 'another-pass-9' })).status).toBe(409);
    await c.post('/auth/logout');
    expect((await c.get('/auth/session')).json.user).toBeNull();
    expect((await c.get(`/me/state?today=${today()}`)).status).toBe(401);
    expect((await c.post('/auth/login', { email: 'tunde@example.com', password: 'wrong-pass-1' })).status).toBe(401);
    expect((await c.post('/auth/login', { email: 'tunde@example.com', password: 'kola-nut-7' })).status).toBe(200);
  });

  it('logs in the seeded demo learner with real data', async () => {
    const c = client();
    expect((await c.post('/auth/login', { email: 'amina.yusuf@example.com', password: 'lumen-demo' })).status).toBe(200);
    const s = (await c.get(`/me/state?today=${today()}`)).json;
    expect(s.enrolments['python-basics'].completedLessons.length).toBe(6);
    expect(s.certificates[0].id).toBe('LMN-2026-48213');
    expect(s.streakDays).toBe(4);
    expect(s.deadlines.length).toBe(1);
  });

  it('rejects cross-site mutations (CSRF origin check)', async () => {
    const c = client();
    const res = await c.post('/auth/login', { email: 'a@b.co', password: 'x' });
    expect(res.status).not.toBe(403);
    const { createApp } = await import('../server/app');
    const evil = await createApp().request('http://localhost/api/auth/logout', { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' }, body: 'a=1' });
    expect(evil.status).toBe(403);
  });
});

describe('key flow: enrol → learn offline → sync → certificate', () => {
  it('runs end to end with idempotent sync and server-issued certificate', async () => {
    const c = client();
    await c.post('/auth/register', { name: 'Grace', email: 'grace@example.com', password: 'night-study-31' });

    // Not enrolled: completion is rejected by the server, not trusted from the device.
    const early = await c.post('/sync/push', { ops: [{ ...opBase(), type: 'lesson_complete', courseId: 'data-analysis-beginners', lessonKey: 'm1/w1l1', minutes: 8, hour: 10 }] });
    expect(early.json.results[0]).toMatchObject({ outcome: 'rejected', reason: 'not_enrolled' });

    // Free course: enrolment via the API.
    const enrol = await c.post('/enrolments', { courseId: 'data-analysis-beginners', method: 'free', idempotencyKey: crypto.randomUUID() });
    expect(enrol.status).toBe(200);
    expect((await c.get('/lessons/data-analysis-beginners/m2/w2l1')).status).toBe(200);

    // Complete every lesson except the last, offline-style batch.
    const ops = LESSONS_DATA.slice(0, -1).map((k) => ({ ...opBase(), type: 'lesson_complete', courseId: 'data-analysis-beginners', lessonKey: k, minutes: 9, hour: 22 }));
    const push = await c.post('/sync/push', { ops });
    expect(push.json.results.every((r: any) => r.outcome === 'applied')).toBe(true);

    // The same batch again (lost response, retry): nothing applied twice.
    const retry = await c.post('/sync/push', { ops });
    expect(retry.json.results.every((r: any) => r.outcome === 'duplicate')).toBe(true);

    let s = (await c.get(`/me/state?today=${today()}`)).json;
    expect(s.enrolments['data-analysis-beginners'].completedLessons.length).toBe(6);
    expect(s.certificates.length).toBe(0);
    expect(s.nightOwl).toBe(true);
    expect(s.streakDays).toBe(1);
    expect(s.weeklyDoneHours).toBeCloseTo(0.9, 1);

    const last = await c.post('/sync/push', { ops: [{ ...opBase(), type: 'lesson_complete', courseId: 'data-analysis-beginners', lessonKey: 'm3/w3l2', minutes: 6, hour: 22 }] });
    expect(last.json.results[0].outcome).toBe('applied');
    s = (await c.get(`/me/state?today=${today()}`)).json;
    expect(s.certificates.length).toBe(1);
    expect(s.enrolments['data-analysis-beginners'].status).toBe('completed');
    const certId = s.certificates[0].id;
    expect(certId).toMatch(/^LMN-\d{4}-[A-Z2-9]{8}$/);

    // Public verification link works without login and shows no email.
    const verify = await client().get(`/certificates/${certId}`);
    expect(verify.json).toMatchObject({ valid: true, recipientName: 'Grace', courseTitle: 'Data Analysis for Beginners' });
    expect(JSON.stringify(verify.json)).not.toContain('@');
  });

  it('keeps paid courses coming soon without creating payments or enrolments', async () => {
    const c = client();
    await c.post('/auth/register', { name: 'Amaka', email: 'amaka@example.com', password: 'okra-soup-22' });
    expect((await c.post('/enrolments', { courseId: 'python-basics', method: 'free', idempotencyKey: crypto.randomUUID() })).status).toBe(409);
    const offlineEnrol = await c.post('/sync/push', { ops: [{ ...opBase(), type: 'enrol_free', courseId: 'python-basics' }] });
    expect(offlineEnrol.json.results[0]).toMatchObject({ outcome: 'rejected', reason: 'payment_required' });
    const key = crypto.randomUUID();
    const first = await c.post('/enrolments', { courseId: 'python-basics', method: 'instalments', idempotencyKey: key });
    expect(first.status).toBe(409);
    expect(first.json.error.code).toBe('course_coming_soon');
    const again = await c.post('/enrolments', { courseId: 'python-basics', method: 'instalments', idempotencyKey: key });
    expect(again.status).toBe(409);
    const state = (await c.get(`/me/state?today=${today()}`)).json;
    expect(state.enrolments['python-basics']).toBeUndefined();
    const { db, schema } = await import('../server/db/client');
    const { eq } = await import('drizzle-orm');
    const user = (await c.get('/auth/session')).json.user;
    expect(await (await db()).select().from(schema.payments).where(eq(schema.payments.userId, user.id))).toEqual([]);
  });
});

describe('data isolation and notes', () => {
  it('keeps notes private and preserves both sides of an offline edit conflict', async () => {
    const a = client();
    const b = client();
    await a.post('/auth/register', { name: 'Ada', email: 'ada@example.com', password: 'lagos-rain-1' });
    await b.post('/auth/register', { name: 'Bayo', email: 'bayo@example.com', password: 'kano-sun-22' });
    const noteId = crypto.randomUUID();
    await a.post('/sync/push', { ops: [{ ...opBase(), type: 'note_upsert', noteId, courseId: null, lessonKey: null, body: 'v1', baseVersion: 0 }] });
    // Another user cannot overwrite it by guessing the id.
    const steal = await b.post('/sync/push', { ops: [{ ...opBase(), type: 'note_upsert', noteId, courseId: null, lessonKey: null, body: 'mine now', baseVersion: 1 }] });
    expect(steal.json.results[0]).toMatchObject({ outcome: 'rejected', reason: 'forbidden' });
    expect((await b.get('/notes')).json.notes).toEqual([]);

    // Two devices both edited version 1 offline.
    await a.post('/sync/push', { ops: [{ ...opBase(), type: 'note_upsert', noteId, courseId: null, lessonKey: null, body: 'phone edit', baseVersion: 1 }] });
    const conflict = await a.post('/sync/push', { ops: [{ ...opBase(), type: 'note_upsert', noteId, courseId: null, lessonKey: null, body: 'laptop edit', baseVersion: 1 }] });
    expect(conflict.json.results[0].outcome).toBe('conflict');
    const notes = (await a.get('/notes')).json.notes.map((n: any) => n.body).sort();
    expect(notes).toEqual(['[Conflicting copy]\nphone edit', 'laptop edit']);
  });

  it('blocks non-admins from admin endpoints', async () => {
    const c = client();
    await c.post('/auth/register', { name: 'Eve', email: 'eve@example.com', password: 'curious-eve-9' });
    expect((await c.get('/admin/users')).status).toBe(403);
    expect((await client().get('/admin/users')).status).toBe(401);
  });
});

describe('AI without providers', () => {
  it('reports unavailable and refuses cleanly so the client can fall back', async () => {
    const c = client();
    await c.post('/auth/register', { name: 'Ifeoma', email: 'ife@example.com', password: 'enugu-coal-3' });
    expect((await c.get('/ai/status')).json.available).toBe(false);
    const r = await c.post('/ai/assistant', { message: 'beginner data course under 4 weeks', today: today() });
    expect(r.status).toBe(503);
    expect(r.json.error.code).toBe('ai_unavailable');
  });

  it('still builds a learning path from real courses with the rules planner', async () => {
    const c = client();
    await c.post('/auth/register', { name: 'Tobi', email: 'tobi@example.com', password: 'zaria-road-8' });
    const r = await c.post('/ai/paths', { goal: "I'm a second-year engineering student. I want machine learning but my calculus is weak", today: today() });
    expect(r.status).toBe(200);
    expect(r.json.source).toBe('rules');
    const courseItems = r.json.items.filter((i: any) => i.kind === 'course');
    expect(courseItems.length).toBeGreaterThan(0);
    const catalog = (await c.get('/catalog')).json.courses.map((x: any) => x.id);
    for (const i of courseItems) expect(catalog).toContain(i.courseId);
    // Calculus has no course yet: it must be labelled a supplement, not a fake course.
    expect(r.json.items.find((i: any) => /calculus/i.test(i.title))?.kind).toBe('supplement');
  });
});
