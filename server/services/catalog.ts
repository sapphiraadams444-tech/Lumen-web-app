import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '../db/client';
import type { Course, LessonType, Module, Review } from '../../src/data/types';
import type { LessonPackage } from '../../src/shared/lessonPackage';
import { createHash } from 'node:crypto';
import { LESSON_MEDIA } from '../../src/data/lessonMedia';
import { FREE_LESSON_NOTES } from '../../src/data/freeLessonNotes';

/**
 * The published catalogue in the exact shape the client already uses (src/data/types.ts),
 * so existing screens render server data unchanged. Lesson bodies are NOT included:
 * they are fetched per lesson (or downloaded) as lesson packages.
 */

interface CatalogSnapshot {
  version: string;
  courses: Course[];
  /** lessonId by "courseId:lessonKey", for sync and progress lookups. */
  lessonIds: Map<string, string>;
  lessonKeysById: Map<string, { courseId: string; key: string }>;
}

let cache: { stamp: string; snapshot: CatalogSnapshot } | undefined;

/** Cheap freshness check: one aggregate query instead of rebuilding the catalogue. */
async function catalogStamp(): Promise<string> {
  const d = await db();
  const rows = await d.execute<{ c: string | null; m: string | null; l: string | null; r: string | null; n: number }>(sql`
    select (select max(updated_at)::text from courses) as c,
           (select max(updated_at)::text from course_modules) as m,
           (select max(updated_at)::text from lessons) as l,
           (select max(updated_at)::text from course_reviews) as r,
           (select count(*)::int from lessons) as n`);
  const row = (rows as unknown as { rows: Array<Record<string, unknown>> }).rows?.[0] ?? (rows as unknown as Array<Record<string, unknown>>)[0];
  // Bundled media can be released without editing a database row. Revalidate device
  // catalogues when files, measured sizes or durations change as well.
  return JSON.stringify({ database: row, media: LESSON_MEDIA });
}

export function invalidateCatalog() {
  cache = undefined;
}

