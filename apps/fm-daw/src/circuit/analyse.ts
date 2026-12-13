// Analyse a pedal (#7570): four looks at one circuit at its knobs as they are set, all on the same solver the pedal
// plays through (`Circuit`, @rustybuns/gear/circuit), run offline (the Analyse panel runs it in analyse-worker.ts):
//  1. frequency response: a tiny click through it, its echo read at 20 Hz to 20 kHz (gain in dB and phase);
//  2. transfer curve: a slow 5 V sine, output against input, where it clips and how hard;
//  3. harmonics: a 1 kHz tone at one level, H1 to H10 against H1, and the THD;
//  4. THD against input level, 10 mV to 5 V: where it starts to break up.
// A pedal with an LFO or an envelope on a control (Q Phase, Q Vibe, Q Trem, Q Envelope, Q Squeeze) is read at rest,
// and its frequency response again at points across the sweep, the control held still at each (#7615).
// Pure numbers, no DOM.
import { Circuit, type Mod, type Netlist } from "@rustybuns/gear/circuit";

/** Fast enough to read 20 kHz cleanly, slow enough to run a pedal in about a second. */
export const SR = 96000;
/** The frequencies the response is read at: 20 Hz to 20 kHz, 8 a octave-ish (log spaced). */
export const HZ = Array.from({ length: 61 }, (_, i) => 20 * 1000 ** (i / 60));
/** The input levels (volts peak) the THD curve is read at: 10 mV to 5 V, log spaced. */
export const LEVELS = Array.from({ length: 19 }, (_, i) => 0.01 * 500 ** (i / 18));
/** The transfer curve's sine, volts peak, and the tone's frequency for the harmonics. */
export const SWING = 5;
export const TONE = 1000;
export const HARMONICS = 10;
/** Where the sweep is read: how far its LFO or envelope has pushed (0 rest, 1 full), before the mod's own curve. */
export const SWEEP = [0, 0.5, 1];

export interface Response { hz: number[]; db: number[]; phase: number[] }
export interface Transfer { vin: number[]; vout: number[]; hz: number }
export interface Harmonics { level: number; db: number[]; thd: number }
export interface ThdCurve { level: number[]; thd: number[] }
/** The gain in dB (at `HZ`) with the sweep held at each of `at`. */
export interface Sweep { at: number[]; db: number[][] }
export interface Analysis { response: Response; transfer: Transfer; harmonics: Harmonics; thd: ThdCurve; sweep?: Sweep; misses: number }

/** Controls held still: a `VarR`'s control name to its value, 0 to 1. */
export type Held = Record<string, number>;

/** A fresh copy of the circuit, its controls at `held` (0 if not named), settled at rest. */
function fresh(net: Netlist, held: Held = {}): Circuit {
  const c = new Circuit(net, SR);
  for (const [name, v] of Object.entries(held)) c.setCtl(name, v);
  c.settle(0);
  return c;
}

/**
 * The small-signal response: a click of `amp` volts, the echo for a second, read at each of `HZ` by one DFT bin.
 * A pedal at full gain would clip a loud click, so a click whose echo swings past 20 mV is run again smaller.
 * `held` holds a swept pedal's controls still.
 */
export function response(net: Netlist, held: Held = {}): Response & { misses: number } {
  const N = SR; // one second: the slowest coupling cap (≈ 0.1 s) has died away by then
  let amp = 1e-3, y = new Float64Array(N), misses = 0;
  for (let tries = 0; tries < 4; tries++) {
    const c = fresh(net, held), rest = c.step(0);
    let peak = 0;
    for (let i = 0; i < N; i++) { y[i] = c.step(i === 0 ? amp : 0) - rest; peak = Math.max(peak, Math.abs(y[i]!)); }
    misses = c.misses;
    if (peak < 0.02 || tries === 3) break;
    amp *= 0.01 / peak;
  }
  const db: number[] = [], phase: number[] = [];
  for (const f of HZ) {
    const w = (2 * Math.PI * f) / SR;
    // e^(−jwi) by turning a unit phasor one step a sample (half the analysis's time went to cos and sin), set
    // exactly every 1024 samples so rounding can't build up.
    const cw = Math.cos(w), sw = Math.sin(w);
    let re = 0, im = 0, pc = 1, ps = 0;
    for (let i = 0; i < N; i++) {
      if ((i & 1023) === 0) { pc = Math.cos(w * i); ps = Math.sin(w * i); }
      re += y[i]! * pc; im -= y[i]! * ps;
      const t = pc * cw - ps * sw; ps = ps * cw + pc * sw; pc = t;
    }
    db.push(20 * Math.log10(Math.max(Math.hypot(re, im) / amp, 1e-9)));
    phase.push((Math.atan2(im, re) * 180) / Math.PI);
  }
  return { hz: HZ, db, phase, misses };
}

/**
 * A `peak`-volt sine at `hz` through the circuit, run in for `periods`, then the last `keep` periods (DC taken off).
 * Integer samples a period, so the harmonics land on bins.
 */
function sine(c: Circuit, hz: number, peak: number, periods: number, keep: number): { x: Float64Array; y: Float64Array } {
  const P = Math.round(SR / hz), n = P * keep, x = new Float64Array(n), y = new Float64Array(n);
  for (let i = 0; i < P * periods; i++) {
    const vin = peak * Math.sin((2 * Math.PI * i) / P), out = c.step(vin), j = i - P * (periods - keep);
    if (j >= 0) { x[j] = vin; y[j] = out; }
  }
  return { x, y };
}

