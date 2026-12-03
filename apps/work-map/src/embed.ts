// Pass 2: one vector per chunk from a small local model (all-MiniLM-L6-v2, 23 MB, 384 dimensions), run on
// onnxruntime-web's wasm build so nothing native installs. The model downloads once into ~/.cache and costs nothing to run.
import { Tokenizer } from "@huggingface/tokenizers";
import * as ort from "onnxruntime-web";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { isRecord } from "@rustybuns/util/guard";

const REPO = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/";
const FILES = ["onnx/model_quantized.onnx", "tokenizer.json", "tokenizer_config.json"];
export const DIMS = 384;
const MAX_TOKENS = 256;

export const cacheDir = () => join(homedir(), ".cache", "rustybuns", "work-map", "all-MiniLM-L6-v2");

async function fetchModel(dir: string): Promise<void> {
  mkdirSync(dir, { recursive: true });
  for (const f of FILES) {
    const out = join(dir, f.split("/").pop() ?? f);
    if (existsSync(out)) continue;
    const res = await fetch(REPO + f);
    if (!res.ok) throw new Error(`model download failed: ${f} ${res.status}`);
    writeFileSync(out, new Uint8Array(await res.arrayBuffer()));
  }
}

// The tokenizer files are the library's own format: it walks them, so here they only need to be objects.
function jsonFile(path: string): object {
  const v: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!isRecord(v)) throw new Error(`not a JSON object: ${path}`);
  return v;
}

export type Embedder = (texts: string[]) => Promise<Float32Array[]>;

export async function embedder(dir = cacheDir()): Promise<Embedder> {
  await fetchModel(dir);
  const tok = new Tokenizer(jsonFile(join(dir, "tokenizer.json")), jsonFile(join(dir, "tokenizer_config.json")));
  ort.env.wasm.numThreads = 1;
  const session = await ort.InferenceSession.create(readFileSync(join(dir, "model_quantized.onnx")));
  return async texts => {
    const out: Float32Array[] = [];
    for (const text of texts) {
      const enc = tok.encode(text);
      const n = Math.min(enc.ids.length, MAX_TOKENS);
      const big = (a: number[]) => new ort.Tensor("int64", BigInt64Array.from(a.slice(0, n), BigInt), [1, n]);
      const feeds = { input_ids: big(enc.ids), attention_mask: big(enc.attention_mask), token_type_ids: big(new Array(n).fill(0)) };
      const res = await session.run(feeds);
      const hidden = res["last_hidden_state"];
      if (!hidden || !(hidden.data instanceof Float32Array)) throw new Error("model gave no last_hidden_state");
      out.push(meanPool(hidden.data, n));
    }
    return out;
  };
}

// Mean of the token vectors, then unit length, so a dot product is the cosine.
export function meanPool(data: Float32Array, n: number): Float32Array {
  const v = new Float32Array(DIMS);
  for (let t = 0; t < n; t++) for (let d = 0; d < DIMS; d++) v[d] = (v[d] ?? 0) + (data[t * DIMS + d] ?? 0) / n;
  return unit(v);
}

export function unit(v: Float32Array): Float32Array {
  let s = 0;
  for (const x of v) s += x * x;
  const k = s > 0 ? 1 / Math.sqrt(s) : 0;
  return v.map(x => x * k);
}

export function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] ?? 0) * (b[i] ?? 0);
  return s;
}

// 384 sign bits = 48 bytes: the address a change carries. Hamming distance on these finds near neighbours.
export function bits(v: Float32Array): Uint8Array {
  const b = new Uint8Array(DIMS / 8);
  for (let i = 0; i < DIMS; i++) if ((v[i] ?? 0) > 0) b[i >> 3] = (b[i >> 3] ?? 0) | (1 << (i & 7));
  return b;
}
