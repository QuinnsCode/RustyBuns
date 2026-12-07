// The numbers behind the Circuits advanced A figures (#7358, slice 5): an op-amp stage, a pickup into a cable and a
// load with and without a buffer, an amp's tone stack, hard and soft clipping, and Q Dist's blocks one by one. The
// circuits run on our solver (packages/gear), from the part values of our own boards (apps/fm-daw/circuits); the
// closed-form lines are the equations the lessons print. No DOM, so test/pedal-maths.test.ts checks them.
import { Circuit, HEADS, potShare, toneNet, type Netlist, type Part, type ToneSpec } from "@rustybuns/gear/circuit";
import { DIODES, diodeVoltage, type DiodeId } from "./figure-maths.ts";
import { dbVolts, loadRatio, parallel } from "./ee-maths.ts";
import { harmonics } from "./physics-c.ts";

const SR = 96000;
/** Samples in one period of the 1 kHz test note. */
export const PERIOD = SR / 1000;

// ---------------------------------------------------------------------------------------------------------------
// The op-amp

/** The solver's op-amp (packages/gear/src/circuit/mna.ts, OPAMP_A0 and OPAMP_GBW): open-loop gain, gain-bandwidth
 *  product in Hz, and the rails its output swings to, ± volts around the bias. */
export const OPAMP = { a0: 2e5, gbw: 3e6, rail: 4 } as const;

/** A non-inverting stage's gain, 1 + Rf/Rg, and an inverting one's, −Rf/Rin (both with an ideal op-amp). */
export const nonInverting = (rf: number, rg: number) => 1 + rf / rg;
export const inverting = (rf: number, rin: number) => -rf / rin;
/** The gain with a finite open-loop gain A: A / (1 + Aβ), where β = Rg / (Rf + Rg) is the share fed back. */
export const closedLoop = (rf: number, rg: number, a0: number = OPAMP.a0) => a0 / (1 + (a0 * rg) / (rf + rg));
/** How far the closed-loop gain reaches before it falls 3 dB: the gain-bandwidth product over the gain, Hz. */
export const bandwidth = (gain: number, gbw: number = OPAMP.gbw) => gbw / Math.abs(gain);

export type OpampWiring = "non" | "inv";
/** An op-amp stage from Rf and Rg (Rin when inverting), on split rails: the solver's netlist. */
export function opampNet(wiring: OpampWiring, rf: number, rg: number): Netlist {
  const parts: Part[] = wiring === "non"
    ? [{ kind: "Opamp", plus: "in", minus: "m", out: "out", rail: OPAMP.rail }, { kind: "R", a: "m", b: "gnd", ohms: rg }, { kind: "R", a: "out", b: "m", ohms: rf }]
    : [{ kind: "Opamp", plus: "gnd", minus: "m", out: "out", rail: OPAMP.rail }, { kind: "R", a: "in", b: "m", ohms: rg }, { kind: "R", a: "out", b: "m", ohms: rf }];
  return { input: "in", output: "out", parts };
}