export async function getCatalog(opts: { includeDrafts?: boolean } = {}): Promise<CatalogSnapshot> {
  const stamp = await catalogStamp();
  if (!opts.includeDrafts && cache?.stamp === stamp) return cache.snapshot;

  const d = await db();
  const courseRows = await d
    .select({ course: schema.courses, instructor: schema.instructors })
    .from(schema.courses)
    .leftJoin(schema.instructors, eq(schema.instructors.id, schema.courses.instructorId))
    .where(opts.includeDrafts ? undefined : eq(schema.courses.status, 'published'))
    .orderBy(asc(schema.courses.publishedAt));
  const ids = courseRows.map((r) => r.course.id);
  const [moduleRows, lessonRows, reviewRows] = ids.length
    ? await Promise.all([
        d.select().from(schema.courseModules).where(inArray(schema.courseModules.courseId, ids)).orderBy(asc(schema.courseModules.position)),
        d
          .select({
            id: schema.lessons.id,
            courseId: schema.lessons.courseId,
            moduleId: schema.lessons.moduleId,
            key: schema.lessons.key,
            title: schema.lessons.title,
            minutes: schema.lessons.minutes,
            type: schema.lessons.type,
            sizeMb: schema.lessons.sizeMb,
            audioSizeMb: schema.lessons.audioSizeMb,
            mediaUrl: schema.lessons.mediaUrl,
            position: schema.lessons.position,
          })
          .from(schema.lessons)
          .where(inArray(schema.lessons.courseId, ids))
          .orderBy(asc(schema.lessons.position)),
        d.select().from(schema.courseReviews).where(inArray(schema.courseReviews.courseId, ids)).orderBy(desc(schema.courseReviews.createdAt)),
      ])
    : [[], [], []];

  const lessonIds = new Map<string, string>();
  const lessonKeysById = new Map<string, { courseId: string; key: string }>();
  const courses: Course[] = courseRows.map(({ course, instructor }) => {
    const modules: Module[] = moduleRows
      .filter((m) => m.courseId === course.id)
      .map((m) => ({
        id: m.key,
        week: m.week,
        title: m.title,
        lessons: lessonRows
          .filter((l) => l.moduleId === m.id)
          .map((l) => {
            const bundled = LESSON_MEDIA[`${course.id}:${l.key}`];
            const mediaUrl = l.mediaUrl ?? bundled?.url;
            const bundledVideo = bundled && mediaUrl === bundled.url;
            lessonIds.set(`${course.id}:${l.key}`, l.id);
            lessonKeysById.set(l.id, { courseId: course.id, key: l.key });
            return {
              id: l.key.split('/')[1],
              title: l.title,
              minutes: bundledVideo ? Math.ceil(bundled.durationSeconds / 60) : l.minutes,
              type: (l.type === 'practice' ? 'reading' : l.type) as LessonType,
              // Sizes are honest: until a video file is uploaded, a video lesson is its transcript
              // and quiz text (well under 0.1 MB), with no audio-only variant to offer.
              sizeMb: l.type === 'video' && !mediaUrl ? 0.1 : bundledVideo ? bundled.sizeMb : l.sizeMb,
              ...(l.audioSizeMb != null && mediaUrl && !bundledVideo ? { audioSizeMb: l.audioSizeMb } : {}),
              ...(l.type === 'video' && !mediaUrl ? { mediaPending: true } : {}),
            };
          }),
      }));
    const reviews: Review[] = reviewRows
      .filter((r) => r.courseId === course.id)
      .slice(0, 5)
      .map((r) => ({ id: r.id, author: r.authorName, rating: r.rating, date: r.createdAt.toISOString().slice(0, 10), text: r.body }));
    return {
      id: course.id,
      title: course.title,
      summary: course.summary,
      category: course.categoryId as Course['category'],
      level: course.level,
      durationWeeks: course.durationWeeks,
      totalHours: course.totalHours,
      priceNaira: course.priceKobo / 100,
      instalmentsAvailable: course.instalmentsAvailable,
      certificate: course.certificateAvailable,
      rating: course.rating,
      reviewCount: course.reviewCount,
      instructor: { name: instructor?.name ?? 'Lumen', title: instructor?.title ?? '', bio: instructor?.bio ?? '' },
      objectives: course.objectives,
      modules,
      reviews,
      availableLanguages: course.availableLanguages as Course['availableLanguages'],
      popularThisWeek: course.popularThisWeek,
      publishedAt: (course.publishedAt ?? course.createdAt).toISOString().slice(0, 10),
      tags: course.tags,
      ...(course.status !== 'published' ? { status: course.status } : {}),
    } as Course;
  });

  const version = createHash('sha1').update(stamp).digest('hex').slice(0, 16);
  const snapshot = { version, courses, lessonIds, lessonKeysById };
  if (!opts.includeDrafts) cache = { stamp, snapshot };
  return snapshot;
}

export async function findCourse(courseId: string): Promise<Course | undefined> {
  return (await getCatalog()).courses.find((c) => c.id === courseId);
}

export function allLessonKeys(course: Course): string[] {
  return course.modules.flatMap((m) => m.lessons.map((l) => `${m.id}/${l.id}`));
}

