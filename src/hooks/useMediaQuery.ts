import { useSyncExternalStore } from 'react';

/** Live media-query match (e.g. switch between bottom sheet and side column). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      let mq: MediaQueryList;
      try {
        mq = window.matchMedia(query);
      } catch {
        return () => undefined;
      }
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => {
      try {
        return window.matchMedia(query).matches;
      } catch {
        return false;
      }
    },
    () => false,
  );
}
