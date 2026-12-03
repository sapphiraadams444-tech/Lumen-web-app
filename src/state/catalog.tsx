import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { replaceCatalog } from '../data/courses';
import type { Course } from '../data/types';
import { apiFetch } from '../lib/api';
import { readJSON, writeJSON } from './storage';

/**
 * The live course catalogue. The last copy from the server is kept on the device, so the
 * app opens offline with the catalogue it last saw; online it revalidates with an ETag
 * (an unchanged catalogue costs a few hundred bytes).
 */
interface CachedCatalog {
  version: string;
  courses: Course[];
}

const KEY = 'catalog';

/** Applies the cached catalogue before the first render (called from main.tsx). */
export function applyCachedCatalog(): void {
  const cached = readJSON<CachedCatalog | null>(KEY, null);
  if (cached?.courses?.length) replaceCatalog(cached.courses);
}

const CatalogContext = createContext<string>('bundled');

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(() => readJSON<CachedCatalog | null>(KEY, null)?.version ?? 'bundled');

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (!navigator.onLine) return;
      try {
        const cached = readJSON<CachedCatalog | null>(KEY, null);
        const res = await apiFetch('/catalog', { headers: cached ? { 'if-none-match': `"${cached.version}"` } : {} });
        if (res.status === 304 || !res.ok) return;
        const next = (await res.json()) as CachedCatalog;
        if (cancelled || next.version === cached?.version) return;
        writeJSON(KEY, next);
        replaceCatalog(next.courses);
        setVersion(next.version);
      } catch {
        /* offline or server unreachable: keep the catalogue we have */
      }
    };
    void refresh();
    const onFocus = () => document.visibilityState === 'visible' && void refresh();
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  return <CatalogContext.Provider value={version}>{children}</CatalogContext.Provider>;
}

/** Changes whenever a newer catalogue is applied (use as a React key to re-read courses). */
export const useCatalogVersion = () => useContext(CatalogContext);
