// The numbers behind the Circuits advanced A figures (#7358, slice 5): an op-amp stage, a pickup into a cable and a
// load with and without a buffer, an amp's tone stack, hard and soft clipping, and Q Dist's blocks one by one. The
// circuits run on our solver (packages/gear), from the part values of our own boards (apps/fm-daw/circuits); the
// closed-form lines are the equations the lessons print. No DOM, so test/pedal-maths.test.ts checks them.
import { Circuit, HEADS, OPAMP_A0, OPAMP_GBW, OPAMP_RAIL, potShare, toneNet, type Netlist, type Part, type ToneSpec } from "@rustybuns/gear/circuit";
import { CABLE_FARADS_PER_METRE, cableFarads } from "../../amp/pickup.ts";
import { hardClip, overdrive, type Clipper, type Swaps } from "../../circuit/circuits.ts";
import { PICKUP, pickupGain, resonance } from "./circuit-maths.ts";
import { DIODES, corner, diodeVoltage } from "./figure-maths.ts";
import { dbVolts, loadRatio, parallel } from "./ee-maths.ts";
import { harmonics } from "./physics-c.ts";

const SR = 96000;
/** Samples in one period of the 1 kHz test note. */
export const PERIOD = SR / 1000;

// ---------------------------------------------------------------------------------------------------------------
// The op-amp

/** The solver's op-amp (packages/gear/src/circuit/mna.ts): open-loop gain, gain-bandwidth product in Hz, and the
 *  rails its output swings to, ± volts around the bias. */
export const OPAMP = { a0: OPAMP_A0, gbw: OPAMP_GBW, rail: OPAMP_RAIL } as const;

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

/**
 * One settled period of a 1 kHz sine of `peak` volts through `net`: the volts at each of `nodes`, sample by sample,
 * sample i at the sine's phase 2πi/PERIOD. The sine starts at its peak, a quarter period in: there a coupling
 * capacitor's steady-state voltage (the integral of the sine) is zero, which is what it starts at, so a slow input
 * cap (Q Drive's 1 µF and 510 kΩ: 0.51 s) starts settled instead of leaving a DC offset that clips lopsided.
 */
export function runNodes(net: Netlist, peak: number, nodes: readonly string[]): Float32Array<ArrayBuffer>[] {
  const c = new Circuit(net, SR), out = nodes.map(() => new Float32Array(PERIOD)), q = PERIOD / 4;
  c.settle(0);
  const periods = 12;
  for (let i = 0; i < PERIOD * periods; i++) {
    c.step(peak * Math.sin((2 * Math.PI * (i + q)) / PERIOD));
    if (i >= PERIOD * (periods - 1)) nodes.forEach((n, k) => { out[k]![(i + q) % PERIOD] = c.volts(n); });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Buffers and loads. The pickup and its cable are Q Amp's (amp/pickup.ts) through the inductors lesson's maths
// (circuit-maths.ts): 2.5 H and 7 kΩ, 100 pF a metre plus 150 pF in the pickup and jack.

/** A buffer's output resistance: a follower's own is well under 1 Ω; pedals put about 100 Ω after it, so a long cable
 *  can't make it ring. */
export const BUFFER_OUT_OHMS = 100;
/** A buffer's input resistance: Q Dist's R1, 1 MΩ to the bias. */
export const BUFFER_IN_OHMS = 1e6;
/** The guitar's cable to the first pedal, metres: with a buffer, that is all the pickup still drives. */
export const FIRST_CABLE_M = 3;
/** The guitar's own volume and tone pots, 250 kΩ each (typical with single-coils), across the pickup: 125 kΩ together.
 *  They damp its peak to a few dB. */
export const GUITAR_POTS_OHMS = 125e3;

/**
 * A source of `source` ohms into a load of `load` ohms with `farads` of cable across it: the share of the voltage that
 * gets there at low notes, R_L / (R_s + R_L), and the treble corner 1 / (2π (R_s ∥ R_L) C), Hz.
 */
export function loaded(source: number, load: number, farads: number): { level: number; corner: number } {
  return { level: loadRatio(source, load), corner: corner(parallel(source, load), farads) };
}

/** The same at `f` Hz: the share of the voltage that gets through, |H| = level / √(1 + (f/fc)²). */
export const loadedAt = (f: number, source: number, load: number, farads: number) => {
  const l = loaded(source, load, farads);
  return l.level / Math.sqrt(1 + (f / l.corner) ** 2);
};

/** The pickup's resonance with `metres` of cable, Hz: f₀ = 1 / (2π√(LC)). */
export const pickupResonance = (metres: number) => resonance(PICKUP.henries, cableFarads(metres));

/** Through `metres` of cable after the first pedal into `load`, the guitar's pots always across the pickup: no buffer
 *  (the pickup drives it all) or a buffer in the first pedal. */
export function chainAt(f: number, metres: number, load: number, buffer: boolean): number {
  if (!buffer) return pickupGain(f, cableFarads(FIRST_CABLE_M + metres), parallel(load, GUITAR_POTS_OHMS));
  return pickupGain(f, cableFarads(FIRST_CABLE_M), parallel(BUFFER_IN_OHMS, GUITAR_POTS_OHMS)) * loadedAt(f, BUFFER_OUT_OHMS, load, CABLE_FARADS_PER_METRE * metres);
}

/** The highest point of `chainAt` from 100 Hz to 20 kHz, in dB (the gain there, not above the low notes), or null when
 *  the gain only falls from its 100 Hz level: no bright peak. */
export function chainPeak(metres: number, load: number, buffer: boolean): { hz: number; db: number } | null {
  const base = dbVolts(chainAt(100, metres, load, buffer));
  let best = { hz: 100, db: base };
  for (const hz of logFreqs(400, 100, 20000)) { const d = dbVolts(chainAt(hz, metres, load, buffer)); if (d > best.db) best = { hz, db: d }; }
  return best.db > base + 0.05 ? best : null;
}

/** The pickup and its load's treble corner when the load is heavy enough to damp the resonance: the coil's L against
 *  the resistance round the loop, f = (R_s + R_L) / (2πL), Hz. */
export const coilCorner = (load: number) => (PICKUP.ohms + parallel(load, GUITAR_POTS_OHMS)) / (2 * Math.PI * PICKUP.henries);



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
    // Goertzel: the DFT at one frequency with one multiply a sample, |X|² = s1² + s2² − 2cos(w)·s1·s2
    const k = 2 * Math.cos(w);
    let s1 = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const s = h[i]! + k * s1 - s2; s2 = s1; s1 = s; }
    return dbVolts(Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - k * s1 * s2)));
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
// Clipping: Q Dist and Q Drive as Q Amp plays them (`hardClip` and `overdrive`, their boards circuits/dist.tsx and
// drive.tsx), on split rails: the 4.5 V bias is the signal's ground.

