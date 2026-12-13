// The two promises this app makes: it never gets loud, and Rust and TS agree.
// Rust checks skip (with a note) when the crate isn't built, so contributors
// without cargo stay green.
import { test, expect } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { TsEngine, type FmEngine } from "../src/engine/engine.ts";
import { WasmEngine, instantiateFm } from "../src/engine/wasm.ts";
import { createNativeEngine } from "../src/engine/native.ts";
import { renderPattern } from "../src/engine/sequencer.ts";
import { CEILING, NPARAMS, TRACKS, P } from "../src/engine/params.ts";
import { demoProject, patch, randomPatch } from "../src/presets.ts";
import { KEYS_VOICES } from "../src/studio/keys-voice.ts";
import { SOUNDS } from "../src/sounds.ts";
import { nightShift, wobbleLab } from "../src/songs.ts";
import { audible, loopBeats, type Project } from "../src/project.ts";

const SR = 48000;
// Every test here stays well inside bun's 5 s default on a slow CI runner: render a second or so, not bars.
// The Rust/TS matches play a second of each song, enough for every voice they swap in to start and let go.
const COMPARE_SECONDS = 1;

function load(engine: FmEngine, p: Project) {
  return (seq: import("../src/engine/sequencer.ts").Sequencer) => {
    p.tracks.forEach((t, ti) => { t.params.forEach((v, i) => engine.setParam(ti, i, v)); seq.setNotes(ti, t.notes); });
    seq.bpm = p.bpm; seq.setSwing(p.swing); seq.setLoopBeats(loopBeats(p)); seq.setAudible(audible(p));
    seq.metronome = true;
    engine.setMaster(0.5);
  };
}

const stats = (a: Float32Array) => {
  let peak = 0, finite = true;
  for (const x of a) { finite &&= Number.isFinite(x); peak = Math.max(peak, Math.abs(x)); }
  return { peak, finite };
};

test("demo groove: audible, finite, under the ceiling", () => {
  const e = new TsEngine(SR);
  const out = renderPattern(e, SR, 6, load(e, demoProject()));
  const { peak, finite } = stats(out);
  expect(finite).toBe(true);
  expect(peak).toBeGreaterThan(0.05);
  expect(peak).toBeLessThanOrEqual(CEILING);
});

test("a fresh engine is silent: every track starts at gain 0", () => {
  const e = new TsEngine(SR);
  e.setMaster(1);
  for (let t = 0; t < TRACKS; t++) e.noteOn(t, 1, 60, 1);
  const out = new Float32Array(4096);
  e.render(out, 2048);
  expect(stats(out).peak).toBe(0);
});

test("worst case: every param at its max, every voice on, master full -> still under the ceiling", () => {
  const e = new TsEngine(SR);
  e.setMaster(1);
  for (let t = 0; t < TRACKS; t++) {
    for (let i = 0; i < NPARAMS; i++) e.setParam(t, i, 1e12);
    e.setParam(t, P.ALGO, 3);
    for (let v = 0; v < 8; v++) e.noteOn(t, v, 20 + v * 12, 1);
  }
  const out = new Float32Array(SR);
  e.render(out, SR / 2);
  const { peak, finite } = stats(out);
  expect(finite).toBe(true);
  expect(peak).toBeLessThanOrEqual(CEILING);
});

test("garbage in (NaN, Infinity, negative, out of range) never reaches the output", () => {
  const e = new TsEngine(SR);
  e.setMaster(NaN);
  e.setMaster(1);
  for (let t = -1; t <= TRACKS; t++) for (let i = -1; i <= NPARAMS; i++) {
    e.setParam(t, i, NaN); e.setParam(t, i, Infinity); e.setParam(t, i, -1e9);
  }
  for (let t = 0; t < TRACKS; t++) { e.setParam(t, P.GAIN, 1); e.setParam(t, 1, 1); e.noteOn(t, 1, NaN, 1); e.noteOn(t, 2, 1e9, Infinity); e.noteOn(t, 3, 60, 1); }
  const out = new Float32Array(SR);
  e.render(out, SR / 2);
  expect(stats(out).finite).toBe(true);
  expect(stats(out).peak).toBeLessThanOrEqual(CEILING);
});

