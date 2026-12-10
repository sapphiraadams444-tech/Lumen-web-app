/** Shared between the page and the handwriting worker (kept apart so the page never loads onnxruntime). */

interface PackRequest {
  id: number;
  base: string;
  wasmUrl: string;
}
export type ReadRequest = PackRequest & ({ type: 'prepare' } | {
  type: 'read';
  /** 384×384 RGBA pixels, black ink on white. */
  pixels: Uint8ClampedArray;
});
export interface ReadReply {
  id: number;
  ready?: boolean;
  latex?: string;
  /** Lowest probability of any chosen token: low means the model was unsure somewhere. */
  confidence?: number;
  error?: string;
}

export const MFR_CACHE = 'lumen-mfr-v1';
