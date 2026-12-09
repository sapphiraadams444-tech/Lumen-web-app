import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { COURSES } from '../src/data/courses';
import { LESSON_MEDIA } from '../src/data/lessonMedia';
import { isCourseComingSoon } from '../src/shared/courseAvailability';
import { db, schema } from '../server/db/client';
import { ensureDatabase } from '../server/db/bootstrap';
import { seedCatalogue } from '../server/db/seed';
import { getCatalog, getLessonPackage, invalidateCatalog } from '../server/services/catalog';

beforeAll(async () => { await ensureDatabase(); });

describe('hackathon course media', () => {
  it('only advertises media that exists and keeps unrecorded lessons pending', async () => {
    const catalog = await getCatalog();
    for (const course of catalog.courses) {
      expect(isCourseComingSoon(course)).toBe(course.priceNaira > 0);
      for (const module of course.modules) {
        for (const lesson of module.lessons.filter(l => l.type === 'video')) {
          const key = `${module.id}/${lesson.id}`;
          const media = LESSON_MEDIA[`${course.id}:${key}`];
          expect(Boolean(lesson.mediaPending)).toBe(!media);
          if (media) {
            expect(existsSync(path.join(process.cwd(), 'public', media.url))).toBe(true);
            expect(media.sizeMb).toBe(Math.round(statSync(path.join(process.cwd(), 'public', media.url)).size / 1_000_000 * 100) / 100);
            expect(lesson.minutes).toBe(Math.ceil(media.durationSeconds / 60));
            expect(lesson.sizeMb).toBe(media.sizeMb);
            expect(lesson.audioSizeMb).toBeUndefined();
            expect((await getLessonPackage(course.id, key))?.pkg).toMatchObject({ mediaUrl: media.url, mediaSource: 'gemini-notebook' });
          }
        }
      }
    }
    const bundledPending = COURSES.find(c => c.id === 'canva-small-business')!.modules[0].lessons[0];
    expect(bundledPending.mediaPending).toBe(true);
    expect((await getLessonPackage('canva-small-business', 'm1/w1l1'))?.pkg.mediaUrl).toBeNull();
  });

  it('preserves admin-uploaded media and edited notes when the catalogue is seeded again', async () => {
    const found = await getLessonPackage('data-analysis-beginners', 'm1/w1l1');
    const d = await db();
    await d.update(schema.lessons).set({
      mediaUrl: 'https://example.com/admin-lesson.mp4',
      contentVersion: 9,
      content: { transcript: ['Original notes from the course editor.'], capabilities: { worksOffline: true } },
    }).where(eq(schema.lessons.id, found!.lessonId));
    await seedCatalogue();
    invalidateCatalog();
    const updated = (await getLessonPackage('data-analysis-beginners', 'm1/w1l1'))!.pkg;
    expect(updated.mediaUrl).toBe('https://example.com/admin-lesson.mp4');
    expect(updated.transcript).toEqual(['Original notes from the course editor.']);
    expect(updated.mediaSource).toBeUndefined();
    expect(updated.contentVersion).toBe(9);
  });
});