test("200 random patches stay finite and under the ceiling", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = demoProject();
  for (let k = 0; k < 200; k++) {
    const t = k % TRACKS;
    p.tracks[t].params = randomPatch(p.tracks[t].kind, p.tracks[t].params, rnd);
    if (k % 25 !== 24) continue;
    const e = new TsEngine(SR);
    const { peak, finite } = stats(renderPattern(e, SR, 0.5, load(e, p)));
    expect(finite).toBe(true);
    expect(peak).toBeLessThanOrEqual(CEILING);
  }
});

/** Each track's notes moved earlier by whole bars so its first note lands in bar one: a short render still hears every track. */
function soon(p: Project): Project {
  return { ...p, tracks: p.tracks.map((t) => {
    if (!t.notes.length) return t;
    const bars = Math.floor(Math.min(...t.notes.map((n) => n.s)) / 4) * 4;
    return { ...t, notes: t.notes.map((n) => ({ ...n, s: n.s - bars })) };
  }) };
}

/** Rust and TS render the same second of the project (every track brought into the first bars) and must agree. */
async function compare(name: string, make: () => Promise<FmEngine | null>, p0: Project = demoProject()) {
  // every track into the desk's aux 2 as well: that bus has to match too
  const early = soon(p0);
  const p: Project = { ...early, tracks: early.tracks.map((t) => ({ ...t, params: t.params.map((v, i) => (i === P.SEND2 ? 0.5 : v)) })) };
  const rust = await make();
  if (!rust) { console.log(`  (skipped: ${name} not built; run \`bun run build:native\`)`); return; }
  // the Space send bus too: what the reverb hears has to match as well
  const n = SR * COMPARE_SECONDS * 2, sa = new Float32Array(n), sb = new Float32Array(n), xa = new Float32Array(n), xb = new Float32Array(n);
  const a = renderPattern(rust, SR, COMPARE_SECONDS, load(rust, p), sa, undefined, false, xa);
  rust.free?.();
  const ts = new TsEngine(SR);
  const b = renderPattern(ts, SR, COMPARE_SECONDS, load(ts, p), sb, undefined, false, xb);
  expect(xb.some((x) => Math.abs(x) > 0.01)).toBe(true);
  let maxDiff = 0;
  for (let i = 0; i < a.length; i++) maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i]), Math.abs(sa[i] - sb[i]), Math.abs(xa[i] - xb[i]));
  console.log(`  ${name}: max |rust - ts| = ${maxDiff.toExponential(2)} over ${a.length / 2} frames`);
  expect(maxDiff).toBeLessThan(1e-4);
}

test("rust (cdylib over bun:ffi) matches ts sample for sample", () => compare("cdylib", () => createNativeEngine(SR)));

test("rust (wasm, what the AudioWorklet runs) matches ts sample for sample", () => compare("wasm", async () => {
  const f = new URL("../public/fm_daw.wasm", import.meta.url);
  if (!existsSync(f)) return null;
  return new WasmEngine(await instantiateFm(readFileSync(f)), SR);
}));

test("rust matches ts on the analog voice too (Night Shift's womp bass: saws, filter, LFO, glide, drive)",
  () => compare("cdylib, analog", () => createNativeEngine(SR), nightShift()));

test("rust matches ts on the new voices (ladder, vowel, pulses and PWM, synced LFOs, chorus: Wobble Lab)", () => {
  const p = wobbleLab();
  // the vowel growl answers in bar 4: brought to the top so the second's render hears it
  const growl = p.tracks[8].notes, first = Math.min(...growl.map((n) => n.s));
  p.tracks[8] = { ...p.tracks[8], notes: growl.map((n) => ({ ...n, s: n.s - first })) };
  return compare("cdylib, wobble", () => createNativeEngine(SR), p);
});

