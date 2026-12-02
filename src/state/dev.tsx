import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { readJSON, writeJSON } from './storage';
import { setPseudoLocale } from '../i18n';

/**
 * Developer / screenshot flags. Kept in sessionStorage so a judge who opens
 * the shared link never inherits them. The full dev panel (?dev=1) arrives in Phase 5.
 */
export interface DevFlags {
  /** Shows the floating dev panel. Turned on with ?dev=1, off with ?dev=0. */
  panel: boolean;
  simulateOffline: boolean;
  /** Whole-app long-text stress test (pseudo-locale: about 40% longer, accented). */
  pseudoLocale: boolean;
  forceLoading: boolean;
  forceError: boolean;
}

const DEFAULT_FLAGS: DevFlags = {
  panel: false,
  simulateOffline: false,
  pseudoLocale: false,
  forceLoading: false,
  forceError: false,
};

interface DevContextValue {
  flags: DevFlags;
  setFlag: <K extends keyof DevFlags>(key: K, value: DevFlags[K]) => void;
}

const DevContext = createContext<DevContextValue | null>(null);

export function DevProvider({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<DevFlags>(() => {
    const stored = readJSON('dev', DEFAULT_FLAGS, 'session');
    try {
      const param = new URLSearchParams(window.location.search).get('dev');
      if (param === '1') return { ...stored, panel: true };
      if (param === '0') return { ...DEFAULT_FLAGS };
    } catch {
      /* ignore */
    }
    return stored;
  });

  useEffect(() => writeJSON('dev', flags, 'session'), [flags]);
  useEffect(() => setPseudoLocale(flags.pseudoLocale), [flags.pseudoLocale]);

  const setFlag = useCallback(<K extends keyof DevFlags>(key: K, value: DevFlags[K]) => {
    setFlags((f) => ({ ...f, [key]: value }));
  }, []);

  const value = useMemo(() => ({ flags, setFlag }), [flags, setFlag]);
  return <DevContext.Provider value={value}>{children}</DevContext.Provider>;
}

export function useDev() {
  const ctx = useContext(DevContext);
  if (!ctx) throw new Error('useDev must be used inside <DevProvider>');
  return ctx;
}
