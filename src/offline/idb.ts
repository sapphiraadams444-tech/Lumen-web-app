/**
 * Minimal promise wrapper over IndexedDB (no library). One database, four stores:
 * - outbox: queued sync operations (survive closing the app)
 * - lessons: downloaded lesson packages, keyed "courseId:lessonKey"
 * - notes: the learner's notes (local replica)
 * - kv: small records (studio sessions, sync metadata)
 */
const DB_NAME = 'lumen';
const VERSION = 1;
export type StoreName = 'outbox' | 'lessons' | 'notes' | 'kv';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('lessons')) db.createObjectStore('lessons', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab upgraded the schema: close so it can proceed, reopen on next use.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  });
  return opening;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req ? (req.result as T) : (undefined as T));
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('aborted'));
      }),
  );
}

export const idb = {
  get: <T>(store: StoreName, key: IDBValidKey) => run<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>),
  getAll: <T>(store: StoreName) => run<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>),
  put: <T>(store: StoreName, value: T) => run<IDBValidKey>(store, 'readwrite', (s) => s.put(value)),
  putMany: <T>(store: StoreName, values: T[]) =>
    run<void>(store, 'readwrite', (s) => {
      for (const v of values) s.put(v);
    }),
  delete: (store: StoreName, key: IDBValidKey) => run<void>(store, 'readwrite', (s) => s.delete(key) as unknown as IDBRequest<void>),
  deleteMany: (store: StoreName, keys: IDBValidKey[]) =>
    run<void>(store, 'readwrite', (s) => {
      for (const k of keys) s.delete(k);
    }),
  clear: (store: StoreName) => run<void>(store, 'readwrite', (s) => s.clear() as unknown as IDBRequest<void>),
  count: (store: StoreName) => run<number>(store, 'readonly', (s) => s.count()),
};

/** Ask the browser not to evict downloaded lessons under storage pressure (best effort). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e ? { usage: e.usage ?? 0, quota: e.quota ?? 0 } : null;
  } catch {
    return null;
  }
}
