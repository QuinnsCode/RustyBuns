// Two things PGlite's Emscripten runtime expects that workerd lacks:
// - self.location (href, pathname), for its script directory;
// - compiling WASM at runtime, which workerd forbids. addFunction builds a tiny module per callback signature, and
//   loading plpgsql.so (the first plpgsql function or DO block) compiles that file. do/setup.ts recorded those modules
//   in Bun and the bundle ships them precompiled; here `new WebAssembly.Module(bytes)` hands back the one for the
//   same bytes. Only a module of the right size is hashed, and each is asked for once per PGlite boot.
import { precompiled } from "./cb/index.ts";
import { bytesOf, digest } from "./precompiled.ts";

const g = globalThis as { location?: URL };
g.location ??= new URL("file:///bundle/worker.js");

const Orig = WebAssembly.Module;
// oxlint-disable-next-line anti-slop/no-chained-type-assertions -- stands in for the WebAssembly.Module constructor, which a plain function can't be typed as
const Patched = function (source: BufferSource) {
  const b = bytesOf(source);
  const sameSize = precompiled.filter((p) => p.bytes === b.length);
  const d = sameSize.length ? digest(b) : 0;
  const pre = sameSize.find((p) => p.digest === d);
  if (pre) return pre.module;
  throw new Error(`no precompiled module for these ${b.length} bytes of wasm: have do/setup.ts load it, then rerun it`);
} as unknown as typeof WebAssembly.Module;
Patched.prototype = Orig.prototype;
Object.assign(Patched, { imports: Orig.imports, exports: Orig.exports, customSections: Orig.customSections });
(WebAssembly as { Module: typeof WebAssembly.Module }).Module = Patched;
