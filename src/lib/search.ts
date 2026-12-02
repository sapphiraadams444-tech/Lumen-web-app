import type { Course } from '../data/types';
import { FILTER_GROUPS, type SortId } from '../features/explore/filters.config';

/** Active filters: group id → selected option ids. */
export type ActiveFilters = Record<string, string[]>;

/** Words that carry no meaning in a course search ("a course for beginners"). */
const STOP_WORDS = new Set(['a', 'an', 'the', 'for', 'to', 'of', 'in', 'on', 'and', 'with', 'my', 'i', 'course', 'courses', 'class', 'learn', 'how']);

export function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9₦]+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Relevance score; 0 means "no match". Every meaningful word must match
 * somewhere (AND), with prefix matching so "anal" finds "analysis".
 * `labels` supplies translated category/level names so search works in any UI language.
 */
export function scoreCourse(course: Course, tokens: string[], labels: { category: string; level: string }): number {
  if (tokens.length === 0) return 1;
  const fields: Array<[text: string, weight: number]> = [
    [course.title, 6],
    [course.tags.join(' '), 4],
    [labels.category, 3],
    [labels.level, 3],
    [course.summary, 2],
    [course.instructor.name, 1],
  ];
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const [text, weight] of fields) {
      const words = tokenize(text);
      if (words.some((w) => w === token)) best = Math.max(best, weight * 1.5);
      else if (words.some((w) => w.startsWith(token) || (token.length > 3 && w.includes(token)))) best = Math.max(best, weight);
    }
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

export function applyFilters(courses: Course[], active: ActiveFilters): Course[] {
  return courses.filter((course) =>
    FILTER_GROUPS.every((group) => {
      const selected = active[group.id];
      if (!selected?.length) return true;
      return group.options.some((o) => selected.includes(o.id) && o.match(course));
    }),
  );
}

export const popularity = (c: Course) => c.reviewCount * c.rating + (c.popularThisWeek ? 5000 : 0);

export function sortCourses(courses: Array<{ course: Course; score: number }>, sort: SortId) {
  const list = [...courses];
  switch (sort) {
    case 'relevance':
      return list.sort((a, b) => b.score - a.score || popularity(b.course) - popularity(a.course));
    case 'popular':
      return list.sort((a, b) => popularity(b.course) - popularity(a.course));
    case 'newest':
      return list.sort((a, b) => b.course.publishedAt.localeCompare(a.course.publishedAt));
    case 'price':
      return list.sort((a, b) => a.course.priceNaira - b.course.priceNaira || popularity(b.course) - popularity(a.course));
    case 'shortest':
      return list.sort((a, b) => a.course.totalHours - b.course.totalHours);
  }
}

export function byPopularity(courses: Course[]): Course[] {
  return [...courses].sort((a, b) => popularity(b) - popularity(a));
}
