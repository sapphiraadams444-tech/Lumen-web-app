import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readJSON, writeJSON } from './storage';
import { dayKey, SIGNED_OUT, type Download, type LearnerState, type PaymentMethod } from '../data/seed';
import { getCourse } from '../data/courses';
import type { CategoryId } from '../data/types';
import { courseProgress } from '../lib/progress';
import { api, ApiError, isNetworkError } from '../lib/api';
import { loadServerConfig } from '../lib/config';
import { bumpAttempts, enqueue, onPendingChange, pending, removeOps } from '../offline/outbox';
import { idb } from '../offline/idb';
import type { PushResponse, SyncOp } from '../shared/sync';
import { applyOp } from './reducer';
import { useOnline } from './network';

/** What happened when a lesson was marked complete, so the UI can celebrate the right thing. */
export interface CompletionResult {
  moduleCompleted: boolean;
  courseCompleted: boolean;
  certificateId?: string;
}

/** Fields every op shares are filled in here; callers give only what is specific. */
type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
export type OpInput = DistributiveOmit<SyncOp, 'id' | 'at' | 'day'>;

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error' | 'signed-out';

export interface SyncInfo {
  status: SyncStatus;
  /** Changes on this device not yet on the server. */
  pending: number;
  lastSyncedAt: string | null;
  /** The server session ended (logged out elsewhere, expired) while changes wait to sync. */
  sessionExpired: boolean;
}

interface LearnerContextValue {
  state: LearnerState;
  signedIn: boolean;
  sync: SyncInfo;
  logIn: (email: string, password: string) => Promise<void>;
  signUp: (input: { name: string; email: string; password: string }) => Promise<void>;
  logOut: () => Promise<void>;
  /** Demo deployments: restore the demo learner on the server. */
  resetDemo: () => Promise<void>;
  completeOnboarding: (data: { interests: CategoryId[]; weeklyGoalHours: number | null }) => void;
  setWeeklyGoal: (hours: number | null) => void;
  /** Free courses: works offline (synced later). */
  enrol: (courseId: string, paidWith: 'free') => void;
  /** Paid courses: needs the network; resolves once the server confirms the enrolment. */
  enrolPaid: (courseId: string, method: Exclude<PaymentMethod, 'free'>, idempotencyKey: string, testOutcome?: 'decline') => Promise<void>;
  openLesson: (courseId: string, lessonKey: string) => void;
  completeLesson: (courseId: string, lessonKey: string) => CompletionResult;
  recordQuiz: (courseId: string, lessonKey: string, score: number, total: number) => void;
  saveDownload: (key: string, download: Download) => void;
  removeDownload: (key: string) => void;
  addDataSaved: (mb: number) => void;
  /** Queue any other op (notes, evidence, simulator saves) for sync. */
  queueOp: (op: OpInput) => void;
  /** Push queued changes and pull the server copy now. */
  syncNow: () => Promise<void>;
  /** Re-reads the server copy (after a change made directly through the API). */
  refresh: () => Promise<void>;
}

const STORAGE_KEY = 'learner';
const LearnerContext = createContext<LearnerContextValue | null>(null);

export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
        const r = (Math.random() * 16) | 0;
        return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

const device = (): 'phone' | 'laptop' => {
  try {
    return window.matchMedia('(pointer: coarse)').matches ? 'phone' : 'laptop';
  } catch {
    return 'phone';
  }
};

type ServerState = Omit<LearnerState, 'downloads' | 'syncedAt'> & {
  account: NonNullable<LearnerState['account']>;
  enrolments: Record<string, LearnerState['enrolments'][string] & { status: string }>;
  language: string;
};