test("rust matches ts on the rotary speaker (mod mode 6) and the stereo tremolo (mod mode 7)", () => {
  const p = demoProject();
  // the pad through the rotary, the bass through the tremolo
  const tracks = p.tracks.map((t, i) => (i === 6 || i === 5 ? { ...t, params: t.params.map((v, k) => (k === P.CHORUS ? (i === 6 ? 6 : 7) : v)) } : t));
  return compare("cdylib, rotary + tremolo", () => createNativeEngine(SR), { ...p, tracks });
});

test("every sound in the bank speaks and stays under the ceiling", () => {
  for (const s of SOUNDS) {
    const e = new TsEngine(SR);
    e.setMaster(1); e.setTempo(140);
    s.params.forEach((v, i) => e.setParam(0, i, v));
    e.noteOn(0, 1, 36, 1); e.noteOn(0, 2, 48, 1); e.noteOn(0, 3, 60, 1);
    const out = new Float32Array(SR / 5); // a tenth of a second: every sound in the bank is up by then
    e.render(out, SR / 10);
    const { peak, finite } = stats(out);
    expect({ name: s.name, ok: finite && peak > 0.02 && peak <= CEILING }).toEqual({ name: s.name, ok: true });
  }
});

/** Wobble Lab with its synth tracks swapped to the supersaw, the folded bass and a transport-locked wobble. */
function newVoices(): Project {
  const p = wobbleLab();
  const pick = ["Supersaw lead", "Folded bass", "Supersaw pad"].map((n) => SOUNDS.find((s) => s.name === n)!);
  let k = 0;
  p.tracks.forEach((t) => { if (t.kind === "synth" && t.notes.length) t.params = pick[k++ % pick.length].params.slice(); });
  return p;
}

test("rust matches ts on the supersaw, the wavefolder and transport-locked LFOs",
  () => compare("cdylib, supersaw", () => createNativeEngine(SR), newVoices()));

test("rust matches ts on the diode ladder, the flanger and the phaser", () => {
  const p = wobbleLab();
  const pick = ["Acid line", "Jet pad", "Phased keys"].map((n) => SOUNDS.find((s) => s.name === n)!);
  let k = 0;
  p.tracks.forEach((t) => { if (t.kind === "synth" && t.notes.length) t.params = pick[k++ % pick.length].params.slice(); });
  return compare("cdylib, diode + flanger + phaser", () => createNativeEngine(SR), p);
});

test("a synced LFO sits on the transport: stopping and starting at another moment lands the wobble in the same place", () => {
  const wobble = SOUNDS.find((s) => s.name === "Wobble bass")!.params.slice();
  wobble[P.LFO_RETRIG] = 0; // free-running, so only the transport can line it up
  const render = (preroll: number) => {
    const e = new TsEngine(SR);
    return renderPattern(e, SR, 3, (seq) => {
      wobble.forEach((v, i) => e.setParam(0, i, v));
      seq.bpm = 140; seq.setLoopBeats(8);
      seq.setNotes(0, [{ s: 0, l: 6, m: 36, v: 1 }]);
      e.setMaster(0.5);
      e.render(new Float32Array(preroll * 2), preroll); // the LFO ran on while stopped
    });
  };
  const a = render(SR / 3), b = render(SR / 7);
  let diff = 0;
  for (let i = SR * 2; i < a.length; i++) diff = Math.max(diff, Math.abs(a[i] - b[i])); // past the gain smoothing
  expect(diff).toBeLessThan(1e-6);
});

test("rust matches ts on the plucked string and the struck bar (guitar, harp, marimba, glockenspiel)", () => {
  const p = wobbleLab();
  const pick = ["Nylon guitar", "Harp", "Marimba", "Glockenspiel"].map((n) => SOUNDS.find((s) => s.name === n)!);
  let k = 0;
  p.tracks.forEach((t) => { if (t.kind === "synth" && t.notes.length) t.params = pick[k++ % pick.length].params.slice(); });
  return compare("cdylib, string + bar", () => createNativeEngine(SR), p);
});

