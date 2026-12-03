import { useEffect, useState } from 'react';
import type { LessonPackage } from '../shared/lessonPackage';
import { apiFetch, ApiError, NetworkError } from '../lib/api';
import { idb } from './idb';

/**
 * Lesson packages on the device. Every lesson the learner opens is kept (so a lesson read
 * on Wi-Fi still opens on the bus); lessons saved from the download manager are marked
 * `saved` and are never evicted. Bytes are measured, not estimated.
 */
export interface StoredLesson {
  key: string;
  pkg: LessonPackage;
  bytes: number;
  saved: boolean;
  storedAt: string;
}

export const storeKey = (courseId: string, lessonKey: string) => `${courseId}:${lessonKey}`;
const MAX_UNSAVED = 60;

export async function readLesson(courseId: string, lessonKey: string): Promise<StoredLesson | undefined> {
  try {
    return await idb.get<StoredLesson>('lessons', storeKey(courseId, lessonKey));
  } catch {
    return undefined;
  }
}

/** Fetches the package from the API and stores it. Keeps the `saved` flag of an existing copy. */
export async function fetchLesson(courseId: string, lessonKey: string, opts: { save?: boolean } = {}): Promise<StoredLesson> {
  const [moduleId, lessonId] = lessonKey.split('/');
  const res = await apiFetch(`/lessons/${encodeURIComponent(courseId)}/${encodeURIComponent(moduleId)}/${encodeURIComponent(lessonId)}`, { timeoutMs: 20_000 });
  const text = await res.text();
  if (!res.ok) {
    let code = 'http_error';
    try {
      code = (JSON.parse(text) as { error?: { code?: string } }).error?.code ?? code;
    } catch {
      throw new NetworkError('failed');
    }
    throw new ApiError(res.status, code, code);
  }
  let pkg: LessonPackage;
  try {
    pkg = JSON.parse(text) as LessonPackage;
  } catch {
    throw new NetworkError('failed');
  }
  const prev = await readLesson(courseId, lessonKey);
  const item: StoredLesson = {
    key: storeKey(courseId, lessonKey),
    pkg,
    bytes: new Blob([text]).size,
    saved: Boolean(opts.save || prev?.saved),
    storedAt: new Date().toISOString(),
  };
  try {
    await idb.put('lessons', item);
    if (!item.saved) void evictUnsaved();
  } catch {
    /* storage full or unavailable: the lesson still shows, it just isn't kept */
  }
  return item;
}

export async function removeLesson(courseId: string, lessonKey: string): Promise<void> {
  try {
    await idb.delete('lessons', storeKey(courseId, lessonKey));
  } catch {
    /* ignore */
  }
}

export async function listStoredLessons(): Promise<StoredLesson[]> {
  try {
    return await idb.getAll<StoredLesson>('lessons');
  } catch {
    return [];
  }
}

/** Keep the most recent auto-cached lessons; explicit downloads are never evicted. */
async function evictUnsaved() {
  const all = (await listStoredLessons()).filter((l) => !l.saved).sort((a, b) => b.storedAt.localeCompare(a.storedAt));
  const old = all.slice(MAX_UNSAVED).map((l) => l.key);
  if (old.length) await idb.deleteMany('lessons', old);
}

export type LessonLoad =
  | { status: 'loading' }
  | { status: 'ready'; pkg: LessonPackage; fromDevice: boolean }
  | { status: 'offline-missing' }
  | { status: 'locked' }
  | { status: 'error' };

/**
 * The lesson to show: the device copy at once (if any), refreshed from the server when online.
 * `refreshKey` re-runs the fetch (e.g. after a free enrolment made offline reaches the server).
 */
export function useLessonPackage(courseId: string, lessonKey: string, online: boolean, refreshKey?: string): LessonLoad {
  const [load, setLoad] = useState<{ for: string; value: LessonLoad }>({ for: '', value: { status: 'loading' } });
  const id = storeKey(courseId, lessonKey);

  useEffect(() => {
    let live = true;
    const set = (value: LessonLoad) => live && setLoad({ for: id, value });
    readLesson(courseId, lessonKey)
      .then(async (local) => {
        if (local) set({ status: 'ready', pkg: local.pkg, fromDevice: true });
        if (!online) {
          if (!local) set({ status: 'offline-missing' });
          return;
        }
        try {
          const fresh = await fetchLesson(courseId, lessonKey);
          set({ status: 'ready', pkg: fresh.pkg, fromDevice: false });
        } catch (e) {
          if (local) return; // keep showing the device copy
          if (e instanceof ApiError && (e.status === 401 || e.status === 403)) set({ status: 'locked' });
          else if (e instanceof NetworkError) set({ status: 'offline-missing' });
          else set({ status: 'error' });
        }
      })
      .catch(() => set({ status: 'error' }));
    return () => {
      live = false;
    };
  }, [courseId, lessonKey, online, id, refreshKey]);

  return load.for === id ? load.value : { status: 'loading' };
}