/** Harmonics 1 to `count` of `y`, which holds `periods` whole periods, as amplitudes. */
export function harmonicAmps(y: ArrayLike<number>, periods: number, count = HARMONICS): number[] {
  const N = y.length, out: number[] = [];
  for (let k = 1; k <= count; k++) {
    const w = (2 * Math.PI * k * periods) / N;
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) { re += y[i]! * Math.cos(w * i); im += y[i]! * Math.sin(w * i); }
    out.push((2 * Math.hypot(re, im)) / N);
  }
  return out;
}

/** Total harmonic distortion of amplitudes H1..Hn: the rest's root sum of squares over H1 (0 to 1+). */
export const thdOf = (h: readonly number[]): number => Math.sqrt(h.slice(1).reduce((s, x) => s + x * x, 0)) / Math.max(h[0]!, 1e-12);

/**
 * A 1 kHz tone at `level` volts peak: its harmonics in dB under the loudest (H1, except on a pedal that doubles the
 * pitch, where it's H2), and its THD.
 */
export function harmonics(net: Netlist, level: number): Harmonics & { misses: number } {
  const c = fresh(net), { y } = sine(c, TONE, level, 40, 4);
  const h = harmonicAmps(y, 4), top = Math.max(...h, 1e-12);
  return { level, db: h.map((a) => 20 * Math.log10(Math.max(a, 1e-12) / top)), thd: thdOf(h), misses: c.misses };
}

/** THD at each of `LEVELS`. */
export function thdCurve(net: Netlist): ThdCurve & { misses: number } {
  let misses = 0;
  const thd = LEVELS.map((v) => { const r = harmonics(net, v); misses += r.misses; return r.thd; });
  return { level: LEVELS, thd, misses };
}

/**
 * The transfer curve. Every pedal is AC-coupled, so a DC ramp only charges its caps; instead a 5 V sine slow enough
 * to sit in the pedal's passband (`hz`, the frequency in 100 Hz to 1 kHz whose phase is nearest 0° or 180°, so the
 * curve is a line, not a loop), one period of output against input. An inverting pedal's curve is turned back over.
 */
export function transfer(net: Netlist, r: Response): Transfer & { misses: number } {
  let best = 300, off = Infinity;
  r.hz.forEach((f, i) => {
    if (f < 100 || f > 1000) return;
    const p = Math.abs(r.phase[i]!), d = Math.min(p, 180 - p);
    if (d < off) { off = d; best = f; }
  });
  const c = fresh(net), { y } = sine(c, best, SWING, 12, 1), N = y.length;
  const mean = y.reduce((s, v) => s + v, 0) / N;
  // The output's fundamental, y ≈ A·sin(θ + φ): its phase φ against the input. At ×100 even a few degrees of coupling
  // cap would move the switching point by volts and draw a loop, so the input is read at the output's phase: what a
  // clipper with no caps would show. Past ±90° the pedal inverts: turned back over.
  let re = 0, im = 0;
  for (let i = 0; i < N; i++) { const th = (2 * Math.PI * i) / N; re += y[i]! * Math.cos(th); im += y[i]! * Math.sin(th); }
  let phi = Math.atan2(re, im), sign = 1;
  if (Math.abs(phi) > Math.PI / 2) { sign = -1; phi -= Math.sign(phi) * Math.PI; }
  const step = Math.max(1, Math.floor(N / 400)), vin: number[] = [], vout: number[] = [];
  for (let i = 0; i < N; i += step) { vin.push(SWING * Math.sin((2 * Math.PI * i) / N + phi)); vout.push(sign * (y[i]! - mean)); }
  return { vin, vout, hz: Math.round(best), misses: c.misses };
}

/** What `mod` sets its control to when its LFO or envelope is at `t` (0 to 1): its range and curve, as the rig maps it. */
const modAt = (m: Mod, t: number): number => {
  const { from = 0, to = 1, pow = 1 } = m, v = from + (to - from) * t;
  return pow === 1 ? v : v ** pow;
};

/**
 * The gain at each point of `at` across `mods`' sweep, every control held there. `rest`, the response already read
 * with the controls at 0, stands in for a point that holds them all at 0.
 */
export function sweep(net: Netlist, mods: readonly Mod[], at: readonly number[] = SWEEP, rest?: Response): Sweep & { misses: number } {
  let misses = 0;
  const db = at.map((t) => {
    const held: Held = Object.fromEntries(mods.map((m) => [m.ctl, modAt(m, t)]));
    if (rest && Object.values(held).every((v) => v === 0)) return rest.db;
    const r = response(net, held);
    misses += r.misses;
    return r.db;
  });
  return { at: [...at], db, misses };
}

/**
 * All four, at the harmonics' `level` volts peak (a guitar's hot pickup is about 0.5); with `mods` (a pedal's LFO or
 * envelope), the response across their sweep too.
 */
export function analyse(net: Netlist, level = 0.5, mods: readonly Mod[] = []): Analysis {
  const r = response(net), t = transfer(net, r), h = harmonics(net, level), d = thdCurve(net);
  const s = mods.length ? sweep(net, mods, SWEEP, r) : null;
  return {
    response: { hz: r.hz, db: r.db, phase: r.phase },
    transfer: { vin: t.vin, vout: t.vout, hz: t.hz },
    harmonics: { level: h.level, db: h.db, thd: h.thd },
    thd: { level: d.level, thd: d.thd },
    ...(s ? { sweep: { at: s.at, db: s.db } } : {}),
    misses: r.misses + t.misses + h.misses + d.misses + (s?.misses ?? 0),
  };
}
