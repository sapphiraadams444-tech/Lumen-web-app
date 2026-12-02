import type { Course, Lesson, Module } from '../data/types';

/** Stable id for a lesson inside a course: "m2/w2l1". */
export const lessonKey = (moduleId: string, lessonId: string) => `${moduleId}/${lessonId}`;

export interface LessonRef {
  module: Module;
  lesson: Lesson;
  key: string;
  /** 1-based position across the whole course ("Lesson 7"). */
  number: number;
}

export function allLessons(course: Course): LessonRef[] {
  let n = 0;
  return course.modules.flatMap((module) =>
    module.lessons.map((lesson) => ({ module, lesson, key: lessonKey(module.id, lesson.id), number: ++n })),
  );
}

export interface CourseProgress {
  lessonsDone: number;
  lessonsTotal: number;
  modulesDone: number;
  modulesTotal: number;
  /** 0–100, lesson-based. */
  percent: number;
  /** Minutes left across unfinished lessons. */
  minutesLeft: number;
  /** First unfinished lesson in course order. */
  next?: LessonRef;
  complete: boolean;
}

export function courseProgress(course: Course, completed: readonly string[]): CourseProgress {
  const done = new Set(completed);
  const lessons = allLessons(course);
  const lessonsDone = lessons.filter((l) => done.has(l.key)).length;
  const modulesDone = course.modules.filter((m) => m.lessons.every((l) => done.has(lessonKey(m.id, l.id)))).length;
  const remaining = lessons.filter((l) => !done.has(l.key));
  return {
    lessonsDone,
    lessonsTotal: lessons.length,
    modulesDone,
    modulesTotal: course.modules.length,
    percent: lessons.length ? (lessonsDone / lessons.length) * 100 : 0,
    minutesLeft: remaining.reduce((n, l) => n + l.lesson.minutes, 0),
    next: remaining[0],
    complete: remaining.length === 0,
  };
}

/** Lesson keys for the first `count` lessons: used to build seed data. */
export function firstLessonKeys(course: Course, count: number): string[] {
  return allLessons(course)
    .slice(0, count)
    .map((l) => l.key);
}
