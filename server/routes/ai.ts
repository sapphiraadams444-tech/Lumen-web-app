import { Hono } from 'hono';
import { z } from 'zod';
import { aiConfigured } from '../ai';
import { env } from '../env';
import { parseBody } from '../lib/http';
import { rateLimit } from '../lib/rateLimit';
import { requireUser, type AppEnv } from '../lib/session';
import { answerAssistant, assistantInput, conversationHistory } from '../services/assistant';
import {
  createLearningPath,
  deletePath,
  hintInput,
  listPaths,
  pathInput,
  recogniseHandwriting,
  recogniseInput,
  studioHint,
  teachBack,
  teachBackInput,
  tutorInput,
  tutorReply,
  worldInput,
  worldSupervisor,
} from '../services/tutor';
import { notFound } from '../lib/errors';

/** Burst limit on top of the daily limits enforced inside the AI layer. */
async function burst(userId: string) {
  await rateLimit(`ai:${userId}`, 15, 60);
}

export const ai = new Hono<AppEnv>()
  .get('/status', (c) => {
    const e = env();
    return c.json({
      available: aiConfigured(),
      providers: { openai: !!e.OPENAI_API_KEY, gemini: !!e.GEMINI_API_KEY, openrouter: !!e.OPENROUTER_API_KEY },
      dailyRequestLimit: e.AI_DAILY_REQUESTS_PER_USER,
    });
  })
  .post('/assistant', async (c) => {
    const user = requireUser(c);
    await burst(user.id);
    return c.json(await answerAssistant(user.id, await parseBody(c, assistantInput)));
  })
  .get('/conversations/:id', async (c) => {
    const user = requireUser(c);
    const conv = await conversationHistory(user.id, c.req.param('id'));
    if (!conv) throw notFound('conversation');
    return c.json(conv);
  })
  .post('/tutor', async (c) => {
    const user = requireUser(c);
    await burst(user.id);
    return c.json(await tutorReply(user.id, await parseBody(c, tutorInput)));
  })
  .post('/teach-back', async (c) => {
    const user = requireUser(c);
    await burst(user.id);
    return c.json(await teachBack(user.id, await parseBody(c, teachBackInput)));
  })
  .get('/paths', async (c) => c.json({ paths: await listPaths(requireUser(c).id) }))
  .post('/paths', async (c) => {
    const user = requireUser(c);
    await burst(user.id);
    return c.json(await createLearningPath(user.id, await parseBody(c, pathInput), aiConfigured()));
  })
  .delete('/paths/:id', async (c) => {
    await deletePath(requireUser(c).id, z.string().uuid().parse(c.req.param('id')));
    return c.json({ ok: true });
  })
  .post('/studio/recognise', async (c) => {
    const user = requireUser(c);
    await burst(user.id);
    return c.json(await recogniseHandwriting(user.id, await parseBody(c, recogniseInput)));
  })
  .post('/studio/hint', async (c) => {
    const user = requireUser(c);
    await burst(user.id);
    return c.json(await studioHint(user.id, await parseBody(c, hintInput)));
  })
  .post('/world', async (c) => {
    const user = requireUser(c);
    await burst(user.id);
    return c.json(await worldSupervisor(user.id, await parseBody(c, worldInput)));
  });