/** One settled period of a 1 kHz sine of `peak` volts through `net`: the volts at each of `nodes`, sample by sample. */
export function runNodes(net: Netlist, peak: number, nodes: readonly string[]): Float32Array[] {
  const c = new Circuit(net, SR), out = nodes.map(() => new Float32Array(PERIOD));
  c.settle(0);
  const periods = 12;
  for (let i = 0; i < PERIOD * periods; i++) {
    c.step(peak * Math.sin((2 * Math.PI * i) / PERIOD));
    if (i >= PERIOD * (periods - 1)) nodes.forEach((n, k) => { out[k]![i - PERIOD * (periods - 1)] = c.volts(n); });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Buffers and loads

/** A pickup simplified to a 7 kΩ source resistance (the circuit-basics lessons use the same), and guitar cable's
 *  capacitance, about 100 pF a metre. */
export const PICKUP_OHMS = 7e3;
export const CABLE_PF_PER_M = 100;
/** A buffer's output resistance: a follower's own is well under 1 Ω; pedals put about 100 Ω after it, so a long cable
 *  can't make it ring. */
export const BUFFER_OUT_OHMS = 100;


/**
 * A source of `source` ohms into a load of `load` ohms with `farads` of cable across it: the share of the voltage that
 * gets there at low notes, R_L / (R_s + R_L), and the treble corner 1 / (2π (R_s ∥ R_L) C), Hz.
 */
export function loaded(source: number, load: number, farads: number): { level: number; corner: number } {
  return { level: loadRatio(source, load), corner: 1 / (2 * Math.PI * parallel(source, load) * farads) };
}

/** The same at `f` Hz: the share of the voltage that gets through, |H| = level / √(1 + (f/fc)²). */
export const loadedAt = (f: number, source: number, load: number, farads: number) => {
  const l = loaded(source, load, farads);
  return l.level / Math.sqrt(1 + (f / l.corner) ** 2);
};

/** A typical passive single-coil's coil: 2.5 H (a textbook figure, not one of our parts). */
export const PICKUP_HENRIES = 2.5;
/** Its resonance with `farads` across it, Hz: f₀ = 1 / (2π√(LC)). */
export const resonance = (farads: number, henries = PICKUP_HENRIES) => 1 / (2 * Math.PI * Math.sqrt(henries * farads));

/** The guitar's own volume and tone pots, 250 kΩ each (typical with single-coils), across the pickup: 125 kΩ together.
 *  They damp its peak to a few dB. */
export const GUITAR_POTS_OHMS = 125e3;

/**
 * The pickup as its coil (R + jωL), with the guitar's pots across it, driving `farads` of cable in parallel with a
 * `load` of ohms: the share of its voltage that gets there at `f` Hz. Z_load = (R_L ∥ R_pots) ∥ 1/(jωC), and the share
 * is |Z_load / (R + jωL + Z_load)|.
 */
export function pickupInto(f: number, farads: number, load: number, ohms = PICKUP_OHMS, henries = PICKUP_HENRIES): number {
  const w = 2 * Math.PI * f, r = parallel(load, GUITAR_POTS_OHMS);
  // Z_load = R / (1 + jωRC)
  const dr = 1, di = w * r * farads, m = dr * dr + di * di;
  const zr = (r * dr) / m, zi = (-r * di) / m;
  const tr = ohms + zr, ti = w * henries + zi;
  return Math.hypot(zr, zi) / Math.hypot(tr, ti);
}

/** The guitar's cable to the first pedal, metres: with a buffer, that is all the pickup still drives. */
export const FIRST_CABLE_M = 3;
/** A buffer's input resistance: Q Dist's R1, 1 MΩ to the bias. */
export const BUFFER_IN_OHMS = 1e6;

/** Through `metres` of cable after the first pedal into `load`: no buffer (the pickup drives it all) or a buffer. */
export function chainAt(f: number, metres: number, load: number, buffer: boolean): number {
  const c = (m: number) => m * CABLE_PF_PER_M * 1e-12;
  if (!buffer) return pickupInto(f, c(FIRST_CABLE_M + metres), load);
  return pickupInto(f, c(FIRST_CABLE_M), BUFFER_IN_OHMS) * loadedAt(f, BUFFER_OUT_OHMS, load, c(metres));
}


// ---------------------------------------------------------------------------------------------------------------
// The tone stack

export type ToneHead = "brit" | "triple";
/** A head's tone stack values (packages/gear/src/circuit/heads.ts) at these knobs, 0 to 10. */
export function toneOf(id: ToneHead, bass: number, mid: number, treble: number): ToneSpec {
  const h = HEADS.find((x) => x.id === id);
  if (!h) throw new Error(`no head ${id}`);
  return { ...h.tone, bass, mid, treble };
}

/**
 * A tone stack's gain at each of `freqs` Hz, in dB, on our solver: one impulse through `toneNet` (it is all resistors
 * and capacitors, so linear), and the response read off it at each frequency. The solver's capacitors are trapezoidal,
 * which bends the frequency axis a little (the bilinear transform); each frequency is read where that bend puts it, so
 * the numbers are the circuit's own.
 */
export function toneResponse(spec: ToneSpec, freqs: readonly number[], seconds = 0.5, sr = 48000): number[] {
  const c = new Circuit(toneNet(spec), sr), n = Math.round(seconds * sr), h = new Float64Array(n);
  c.settle(0);
  for (let i = 0; i < n; i++) h[i] = c.step(i === 0 ? 1 : 0);
  return freqs.map((fa) => {
    const w = 2 * Math.atan((Math.PI * fa) / sr); // the digital frequency the analog one lands on, radians a sample
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) { re += h[i]! * Math.cos(w * i); im -= h[i]! * Math.sin(w * i); }
    return dbVolts(Math.hypot(re, im));
  });
}

/** `count` frequencies from 20 Hz to 20 kHz, evenly on a log axis. */
export const logFreqs = (count: number, lo = 20, hi = 20000) => Array.from({ length: count }, (_, i) => lo * (hi / lo) ** (i / (count - 1)));

/** The lowest point of a response between `lo` and `hi` Hz: its frequency and its gain in dB. */
export function scoop(freqs: readonly number[], dbs: readonly number[], lo = 100, hi = 5000): { f: number; db: number } {
  let best = { f: 0, db: Infinity };
  freqs.forEach((f, i) => { if (f >= lo && f <= hi && dbs[i]! < best.db) best = { f, db: dbs[i]! }; });
  return best;
}

// ---------------------------------------------------------------------------------------------------------------
// Clipping: Q Dist and Q Drive, from their boards (circuits/q-dist.tsx and q-drive.tsx), on split rails (the 4.5 V
// bias is the signal's ground, as in src/circuit/circuits.ts)

const diodePair = (a: string, b: string, d: DiodeId): Part[] => {
  const { is, n } = DIODES[d];
  return [{ kind: "D", a, k: b, is, n }, { kind: "D", a: b, k: a, is, n }];
};

/** Q Dist's feedback resistor at Drive 0 to 10: R3 (10 kΩ) plus the 200 kΩ linear Drive pot. Its gain is 1 + Rf/R2, R2 = 1 kΩ. */
export const distRf = (drive: number) => 10e3 + (drive / 10) * 200e3;
export const DIST_RG = 1e3;
/** Q Drive's: R3 (51 kΩ) plus the 500 kΩ linear Drive pot, over R2 = 4.7 kΩ (with C2, 47 nF, in series). */
export const driveRf = (drive: number) => 51e3 + (drive / 10) * 500e3;
export const DRIVE_RG = 4.7e3;

/**
 * Q Dist (hard): the op-amp's gain, then R4 (1 kΩ) into two diodes to the bias, then R5 (10 kΩ) and C3 (10 nF), loaded
 * by the 500 kΩ Level pot. Nodes: plus (the input, after C1 and R1), out (the op-amp), clip, tone.
 */
export function distNet(drive: number, d: DiodeId = "si"): Netlist {
  return { input: "in", output: "clip", parts: [
    { kind: "C", a: "in", b: "plus", farads: 100e-9 }, { kind: "R", a: "plus", b: "gnd", ohms: 1e6 },
    { kind: "Opamp", plus: "plus", minus: "m", out: "out", rail: OPAMP.rail },
    { kind: "R", a: "out", b: "m", ohms: distRf(drive) },
    { kind: "R", a: "m", b: "g", ohms: DIST_RG }, { kind: "C", a: "g", b: "gnd", farads: 4.7e-6 },
    { kind: "R", a: "out", b: "clip", ohms: 1e3 }, ...diodePair("clip", "gnd", d),
    { kind: "R", a: "clip", b: "tone", ohms: 10e3 }, { kind: "C", a: "tone", b: "gnd", farads: 10e-9 },
    { kind: "R", a: "tone", b: "gnd", ohms: 500e3 },
  ] };
}

/** Q Drive (soft): the diodes and C3 (51 pF) across the feedback resistor, R2 and C2 to the bias, then R4 (1 kΩ) and C4 (220 nF). */
export function driveNet(drive: number, d: DiodeId = "si"): Netlist {
  return { input: "in", output: "out", parts: [
    { kind: "C", a: "in", b: "plus", farads: 1e-6 }, { kind: "R", a: "plus", b: "gnd", ohms: 510e3 },
    { kind: "Opamp", plus: "plus", minus: "m", out: "out", rail: OPAMP.rail },
    { kind: "R", a: "out", b: "m", ohms: driveRf(drive) }, { kind: "C", a: "out", b: "m", farads: 51e-12 }, ...diodePair("out", "m", d),
    { kind: "R", a: "m", b: "g", ohms: DRIVE_RG }, { kind: "C", a: "g", b: "gnd", farads: 47e-9 },
    { kind: "R", a: "out", b: "tone", ohms: 1e3 }, { kind: "C", a: "tone", b: "gnd", farads: 220e-9 },
    { kind: "R", a: "tone", b: "gnd", ohms: 100e3 },
  ] };
}

/** A wave's peak, its harmonics 1 to 9 in dB below the first, and its total harmonic distortion (a share, not %). */
export function analyse(wave: Float32Array): { peak: number; db: number[]; thd: number } {
  const mean = wave.reduce((s, y) => s + y, 0) / wave.length;
  let peak = 0;
  for (const y of wave) peak = Math.max(peak, Math.abs(y - mean));
  const h = harmonics(Array.from(wave, (y) => y - mean)), first = Math.max(h[0]!, 1e-12);
  return { peak, db: h.map((x) => dbVolts(Math.max(x, 1e-12) / first)), thd: Math.sqrt(h.slice(1).reduce((s, x) => s + x * x, 0)) / first };
}

/** The Level pot's share at 0 to 10: a 500 kΩ audio-taper pot (Q Dist's), through the solver's own taper. */
export const levelShare = (level: number) => potShare({ kind: "Pot", a: "a", w: "w", b: "b", ohms: 500e3, at: level / 10, taper: "log" });

// ---------------------------------------------------------------------------------------------------------------
// The 9 V supply

/** A TL071's supply current: the datasheet's typical 1.4 mA (given at ±15 V; a little less on 9 V). */
export const TL071_AMPS = 1.4e-3;

/**
 * What one of our single-op-amp pedals (the box in circuits/q-box.tsx) draws from 9 V while it is on: the op-amp, the
 * LED through its 4.7 kΩ, and the 10 k + 10 k bias divider, all after the 1N5817 reverse-polarity diode (modelled
 * with our nearest Schottky, the B5819W). Amps, and the volts left after the diode.
 */
export function pedalDraw(supply = 9): { opamp: number; led: number; bias: number; total: number; rail: number } {
  let total = 4e-3, rail = supply, led = 0, bias = 0;
  for (let i = 0; i < 40; i++) {
    rail = supply - diodeVoltage(total, DIODES.schottky);
    led = 0;
    for (let j = 0; j < 40; j++) led = Math.max(0, (rail - diodeVoltage(Math.max(led, 1e-9), DIODES.led)) / 4.7e3);
    bias = rail / 20e3;
    total = TL071_AMPS + led + bias;
  }
  return { opamp: TL071_AMPS, led, bias, total, rail };
}
