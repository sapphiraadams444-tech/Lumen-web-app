import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadKey } from '../data/seed';
import { getCourse } from '../data/courses';
import { allLessons } from '../lib/progress';
import { useFormat } from '../i18n/format';
import { useLearner } from './learner';
import { useSettings } from './settings';
import { useOnline } from './network';
import { useToast } from '../components/ui/Toast';
import { fetchLesson, readLesson, removeLesson } from '../offline/lessons';
import { requestPersistentStorage } from '../offline/idb';

/**
 * Real offline downloads: the lesson package (text, transcript, quiz, code, diagrams) is fetched
 * from the API and stored in IndexedDB; a hosted video or audio file, when the lesson has one,
 * is stored with the Cache API. Sizes shown after saving are the measured bytes on the device.
 * Progress lives here (not in a page) so a download keeps going while you navigate.
 */
export type DownloadStatus = { state: 'none' } | { state: 'downloading'; percent: number } | { state: 'saved'; sizeMb: number; audioOnly: boolean };

interface DownloadsContextValue {
  status: (courseId: string, lessonKey: string) => DownloadStatus;
  start: (courseId: string, lessonKey: string) => void;
  remove: (courseId: string, lessonKey: string) => void;
  /** The size this lesson would download right now (audio-only in Lite mode). */
  plannedSize: (courseId: string, lessonKey: string) => { sizeMb: number; audioOnly: boolean };
}

const DownloadsContext = createContext<DownloadsContextValue | null>(null);
export const MEDIA_CACHE = 'lumen-media-v1';

type NetworkInformationLike = { type?: string; saveData?: boolean };
const onCellular = () => (navigator as Navigator & { connection?: NetworkInformationLike }).connection?.type === 'cellular';

/** Streams a media file into the Cache API, reporting progress. Returns bytes stored. */
async function cacheMedia(url: string, onProgress: (fraction: number) => void): Promise<number> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok || !res.body) throw new Error(`media ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    if (total) onProgress(received / total);
  }
  const blob = new Blob(chunks as BlobPart[], { type: res.headers.get('content-type') ?? 'application/octet-stream' });
  const cache = await caches.open(MEDIA_CACHE);
  await cache.put(url, new Response(blob, { headers: { 'content-type': blob.type, 'content-length': String(blob.size) } }));
  return blob.size;
}

export function DownloadsProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const f = useFormat();
  const toast = useToast();
  const online = useOnline();
  const { state, saveDownload, removeDownload } = useLearner();
  const { settings } = useSettings();
  const [progress, setProgress] = useState<Record<string, number>>({});
  const inFlight = useRef<Set<string>>(new Set());

  const plannedSize = useCallback(
    (courseId: string, lessonKey: string) => {
      const ref = getCourse(courseId) && allLessons(getCourse(courseId)!).find((l) => l.key === lessonKey);
      if (!ref) return { sizeMb: 0, audioOnly: false };
      const audioOnly = settings.liteMode && ref.lesson.type === 'video' && ref.lesson.audioSizeMb !== undefined;
      return { sizeMb: audioOnly ? ref.lesson.audioSizeMb! : ref.lesson.sizeMb, audioOnly };
    },
    [settings.liteMode],
  );

  const status = useCallback(
    (courseId: string, lessonKey: string): DownloadStatus => {
      const key = downloadKey(courseId, lessonKey);
      const saved = state.downloads[key];
      if (saved) return { state: 'saved', sizeMb: saved.sizeMb, audioOnly: saved.audioOnly };
      if (key in progress) return { state: 'downloading', percent: progress[key] };
      return { state: 'none' };
    },
    [state.downloads, progress],
  );

  const setPct = (key: string, pct: number | null) =>
    setProgress((p) => {
      const next = { ...p };
      if (pct === null) delete next[key];
      else next[key] = pct;
      return next;
    });

  const start = useCallback(
    (courseId: string, lessonKey: string) => {
      const key = downloadKey(courseId, lessonKey);
      if (inFlight.current.has(key) || state.downloads[key]) return;
      if (!online) {
        toast.show({ tone: 'danger', message: t('downloads.needOnline') });
        return;
      }
      if (settings.wifiOnlyDownloads && onCellular()) {
        toast.show({ tone: 'info', message: t('downloads.wifiOnly') });
        return;
      }
      const { audioOnly } = plannedSize(courseId, lessonKey);
      inFlight.current.add(key);
      setPct(key, 5);
      void (async () => {
        try {
          const stored = await fetchLesson(courseId, lessonKey, { save: true });
          let bytes = stored.bytes;
          setPct(key, stored.pkg.mediaUrl ? 15 : 100);
          if (stored.pkg.mediaUrl && 'caches' in window) bytes += await cacheMedia(stored.pkg.mediaUrl, (x) => setPct(key, 15 + Math.round(x * 85)));
          const sizeMb = Math.max(0.01, Math.round((bytes / 1_000_000) * 100) / 100);
          saveDownload(key, { courseId, lessonKey, sizeMb, audioOnly: audioOnly && Boolean(stored.pkg.mediaUrl), savedAt: new Date().toISOString() });
          void requestPersistentStorage();
          toast.show({ tone: 'success', message: t('downloads.saved', { size: f.decimal(sizeMb) }) });
        } catch {
          toast.show({ tone: 'danger', message: t('downloads.failed') });
        } finally {
          inFlight.current.delete(key);
          setPct(key, null);
        }
      })();
    },
    [online, plannedSize, saveDownload, state.downloads, settings.wifiOnlyDownloads, t, toast, f],
  );

  const remove = useCallback(
    (courseId: string, lessonKey: string) => {
      void (async () => {
        const stored = await readLesson(courseId, lessonKey);
        if (stored?.pkg.mediaUrl && 'caches' in window) await (await caches.open(MEDIA_CACHE)).delete(stored.pkg.mediaUrl);
        await removeLesson(courseId, lessonKey);
      })();
      removeDownload(downloadKey(courseId, lessonKey));
      toast.show({ tone: 'info', message: t('downloads.removed') });
    },
    [removeDownload, t, toast],
  );

  const value = useMemo(() => ({ status, start, remove, plannedSize }), [status, start, remove, plannedSize]);
  return <DownloadsContext.Provider value={value}>{children}</DownloadsContext.Provider>;
}

export function useDownloads() {
  const ctx = useContext(DownloadsContext);
  if (!ctx) throw new Error('useDownloads must be used inside <DownloadsProvider>');
  return ctx;
}
