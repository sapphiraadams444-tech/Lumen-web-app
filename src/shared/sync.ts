import type { CategoryId } from '../data/types';

/**
 * Offline-first sync contract. Every learner change becomes an operation with a
 * device-generated UUID. The device applies it locally at once, stores it in the
 * IndexedDB outbox, and pushes it when online. The server records each op id, so
 * re-sending after a dropped connection never applies anything twice.
 */
interface OpBase {
  /** UUID v4, generated on the device. */
  id: string;
  /** Device clock, ISO. Used for last-writer-wins where order matters. */
  at: string;
  /** Device local day YYYY-MM-DD (streaks follow the learner's calendar). */
  day: string;
}

export type SyncOp =
  | (OpBase & { type: 'enrol_free'; courseId: string })
  | (OpBase & { type: 'lesson_open'; courseId: string; lessonKey: string; device: 'phone' | 'laptop' })
  | (OpBase & { type: 'lesson_complete'; courseId: string; lessonKey: string; minutes: number; /** Device local hour 0–23 (night-owl badge). */ hour: number })
  | (OpBase & { type: 'quiz_result'; courseId: string; lessonKey: string; score: number; total: number })
  | (OpBase & { type: 'onboarding'; interests: CategoryId[]; weeklyGoalHours: number | null })
  | (OpBase & { type: 'weekly_goal'; hours: number | null })
  | (OpBase & { type: 'data_saved'; mb: number })
  | (OpBase & { type: 'note_upsert'; noteId: string; courseId: string | null; lessonKey: string | null; body: string; baseVersion: number })
  | (OpBase & { type: 'note_delete'; noteId: string })
  /** Learning-memory evidence from offline practice (chalkboard checks, simulator challenges). */
  | (OpBase & {
      type: 'evidence';
      skill: string;
      value: number;
      weight: number;
      observation?: { kind: 'misconception' | 'strength'; code: string; detail: string };
    })
  | (OpBase & { type: 'sim_save'; sessionId: string; kind: 'studio' | 'world' | 'arduino'; refKey: string; state: unknown; status: string });

export type SyncOpType = SyncOp['type'];

export interface SyncResult {
  id: string;
  outcome: 'applied' | 'duplicate' | 'rejected' | 'conflict';
  reason?: string;
}

export interface PushResponse {
  results: SyncResult[];
  /** Server time, for clock-skew display. */
  serverTime: string;
}

export interface Note {
  id: string;
  courseId: string | null;
  lessonKey: string | null;
  body: string;
  updatedAt: string;
  version: number;
}
