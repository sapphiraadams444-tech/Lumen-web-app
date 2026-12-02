import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadKey } from '../data/seed';
import { getCourse } from '../data/courses';
import { allLessons } from '../lib/progress';
import { useFormat } from '../i18n/format';
import { useLearner } from './learner';
import { useSettings } from './settings';
import { useOnline } from './network';
import { useToast } from '../components/ui/Toast';

/**
 * Simulated offline downloads: not downloaded → downloading (with %) → available offline.
 * Progress lives here (not in a page) so a download keeps going while you navigate.
 * Speed is mocked at ~1.5 MB/s (a decent 3G connection) with a 1.2s minimum.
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
const MB_PER_SECOND = 1.5;
const TICK_MS = 150;

export function DownloadsProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const f = useFormat();
  const toast = useToast();
  const online = useOnline();
  const { state, saveDownload, removeDownload } = useLearner();
  const { settings } = useSettings();
  const [progress, setProgress] = useState<Record<string, number>>({});
  const timers = useRef<Record<string, number>>({});
  // Source of truth for in-flight percentages; `progress` is its render copy.
  const progressRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const active = timers.current;
    return () => Object.values(active).forEach((id) => window.clearInterval(id));
  }, []);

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

  const start = useCallback(
    (courseId: string, lessonKey: string) => {
      const key = downloadKey(courseId, lessonKey);
      if (timers.current[key] || state.downloads[key]) return;
      if (!online) {
        toast.show({ tone: 'danger', message: t('downloads.needOnline') });
        return;
      }
      const { sizeMb, audioOnly } = plannedSize(courseId, lessonKey);
      const totalMs = Math.max(1200, (sizeMb / MB_PER_SECOND) * 1000);
      const step = (TICK_MS / totalMs) * 100;
      const live = progressRef.current;
      live[key] = 0;
      setProgress({ ...live });
      timers.current[key] = window.setInterval(() => {
        live[key] = Math.min(100, (live[key] ?? 0) + step);
        if (live[key] >= 100) {
          window.clearInterval(timers.current[key]);
          delete timers.current[key];
          delete live[key];
          saveDownload(key, { courseId, lessonKey, sizeMb, audioOnly, savedAt: new Date().toISOString() });
          toast.show({ tone: 'success', message: t('downloads.saved', { size: f.decimal(sizeMb) }) });
        }
        setProgress({ ...live });
      }, TICK_MS);
    },
    [online, plannedSize, saveDownload, state.downloads, t, toast, f],
  );

  const remove = useCallback(
    (courseId: string, lessonKey: string) => {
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
