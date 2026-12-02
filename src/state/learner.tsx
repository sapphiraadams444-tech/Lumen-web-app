import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readJSON, writeJSON } from './storage';
import {
  aminaSeed,
  dayKey,
  newLearner,
  SIGNED_OUT,
  type Account,
  type Download,
  type LearnerState,
  type PaymentMethod,
} from '../data/seed';
import { getCourse } from '../data/courses';
import type { CategoryId } from '../data/types';
import { allLessons, courseProgress } from '../lib/progress';

/** What happened when a lesson was marked complete, so the UI can celebrate the right thing. */
export interface CompletionResult {
  moduleCompleted: boolean;
  courseCompleted: boolean;
  certificateId?: string;
}

/**
 * Mock account + learning state. No backend: everything persists to
 * localStorage so the demo survives a refresh.
 */
interface LearnerContextValue {
  state: LearnerState;
  signedIn: boolean;
  /** Mock log in: any credentials open Amina's demo account. */
  logIn: () => void;
  /** Mock sign up: a fresh learner with the name they typed. */
  signUp: (account: Account) => void;
  logOut: () => void;
  /** Restores Amina's seed (Settings → Reset demo). */
  resetDemo: () => void;
  completeOnboarding: (data: { interests: CategoryId[]; weeklyGoalHours: number | null }) => void;
  setWeeklyGoal: (hours: number | null) => void;
  enrol: (courseId: string, paidWith: PaymentMethod) => void;
  /** Remember the lesson that was opened ("Continue where you left off"). */
  openLesson: (courseId: string, lessonKey: string) => void;
  completeLesson: (courseId: string, lessonKey: string) => CompletionResult;
  saveDownload: (key: string, download: Download) => void;
  removeDownload: (key: string) => void;
  addDataSaved: (mb: number) => void;
  recordPerfectQuiz: () => void;
}

const STORAGE_KEY = 'learner';
const LearnerContext = createContext<LearnerContextValue | null>(null);

