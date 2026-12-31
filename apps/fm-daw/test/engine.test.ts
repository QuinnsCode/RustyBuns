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
  let peak = 0, finite = true, flat = 0;
  for (const x of a) { finite &&= Number.isFinite(x); peak = Math.max(peak, Math.abs(x)); if (Math.abs(x) > CEILING - 1e-6) flat++; }
  /** `flat`: how much of it sits right at the ceiling, 0 to 1. */
  return { peak, finite, flat: flat / a.length };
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

// One engine's half second, a quarter per test, since a slow CI machine takes 4 to 5 s over it all. A quarter that runs
// on its own renders the ones before it first, so each hears the same sound whatever else ran.
const worst = { e: null as TsEngine | null, quarters: [] as Float32Array[] };
function worstQuarter(q: number): Float32Array {
  const e = worst.e ??= everythingLoud(new TsEngine(SR));
  while (worst.quarters.length <= q) { const out = new Float32Array(SR / 2); e.render(out, SR / 4); worst.quarters.push(out); }
  return worst.quarters[q]!;
}
/** Every param at its max, but for the ones whose max makes it quiet: the two cuts, the attacks and the sidechain. With
 *  those at their max too it peaks at 0.0000003 (#8421); like this it reaches the limiter at 17, 19 times the ceiling. */
const QUIET_AT_MAX = [P.HICUT, P.LOCUT, P.attack(0), P.attack(1), P.attack(2), P.attack(3), P.FENV_ATTACK, P.DUCK_FROM, P.DUCK];
function everythingLoud<E extends FmEngine>(e: E): E {
  e.setMaster(1);
  for (let t = 0; t < TRACKS; t++) {
    for (let i = 0; i < NPARAMS; i++) e.setParam(t, i, QUIET_AT_MAX.includes(i) ? 0 : 1e12);
    e.setParam(t, P.ALGO, 3);
    for (let v = 0; v < 8; v++) e.noteOn(t, v, 20 + v * 12, 1);
  }
  return e;
}
/** Loud, and held under the ceiling by the limiter. */
function loudButHeld(out: Float32Array) {
  const { peak, finite, flat } = stats(out);
  expect(finite).toBe(true);
  expect(peak, "really loud").toBeGreaterThan(0.5);
  expect(peak).toBeLessThanOrEqual(CEILING);
  // the clamp after the limiter would hold the peak by itself, squashing the sound flat: 39% of it with the limiter out, 0.2% with it
  expect(flat, "turned down by the limiter, not clipped").toBeLessThan(0.05);
}
for (const [q, when] of ["first", "second"].entries()) test(`worst case: every param at its loudest, every voice on, master full -> loud, and still under the ceiling, ${when} quarter second`, () => loudButHeld(worstQuarter(q)));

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