/** Q Dist's feedback resistor at Drive 0 to 10: R3 (10 kΩ) plus the 200 kΩ linear Drive pot (circuits/q-dist.tsx).
 *  Its gain is 1 + Rf/R2, R2 = 1 kΩ. */
export const distRf = (drive: number) => 10e3 + (drive / 10) * 200e3;
export const DIST_RG = 1e3;
/** Q Drive's: R3 (51 kΩ) plus the 500 kΩ linear Drive pot, over R2 = 4.7 kΩ (with C2, 47 nF, in series). */
export const driveRf = (drive: number) => 51e3 + (drive / 10) * 500e3;
export const DRIVE_RG = 4.7e3;

/** The clipper socket's choice for each diode the figures offer (src/circuit/circuits.ts, CLIPPERS). */
export type ClipDiode = "si" | "ge" | "led";
const CLIPPER: Record<ClipDiode, Clipper> = { si: "silicon", ge: "germanium", led: "led" };
const swaps = (d: ClipDiode): Swaps => ({ D1: CLIPPER[d] });

/** Q Dist (hard): op-amp gain, R4 into two diodes to the bias, then R5 and C3. */
export const distNet = (drive: number, d: ClipDiode = "si"): Netlist => hardClip(distRf(drive), swaps(d));
/** Q Drive (soft): the diodes and C3 across the feedback, R2 and C2 to the bias, then R3 and C4. */
export const driveNet = (drive: number, d: ClipDiode = "si"): Netlist => overdrive(drive / 10, swaps(d));

/** The nodes a figure reads on one of these boards: the op-amp's + input and output, the diodes' node (the one that
 *  is not ground or the op-amp's output: Q Dist's clip node, Q Drive's − input), and the board's output. */
export function stageNodes(net: Netlist): { plus: string; out: string; clip: string; tone: string } {
  const op = net.parts.find((p): p is Extract<Part, { kind: "Opamp" }> => p.kind === "Opamp");
  const d = net.parts.find((p): p is Extract<Part, { kind: "D" }> => p.kind === "D");
  if (!op || !d) throw new Error("not an op-amp clipper board");
  const clip = [d.a, d.k].find((x) => x !== "gnd" && x !== op.out) ?? op.out;
  return { plus: op.plus, out: op.out, clip, tone: net.output };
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
