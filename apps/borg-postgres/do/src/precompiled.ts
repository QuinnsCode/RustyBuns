// The wasm PGlite compiles at runtime, named by its bytes: do/setup.ts writes these keys, src/shim.ts looks them up.

/** One module the bundle ships precompiled: its size, `digest` of its bytes, and workerd's compiled module. */
export interface Precompiled { bytes: number; digest: number; module: WebAssembly.Module }

/** FNV-1a, because the lookup is synchronous and workerd's own digests aren't. It tells a handful of modules we made apart. */
export function digest(b: Uint8Array): number {
  let h = 2166136261;
  for (const x of b) h = Math.imul(h ^ x, 16777619);
  return h >>> 0;
}

/** The bytes a `new WebAssembly.Module(source)` was handed, without copying them. */
export const bytesOf = (s: BufferSource): Uint8Array => ArrayBuffer.isView(s) ? new Uint8Array(s.buffer, s.byteOffset, s.byteLength) : new Uint8Array(s);