/** Lesson body for a learner. Access: enrolled, the free first-lesson preview, or admin. */
export async function getLessonPackage(courseId: string, lessonKey: string): Promise<{ pkg: LessonPackage; lessonId: string } | undefined> {
  const d = await db();
  const rows = await d
    .select({ id: schema.lessons.id, content: schema.lessons.content, contentVersion: schema.lessons.contentVersion, mediaUrl: schema.lessons.mediaUrl })
    .from(schema.lessons)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.lessons.courseId))
    .where(and(eq(schema.lessons.courseId, courseId), eq(schema.lessons.key, lessonKey), eq(schema.courses.status, 'published')))
    .limit(1);
  const row = rows[0];
  if (!row) return undefined;
  const content = row.content as Partial<LessonPackage>;
  const contentKey = `${courseId}:${lessonKey}`;
  const bundled = LESSON_MEDIA[contentKey];
  const mediaUrl = row.mediaUrl ?? bundled?.url ?? null;
  return {
    lessonId: row.id,
    pkg: {
      capabilities: { worksOffline: true },
      ...content,
      ...(row.contentVersion <= 2 && FREE_LESSON_NOTES[contentKey] ? { transcript: FREE_LESSON_NOTES[contentKey] } : {}),
      courseId,
      lessonKey,
      contentVersion: row.contentVersion,
      mediaUrl,
      mediaSource: bundled && mediaUrl === bundled.url ? bundled.source : content.mediaUrl === mediaUrl ? content.mediaSource : undefined,
    },
  };
}

// ─── Server-side search (used by the AI assistant and the paginated API) ─────

export interface CourseQuery {
  q?: string;
  category?: string;
  level?: Course['level'];
  maxWeeks?: number;
  maxWeeksExclusive?: number;
  free?: boolean;
  certificate?: boolean;
  maxPriceNaira?: number;
  sort?: 'relevance' | 'popular' | 'newest' | 'price-asc' | 'price-desc' | 'shortest' | 'rating';
  page?: number;
  pageSize?: number;
}

export interface CourseSearchResult {
  total: number;
  page: number;
  pageSize: number;
  courses: Course[];
  /** Which constraints were dropped to find anything, if any. */
  relaxed: string[];
}

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);

const STOP = new Set(['a', 'an', 'the', 'for', 'to', 'of', 'in', 'on', 'and', 'with', 'my', 'me', 'i', 'course', 'courses', 'class', 'learn', 'find', 'want', 'that', 'can', 'complete', 'under', 'weeks', 'week', 'beginner', 'free', 'some', 'show', 'is', 'there', 'any']);

/** Keyword relevance over the catalogue (title > tags > summary > objectives), prefix aware. */
export function relevance(course: Course, q: string): number {
  const tokens = words(q).filter((t) => !STOP.has(t));
  if (!tokens.length) return 1;
  const fields: Array<[string, number]> = [
    [course.title, 6],
    [course.tags.join(' '), 4],
    [course.category.replace('-', ' '), 3],
    [course.summary, 2],
    [course.objectives.join(' '), 1],
  ];
  let total = 0;
  let matched = 0;
  for (const t of tokens) {
    let best = 0;
    for (const [text, w] of fields) {
      const ws = words(text);
      if (ws.includes(t)) best = Math.max(best, w * 1.5);
      else if (ws.some((x) => x.startsWith(t) || (t.length > 3 && x.includes(t)))) best = Math.max(best, w);
    }
    if (best > 0) matched++;
    total += best;
  }
  // At least half the meaningful words must match: "data science" still finds "Data Analysis".
  return matched >= Math.ceil(tokens.length / 2) ? total : 0;
}

const popularity = (c: Course) => c.reviewCount * c.rating + (c.popularThisWeek ? 5000 : 0);

function applyFilters(list: Course[], f: CourseQuery): Course[] {
  return list.filter(
    (c) =>
      (!f.category || c.category === f.category) &&
      (!f.level || c.level === f.level) &&
      (f.maxWeeks === undefined || c.durationWeeks <= f.maxWeeks) &&
      (f.maxWeeksExclusive === undefined || c.durationWeeks < f.maxWeeksExclusive) &&
      (f.free === undefined || (f.free ? c.priceNaira === 0 : c.priceNaira > 0)) &&
      (f.maxPriceNaira === undefined || c.priceNaira <= f.maxPriceNaira) &&
      (!f.certificate || c.certificate),
  );
}

