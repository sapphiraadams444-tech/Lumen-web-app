import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { readJSON, writeJSON } from './storage';
import { DEFAULT_LANGUAGE, type Language } from '../i18n/languages';
import i18n from '../i18n';

/**
 * Every user preference lives here. `language` is fixed to "en" in Phases 1–5;
 * the Phase 6 switcher only has to call `update({ language })`.
 */
export interface Settings {
  language: Language;
  liteMode: boolean;
  /** "system" follows prefers-reduced-motion; "reduce" forces it off everywhere. */
  motion: 'system' | 'reduce';
  notifications: {
    deadlines: boolean;
    weeklyGoal: boolean;
    newCourses: boolean;
  };
  /** Only download lessons on Wi-Fi (mocked: shown as a preference). */
  wifiOnlyDownloads: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  language: DEFAULT_LANGUAGE,
  liteMode: false,
  motion: 'system',
  notifications: { deadlines: true, weeklyGoal: true, newCourses: false },
  wifiOnlyDownloads: true,
};

const STORAGE_KEY = 'settings';

interface SettingsContextValue {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  toggleLiteMode: () => void;
  reset: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => readJSON(STORAGE_KEY, DEFAULT_SETTINGS));

  useEffect(() => {
    writeJSON(STORAGE_KEY, settings);
  }, [settings]);

  // Reflect settings onto <html> so CSS can respond without prop drilling.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.lite = String(settings.liteMode);
    if (settings.liteMode || settings.motion === 'reduce') root.dataset.motion = 'reduced';
    else delete root.dataset.motion;
  }, [settings.liteMode, settings.motion]);

  useEffect(() => {
    if (i18n.language !== settings.language) void i18n.changeLanguage(settings.language);
  }, [settings.language]);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);
  const toggleLiteMode = useCallback(() => setSettings((s) => ({ ...s, liteMode: !s.liteMode })), []);
  const reset = useCallback(() => setSettings(DEFAULT_SETTINGS), []);

  const value = useMemo(
    () => ({ settings, update, toggleLiteMode, reset }),
    [settings, update, toggleLiteMode, reset],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}

/** True when animations should be skipped (OS setting, user setting or Lite mode). */
export function useReducedMotion(): boolean {
  const { settings } = useSettings();
  const [osReduced, setOsReduced] = useState(() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return;
    }
    const onChange = () => setOsReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return osReduced || settings.liteMode || settings.motion === 'reduce';
}
