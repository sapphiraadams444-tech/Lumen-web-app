/// <reference lib="webworker" />
/**
 * Handwriting-to-LaTeX on the device: Pix2Text MFR 1.5 (int8 ONNX) on onnxruntime-web (WASM).
 * Everything is read from the Cache Storage the student filled with the optional download, so
 * this runs with no network. Nothing leaves the device.
 */
import * as ort from 'onnxruntime-web/wasm';
import { MFR_CACHE, type ReadReply, type ReadRequest } from './shared';

const SIZE = 384;
const MAX_TOKENS = 160;
const BOS = 1;
const EOS = 2;
const SPECIAL = 4;

interface Model {
  enc: ort.InferenceSession;
  dec: ort.InferenceSession;
  vocab: string[];
  bytes: Map<string, number>;
}
let model: Promise<Model> | null = null;

/** GPT-2 byte-level BPE: each token character stands for one byte. */
function byteDecoder(): Map<string, number> {
  const bs: number[] = [];
  for (let b = 33; b <= 126; b++) bs.push(b);
  for (let b = 161; b <= 172; b++) bs.push(b);
  for (let b = 174; b <= 255; b++) bs.push(b);
  const cs = [...bs];
  let n = 0;
  for (let b = 0; b < 256; b++)
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n++);
    }
  return new Map(cs.map((c, k) => [String.fromCharCode(c), bs[k]]));
}

async function load(base: string, wasmUrl: string): Promise<Model> {
  const cache = await caches.open(MFR_CACHE);
  const get = async (url: string) => {
    const res = await cache.match(url);
    if (!res) throw new Error(`missing ${url}`);
    return res;
  };
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = await (await get(wasmUrl)).arrayBuffer();
  const opts: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  const enc = await ort.InferenceSession.create(new Uint8Array(await (await get(base + 'encoder_model.int8.onnx')).arrayBuffer()), opts);
  const dec = await ort.InferenceSession.create(new Uint8Array(await (await get(base + 'decoder_model.int8.onnx')).arrayBuffer()), opts);
  const tok = (await (await get(base + 'tokenizer.json')).json()) as { model: { vocab: Record<string, number> } };
  const vocab: string[] = [];
  for (const [t, id] of Object.entries(tok.model.vocab)) vocab[id] = t;
  return { enc, dec, vocab, bytes: byteDecoder() };
}

async function read(m: Model, pixels: Uint8ClampedArray): Promise<{ latex: string; confidence: number }> {
  const plane = SIZE * SIZE;
  const data = new Float32Array(3 * plane);
  for (let p = 0; p < plane; p++) for (let c = 0; c < 3; c++) data[c * plane + p] = pixels[p * 4 + c] / 127.5 - 1;
  const { last_hidden_state: hidden } = await m.enc.run({ pixel_values: new ort.Tensor('float32', data, [1, 3, SIZE, SIZE]) });
  const ids = [BOS];
  let confidence = 1;
  for (let step = 0; step < MAX_TOKENS; step++) {
    const input = new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
    const { logits } = await m.dec.run({ input_ids: input, encoder_hidden_states: hidden });
    const v = logits.dims[2];
    const row = (logits.data as Float32Array).subarray((ids.length - 1) * v, ids.length * v);
    let best = 0;
    for (let k = 1; k < v; k++) if (row[k] > row[best]) best = k;
    let sum = 0;
    for (let k = 0; k < v; k++) sum += Math.exp(row[k] - row[best]);
    confidence = Math.min(confidence, 1 / sum);
    if (best === EOS) break;
    ids.push(best);
  }
  const bytes: number[] = [];
  for (const id of ids) if (id > SPECIAL) for (const ch of m.vocab[id] ?? '') bytes.push(m.bytes.get(ch) ?? 63);
  return { latex: new TextDecoder().decode(new Uint8Array(bytes)).trim(), confidence };
}

self.onmessage = async (e: MessageEvent<ReadRequest>) => {
  const { id, base, wasmUrl } = e.data;
  try {
    model ??= load(base, wasmUrl);
    const m = await model.catch((err) => {
      model = null;
      throw err;
    });
    if (e.data.type === 'prepare') {
      (self as unknown as Worker).postMessage({ id, ready: true } satisfies ReadReply);
      return;
    }
    const out = await read(m, e.data.pixels);
    (self as unknown as Worker).postMessage({ id, ...out } satisfies ReadReply);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: (err as Error).message } satisfies ReadReply);
  }
};
