/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, webcrypto } from 'node:crypto';
import type { ReadReply, ReadRequest } from '../src/features/studio/mfr/shared';

class ReaderWorker {
  static instances: ReaderWorker[] = [];
  messages: ReadRequest[] = [];
  onmessage: ((event: { data: ReadReply }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminate = vi.fn();
  constructor() { ReaderWorker.instances.push(this); }
  postMessage(message: ReadRequest) { this.messages.push(message); }
  ready() { this.onmessage?.({ data: { id: this.messages[0].id, ready: true } }); }
}

let client: typeof import('../src/features/studio/mfr/client');
let entries: Map<string, Response>;
const files = ['encoder_model.int8.onnx', 'decoder_model.int8.onnx', 'tokenizer.json'];
const bytes = (name: string) => new TextEncoder().encode(name);
const runtime = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
const manifest = { files: Object.fromEntries(files.map((name) => [name, {
  bytes: bytes(name).byteLength, sha256: createHash('sha256').update(bytes(name)).digest('hex'),
}])) };

beforeEach(async () => {
  vi.resetModules();
  ReaderWorker.instances = [];
  entries = new Map();
  vi.stubEnv('VITE_MFR_MODEL_URL', '/models/mfr/');
  vi.stubGlobal('location', { origin: 'https://lumen.test' });
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('navigator', { storage: { persist: async () => true } });
  vi.stubGlobal('Worker', ReaderWorker);
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (url: string) => entries.get(url)?.clone(),
      put: async (url: string, response: Response) => { entries.set(url, response.clone()); },
      delete: async (url: string) => entries.delete(url),
    }),
    delete: async () => { entries.clear(); return true; },
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, options?: RequestInit) => {
    if (options?.method === 'HEAD') return new Response(null, { headers: { 'content-length': String(runtime.byteLength) } });
    if (url.endsWith('manifest.json')) return Response.json(manifest);
    const name = files.find((file) => url.endsWith(file));
    return new Response(name ? bytes(name) : runtime);
  }));
  client = await import('../src/features/studio/mfr/client');
});

afterEach(async () => {
  await client.removePack();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('handwriting setup', () => {
  it('waits for the real worker readiness reply and shares concurrent warm-up', async () => {
    const first = client.initialisePack();
    expect(client.initialisePack()).toBe(first);
    let ready = false;
    void first.then(() => { ready = true; });
    await Promise.resolve();
    expect(ready).toBe(false);
    expect(ReaderWorker.instances[0].messages[0].type).toBe('prepare');
    ReaderWorker.instances[0].ready();
    await first;
    expect(ready).toBe(true);
  });

  it('rejects a crashed reader and initializes a fresh worker on retry', async () => {
    const first = client.initialisePack();
    const failed = expect(first).rejects.toThrow('could not load');
    const old = ReaderWorker.instances[0];
    old.onerror?.();
    await failed;
    expect(old.terminate).toHaveBeenCalledOnce();
    const second = client.initialisePack();
    expect(ReaderWorker.instances).toHaveLength(2);
    old.onerror?.(); // Late events from a replaced worker cannot kill its replacement.
    expect(ReaderWorker.instances[1].terminate).not.toHaveBeenCalled();
    ReaderWorker.instances[1].ready();
    await second;
  });

  it('times out a silent worker instead of leaving the download overlay stuck', async () => {
    vi.useFakeTimers();
    const failed = expect(client.initialisePack()).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(120_000);
    await failed;
    expect(ReaderWorker.instances[0].terminate).toHaveBeenCalledOnce();
  });

  it('settles an in-flight setup when the pack is removed', async () => {
    const cancelled = expect(client.initialisePack()).rejects.toThrow('restarted');
    await client.removePack();
    await cancelled;
    expect(await client.packInstalled()).toBe(false);
  });
});

describe('pack integrity and recovery', () => {
  it('is not installed until every model file and the runtime have been cached', async () => {
    expect(await client.packInstalled()).toBe(false);
    const progress = vi.fn();
    await client.downloadPack(progress);
    expect(await client.packInstalled()).toBe(true);
    expect(entries.size).toBe(4);
    const [done, total] = progress.mock.calls.at(-1)!;
    expect(done).toBe(total);
    expect(ReaderWorker.instances).toHaveLength(0); // Downloading is separate from readiness.
  });

  it('resumes valid files, but replaces corrupt previously cached runtime data', async () => {
    await client.downloadPack(() => {});
    const wasm = [...entries.keys()].find((url) => url.endsWith('.wasm'))!;
    entries.set(wasm, new Response('<html>old missing-asset fallback</html>'));
    vi.mocked(fetch).mockClear();
    await client.downloadPack(() => {});
    const downloads = vi.mocked(fetch).mock.calls.filter(([, options]) => options?.method !== 'HEAD').map(([url]) => String(url));
    expect(downloads.filter((url) => files.some((name) => url.endsWith(name)))).toEqual([]);
    expect(downloads).toContain(wasm);
    expect(new Uint8Array(await entries.get(wasm)!.clone().arrayBuffer())).toEqual(runtime);
  });

  it('rejects a bad model checksum without marking a partial pack installed', async () => {
    const original = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, options) => String(url).endsWith(files[1]) ? new Response('corrupt') : original(url, options));
    await expect(client.downloadPack(() => {})).rejects.toThrow('checksum');
    expect(await client.packInstalled()).toBe(false);
    expect(entries.size).toBe(1); // The completed encoder can be resumed.
  });

  it('treats denied browser storage as an unavailable pack, without crashing the studio', async () => {
    vi.stubGlobal('caches', { open: async () => { throw new Error('storage denied'); }, delete: async () => true });
    expect(await client.packInstalled()).toBe(false);
  });

  it('accepts a configured model directory without its trailing slash', async () => {
    vi.stubEnv('VITE_MFR_MODEL_URL', 'https://cdn.lumen.test/models/mfr');
    await client.downloadPack(() => {});
    expect([...entries.keys()]).toContain('https://cdn.lumen.test/models/mfr/encoder_model.int8.onnx');
  });
});
