import { useEffect, useState } from 'react';
import { readJSON, writeJSON } from '../state/storage';
import { api } from './api';

/** What this deployment offers. Remembered on the device so labels stay right offline. */
export interface ServerConfig {
  demo: { email: string; password: string } | null;
  ai: boolean;
  payments: 'test' | 'disabled';
  email: boolean;
}

const KEY = 'server-config';
const FALLBACK: ServerConfig = { demo: null, ai: false, payments: 'disabled', email: false };
let inflight: Promise<ServerConfig> | null = null;

export function loadServerConfig(): Promise<ServerConfig> {
  inflight ??= api<ServerConfig>('/config')
    .then((c) => {
      writeJSON(KEY, c);
      return c;
    })
    .catch(() => readJSON(KEY, FALLBACK));
  return inflight;
}

export function useServerConfig(): ServerConfig {
  const [config, setConfig] = useState<ServerConfig>(() => readJSON(KEY, FALLBACK));
  useEffect(() => {
    let live = true;
    void loadServerConfig().then((c) => live && setConfig(c));
    return () => {
      live = false;
    };
  }, []);
  return config;
}
