/**
 * The optional "handwriting pack": the maths-handwriting model plus the WASM runtime, downloaded
 * once into Cache Storage and then used offline by a Web Worker. Never precached, so students on
 * slow or costly data only download it if they choose to.
 */
import wasmAsset from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import type { Stroke } from '../ink';
import { latexToText } from './latex';
import { MFR_CACHE, type ReadReply, type ReadRequest } from './shared';

const base = new URL((import.meta.env.VITE_MFR_MODEL_URL as string | undefined) || '/models/mfr/', location.origin).href;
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
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(MFR_CACHE);
  for (const url of [...MODEL_FILES.map((f) => base + f), wasmUrl]) if (!(await cache.match(url))) return false;
  return true;
}

async function wasmBytes(): Promise<number> {
  const res = await fetch(wasmUrl, { method: 'HEAD' });
  return Number(res.headers.get('content-length')) || 15_000_000;
}

/** Total download size in bytes, or null if the pack is not reachable (offline, or not hosted). */
export async function packSize(): Promise<number | null> {
  try {
    const res = await fetch(base + 'manifest.json', { cache: 'no-store' });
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

/** Download (or finish downloading) the pack. Model files are checked against the manifest hashes. */
export async function downloadPack(onProgress: (done: number, total: number) => void): Promise<void> {
  const res = await fetch(base + 'manifest.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`manifest ${res.status}`);
  const m = (await res.json()) as Manifest;
  const items = [...MODEL_FILES.map((f) => ({ url: base + f, bytes: m.files[f].bytes, sha: m.files[f].sha256 })), { url: wasmUrl, bytes: await wasmBytes(), sha: '' }];
  const total = items.reduce((n, it) => n + it.bytes, 0);
  let done = 0;
  const cache = await caches.open(MFR_CACHE);
  for (const it of items) {
    if (await cache.match(it.url)) {
      done += it.bytes;
      onProgress(done, total);
      continue;
    }
    const r = await fetch(it.url, { cache: 'no-store' });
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
    if (it.sha && (await sha256(await blob.arrayBuffer())) !== it.sha) throw new Error('checksum');
    await cache.put(it.url, new Response(blob, { headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } }));
  }
  void navigator.storage?.persist?.().catch(() => undefined);
}

export async function removePack(): Promise<void> {
  worker?.terminate();
  worker = null;
  await caches.delete(MFR_CACHE);
}

/* ── Reading ── */

let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, (r: ReadReply) => void>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<ReadReply>) => {
    waiting.get(e.data.id)?.(e.data);
    waiting.delete(e.data.id);
  };
  return worker;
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
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    waiting.set(id, (r) =>
      r.error || r.latex === undefined ? reject(new Error(r.error ?? 'no result')) : resolve({ latex: r.latex, text: latexToText(r.latex), confidence: r.confidence ?? 0 }),
    );
    getWorker().postMessage({ type: 'read', id, base, wasmUrl, pixels } satisfies ReadRequest, [pixels.buffer]);
  });
}
