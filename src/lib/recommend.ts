import { COURSES, getCourse } from '../data/courses';
import type { Enrolment, LearnerState } from '../data/seed';
import type { Course } from '../data/types';
import { allLessons, courseProgress, type CourseProgress, type LessonRef } from './progress';
import { byPopularity } from './search';
import { isCourseComingSoon } from '../shared/courseAvailability';

const LIMIT = 4;

const notEnrolled = (state: LearnerState) => (c: Course) => !state.enrolments[c.id];

/** Interest-matched, not-yet-enrolled courses; falls back to popular ones. */
export function recommendedFor(state: LearnerState): Course[] {
  const pool = COURSES.filter((c) => !isCourseComingSoon(c) && notEnrolled(state)(c));
  const matched = state.interests.length ? pool.filter((c) => state.interests.includes(c.category)) : [];
  return byPopularity(matched.length ? matched : pool).slice(0, LIMIT);
}

export function popularThisWeek(): Course[] {
  return byPopularity(COURSES.filter((c) => c.popularThisWeek && !isCourseComingSoon(c))).slice(0, LIMIT);
}

export function freeCourses(state: LearnerState): Course[] {
  return byPopularity(COURSES.filter((c) => c.priceNaira === 0 && notEnrolled(state)(c))).slice(0, LIMIT);
}

export interface InProgress {
  course: Course;
  enrolment: Enrolment;
  progress: CourseProgress;
  /** The lesson to open next: the one left open, else the first unfinished. */
  resume: LessonRef;
}

/** Unfinished courses, most recently studied first. */
export function inProgressCourses(state: LearnerState): InProgress[] {
  return Object.values(state.enrolments)
    .map((enrolment) => {
      const course = getCourse(enrolment.courseId);
      if (!course || isCourseComingSoon(course)) return null;
      const progress = courseProgress(course, enrolment.completedLessons);
      if (progress.complete || !progress.next) return null;
      const lessons = allLessons(course);
      const open = lessons.find((l) => l.key === enrolment.lastLessonKey && !enrolment.completedLessons.includes(l.key));
      return { course, enrolment, progress, resume: open ?? progress.next };
    })
    .filter((x): x is InProgress => x !== null)
    .sort((a, b) => (b.enrolment.lastStudiedAt ?? b.enrolment.enrolledAt).localeCompare(a.enrolment.lastStudiedAt ?? a.enrolment.enrolledAt));
}

export function lessonPath(courseId: string, ref: LessonRef): string {
  return `/learn/${courseId}/${ref.module.id}/${ref.lesson.id}`;
}
