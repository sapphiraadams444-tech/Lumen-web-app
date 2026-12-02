import { useSyncExternalStore } from 'react';
import { useDev } from './dev';

function subscribe(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}

const getSnapshot = () => (typeof navigator === 'undefined' ? true : navigator.onLine);

/** Real connectivity, overridden by the dev "simulate offline" toggle. */
export function useOnline(): boolean {
  const browserOnline = useSyncExternalStore(subscribe, getSnapshot, () => true);
  const { flags } = useDev();
  return browserOnline && !flags.simulateOffline;
}
