import { getCourse } from '../data/courses';
import { dayKey, type LearnerState } from '../data/seed';
import { allLessons, courseProgress } from '../lib/progress';
import type { SyncOp } from '../shared/sync';

/**
 * Applies one sync operation to the local learner state. Pure: the same function updates
 * the screen instantly when the learner acts, and re-applies ops that are still waiting
 * to sync on top of each fresh server copy, so the screen never jumps backwards.
 * The server applies the same ops with its own rules and has the final say.
 */
const round1 = (n: number) => Math.round(n * 10) / 10;

export function applyOp(s: LearnerState, op: SyncOp): LearnerState {
  switch (op.type) {
    case 'enrol_free': {
      if (s.enrolments[op.courseId]) return s;
      return { ...s, enrolments: { ...s.enrolments, [op.courseId]: { courseId: op.courseId, enrolledAt: op.at, paidWith: 'free', completedLessons: [], lastStudiedAt: op.at } } };
    }
    case 'lesson_open': {
      const e = s.enrolments[op.courseId];
      if (!e) return s;
      return { ...s, lastDevice: op.device, enrolments: { ...s.enrolments, [op.courseId]: { ...e, lastLessonKey: op.lessonKey, lastStudiedAt: op.at } } };
    }
    case 'lesson_complete': {
      const course = getCourse(op.courseId);
      const e = s.enrolments[op.courseId];
      if (!course || !e || e.completedLessons.includes(op.lessonKey)) return s;
      const completedLessons = [...e.completedLessons, op.lessonKey];
      const yesterday = dayKey(new Date(new Date(`${op.day}T12:00:00`).getTime() - 86_400_000));
      const streakDays = s.lastActiveDay === op.day ? s.streakDays : s.lastActiveDay === yesterday ? s.streakDays + 1 : 1;
      let certificates = s.certificates;
      if (courseProgress(course, completedLessons).complete && course.certificate && !s.certificates.some((c) => c.courseId === op.courseId)) {
        // Shown at once, confirmed (with its real id) when the server issues it.
        certificates = [...certificates, { id: `PENDING-${op.courseId}`, courseId: op.courseId, issuedAt: op.at }];
      }
      const lessonMinutes = allLessons(course).find((l) => l.key === op.lessonKey)?.lesson.minutes ?? op.minutes;
      return {
        ...s,
        streakDays,
        lastActiveDay: op.day,
        activity: { ...s.activity, [op.day]: (s.activity?.[op.day] ?? 0) + lessonMinutes },
        nightOwl: s.nightOwl || op.hour >= 21 || op.hour < 5,
        weeklyDoneHours: round1(s.weeklyDoneHours + lessonMinutes / 60),
        certificates,
        deadlines: s.deadlines.filter((d) => !(d.courseId === op.courseId && d.lessonKey === op.lessonKey)),
        enrolments: { ...s.enrolments, [op.courseId]: { ...e, completedLessons, lastLessonKey: op.lessonKey, lastStudiedAt: op.at } },
      };
    }
    case 'quiz_result': {
      const key = `${op.courseId}:${op.lessonKey}`;
      const percent = Math.round((op.score / op.total) * 100);
      const before = s.quizScores?.[key] ?? 0;
      return {
        ...s,
        quizScores: { ...s.quizScores, [key]: Math.max(before, percent) },
        perfectQuizzes: percent === 100 && before < 100 ? s.perfectQuizzes + 1 : s.perfectQuizzes,
      };
    }
    case 'onboarding':
      return { ...s, interests: op.interests, weeklyGoalHours: op.weeklyGoalHours, onboarded: true };
    case 'weekly_goal':
      return { ...s, weeklyGoalHours: op.hours };
    case 'data_saved':
      return { ...s, dataSavedMb: round1(s.dataSavedMb + op.mb) };
    default:
      // Notes, simulator sessions and evidence live in their own stores.
      return s;
  }
}