/** Server copy → local state. Downloads are per device and stay as they are. */
function fromServer(server: ServerState, local: LearnerState): LearnerState {
  const sameAccount = local.account?.email === server.account.email;
  const enrolments: LearnerState['enrolments'] = {};
  for (const [id, e] of Object.entries(server.enrolments)) {
    if (e.status !== 'active' && e.status !== 'completed') continue;
    const { status: _status, ...rest } = e;
    void _status;
    enrolments[id] = rest;
  }
  return {
    account: server.account,
    onboarded: server.onboarded,
    interests: server.interests,
    weeklyGoalHours: server.weeklyGoalHours,
    weeklyDoneHours: server.weeklyDoneHours,
    streakDays: server.streakDays,
    enrolments,
    certificates: server.certificates,
    deadlines: server.deadlines,
    dataSavedMb: server.dataSavedMb,
    downloads: sameAccount ? local.downloads : {},
    lastActiveDay: server.lastActiveDay,
    activity: server.activity,
    nightOwl: server.nightOwl,
    perfectQuizzes: server.perfectQuizzes,
    lastDevice: server.lastDevice,
    quizScores: server.quizScores,
    aiPersonalisation: server.aiPersonalisation,
    syncedAt: new Date().toISOString(),
  };
}

export function LearnerProvider({ children }: { children: ReactNode }) {
  const online = useOnline();
  const [state, setState] = useState<LearnerState>(() => readJSON(STORAGE_KEY, SIGNED_OUT));
  const [pendingOps, setPendingOps] = useState(0);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [sessionExpired, setSessionExpired] = useState(false);

  const stateRef = useRef(state);
  const onlineRef = useRef(online);
  onlineRef.current = online;
  useEffect(() => {
    stateRef.current = state;
    writeJSON(STORAGE_KEY, state);
  }, [state]);

  const commit = useCallback((next: LearnerState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => onPendingChange(setPendingOps), []);

  // ── Sync engine ─────────────────────────────────────────────────────────────
  const running = useRef<Promise<void> | null>(null);

  /** Server copy, plus whatever is still waiting in the outbox applied on top. */
  const pull = useCallback(async () => {
    const server = await api<ServerState>(`/me/state?today=${dayKey()}`);
    const queued = await pending(server.account.email);
    let next = fromServer(server, stateRef.current);
    for (const q of queued) next = applyOp(next, q.op);
    commit(next);
    setSessionExpired(false);
  }, [commit]);

  const runSync = useCallback(async () => {
    const account = stateRef.current.account?.email;
    if (!account) return setStatus('signed-out');
    if (!onlineRef.current) {
      if ((await pending(account)).length) requestBackgroundSync();
      return setStatus('offline');
    }
    setStatus('syncing');
    try {
      // Push in order, in batches; the server ignores any op id it has already applied.
      for (;;) {
        const queued = (await pending(account)).slice(0, 200);
        if (!queued.length) break;
        const res = await api<PushResponse>('/sync/push', { method: 'POST', body: { ops: queued.map((q) => q.op) }, timeoutMs: 30_000 });
        const retry = new Set(res.results.filter((r) => r.reason === 'server_error_retry').map((r) => r.id));
        await removeOps(queued.filter((q) => !retry.has(q.id)).map((q) => q.id));
        if (retry.size) {
          await bumpAttempts(queued.filter((q) => retry.has(q.id)));
          break;
        }
      }
      await pull();
      setStatus('idle');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        // Signed out on the server. With nothing waiting, sign out here too; otherwise keep the
        // work on the device and ask the learner to log in again so it can sync.
        if (!(await pending(account)).length) {
          commit(SIGNED_OUT);
          return setStatus('signed-out');
        }
        setSessionExpired(true);
        return setStatus('error');
      }
      if (isNetworkError(e)) requestBackgroundSync();
      setStatus(isNetworkError(e) ? 'offline' : 'error');
    }
  }, [commit, pull]);

  const syncNow = useCallback(() => {
    running.current ??= runSync().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [runSync]);

  // Sync shortly after each change (batched), when the connection returns, when the app comes
  // back to the foreground, when the service worker's background sync fires, and every minute.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scheduleSync = useCallback(
    (delay = 1500) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void syncNow(), delay);
    },
    [syncNow],
  );

  useEffect(() => {
    if (online) scheduleSync(300);
    else setStatus(stateRef.current.account ? 'offline' : 'signed-out');
  }, [online, scheduleSync]);

  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && scheduleSync(300);
    const onMessage = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type === 'lumen-sync') scheduleSync(0);
    };
    document.addEventListener('visibilitychange', onVisible);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    const every = setInterval(() => scheduleSync(0), 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
      clearInterval(every);
    };
  }, [scheduleSync]);

  /** Apply locally now, store in the outbox, sync soon. */
  const queueOp = useCallback(
    (input: OpInput) => {
      const s = stateRef.current;
      if (!s.account) return;
      const op = { ...input, id: newId(), at: new Date().toISOString(), day: dayKey() } as SyncOp;
      commit(applyOp(s, op));
      void enqueue(s.account.email, op).then(() => {
        // Ask the service worker to sync even if the tab is closed before the connection returns.
        void navigator.serviceWorker?.ready
          .then((reg) => (reg as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }).sync?.register('lumen-sync'))
          .catch(() => undefined);
        scheduleSync();
      });
    },
    [commit, scheduleSync],
  );

  // ── Account ────────────────────────────────────────────────────────────────
  const afterAuth = useCallback(async () => {
    setSessionExpired(false);
    // A different learner on this device: don't show the previous learner's offline copies.
    await pull();
    await syncNow();
  }, [pull, syncNow]);

  const logIn = useCallback(
    async (email: string, password: string) => {
      await api('/auth/login', { method: 'POST', body: { email, password } });
      const prev = stateRef.current.account?.email;
      if (prev && prev !== email.trim().toLowerCase()) await clearDeviceContent();
      await afterAuth();
    },
    [afterAuth],
  );

  const signUp = useCallback(
    async (input: { name: string; email: string; password: string }) => {
      await api('/auth/register', { method: 'POST', body: input });
      await clearDeviceContent();
      commit(SIGNED_OUT);
      await afterAuth();
    },
    [afterAuth, commit],
  );

  const logOut = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* offline: the local copy is still cleared; the server session expires on its own */
    }
    // Shared phones: remove this learner's saved lessons and notes from the device.
    await clearDeviceContent();
    setSessionExpired(false);
    commit(SIGNED_OUT);
  }, [commit]);

  const resetDemo = useCallback(async () => {
    await api('/me/reset-demo', { method: 'POST' });
    const account = stateRef.current.account?.email;
    if (account) await removeOps((await pending(account)).map((q) => q.id));
    await clearDeviceContent();
    commit({ ...stateRef.current, downloads: {} });
    await pull();
  }, [commit, pull]);

  // Shareable demo link: ?demo=amina logs into the demo learner (demo deployments only).
  useEffect(() => {
    let url: URL;
    try {
      url = new URL(window.location.href);
    } catch {
      return;
    }
    if (url.searchParams.get('demo') !== 'amina') return;
    url.searchParams.delete('demo');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    void loadServerConfig().then((c) => (c.demo ? logIn(c.demo.email, c.demo.password).catch(() => undefined) : undefined));
  }, [logIn]);

  // ── Learning actions ───────────────────────────────────────────────────────
  const completeOnboarding = useCallback(
    ({ interests, weeklyGoalHours }: { interests: CategoryId[]; weeklyGoalHours: number | null }) => queueOp({ type: 'onboarding', interests, weeklyGoalHours }),
    [queueOp],
  );
  const setWeeklyGoal = useCallback((hours: number | null) => queueOp({ type: 'weekly_goal', hours }), [queueOp]);
  const enrol = useCallback((courseId: string) => queueOp({ type: 'enrol_free', courseId }), [queueOp]);

  const enrolPaid = useCallback(
    async (courseId: string, method: Exclude<PaymentMethod, 'free'>, idempotencyKey: string, testOutcome?: 'decline') => {
      await api('/enrolments', { method: 'POST', body: { courseId, method, idempotencyKey, testOutcome }, timeoutMs: 30_000 });
      await syncNow();
    },
    [syncNow],
  );

  const openLesson = useCallback(
    (courseId: string, lessonKey: string) => {
      const e = stateRef.current.enrolments[courseId];
      if (!e || e.lastLessonKey === lessonKey) return;
      queueOp({ type: 'lesson_open', courseId, lessonKey, device: device() });
    },
    [queueOp],
  );

  const completeLesson = useCallback(
    (courseId: string, lessonKey: string): CompletionResult => {
      const s = stateRef.current;
      const course = getCourse(courseId);
      const e = s.enrolments[courseId];
      if (!course || !e || e.completedLessons.includes(lessonKey)) return { moduleCompleted: false, courseCompleted: false };
      const before = courseProgress(course, e.completedLessons);
      const minutes = course.modules.flatMap((m) => m.lessons.map((l) => ({ key: `${m.id}/${l.id}`, minutes: l.minutes }))).find((l) => l.key === lessonKey)?.minutes ?? 0;
      queueOp({ type: 'lesson_complete', courseId, lessonKey, minutes, hour: new Date().getHours() });
      const after = courseProgress(course, stateRef.current.enrolments[courseId]?.completedLessons ?? []);
      return {
        moduleCompleted: after.modulesDone > before.modulesDone,
        courseCompleted: after.complete,
        certificateId: stateRef.current.certificates.find((c) => c.courseId === courseId)?.id,
      };
    },
    [queueOp],
  );

  const recordQuiz = useCallback(
    (courseId: string, lessonKey: string, score: number, total: number) => {
      if (total > 0) queueOp({ type: 'quiz_result', courseId, lessonKey, score, total });
    },
    [queueOp],
  );

  const addDataSaved = useCallback((mb: number) => mb > 0 && queueOp({ type: 'data_saved', mb: Math.round(mb * 10) / 10 }), [queueOp]);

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

  const sync = useMemo<SyncInfo>(
    () => ({ status: state.account ? status : 'signed-out', pending: pendingOps, lastSyncedAt: state.syncedAt ?? null, sessionExpired }),
    [state.account, state.syncedAt, status, pendingOps, sessionExpired],
  );

  const value = useMemo(
    () => ({
      state,
      signedIn: state.account !== null,
      sync,
      logIn,
      signUp,
      logOut,
      resetDemo,
      completeOnboarding,
      setWeeklyGoal,
      enrol,
      enrolPaid,
      openLesson,
      completeLesson,
      recordQuiz,
      saveDownload,
      removeDownload,
      addDataSaved,
      queueOp,
      syncNow,
      refresh: pull,
    }),
    [state, sync, logIn, signUp, logOut, resetDemo, completeOnboarding, setWeeklyGoal, enrol, enrolPaid, openLesson, completeLesson, recordQuiz, saveDownload, removeDownload, addDataSaved, queueOp, syncNow, pull],
  );
  return <LearnerContext.Provider value={value}>{children}</LearnerContext.Provider>;
}

/**
 * Ask the browser to wake the service worker ('lumen-sync') when the connection returns, so the
 * outbox is pushed even if Lumen is closed by then. Chromium browsers only; elsewhere sync runs
 * when the app is next opened or comes back online.
 */
function requestBackgroundSync() {
  if (!('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.ready
    .then((reg) => (reg as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }).sync?.register('lumen-sync'))
    .catch(() => undefined);
}

/** Removes saved lesson packages and notes from this device. */
async function clearDeviceContent() {
  try {
    await Promise.all([idb.clear('lessons'), idb.clear('notes')]);
  } catch {
    /* no IndexedDB */
  }
}

export function useLearner() {
  const ctx = useContext(LearnerContext);
  if (!ctx) throw new Error('useLearner must be used inside <LearnerProvider>');
  return ctx;
}