export async function searchCourses(query: CourseQuery): Promise<CourseSearchResult> {
  const { courses } = await getCatalog();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 20));
  const rank = (list: Course[]) => {
    const scored = list.map((c) => ({ c, s: query.q ? relevance(c, query.q) : 1 })).filter((x) => x.s > 0);
    const sort = query.sort ?? (query.q ? 'relevance' : 'popular');
    scored.sort((a, b) => {
      switch (sort) {
        case 'newest':
          return b.c.publishedAt.localeCompare(a.c.publishedAt);
        case 'price-asc':
          return a.c.priceNaira - b.c.priceNaira;
        case 'price-desc':
          return b.c.priceNaira - a.c.priceNaira;
        case 'shortest':
          return a.c.durationWeeks - b.c.durationWeeks;
        case 'rating':
          return b.c.rating - a.c.rating;
        case 'popular':
          return popularity(b.c) - popularity(a.c);
        default:
          return b.s - a.s || popularity(b.c) - popularity(a.c);
      }
    });
    return scored.map((x) => x.c);
  };

  let results = rank(applyFilters(courses, query));
  const relaxed: string[] = [];
  if (!results.length && (query.maxWeeks !== undefined || query.maxWeeksExclusive !== undefined)) {
    relaxed.push('duration');
    results = rank(applyFilters(courses, { ...query, maxWeeks: undefined, maxWeeksExclusive: undefined }));
  }
  if (!results.length && query.level) {
    relaxed.push('level');
    results = rank(applyFilters(courses, { ...query, maxWeeks: undefined, maxWeeksExclusive: undefined, level: undefined }));
  }
  return { total: results.length, page, pageSize, relaxed, courses: results.slice((page - 1) * pageSize, page * pageSize) };
}

/** Full-text retrieval over lesson bodies for tutor grounding (RAG). Only published courses. */
export async function retrieveLessonPassages(courseId: string | null, question: string, limit = 4) {
  const d = await db();
  const q = words(question)
    .filter((w) => !STOP.has(w))
    .slice(0, 12)
    .join(' | ');
  if (!q) return [];
  const rows = await d
    .select({
      courseId: schema.lessons.courseId,
      key: schema.lessons.key,
      title: schema.lessons.title,
      content: schema.lessons.content,
      rank: sql<number>`ts_rank(${schema.lessons.search}, to_tsquery('english', ${q}))`,
    })
    .from(schema.lessons)
    .innerJoin(schema.courses, eq(schema.courses.id, schema.lessons.courseId))
    .where(
      and(
        eq(schema.courses.status, 'published'),
        courseId ? eq(schema.lessons.courseId, courseId) : undefined,
        sql`${schema.lessons.search} @@ to_tsquery('english', ${q})`,
      ),
    )
    .orderBy(sql`5 desc`)
    .limit(limit);
  return rows.map((r) => ({ courseId: r.courseId, lessonKey: r.key, title: r.title, text: packageText(r.content as LessonPackage).slice(0, 1500), rank: r.rank }));
}

/** Plain text of a lesson package, for retrieval and prompts. */
export function packageText(pkg: Partial<LessonPackage>): string {
  const parts: string[] = [];
  if (pkg.reading) parts.push(pkg.reading.intro, ...pkg.reading.sections.map((s) => `${s.heading}: ${s.body}`));
  if (pkg.transcript) parts.push(...pkg.transcript);
  for (const s of pkg.sections ?? [])
    for (const b of s.blocks) {
      if (b.type === 'p' || b.type === 'h' || b.type === 'callout') parts.push(b.text);
      else if (b.type === 'list') parts.push(b.items.join('; '));
      else if (b.type === 'code') parts.push(b.code);
      else if (b.type === 'table') parts.push(b.rows.map((r) => r.join(' ')).join('; '));
      else if (b.type === 'exercise') parts.push(b.prompt);
    }
  return parts.join('\n');
}
