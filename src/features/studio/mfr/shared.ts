/** Shared between the page and the handwriting worker (kept apart so the page never loads onnxruntime). */

export interface ReadRequest {
  type: 'read';
  id: number;
  base: string;
  wasmUrl: string;
  /** 384×384 RGBA pixels, black ink on white. */
  pixels: Uint8ClampedArray;
}
export interface ReadReply {
  id: number;
  latex?: string;
  /** Lowest probability of any chosen token: low means the model was unsure somewhere. */
  confidence?: number;
  error?: string;
}

export const MFR_CACHE = 'lumen-mfr-v1';
