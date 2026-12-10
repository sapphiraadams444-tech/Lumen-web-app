/**
 * The optional "handwriting pack": the maths-handwriting model plus the WASM runtime, downloaded
 * once into Cache Storage and then used offline by a Web Worker. Never precached, so students on
 * slow or costly data only download it if they choose to.
 */
import wasmAsset from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import type { Stroke } from '../ink';
import { latexToText } from './latex';
import { MFR_CACHE, type ReadReply, type ReadRequest } from './shared';

// Resolve optional configuration only when requested; a bad pack URL must not break Type mode.
const modelBase = () => {
  const url = new URL((import.meta.env.VITE_MFR_MODEL_URL as string | undefined) || '/models/mfr/', location.origin);
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
};
const wasmUrl = new URL(wasmAsset, location.origin).href;
const MODEL_FILES = ['encoder_model.int8.onnx', 'decoder_model.int8.onnx', 'tokenizer.json'];
const SIZE = 384;
const INK = 3.2;
const SCALE = 2;
const PAD = 6;

interface Manifest {
  files: Record<string, { bytes: number; sha256: string }>;
}
export interface RowRead {
  latex: string;
  text: string;
  confidence: number;
}

export async function packInstalled(): Promise<boolean> {
  try {
    if (typeof caches === 'undefined') return false;
    const base = modelBase();
    const cache = await caches.open(MFR_CACHE);
    for (const url of [...MODEL_FILES.map((f) => base + f), wasmUrl]) if (!(await cache.match(url))) return false;
    return true;
  } catch { return false; }
}

async function wasmBytes(): Promise<number> {
  const res = await fetch(wasmUrl, { method: 'HEAD', signal: AbortSignal.timeout?.(20_000) });
  return Number(res.headers.get('content-length')) || 15_000_000;
}

/** Total download size in bytes, or null if the pack is not reachable (offline, or not hosted). */
export async function packSize(): Promise<number | null> {
  try {
    const base = modelBase();
    const res = await fetch(base + 'manifest.json', { cache: 'no-store', signal: AbortSignal.timeout?.(20_000) });
    if (!res.ok) return null;
    const m = (await res.json()) as Manifest;
    return MODEL_FILES.reduce((n, f) => n + (m.files[f]?.bytes ?? 0), 0) + (await wasmBytes());
  } catch {
    return null;
  }
}

async function sha256(buf: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function validArtifact(blob: Blob, hash: string): Promise<boolean> {
  if (hash) return (await sha256(await blob.arrayBuffer())) === hash;
  const magic = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  return magic[0] === 0 && magic[1] === 97 && magic[2] === 115 && magic[3] === 109;
}

/** Download (or finish downloading) the pack. Model files are checked against the manifest hashes. */
export async function downloadPack(onProgress: (done: number, total: number) => void): Promise<void> {
  const base = modelBase();
  const res = await fetch(base + 'manifest.json', { cache: 'no-store', signal: AbortSignal.timeout?.(20_000) });
  if (!res.ok) throw new Error(`manifest ${res.status}`);
  const m = (await res.json()) as Manifest;
  const items = [...MODEL_FILES.map((f) => ({ url: base + f, bytes: m.files[f].bytes, sha: m.files[f].sha256 })), { url: wasmUrl, bytes: await wasmBytes(), sha: '' }];
  const total = items.reduce((n, it) => n + it.bytes, 0);
  let done = 0;
  const cache = await caches.open(MFR_CACHE);
  for (const it of items) {
    const cached = await cache.match(it.url);
    if (cached && await validArtifact(await cached.blob(), it.sha)) {
      done += it.bytes;
      onProgress(done, total);
      continue;
    }
    if (cached) await cache.delete(it.url);
    const r = await fetch(it.url, { cache: 'no-store', signal: AbortSignal.timeout?.(600_000) });
    if (!r.ok || !r.body) throw new Error(`download ${r.status}`);
    const reader = r.body.getReader();
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      chunks.push(value);
      done += value.byteLength;
      onProgress(Math.min(done, total), total);
    }
    const blob = new Blob(chunks as BlobPart[]);
    if (!await validArtifact(blob, it.sha)) throw new Error(it.sha ? 'checksum' : 'invalid runtime');
    await cache.put(it.url, new Response(blob, { headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } }));
  }
  resetWorker();
  void navigator.storage?.persist?.().catch(() => undefined);
}