test("a marimba bar rings at its tuned overtones (4x and 9.9x the note), not a string's 2x and 3x", () => {
  const e = new TsEngine(SR);
  e.setMaster(1);
  SOUNDS.find((s) => s.name === "Marimba")!.params.forEach((v, i) => e.setParam(0, i, v));
  e.setParam(0, P.CUTOFF, 1); // a hard mallet, so the overtones are loud enough to measure
  e.noteOn(0, 1, 57, 1); // A3, 220 Hz
  const out = new Float32Array(4800 * 2);
  e.render(out, 4800);
  // Goertzel: the power at one frequency over the first 0.1 s
  const at = (f: number) => {
    const c = 2 * Math.cos((2 * Math.PI * f) / SR);
    let s1 = 0, s2 = 0;
    for (let i = 0; i < 4800; i++) { const s0 = out[i * 2] + c * s1 - s2; s2 = s1; s1 = s0; }
    return s1 * s1 + s2 * s2 - c * s1 * s2;
  };
  expect(at(220 * 4)).toBeGreaterThan(at(220 * 2) * 100);
  expect(at(220 * 4)).toBeGreaterThan(at(220 * 3) * 100);
  expect(at(220 * 9.9)).toBeGreaterThan(at(220 * 5) * 100);
});

test("rust matches ts with per-note drift and stacked voices (the classic keys and pads)", () => {
  const p = demoProject();
  const pick = (["wood-poly", "fm-slab", "tine-ep", "strings"] as const).map((k) => KEYS_VOICES[k]);
  let k = 0;
  p.tracks.forEach((t) => { if (t.kind === "synth" && t.notes.length) t.params = pick[k++ % pick.length].slice(); });
  return compare("cdylib, drift + stack", () => createNativeEngine(SR), p);
});

// One sine (FM operator 1 alone) with drift and stack set; each note's pitch from its zero crossings, and its loudness in 10 ms steps,
// over the note's 100..250 ms (66 cycles of A440; the stack's two voices beat about ten times a second, so one beat and a half).
const NOTE = SR / 4;
function sineNotes(drift: number, stack: number, notes: number) {
  const e = new TsEngine(SR);
  const params = patch({ ops: { 0: [1, 1, 0.001, 1, 1, 0.01] }, vel: 0, gain: 0.3, drift, stack });
  params.forEach((v, i) => e.setParam(0, i, v));
  e.setMaster(0.5);
  e.render(new Float32Array(SR), SR / 2); // past the gain smoothing
  const cents: number[] = [], swing: number[] = [];
  const out = new Float32Array(NOTE * 2);
  for (let n = 0; n < notes; n++) {
    e.noteOn(0, n, 69, 1);
    e.render(out, NOTE);
    e.noteOff(0, n);
    e.render(new Float32Array(SR / 10), SR / 20);
    const ups: number[] = [];
    for (let i = SR / 10; i < NOTE - 1; i++) {
      const a = out[i * 2], b = out[i * 2 + 2];
      if (a <= 0 && b > 0) ups.push(i + a / (a - b));
    }
    cents.push(1200 * Math.log2((SR * (ups.length - 1)) / (ups[ups.length - 1] - ups[0]) / 440));
    const rms: number[] = [];
    for (let w = SR / 10; w + 480 <= NOTE; w += 480) {
      let s = 0;
      for (let i = w; i < w + 480; i++) s += out[i * 2] ** 2;
      rms.push(Math.sqrt(s / 480));
    }
    swing.push(Math.min(...rms) / Math.max(...rms));
  }
  return { cents, swing };
}

test("a drifting note is never quite the last one: a few cents apart each time, and exact at 0", () => {
  const still = sineNotes(0, 0, 3), drifting = sineNotes(1, 0, 6);
  for (const c of still.cents) expect(Math.abs(c)).toBeLessThan(0.1);
  for (const c of drifting.cents) expect(Math.abs(c)).toBeLessThan(9.5);
  expect(Math.max(...drifting.cents) - Math.min(...drifting.cents)).toBeGreaterThan(2);
});

test("a stacked note is two voices a little apart: it beats, where one voice holds level", () => {
  expect(sineNotes(0, 0, 1).swing[0]).toBeGreaterThan(0.98);
  expect(sineNotes(0, 1, 1).swing[0]).toBeLessThan(0.5);
});
