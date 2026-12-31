// Host-only: the Rust engine through bun:ffi. null => no native build for this
// platform (or Cloudflare), and callers use TsEngine.
import { FFIType, ptr } from "bun:ffi";
import { loadNative } from "@rustybuns/native";
import { tapCode, type FmEngine } from "./engine.ts";
import { TRACKS } from "./params.ts";

export const fmSymbols = {
  fm_new: { args: [FFIType.f64], returns: FFIType.ptr },
  fm_free: { args: [FFIType.ptr], returns: FFIType.void },
  fm_set_param: { args: [FFIType.ptr, FFIType.u32, FFIType.u32, FFIType.f64], returns: FFIType.void },
  fm_set_mute: { args: [FFIType.ptr, FFIType.u32, FFIType.u32], returns: FFIType.void },
  fm_set_master: { args: [FFIType.ptr, FFIType.f64], returns: FFIType.void },
  fm_set_tempo: { args: [FFIType.ptr, FFIType.f64], returns: FFIType.void },
  fm_set_beat: { args: [FFIType.ptr, FFIType.f64], returns: FFIType.void },
  fm_set_bend: { args: [FFIType.ptr, FFIType.u32, FFIType.f64], returns: FFIType.void },
  fm_note_on: { args: [FFIType.ptr, FFIType.u32, FFIType.u32, FFIType.f64, FFIType.f64], returns: FFIType.void },
  fm_note_off: { args: [FFIType.ptr, FFIType.u32, FFIType.u32], returns: FFIType.void },
  fm_all_off: { args: [FFIType.ptr], returns: FFIType.void },
  fm_panic: { args: [FFIType.ptr], returns: FFIType.void },
  fm_click: { args: [FFIType.ptr, FFIType.u32], returns: FFIType.void },
  fm_render_sides: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.u32], returns: FFIType.void },
  fm_set_tap: { args: [FFIType.ptr, FFIType.u32, FFIType.u32], returns: FFIType.void },
  fm_meter: { args: [FFIType.ptr, FFIType.ptr], returns: FFIType.void },
  fm_track_eq_set: { args: [FFIType.ptr, FFIType.u32, FFIType.u32, FFIType.u32, FFIType.f64, FFIType.f64, FFIType.f64, FFIType.f64, FFIType.u32], returns: FFIType.void },
} as const;

let lib: Awaited<ReturnType<typeof loadNative<typeof fmSymbols>>> | undefined;
export async function nativeLib() {
  if (lib === undefined) lib = await loadNative("fm_daw", fmSymbols);
  return lib;
}

export async function createNativeEngine(sampleRate: number): Promise<FmEngine | null> {
  const l = await nativeLib();
  if (!l) return null;
  const h = l.fm_new(sampleRate);
  if (!h) throw new Error("rust engine rejected the sample rate");
  let alive = true;
  return {
    setParam: (t, i, v) => l.fm_set_param(h, t >>> 0, i >>> 0, v),
    setMute: (t, m) => l.fm_set_mute(h, t >>> 0, m ? 1 : 0),
    setMaster: (g) => l.fm_set_master(h, g),
    setTempo: (bpm) => l.fm_set_tempo(h, bpm),
    setBeat: (b) => l.fm_set_beat(h, b),
    setBend: (t, s) => l.fm_set_bend(h, t >>> 0, s),
    noteOn: (t, id, midi, vel) => l.fm_note_on(h, t >>> 0, id >>> 0, midi, vel),
    noteOff: (t, id) => l.fm_note_off(h, t >>> 0, id >>> 0),
    allOff: () => l.fm_all_off(h),
    panic: () => l.fm_panic(h),
    click: (a) => l.fm_click(h, a ? 1 : 0),
    setTrackBand: (t, i, k, f, g, q, sl, on) => l.fm_track_eq_set(h, t >>> 0, i >>> 0, k >>> 0, f, g, q, sl, on ? 1 : 0),
    setTap: (t, on) => l.fm_set_tap(h, t >>> 0, tapCode(on)),
    render: (out, frames, send, taps, send2, keys, sides) => l.fm_render_sides(h, ptr(out), send ? ptr(send) : null, taps ? ptr(taps) : null, send2 ? ptr(send2) : null, keys ? ptr(keys) : null, sides ? ptr(sides) : null,
      Math.min(sides ? (sides.length / TRACKS) >> 1 : Infinity, frames, out.length >> 1, send ? send.length >> 1 : Infinity, taps ? (taps.length / TRACKS) | 0 : Infinity, send2 ? send2.length >> 1 : Infinity, keys ? (keys.length / TRACKS) | 0 : Infinity)),
    meter: (out) => l.fm_meter(h, ptr(out)),
    free: () => { if (alive) { alive = false; l.fm_free(h); } },
  };
}