// 200 patches from one seed, 50 a test: each test draws the ones before its own too, but renders only its own.
for (const from of [0, 50, 100, 150]) test(`random patches ${from + 1} to ${from + 50} of 200 stay finite and under the ceiling`, () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = demoProject();
  for (let k = 0; k < from + 50; k++) {
    const t = k % TRACKS;
    p.tracks[t].params = randomPatch(p.tracks[t].kind, p.tracks[t].params, rnd);
    if (k < from || k % 25 !== 24) continue;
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

/** The engine the browser plays, or null when it isn't built. */
async function wasmEngine(): Promise<WasmEngine | null> {
  const f = new URL("../public/fm_daw.wasm", import.meta.url);
  if (!existsSync(f)) return null;
  return new WasmEngine(await instantiateFm(readFileSync(f)), SR);
}
test("rust (wasm, what the AudioWorklet runs) matches ts sample for sample", () => compare("wasm", wasmEngine));

test("worst case on rust (wasm, what the AudioWorklet runs): as loud, and still under the ceiling", async () => {
  const e = await wasmEngine();
  if (!e) { console.log("  (skipped: wasm not built; run `bun run build:native`)"); return; }
  const out = new Float32Array(SR);
  everythingLoud(e).render(out, SR / 2);
  const { peak, flat } = stats(out);
  console.log(`  wasm, worst case: peak ${peak.toFixed(6)}, ${(flat * 100).toFixed(2)}% flat at the ceiling`);
  loudButHeld(out);
});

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

test("rust matches ts on blown brass, and on a glide through every voice", async () => {
  const p = wobbleLab();
  const pick = ["Trumpets", "French horns", "Low brass", "Harp", "Vibraphone", "FM electric piano"].map((n) => SOUNDS.find((s) => s.name === n)!);
  let k = 0;
  p.tracks.forEach((t) => {
    if (t.kind !== "synth" || !t.notes.length) return;
    t.params = pick[k++ % pick.length].params.slice();
    t.params[P.GLIDE] = 0.06;
  });
  for (let i = 0; k < pick.length; i++) { // the rest of them on the tracks the song leaves empty
    if (p.tracks[i].notes.length) continue;
    p.tracks[i] = { ...p.tracks[i], params: pick[k++].params.map((v, j) => (j === P.GLIDE ? 0.06 : v)), notes: [{ s: 0, l: 0.4, m: 48, v: 0.9 }, { s: 0.5, l: 0.8, m: 60, v: 0.6 }] };
  }
  await compare("cdylib, brass + glide", () => createNativeEngine(SR), p);
});

/** One sound played alone: [second, seconds, note, velocity], mono. */
function solo(name: string, notes: [number, number, number, number][], seconds: number, set: [number, number][] = []): Float32Array {
  const e = new TsEngine(SR), out = new Float32Array(SR * seconds * 2);
  e.setMaster(0.5);
  SOUNDS.find((s) => s.name === name)!.params.forEach((v, i) => e.setParam(0, i, v));
  for (const [i, v] of [[P.PAN, 0], [P.CHORUS, 0], ...set]) e.setParam(0, i, v);
  const cues = notes.flatMap(([at, l, m, v], id) => [{ at, on: () => e.noteOn(0, id, m, v) }, { at: at + l, on: () => e.noteOff(0, id) }]).sort((a, b) => a.at - b.at);
  for (let f = 0; f < SR * seconds; f += 64) {
    while (cues.length && cues[0].at * SR <= f) cues.shift()!.on();
    e.render(out.subarray(f * 2, (f + 64) * 2), 64);
  }
  return Float32Array.from({ length: SR * seconds }, (_, i) => out[i * 2]);
}
/** The power at one frequency between two times (Goertzel). */
function power(a: Float32Array, hz: number, from: number, to: number) {
  const c = 2 * Math.cos((2 * Math.PI * hz) / SR), n = Math.round((to - from) * SR), o = Math.round(from * SR);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) { const s0 = a[o + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)) + c * s1 - s2; s2 = s1; s1 = s0; }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}

test("brass blown harder is brighter, not just louder", () => {
  const tilt = (v: number) => { const a = solo("Solo trumpet", [[0, 0.9, 69, v]], 1); return power(a, 440 * 4, 0.3, 0.8) / power(a, 440, 0.3, 0.8); };
  expect(tilt(1)).toBeGreaterThan(tilt(0.5) * 4);
});

test("glide slides every kind of voice from the note before", () => {
  for (const name of ["FM electric piano", "Harp", "Vibraphone", "Trumpets"]) {
    // C5 then C4 with a long glide: just after the second note starts it is still nearer the first
    const a = solo(name, [[0, 0.2, 72, 0.9], [0.5, 0.9, 60, 0.9]], 2, [[P.GLIDE, 0.4], [P.release(0), 0.05]]);
    const at = (hz: number) => power(a, hz, 0.53, 0.63);
    expect({ name, slid: at(490) > at(261.6) }).toEqual({ name, slid: true });
  }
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