function certificateId(): string {
  return `LMN-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 90000))}`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function LearnerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LearnerState>(() => {
    // Shareable demo link: any URL with ?demo=amina opens straight into Amina's account.
    try {
      if (new URLSearchParams(window.location.search).get('demo') === 'amina') return aminaSeed();
    } catch {
      /* no window (tests) */
    }
    return readJSON(STORAGE_KEY, SIGNED_OUT);
  });
  // Drop ?demo=amina after it's applied, so a refresh keeps the demo progress.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('demo')) {
        url.searchParams.delete('demo');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
    } catch {
      /* ignore */
    }
  }, []);

  // Latest state for actions that must return a result synchronously.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
    writeJSON(STORAGE_KEY, state);
  }, [state]);

  const commit = useCallback((next: LearnerState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const logIn = useCallback(() => commit(aminaSeed()), [commit]);
  const signUp = useCallback((account: Account) => commit(newLearner(account)), [commit]);
  const logOut = useCallback(() => commit(SIGNED_OUT), [commit]);
  const resetDemo = useCallback(() => commit(aminaSeed()), [commit]);

  const completeOnboarding = useCallback(
    ({ interests, weeklyGoalHours }: { interests: CategoryId[]; weeklyGoalHours: number | null }) =>
      commit({ ...stateRef.current, interests, weeklyGoalHours, onboarded: true }),
    [commit],
  );

  const setWeeklyGoal = useCallback((hours: number | null) => commit({ ...stateRef.current, weeklyGoalHours: hours }), [commit]);

  const enrol = useCallback(
    (courseId: string, paidWith: PaymentMethod) => {
      const s = stateRef.current;
      if (s.enrolments[courseId]) return;
      const now = new Date().toISOString();
      commit({
        ...s,
        enrolments: {
          ...s.enrolments,
          [courseId]: { courseId, enrolledAt: now, paidWith, completedLessons: [], lastStudiedAt: now },
        },
      });
    },
    [commit],
  );

  const openLesson = useCallback(
    (courseId: string, lessonKey: string) => {
      const s = stateRef.current;
      const e = s.enrolments[courseId];
      if (!e || e.lastLessonKey === lessonKey) return;
      commit({
        ...s,
        lastDevice: 'phone',
        enrolments: { ...s.enrolments, [courseId]: { ...e, lastLessonKey: lessonKey, lastStudiedAt: new Date().toISOString() } },
      });
    },
    [commit],
  );

  const completeLesson = useCallback(
    (courseId: string, lessonKey: string): CompletionResult => {
      const s = stateRef.current;
      const course = getCourse(courseId);
      const e = s.enrolments[courseId];
      if (!course || !e) return { moduleCompleted: false, courseCompleted: false };
      if (e.completedLessons.includes(lessonKey)) return { moduleCompleted: false, courseCompleted: false };

      const completedLessons = [...e.completedLessons, lessonKey];
      const ref = allLessons(course).find((l) => l.key === lessonKey);
      const before = courseProgress(course, e.completedLessons);
      const after = courseProgress(course, completedLessons);

      // Streak: +1 if the last active day was yesterday, unchanged if today, otherwise restart.
      const today = dayKey();
      const yesterday = dayKey(new Date(Date.now() - 86_400_000));
      const streakDays =
        s.lastActiveDay === today ? s.streakDays : s.lastActiveDay === yesterday ? s.streakDays + 1 : 1;

      let certificates = s.certificates;
      let certId: string | undefined;
      if (after.complete && course.certificate && !s.certificates.some((c) => c.courseId === courseId)) {
        certId = certificateId();
        certificates = [...s.certificates, { id: certId, courseId, issuedAt: new Date().toISOString() }];
      }

      const hour = new Date().getHours();
      commit({
        ...s,
        streakDays,
        lastActiveDay: today,
        activity: { ...s.activity, [today]: (s.activity?.[today] ?? 0) + (ref?.lesson.minutes ?? 0) },
        nightOwl: s.nightOwl || hour >= 21 || hour < 5,
        weeklyDoneHours: round1(s.weeklyDoneHours + (ref?.lesson.minutes ?? 0) / 60),
        certificates,
        // A finished lesson no longer has a deadline.
        deadlines: s.deadlines.filter((d) => !(d.courseId === courseId && d.lessonKey === lessonKey)),
        enrolments: {
          ...s.enrolments,
          [courseId]: { ...e, completedLessons, lastLessonKey: lessonKey, lastStudiedAt: new Date().toISOString() },
        },
      });
      return {
        moduleCompleted: after.modulesDone > before.modulesDone,
        courseCompleted: after.complete,
        certificateId: certId ?? s.certificates.find((c) => c.courseId === courseId)?.id,
      };
    },
    [commit],
  );

  const saveDownload = useCallback(
    (key: string, download: Download) => {
      const s = stateRef.current;
      commit({ ...s, downloads: { ...s.downloads, [key]: download } });
    },
    [commit],
  );

  const removeDownload = useCallback(
    (key: string) => {
      const s = stateRef.current;
      const rest = { ...s.downloads };
      delete rest[key];
      commit({ ...s, downloads: rest });
    },
    [commit],
  );

  const addDataSaved = useCallback(
    (mb: number) => {
      const s = stateRef.current;
      commit({ ...s, dataSavedMb: round1(s.dataSavedMb + mb) });
    },
    [commit],
  );

  const recordPerfectQuiz = useCallback(() => {
    const s = stateRef.current;
    commit({ ...s, perfectQuizzes: s.perfectQuizzes + 1 });
  }, [commit]);

  const value = useMemo(
    () => ({
      state,
      signedIn: state.account !== null,
      logIn,
      signUp,
      logOut,
      resetDemo,
      completeOnboarding,
      setWeeklyGoal,
      enrol,
      openLesson,
      completeLesson,
      saveDownload,
      removeDownload,
      addDataSaved,
      recordPerfectQuiz,
    }),
    [state, logIn, signUp, logOut, resetDemo, completeOnboarding, setWeeklyGoal, enrol, openLesson, completeLesson, saveDownload, removeDownload, addDataSaved, recordPerfectQuiz],
  );
  return <LearnerContext.Provider value={value}>{children}</LearnerContext.Provider>;
}

export function useLearner() {
  const ctx = useContext(LearnerContext);
  if (!ctx) throw new Error('useLearner must be used inside <LearnerProvider>');
  return ctx;
}
