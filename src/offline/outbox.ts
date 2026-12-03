import type { SyncOp } from '../shared/sync';
import { idb } from './idb';

/**
 * The sync queue. Ops are written to IndexedDB before the UI moves on, so closing the app
 * or losing power never loses a completed lesson. Each op is tagged with the account it
 * belongs to: a different learner logging in on a shared phone never sends someone else's work.
 */
export interface QueuedOp {
  id: string;
  account: string;
  op: SyncOp;
  attempts: number;
  /** Insertion order (ops replay in the order they happened). */
  seq: number;
}

const listeners = new Set<(n: number) => void>();
let seq = Date.now();
let memoryFallback: QueuedOp[] = [];
let useMemory = false;

async function safe<T>(fn: () => Promise<T>, fallback: () => T): Promise<T> {
  if (useMemory) return fallback();
  try {
    return await fn();
  } catch {
    // Private browsing without IndexedDB: keep the queue in memory for this session.
    useMemory = true;
    return fallback();
  }
}

export async function enqueue(account: string, op: SyncOp): Promise<void> {
  const item: QueuedOp = { id: op.id, account, op, attempts: 0, seq: seq++ };
  await safe(
    () => idb.put('outbox', item),
    () => {
      memoryFallback.push(item);
      return item.id;
    },
  );
  void notify();
}

export async function pending(account: string): Promise<QueuedOp[]> {
  const all = await safe(() => idb.getAll<QueuedOp>('outbox'), () => memoryFallback);
  return all.filter((o) => o.account === account).sort((a, b) => a.seq - b.seq);
}

export async function removeOps(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await safe(
    () => idb.deleteMany('outbox', ids),
    () => {
      memoryFallback = memoryFallback.filter((o) => !ids.includes(o.id));
    },
  );
  void notify();
}

export async function bumpAttempts(items: QueuedOp[]): Promise<void> {
  await safe(
    () => idb.putMany('outbox', items.map((i) => ({ ...i, attempts: i.attempts + 1 }))),
    () => undefined,
  );
}

/** Drop queued ops of other accounts (after a different learner signs in on this device). */
export async function dropOtherAccounts(account: string): Promise<void> {
  const all = await safe(() => idb.getAll<QueuedOp>('outbox'), () => memoryFallback);
  await removeOps(all.filter((o) => o.account !== account).map((o) => o.id));
}

export async function pendingCount(): Promise<number> {
  return safe(() => idb.count('outbox'), () => memoryFallback.length);
}

async function notify() {
  const n = await pendingCount();
  listeners.forEach((l) => l(n));
}

export function onPendingChange(fn: (n: number) => void): () => void {
  listeners.add(fn);
  void pendingCount().then(fn);
  return () => listeners.delete(fn);
}
