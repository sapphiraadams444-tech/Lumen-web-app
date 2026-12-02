import { startTransition, useCallback, useEffect, useState } from 'react';
import { useDev } from '../state/dev';
import { readJSON, writeJSON } from '../state/storage';

/**
 * Simulates a 600–900ms network load the FIRST time each page is visited in a
 * session (so skeletons are real and visible), then loads instantly.
 * Dev flags can force the loading or error state for screenshots.
 */
export type LoadStatus = 'loading' | 'ready' | 'error';

const SEEN_KEY = 'seen-pages';
const seen = new Set<string>(readJSON<string[]>(SEEN_KEY, [], 'session'));

function markSeen(key: string) {
  seen.add(key);
  writeJSON(SEEN_KEY, [...seen], 'session');
}

export function useSimulatedLoad(key: string): { status: LoadStatus; retry: () => void } {
  const { flags, setFlag } = useDev();
  const [loadedKey, setLoadedKey] = useState<string | null>(() => (seen.has(key) ? key : null));
  const [attempt, setAttempt] = useState(0);
  const loaded = loadedKey === key || seen.has(key);

  useEffect(() => {
    if (loaded) return;
    const id = window.setTimeout(() => {
      markSeen(key);
      // Skeleton → content is a transition: rendered in small slices, never one long task.
      startTransition(() => setLoadedKey(key));
    }, 600 + Math.round(Math.random() * 300));
    return () => window.clearTimeout(id);
  }, [key, loaded, attempt]);

  const retry = useCallback(() => {
    // A retry after an error shows the skeleton again, then the content.
    seen.delete(key);
    setLoadedKey(null);
    setAttempt((n) => n + 1);
    setFlag('forceError', false);
  }, [key, setFlag]);

  const status: LoadStatus = flags.forceError ? 'error' : flags.forceLoading || !loaded ? 'loading' : 'ready';
  return { status, retry };
}