export async function removePack(): Promise<void> {
  resetWorker();
  await caches.delete(MFR_CACHE);
}

/* ── Reading ── */

let worker: Worker | null = null;
let nextId = 0;
let preparing: Promise<void> | null = null;
const waiting = new Map<number, { resolve: (r: ReadReply) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();

function resetWorker(error = new Error('Handwriting reader restarted')) {
  worker?.terminate();
  worker = null;
  preparing = null;
  for (const job of waiting.values()) { clearTimeout(job.timer); job.reject(error); }
  waiting.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  const current = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker = current;
  current.onmessage = (e: MessageEvent<ReadReply>) => {
    if (worker !== current) return;
    const job = waiting.get(e.data.id);
    if (!job) return;
    clearTimeout(job.timer);
    waiting.delete(e.data.id);
    if (e.data.error) job.reject(new Error(e.data.error));
    else job.resolve(e.data);
  };
  const failed = () => { if (worker === current) resetWorker(new Error('Handwriting reader could not load')); };
  current.onerror = failed;
  current.onmessageerror = failed;
  return current;
}

function request(payload: { type: 'prepare' } | { type: 'read'; pixels: Uint8ClampedArray }): Promise<ReadReply> {
  const current = getWorker();
  const id = ++nextId;
  const message: ReadRequest = { ...payload, id, base: modelBase(), wasmUrl };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resetWorker(new Error('Handwriting reader timed out')), 120_000);
    waiting.set(id, { resolve, reject, timer });
    try { current.postMessage(message, payload.type === 'read' ? [payload.pixels.buffer] : []); }
    catch { resetWorker(new Error('Handwriting reader could not start')); }
  });
}

/** Warm up both ONNX sessions before the board is unlocked. Failed workers are replaceable. */
export function initialisePack(): Promise<void> {
  if (preparing) return preparing;
  const pending = request({ type: 'prepare' }).then((reply) => {
    if (!reply.ready) throw new Error('Handwriting reader is not ready');
  }).catch((error) => { if (preparing === pending) resetWorker(); throw error; });
  preparing = pending;
  return pending;
}

/** One row of ink → black-on-white 384×384 pixels, the way the model was trained (stretched to fit). */
function rowPixels(strokes: Stroke[]): Uint8ClampedArray {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const st of strokes)
    for (const p of st) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  const w = maxX - minX + 2 * PAD;
  const h = maxY - minY + 2 * PAD;
  const crop = document.createElement('canvas');
  crop.width = Math.ceil(w * SCALE);
  crop.height = Math.ceil(h * SCALE);
  const g = crop.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, crop.width, crop.height);
  g.scale(SCALE, SCALE);
  g.translate(PAD - minX, PAD - minY);
  g.strokeStyle = '#000';
  g.lineWidth = INK;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const st of strokes) {
    g.beginPath();
    st.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    if (st.length === 1) g.lineTo(st[0].x + 0.1, st[0].y);
    g.stroke();
  }
  const out = document.createElement('canvas');
  out.width = SIZE;
  out.height = SIZE;
  const o = out.getContext('2d', { willReadFrequently: true })!;
  o.imageSmoothingQuality = 'high';
  o.drawImage(crop, 0, 0, SIZE, SIZE);
  return o.getImageData(0, 0, SIZE, SIZE).data;
}

/** Read one row of handwriting on the device. Rejects if the pack is missing or fails to load. */
export function readRow(strokes: Stroke[]): Promise<RowRead> {
  const pixels = rowPixels(strokes);
  return request({ type: 'read', pixels }).then((r) => {
    if (r.latex === undefined) throw new Error('no result');
    return { latex: r.latex, text: latexToText(r.latex), confidence: r.confidence ?? 0 };
  });
}
