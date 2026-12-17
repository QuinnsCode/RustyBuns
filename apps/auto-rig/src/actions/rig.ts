"use server";
// Runs on the desktop host: the Rust rigger over bun:ffi, or the TypeScript
// one under Bun when there's no native build for this machine. The TypeScript
// one runs on a worker thread through the host's scheduler, so the host keeps
// serving while a mesh rigs (desktop.workers ships the module in the binary).
import { hostScheduler } from "@rustybuns/shell-bun/priority";
import { Bad, int, num, obj, oneOf, opt, str } from "@rustybuns/util/guard";
import { analyzeNative } from "../rig/native.ts";
import { f32, rigToWire, u32, type RigOptions, type RigResult, type WireRig } from "@rustybuns/rig";

export interface HostRig { rig: WireRig; engine: "rust" | "ts"; platform: string; ms: number }

type Answer = { ok: true; r: RigResult; ms: number } | { ok: false; error: string };

/** Far past any model the page rigs; what goes over a vertex count into Rust stays bounded. */
export const MAX_VERTICES = 1 << 21;
export const MAX_TRIANGLES = 1 << 22;
const b64 = (bytes: number) => str(Math.ceil(bytes / 3) * 4, { re: /^[A-Za-z0-9+/]*={0,2}$/ });
const posB64 = b64(MAX_VERTICES * 12), idxB64 = b64(MAX_TRIANGLES * 12);
// The ranges analyze() clamps to: a value outside them is not one the page sends.
const rigOptions = obj({
  resolution: opt(int(16, 320)), seal: opt(int(0, 4)), bands: opt(int(4, 256)),
  boneLength: opt(num(0.001, 1)), maxBonesPerChain: opt(int(1, 16)), threads: opt(int(0, 256)),
});
const engines = oneOf(["rust", "ts", "auto"]);

/** The page's mesh as whole triangles: three floats a vertex, three indices a triangle. */
function mesh(p: unknown, i: unknown): { pos: Float32Array; idx: Uint32Array } {
  let pos: Float32Array, idx: Uint32Array;
  try { pos = f32(posB64(p)); idx = u32(idxB64(i)); } catch (e) { throw e instanceof Bad ? e : new Bad("base64 of whole 32-bit numbers"); }
  if (pos.length % 3 !== 0) throw new Bad("three floats a vertex", ["positions"]);
  if (idx.length % 3 !== 0) throw new Bad("three indices a triangle", ["indices"]);
  return { pos, idx };
}

async function analyzeOnWorker(pos: Float32Array, idx: Uint32Array, opts: Partial<RigOptions>): Promise<RigResult> {
  const a = await hostScheduler().worker<Answer>("high", new URL("../rig/worker.ts", import.meta.url), { pos, idx, opts }, { transfer: [pos.buffer, idx.buffer] });
  if (!a.ok) throw new Error(a.error);
  return a.r;
}

export async function rigOnHost(positions: unknown, indices: unknown, options: unknown, engine_: unknown): Promise<HostRig> {
  const { pos, idx } = mesh(positions, indices);
  const opts = rigOptions(options ?? {}), engine = engines(engine_);
  const t0 = performance.now();
  const native = engine === "ts" ? null : await analyzeNative(pos, idx, opts);
  if (!native && engine === "rust") throw new Error("no Rust build for this platform (bun run build:native)");
  const r = native ?? await analyzeOnWorker(pos, idx, opts);
  return { rig: rigToWire(r), engine: native ? "rust" : "ts", platform: `${process.platform}-${process.arch}`, ms: performance.now() - t0 };
}
