import { allLessons, firstLessonKeys } from '../lib/progress';
import { getCourse } from './courses';
import type { CategoryId } from './types';

export type PaymentMethod = 'free' | 'card' | 'transfer' | 'instalments';

export interface Enrolment {
  courseId: string;
  enrolledAt: string; // ISO
  paidWith: PaymentMethod;
  /** Lesson keys ("m1/w1l1") the learner has completed. */
  completedLessons: string[];
  /** Last lesson opened, for "Continue where you left off". */
  lastLessonKey?: string;
  lastStudiedAt?: string;
}

export interface Certificate {
  /** e.g. LMN-2026-48213. "PENDING-<courseId>" while an offline completion waits to sync. */
  id: string;
  courseId: string;
  issuedAt: string;
}

export interface Deadline {
  id: string;
  courseId: string;
  lessonKey: string;
  due: string; // ISO
}

/** A lesson saved for offline use. Key: "courseId:moduleId/lessonId". */
export interface Download {
  courseId: string;
  lessonKey: string;
  sizeMb: number;
  /** Video lessons saved in Lite mode keep the audio + transcript version only. */
  audioOnly: boolean;
  savedAt: string;
}

export const downloadKey = (courseId: string, lessonKey: string) => `${courseId}:${lessonKey}`;

export interface Account {
  name: string;
  email: string;
  role?: 'learner' | 'admin';
}

export const isPendingCertificate = (id: string) => id.startsWith('PENDING-');

/** Everything about the signed-in learner. Persisted to localStorage. */
export interface LearnerState {
  account: Account | null;
  onboarded: boolean;
  interests: CategoryId[];
  weeklyGoalHours: number | null;
  weeklyDoneHours: number;
  streakDays: number;
  enrolments: Record<string, Enrolment>;
  certificates: Certificate[];
  deadlines: Deadline[];
  /** Mocked "You saved X MB this week with Lite mode". */
  dataSavedMb: number;
  downloads: Record<string, Download>;
  /** YYYY-MM-DD of the last day a lesson was completed (drives the streak). */
  lastActiveDay: string | null;
  /** Minutes learned per day (YYYY-MM-DD → minutes), for the weekly activity chart. */
  activity: Record<string, number>;
  /** Badge signals. */
  nightOwl: boolean;
  perfectQuizzes: number;
  /** Where the last session ended (cross-device "continue" line). */
  lastDevice: 'laptop' | 'phone';
  /** Best quiz score (0–100) per "courseId:lessonKey". */
  quizScores?: Record<string, number>;
  /** Whether the AI may use learning history (privacy control). */
  aiPersonalisation?: boolean;
  /** When the server copy was last pulled (ISO), for "Last synced". */
  syncedAt?: string;
}

export const SIGNED_OUT: LearnerState = {
  account: null,
  onboarded: false,
  interests: [],
  weeklyGoalHours: null,
  weeklyDoneHours: 0,
  streakDays: 0,
  enrolments: {},
  certificates: [],
  deadlines: [],
  dataSavedMb: 0,
  downloads: {},
  lastActiveDay: null,
  activity: {},
  nightOwl: false,
  perfectQuizzes: 0,
  lastDevice: 'phone',
};

/** A brand-new learner from sign-up: empty states everywhere, onboarding next. */
export function newLearner(account: Account): LearnerState {
  return { ...SIGNED_OUT, account };
}

const daysFromNow = (days: number, from = new Date()) => new Date(from.getTime() + days * 86_400_000).toISOString();

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * The demo learner (Amina, 20, undergraduate on Android with limited data):
 * Python Basics at 60%, CV Writing at 25%, Personal Budgeting completed with a
 * certificate, a 4-day streak, a 3-hour weekly goal (1.5 done) and one deadline.
 */
export function aminaSeed(now = new Date()): LearnerState {
  const python = getCourse('python-basics')!;
  const cv = getCourse('cv-writing')!;
  const budget = getCourse('budgeting-basics')!;
  const pythonDone = firstLessonKeys(python, 6); // 6 of 10 lessons = 60%
  const cvDone = firstLessonKeys(cv, 2); // 2 of 8 = 25%
  const budgetDone = allLessons(budget).map((l) => l.key);
  const week4Quiz = allLessons(python).find((l) => l.lesson.type === 'quiz' && l.module.week === 4)!;

  return {
    account: { name: 'Amina', email: 'amina.yusuf@example.com' },
    onboarded: true,
    interests: ['tech-data', 'career'],
    weeklyGoalHours: 3,
    weeklyDoneHours: 1.5,
    streakDays: 4,
    enrolments: {
      'python-basics': {
        courseId: 'python-basics',
        enrolledAt: daysFromNow(-21, now),
        paidWith: 'instalments',
        completedLessons: pythonDone,
        lastLessonKey: allLessons(python)[6].key, // opened lesson 7, not finished
        lastStudiedAt: daysFromNow(-1, now),
      },
      'cv-writing': {
        courseId: 'cv-writing',
        enrolledAt: daysFromNow(-9, now),
        paidWith: 'free',
        completedLessons: cvDone,
        lastStudiedAt: daysFromNow(-3, now),
      },
      'budgeting-basics': {
        courseId: 'budgeting-basics',
        enrolledAt: daysFromNow(-45, now),
        paidWith: 'free',
        completedLessons: budgetDone,
        lastStudiedAt: daysFromNow(-30, now),
      },
    },
    certificates: [{ id: 'LMN-2026-48213', courseId: 'budgeting-basics', issuedAt: daysFromNow(-30, now) }],
    deadlines: [{ id: 'd1', courseId: 'python-basics', lessonKey: week4Quiz.key, due: daysFromNow(2, now) }],
    dataSavedMb: 12,
    downloads: {
      // Three lessons, 6.2 MB (enough for the "Offline Ready" badge). Amina uses Lite mode on the bus,
      // so the video lessons are saved as audio + transcript.
      [downloadKey('python-basics', allLessons(python)[6].key)]: {
        courseId: 'python-basics',
        lessonKey: allLessons(python)[6].key, // For and while loops, 3.1 MB audio
        sizeMb: allLessons(python)[6].lesson.audioSizeMb ?? allLessons(python)[6].lesson.sizeMb,
        audioOnly: true,
        savedAt: daysFromNow(-1, now),
      },
      [downloadKey('python-basics', week4Quiz.key)]: {
        courseId: 'python-basics',
        lessonKey: week4Quiz.key, // Week 4 quiz: loops, 0.3 MB
        sizeMb: week4Quiz.lesson.sizeMb,
        audioOnly: false,
        savedAt: daysFromNow(-1, now),
      },
      [downloadKey('cv-writing', allLessons(cv)[2].key)]: {
        courseId: 'cv-writing',
        lessonKey: allLessons(cv)[2].key, // Your 3-line summary, 2.8 MB audio
        sizeMb: allLessons(cv)[2].lesson.audioSizeMb ?? allLessons(cv)[2].lesson.sizeMb,
        audioOnly: true,
        savedAt: daysFromNow(-3, now),
      },
    },
    // Studied yesterday: finishing a lesson today makes it a 5-day streak.
    lastActiveDay: dayKey(new Date(now.getTime() - 86_400_000)),
    // 4-day streak ending yesterday; 90 minutes = the 1.5 hours done this week.
    activity: Object.fromEntries(
      [20, 25, 15, 30].map((min, i) => [dayKey(new Date(now.getTime() - (4 - i) * 86_400_000)), min]),
    ),
    nightOwl: false,
    perfectQuizzes: 1,
    lastDevice: 'laptop',
  };
}
