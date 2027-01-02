// Effects that are machines as well as circuits: a spring tank, a tape echo and
// a bucket-brigade chip. The tubes and op-amps around them are netlists the
// solver runs (circuits.ts); the spring, the tape and the chip are blocks of
// their own, written from published models. They sit in the amp's effects loop
// (`RigSpec.loop`), after the preamp and before the power stage, and run at the
// output sample rate on line-level volts (about ±1).
//
// Sources: Välimäki, Parker & Abel (2010), "Parametric spring reverberation
// effect"; Chowdhury (2019), "Real-time physical modelling for analog tape
// machines" (Jiles-Atherton hysteresis, head losses); Holters & Parker (2018),
// "A combined model for a bucket brigade device and its input and output filters".
import { Biquad, butter8, chain } from "./filters.ts";
import { Circuit, type Netlist, type Part } from "./mna.ts";
import { Exciter, Hall, OptoLeveler } from "./outboard.ts";

// @rustybuns/gear has no dependencies, so @rustybuns/util's seeded mulberry32 is copied here, not imported.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    let t = (a = (a + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The circuits inside the machines: a spring tank's driver and recovery tubes, a tape echo's record amp.
const R = (a: string, b: string, ohms: number): Part => ({ kind: "R", a, b, ohms });
const C = (a: string, b: string, farads: number): Part => ({ kind: "C", a, b, farads });

/**
 * A spring tank's driver: a 12AT7 (lower gain, more current than a 12AX7) with
 * a bypassed cathode, its plate into the tank transformer's primary, taken as
 * its impedance at mid frequencies, 22k to B+; the transformer itself is in `SpringReverb`.
 */
export function springDriver(): Netlist {
  return {
    input: "IN", output: "OUT",
    parts: [
      C("IN", "a", 47e-9), R("a", "gnd", 1e6), R("a", "g", 10e3),
      { kind: "Triode", p: "OUT", g: "g", k: "k", tube: "12AT7" },
      R("k", "gnd", 2.2e3), C("k", "gnd", 25e-6),
      { kind: "V", a: "bplus", b: "gnd", volts: 250 }, R("bplus", "OUT", 22e3),
    ],
  };
}

/** The recovery stage: a 12AX7 (100k plate, bypassed 1.5k cathode, a small coupling cap) lifting the tank's millivolts back to line level. */
export function springRecovery(): Netlist {
  return {
    input: "IN", output: "OUT",
    parts: [
      C("IN", "a", 4.7e-9), R("a", "gnd", 1e6), R("a", "g", 68e3),
      { kind: "Triode", p: "OUT", g: "g", k: "k" }, R("k", "gnd", 1.5e3), C("k", "gnd", 25e-6),
      { kind: "V", a: "bplus", b: "gnd", volts: 300 }, R("bplus", "OUT", 100e3),
    ],
  };
}

/**
 * A tape echo's record amp: an op-amp at ×4 on ±4 V rails. The echoes feed back
 * through it, so a runaway flattens on the rails instead of growing forever.
 */
export function recordAmp(): Netlist {
  return {
    input: "IN", output: "OUT",
    parts: [
      C("IN", "inp", 1e-6), R("inp", "gnd", 100e3),
      { kind: "Opamp", plus: "inp", minus: "inn", out: "OUT" },
      R("OUT", "inn", 30e3), R("inn", "gnd", 10e3), C("OUT", "inn", 100e-12),
    ],
  };
}

/** Knobs run 0 to 10, as on the panel. */
export type SpringSpec = { kind: "spring"; dwell: number; mix: number };
/**
 * `heads` are which of the three playback heads play (1 is nearest the record head). `age` is how worn the machine is:
 * more wobble and duller echoes (left out: a serviced one). `wide`, in a stereo slot: two tapes, each feeding the other,
 * so the echoes cross from side to side.
 */
export type TapeSpec = { kind: "tape"; time: number; repeats: number; mix: number; heads: number[]; age?: number; wide?: boolean };
export type BbdMode = "chorus" | "flanger" | "delay";
export type BbdSpec = { kind: "bbd"; mode: BbdMode; rate: number; depth: number };
/** `tune` is where the new harmonics start, `drive` how many there are, `mix` how much of them is added. */
export type ExciterSpec = { kind: "exciter"; tune: number; drive: number; mix: number };
/** `squeeze` is how far loud parts are held down, `level` the make-up after (4 adds none). */
export type OptoSpec = { kind: "opto"; squeeze: number; level: number };
/** `decay` is how long the room rings, `pre` the gap before it starts, `tone` how bright it is, `mix` how much is added. */
export type HallSpec = { kind: "hall"; decay: number; pre: number; tone: number; mix: number };
export type LoopSpec = SpringSpec | TapeSpec | BbdSpec | ExciterSpec | OptoSpec | HallSpec;

/** One machine in the loop: a line-level sample in, one out. `set` turns its knobs. */
export interface Machine {
  readonly kind: LoopSpec["kind"];
  run(x: number): number;
  set(spec: LoopSpec): void;
  readonly misses: number;
  /** Its LFO this far on (radians), if it has one: a stereo pair's right side runs half a turn behind. */
  turn?(radians: number): void;
  /** Both sides at once, this one the left and `right` its twin: for a machine whose sides have to move together. */
  pair?(right: Machine, l: Float64Array, r: Float64Array, n: number): void;
}

/**
 * The circuits inside the machines, in place of the ones written here (`springDriver`, `springRecovery`,
 * `recordAmp`): FM DAW reads its own from tscircuit boards. Each takes the input and output roles of the one it replaces.
 */
export interface MachineCircuits { springDriver?: Netlist; springRecovery?: Netlist; recordAmp?: Netlist }

export function machine(spec: LoopSpec, sampleRate: number, circuits: MachineCircuits = {}): Machine {
  const m = made(spec.kind, sampleRate, circuits);
  m.set(spec);
  return m;
}

function made(kind: LoopSpec["kind"], sr: number, circuits: MachineCircuits): Machine {
  switch (kind) {
    case "spring": return new SpringReverb(sr, circuits);
    case "tape": return new TapeEcho(sr, circuits);
    case "bbd": return new Bbd(sr);
    case "exciter": return new Exciter(sr);
    case "opto": return new OptoLeveler(sr);
    case "hall": return new Hall(sr);
  }
}

/** A circuit as a block: its swing around where it rests. */
class Stage {
  private c: Circuit;
  private rest: number;
  constructor(net: Netlist, sr: number) { this.c = new Circuit(net, sr); this.rest = this.c.settle(0); }
  run(x: number): number { return this.c.step(x) - this.rest; }
  get misses(): number { return this.c.misses; }
}

// ---- spring reverb ----

/**
 * One spring as a feedback loop (Välimäki, Parker & Abel 2010, the low-frequency
 * path): a delay line for the wave's trip down the spring and back, then a chain
 * of stretched all-pass filters, A(z) = (a + z^-K) / (1 + a z^-K), that hold low
 * notes back longer than high ones. The spring's dispersion: a click comes out
 * as a falling chirp, the "boing". K stretches the dispersion up to the
 * transition frequency fs / 2K; a low-pass there cuts the copies above it.
 */
export class Spring {
  private line: Float64Array;
  private at = 0;
  private ap: Float64Array;
  private apAt = 0;
  private K: number;
  private lp: Biquad[];
  private fb = 0;
  constructor(sr: number, seconds: number, private gain: number, private a = -0.6, stages = 100, transitionHz = 4300) {
    this.K = Math.max(1, Math.round(sr / (2 * transitionHz)));
    this.ap = new Float64Array(stages * this.K);
    this.line = new Float64Array(Math.max(1, Math.round(sr * seconds)));
    this.lp = [Biquad.make("lp", transitionHz, 0.6, sr), Biquad.make("lp", transitionHz, 1.3, sr)];
  }
  run(x: number): number {
    const { line, ap, K, a } = this;
    let y = line[this.at];
    line[this.at] = x + this.gain * this.fb;
    this.at = (this.at + 1) % line.length;
    // Every stage has the same K, so one write position serves them all.
    const p = this.apAt;
    for (let i = p; i < ap.length; i += K) {
      const old = ap[i], w = y - a * old;
      ap[i] = w;
      y = a * w + old;
    }
    this.apAt = (p + 1) % K;
    this.fb = chain(this.lp, y);
    return this.fb;
  }
}

/**
 * The reverb: a 12AT7 drives a transformer into a tank of two springs, a
 * 12AX7 reads it back, and Mix adds that to the dry signal. Dwell is how hard
 * the driver is pushed: high, and a loud chord crashes the transformer's core.
 * The transformer is a stand-in until the solver has inductors (#4826): its
 * primary's inductance as a high-pass, its core as a soft ceiling.
 */
export class SpringReverb implements Machine {
  readonly kind = "spring";
  private driver: Stage;
  private recovery: Stage;
  private springs: Spring[];
  private transformer: Biquad;
  private dwell = 0.5;
  private mix = 0.4;
  constructor(sr: number, circuits: MachineCircuits = {}) {
    this.driver = new Stage(circuits.springDriver ?? springDriver(), sr);
    this.recovery = new Stage(circuits.springRecovery ?? springRecovery(), sr);
    // Two springs of different lengths (a long and a short tank), so their echoes don't line up.
    this.springs = [new Spring(sr, 0.0331, 0.72), new Spring(sr, 0.0413, 0.68)];
    this.transformer = Biquad.make("hp", 180, 0.7, sr);
  }
  set(spec: LoopSpec): void {
    if (spec.kind !== "spring") return;
    this.dwell = 0.05 + (spec.dwell / 10) ** 2 * 4;
    this.mix = spec.mix / 10;
  }
  run(x: number): number {
    // Plate swing in volts (tens of them at full Dwell) into the transformer.
    const plate = this.driver.run(x * this.dwell);
    const core = 30 * Math.tanh(this.transformer.run(plate) / 30);
    let tank = 0;
    for (const s of this.springs) tank += s.run(core * 1e-3); // the tank gives back millivolts
    return x + this.mix * 0.6 * this.recovery.run(tank);
  }
  get misses(): number { return this.driver.misses + this.recovery.misses; }
}

// ---- tape echo ----

/** Langevin's function coth(q) − 1/q and its slope, safe near 0. */
function langevin(q: number): [number, number] {
  if (Math.abs(q) < 1e-3) return [q / 3, 1 / 3 - (q * q) / 15];
  const sh = Math.sinh(q);
  return [1 / Math.tanh(q) - 1 / q, 1 / (q * q) - 1 / (sh * sh)];
}

/**
 * Magnetic tape on record: the Jiles-Atherton hysteresis loop, solved per
 * sample with Runge-Kutta (2nd order) at 2× steps, as in Chowdhury (2019).
 * H is the record head's field, M the tape's magnetisation. Push it and it
 * squashes and loses highs; its loop is why tape compresses softly.
 */
export class Hysteresis {
  M = 0;
  private H = 0;
  private Hd = 0;
  // Chowdhury's constants for audio tape (A/m); c, the reversible share, is his plugin's default
  // (width 0.5): it keeps quiet notes linear, as AC bias does on a real machine.
  constructor(private sr: number, private Ms = 3.5e5, private a = 2.2e4, private alpha = 1.6e-3, private k = 2.7e4, private c = 0.7) {}
  private dMdt(M: number, H: number, Hd: number): number {
    const { Ms, a, alpha, k, c } = this;
    const [L, Ld] = langevin((H + alpha * M) / a);
    const dM = Ms * L - M, delta = Hd >= 0 ? 1 : -1;
    const irr = Math.sign(delta) === Math.sign(dM) ? ((1 - c) * dM) / ((1 - c) * delta * k - alpha * dM) : 0;
    const rev = (c * Ms * Ld) / a;
    return (Hd * (Number.isFinite(irr) ? irr + rev : rev)) / (1 - (c * alpha * Ms * Ld) / a);
  }
  /** One sample of field `H` (A/m) in, the magnetisation out (A/m). */
  run(H: number): number {
    const T = 1 / (2 * this.sr);
    for (let s = 1; s <= 2; s++) {
      const h1 = this.H + ((H - this.H) * s) / 2, h0 = this.H + ((H - this.H) * (s - 1)) / 2;
      const Hd = (h1 - h0) / T, Hmid = (h0 + h1) / 2, HdMid = (Hd + this.Hd) / 2;
      const k1 = this.dMdt(this.M, h0, HdMid);
      const k2 = this.dMdt(this.M + (T / 2) * k1, Hmid, Hd);
      this.M += T * k2;
      this.Hd = Hd;
    }
    this.H = H;
    if (!Number.isFinite(this.M)) this.M = 0;
    this.M = Math.max(-this.Ms, Math.min(this.Ms, this.M));
    return this.M;
  }
}

/** Head loss at `hz` for tape at `speed` m/s: spacing loss e^(−kd) times the gap's sinc (Chowdhury 2019, after Bertram). */
export function headLoss(hz: number, speed: number, spacing = 2e-6, gap = 6e-6): number {
  const k = (2 * Math.PI * hz) / speed, x = (k * gap) / 2;
  return Math.exp(-k * spacing) * (x < 1e-9 ? 1 : Math.abs(Math.sin(x) / x));
}

/** Where the head loss falls to −3 dB, by bisection. */
function lossCorner(speed: number, top: number): number {
  let lo = 20, hi = top;
  if (headLoss(hi, speed) > Math.SQRT1_2) return hi;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (headLoss(mid, speed) > Math.SQRT1_2) lo = mid; else hi = mid; }
  return lo;
}

/** The three playback heads, in metres of tape after the record head. */
const HEAD_GAPS = [0.019, 0.038, 0.057];
const NOMINAL_SPEED = 0.19; // 7.5 inches a second

/**
 * A tape echo: the record amp's circuit, hysteresis onto a tape loop, three
 * playback heads with their losses, wow and flutter, and a motor whose speed
 * follows the Time knob with inertia, so the echoes slide in pitch as you turn
 * it. Repeats feeds the heads back through the record amp; past about 8 a
 * repeat comes back louder than it went in and runs away, until the record amp's
 * rails and the tape's saturation hold it there.
 */
export class TapeEcho implements Machine {
  readonly kind = "tape";
  private tape: Float32Array;
  private at = 0;
  private record: Stage;
  private tapeM: Hysteresis;
  private loss: Biquad[];
  private dc: Biquad;
  private speed = NOMINAL_SPEED;
  private target = NOMINAL_SPEED;
  private glide: number;
  private t = 0;
  private flutter = 0;
  private rand = mulberry32(1);
  private fb = 0;
  private repeats = 0.4;
  private mix = 0.4;
  private heads = [1, 0, 1];
  private tuned = 0;
  private wobble = 1;
  private dull = 1;
  /** Only while `wide`: otherwise the rig plays each side's block by itself, as it always has (the sides can share `rand`, so the order is heard). */
  pair?: Machine["pair"];
  constructor(private sr: number, circuits: MachineCircuits = {}) {
    this.record = new Stage(circuits.recordAmp ?? recordAmp(), sr);
    this.tapeM = new Hysteresis(sr);
    // Longest echo: the far head at the slowest speed, plus room for wow.
    this.tape = new Float32Array(Math.ceil(sr * (HEAD_GAPS[2] / (NOMINAL_SPEED / 4)) * 1.1) + 8);
    this.loss = [Biquad.make("lp", 5000, 0.6, sr), Biquad.make("lp", 5000, 1.3, sr)];
    this.dc = Biquad.make("hp", 60, 0.7, sr);
    this.glide = 1 - Math.exp(-1 / (0.35 * sr)); // the motor takes about a third of a second
  }
  set(spec: LoopSpec): void {
    if (spec.kind !== "tape") return;
    // Time 0 is the fastest tape (shortest echo), 10 the slowest: a quarter of the speed.
    this.target = NOMINAL_SPEED / (1 + (3 * spec.time) / 10);
    this.repeats = (spec.repeats / 10) * 1.3;
    this.mix = spec.mix / 10;
    this.heads = [1, 2, 3].map((h) => (spec.heads.includes(h) ? 1 : 0));
    this.wobble = spec.age === undefined ? 1 : 0.2 + 0.32 * spec.age;
    this.dull = spec.age === undefined ? 1 : 1.15 * 0.87 ** spec.age;
    this.pair = spec.wide ? this.cross : undefined;
    // a studio echo is running before the song starts, so its first echo is on time
    if (spec.age !== undefined && !this.t) this.speed = this.target;
  }
  get tapeSpeed(): number { return this.speed; }
  run(x: number): number {
    const wet = this.play();
    this.keep(x + this.fb * this.repeats, wet);
    return x + this.mix * wet;
  }
  /** `wide`: the sound goes onto the left tape, each tape's echo onto the other. */
  private cross(right: Machine, l: Float64Array, r: Float64Array, n: number): void {
    if (!(right instanceof TapeEcho)) return;
    for (let s = 0; s < n; s++) {
      const a = this.play(), b = right.play(), onward = this.fb * this.repeats;
      this.keep((l[s] + r[s]) / 2 + right.fb * this.repeats, a);
      right.keep(onward, b);
      l[s] += this.mix * (0.95 * a + 0.3 * b); r[s] += this.mix * (0.95 * b + 0.3 * a);
    }
  }
  /** What the playback heads read now. */
  private play(): number {
    const { tape, sr } = this;
    this.speed += (this.target - this.speed) * this.glide;
    // The loss filter follows the speed (slow tape loses more highs); retuning per 64 samples is plenty.
    if (++this.tuned >= 64) {
      this.tuned = 0;
      const hz = lossCorner(this.speed, 0.45 * sr) * this.dull;
      this.loss[0].retune(Biquad.make("lp", hz, 0.6, sr)); this.loss[1].retune(Biquad.make("lp", hz, 1.3, sr));
    }
    // Wow (the capstan's wobble, slow) and flutter (fast, a bit random).
    this.t += 1 / sr;
    this.flutter += (this.rand() - 0.5 - this.flutter) * 0.002;
    const w = this.wobble, wander = 1 + w * (0.0025 * Math.sin(2 * Math.PI * 0.55 * this.t)) + w * (0.0008 * Math.sin(2 * Math.PI * 7.3 * this.t)) + w * (0.004 * this.flutter);
    let wet = 0;
    for (let h = 0; h < 3; h++) {
      if (!this.heads[h]) continue;
      wet += read(tape, this.at, ((HEAD_GAPS[h] / this.speed) * sr) * wander);
    }
    return chain(this.loss, wet);
  }
  /** Record `x`, dry plus the repeats, through the record amp, as a field on the head, onto the tape. */
  private keep(x: number, wet: number): void {
    const amp = this.record.run(x), { tape } = this;
    tape[this.at] = this.tapeM.run(amp * 1.2e4) / 1.8e5; // unity echo below about 1 V
    this.at = (this.at + 1) % tape.length;
    this.fb = this.dc.run(wet);
  }
  get misses(): number { return this.record.misses; }
}

/** A Hermite-cubic read `delay` samples behind the write head at `at`. */
function read(buf: Float32Array, at: number, delay: number): number {
  const n = buf.length, pos = at - delay + 2 * n, i = Math.floor(pos), f = pos - i;
  const y0 = buf[(i - 1) % n], y1 = buf[i % n], y2 = buf[(i + 1) % n], y3 = buf[(i + 2) % n];
  const c1 = 0.5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
  return ((c3 * f + c2) * f + c1) * f + y1;
}

// ---- bucket brigade ----

const BBD_MODES: Record<BbdMode, { stages: number; ms: [number, number]; lfoHz: [number, number]; feedback: number; wet: number; filterHz: number }> = {
  // Delay range across the sweep, LFO speed range across Rate.
  chorus: { stages: 1024, ms: [4, 12], lfoHz: [0.1, 3], feedback: 0, wet: 0.7, filterHz: 9000 },
  flanger: { stages: 1024, ms: [0.6, 6], lfoHz: [0.05, 1], feedback: 0.65, wet: 0.7, filterHz: 9000 },
  // Delay: Rate is the time, Depth the repeats; a 4096-stage chip clocked slow, so the filters close down.
  delay: { stages: 4096, ms: [60, 330], lfoHz: [0.3, 0.3], feedback: 0, wet: 0.6, filterHz: 3200 },
};

/** One bucket-brigade chip off its datasheet. */
export type BbdChip = {
  /** Its stages: the delay is stages / (2 · clock). */
  stages: number;
  /** The clock it is rated for, Hz: [least, most]. */
  clockHz: [number, number];
  /** The input, V rms, at which the datasheet quotes its distortion, and that distortion (0.025 is 2.5%). */
  swing: [number, number];
  /** Where it runs out of swing, V: the knee of a tanh, `knee · tanh(v / knee)`, with that distortion at that input. */
  knee: number;
  /** Its output noise, V rms (A-weighted, at a 100 kHz clock where the sheet says). */
  noise: number;
};

/** A tanh's knee from one datasheet point: a sine of `rms` volts comes out with `thd` (third harmonic ≈ (peak / knee)² / 12). */
export const bbdKnee = (rms: number, thd: number) => (rms * Math.SQRT2) / Math.sqrt(12 * thd);

const chip = (stages: number, clockHz: [number, number], swing: [number, number], knee: number, noise: number): BbdChip =>
  ({ stages, clockHz, swing, knee, noise });
/** The 5 to 9 V chips: 2.5% at 0.36 V rms (Coolaudio's sheets, and Panasonic's for the MN32xx they copy). */
const LOW: [number, number] = [0.36, 0.025];
/** The 15 V chips: 0.5% at 0.78 V rms (Panasonic's MN3005, MN3007, MN3008). */
const HIGH: [number, number] = [0.78, 0.005];

/**
 * Bucket-brigade chips by part number, from their datasheets. A board's chip part number picks the row
 * (`bbdChip`). Knees are `bbdKnee` of the swing, rounded to the hundredth.
 */
export const BBD_CHIPS = {
  MN3204: chip(512, [10e3, 200e3], LOW, 0.93, 0.25e-3),
  MN3007: chip(1024, [10e3, 100e3], HIGH, 4.5, 0.078e-3),
  MN3207: chip(1024, [10e3, 200e3], LOW, 0.93, 0.25e-3),
  V3207D: chip(1024, [10e3, 200e3], LOW, 0.93, 0.25e-3),
  MN3008: chip(2048, [10e3, 100e3], HIGH, 4.5, 0.078e-3),
  V3208D: chip(2048, [10e3, 100e3], LOW, 0.93, 0.25e-3),
  MN3005: chip(4096, [10e3, 100e3], HIGH, 4.5, 0.025e-3),
  MN3205: chip(4096, [10e3, 100e3], LOW, 0.93, 0.35e-3),
  V3205D: chip(4096, [10e3, 100e3], LOW, 0.93, 0.35e-3),
} satisfies Record<string, BbdChip>;
export type BbdPart = keyof typeof BBD_CHIPS;

const isBbdPart = (p: string): p is BbdPart => Object.hasOwn(BBD_CHIPS, p);
/** The chip on a board by its part number ("V3207D", "mn3207"), or undefined if the table hasn't got it. */
export function bbdChip(part: string): BbdChip | undefined {
  const p = part.trim().toUpperCase();
  return isBbdPart(p) ? BBD_CHIPS[p] : undefined;
}

/**
 * The chip itself: `n` buckets (half its stages: each clock period moves a
 * sample two stages), one step down per clock tick. Each tick samples the input
 * where it falls between this output sample and the last (jittered a little),
 * and the oldest bucket comes out, a little charge lost and a little hiss on it.
 * What clocks it and what filters it is the board's: the rack's `Bbd`, the
 * sound wall's delay module.
 */
export class Brigade {
  private readonly buckets: Float64Array;
  private at = 0;
  private phase = 0;
  private held = 0;
  private prevIn = 0;
  private readonly rand = mulberry32(7);
  constructor(private n: number, most = n) { this.buckets = new Float64Array(most); }
  /** A chip from the table (`BBD_CHIPS`): half its stages as buckets. */
  static of(chip: BbdChip): Brigade { return new Brigade(chip.stages / 2); }
  /** Another chip's length, emptied (what it held is gone). */
  resize(n: number) { this.n = n; this.buckets.fill(0); }
  /** One output sample: `u` in, `ticks` clock ticks in this sample's time (the clock over the sample rate). */
  run(u: number, ticks: number): number {
    this.phase += ticks;
    while (this.phase >= 1) {
      this.phase -= 1;
      const f = Math.min(1, Math.max(0, 1 - this.phase / ticks + (this.rand() - 0.5) * 0.02));
      this.held = this.buckets[this.at] * 0.999 + (this.rand() - 0.5) * 2e-4;
      this.buckets[this.at] = this.prevIn + (u - this.prevIn) * f;
      this.at = (this.at + 1) % this.n;
    }
    this.prevIn = u;
    return this.held;
  }
}

/**
 * A bucket-brigade chip: N capacitors that pass a sample down one step per
 * clock tick, so the delay is N / (2 · clock). The clock comes from an LFO, so
 * the delay sweeps (chorus, flanger) or holds still (delay). Around it, as on
 * the boards (Holters & Parker 2018): an anti-aliasing filter in, a
 * reconstruction filter out, and a compander (2:1 in, 1:2 out) that hides
 * the chip's hiss and breathes a little. The clock jitters, which is its noise.
 */
export class Bbd implements Machine {
  readonly kind = "bbd";
  private chip = new Brigade(512, 4096 / 2);
  private n = 512;
  private aa: Biquad[] = [];
  private recon: Biquad[] = [];
  private envIn = 1e-4;
  private envOut = 1e-4;
  private lfo = 0;
  private fb = 0;
  private mode: BbdMode = "chorus";
  private rate = 0.4;
  private depth = 0.5;
  private atk: number;
  private rel: number;
  constructor(private sr: number) {
    this.atk = 1 - Math.exp(-1 / (0.004 * sr));
    this.rel = 1 - Math.exp(-1 / (0.03 * sr));
    this.setMode("chorus");
  }
  private setMode(mode: BbdMode) {
    const m = BBD_MODES[mode], sr = this.sr;
    this.mode = mode;
    this.n = m.stages / 2;
    this.chip.resize(this.n);
    this.aa = [Biquad.make("lp", m.filterHz, 0.54, sr), Biquad.make("lp", m.filterHz, 1.31, sr)];
    this.recon = [Biquad.make("lp", m.filterHz, 0.54, sr), Biquad.make("lp", m.filterHz, 1.31, sr)];
  }
  set(spec: LoopSpec): void {
    if (spec.kind !== "bbd") return;
    if (spec.mode !== this.mode) this.setMode(spec.mode);
    this.rate = spec.rate / 10;
    this.depth = spec.depth / 10;
  }
  turn(radians: number): void { const tau = 2 * Math.PI; this.lfo = (((this.lfo + radians) % tau) + tau) % tau; }
  /** The delay now, in seconds. */
  delaySeconds(): number {
    const m = BBD_MODES[this.mode];
    if (this.mode === "delay") return (m.ms[0] + (m.ms[1] - m.ms[0]) * this.rate) / 1000;
    const sweep = 0.5 + 0.5 * Math.sin(this.lfo) * this.depth;
    return (m.ms[0] + (m.ms[1] - m.ms[0]) * sweep) / 1000;
  }
  run(x: number): number {
    const m = BBD_MODES[this.mode], sr = this.sr;
    if (this.mode !== "delay") this.lfo += (2 * Math.PI * (m.lfoHz[0] + (m.lfoHz[1] - m.lfoHz[0]) * this.rate)) / sr;
    if (this.lfo > 2 * Math.PI) this.lfo -= 2 * Math.PI;
    const feedback = this.mode === "delay" ? this.depth * 0.9 : m.feedback * this.depth;
    // Compressor: divide by the square root of the level, so 2:1 in decibels.
    let u = chain(this.aa, x + this.fb * feedback);
    this.envIn += (Math.abs(u) - this.envIn) * (Math.abs(u) > this.envIn ? this.atk : this.rel);
    u /= Math.sqrt(Math.max(this.envIn, 1e-4));
    // The clock: ticks per output sample, each one moving every bucket a step.
    const held = this.chip.run(u, (this.n / this.delaySeconds()) / sr);
    // Reconstruction, then the expander: multiply by the level, undoing the square root.
    let y = chain(this.recon, held);
    this.envOut += (Math.abs(y) - this.envOut) * (Math.abs(y) > this.envOut ? this.atk : this.rel);
    y *= Math.max(this.envOut, 1e-4) * 0.89; // so a steady note comes back at its own level
    this.fb = y;
    return this.mode === "delay" ? x + m.wet * y : (1 - m.wet * 0.5) * x + m.wet * y;
  }
  readonly misses = 0;
}

// ---- PT2399 echo chip ----
//
// A one-chip echo: a 1-bit converter at a clock its pin-6 resistor sets, 44K bits of memory, a 1-bit converter
// back, and two op-amps the board wires as lowpasses around them. The memory is fixed, so a longer delay is a
// slower clock: fewer bits a second for the same sound, more of the converter's noise in the audio band and
// folded down when the host reads it. That is its grit, and it grows with the delay.

/** The PT2399 datasheet's delay table: pin-6 resistor to ground (Ω) and the delay it gives (s). */
export const PT2399_TABLE: readonly (readonly [number, number])[] = [
  [0.6e3, 0.0313], [2.7e3, 0.044], [4.6e3, 0.0592], [6.6e3, 0.0763], [8.6e3, 0.0899], [10.6e3, 0.1063], [12.6e3, 0.122],
  [14.6e3, 0.1399], [16.6e3, 0.1561], [18.6e3, 0.1718], [21.6e3, 0.1978], [24.6e3, 0.2307], [27.6e3, 0.342],
];
/** Its memory, bits: the delay is this many bits at the converter's bit rate (about its clock / 15.6). */
export const PT2399_BITS = 44_000;
/** The converter's integrator bleeds through 4.7k (inside the chip) across 82 nF (on the board), seconds. */
const PT2399_LEAK = 4.7e3 * 82e-9;

/**
 * The delay a resistor on pin 6 gives, seconds: between the datasheet's rows, and past its last (27.6k, 342 ms) on
 * at the table's average slope, about 11.5 ms a kΩ. Below its first row the chip's clock runs out of range: held there.
 */
export function pt2399Delay(ohms: number): number {
  const t = PT2399_TABLE, [r0, d0] = t[0], [rn, dn] = t[t.length - 1];
  if (ohms <= r0) return d0;
  if (ohms >= rn) return dn + ((ohms - rn) * (dn - d0)) / (rn - r0);
  const i = t.findIndex(([r]) => r >= ohms), [ra, da] = t[i - 1], [rb, db] = t[i];
  return da + ((ohms - ra) / (rb - ra)) * (db - da);
}

/**
 * The PT2399 as a block: the echo only (the board mixes it with the dry and feeds it back). In: the first op-amp
 * as a 2-pole lowpass, then a first-order sigma-delta (its integrator leaking, as the board's 82 nF does through
 * the chip's 4.7k), one bit per tick of the clock, written into the 44K-bit memory where the bit from a whole memory
 * ago comes out. Out: the bits through the converter's fixed RC (two poles at 10 kHz), averaged over each host
 * sample (a box, so some of what is above half the host's rate still folds down), then the second op-amp's lowpass. Neither filter follows the clock. Full scale is ±1; past it, it squashes.
 */
export class Pt2399 {
  private readonly bits = new Int8Array(PT2399_BITS).fill(1);
  private at = 0;
  private phase = 0;
  private prev = 0;
  private integ = 0;
  private d1 = 0;
  private d2 = 0;
  private bitRate = 0;
  private dacA = 0;
  /** What the integrator keeps of itself each bit: the datasheet's 4.7k inside OP1 across the board's 82 nF bleeds it (0.39 ms). */
  private keep = 1;
  private held = 0;
  private readonly aa: Biquad[];
  private readonly recon: Biquad[];
  constructor(private readonly sr: number, ohms: number) {
    // The application circuit's two filters, about 6 kHz each (Butterworth, 2 poles).
    this.aa = [Biquad.make("lp", 6000, Math.SQRT1_2, sr)];
    this.recon = [Biquad.make("lp", 6000, Math.SQRT1_2, sr)];
    for (let i = 0; i < PT2399_BITS; i += 2) this.bits[i] = -1; // empty memory reads as silence
    this.resistor(ohms);
  }
  /** Turns the delay: a new resistor on pin 6 (a pot and its series resistor, in ohms). The memory keeps what it held. */
  resistor(ohms: number) {
    this.bitRate = PT2399_BITS / pt2399Delay(ohms);
    this.dacA = 1 - Math.exp((-2 * Math.PI * 10e3) / this.bitRate);
    this.keep = Math.exp(-1 / (this.bitRate * PT2399_LEAK));
  }
  /** The delay now, seconds. */
  get delaySeconds(): number { return PT2399_BITS / this.bitRate; }
  /** The converter's bit rate now, Hz: it falls as the delay grows. */
  get rate(): number { return this.bitRate; }
  run(x: number): number {
    const u = Math.tanh(chain(this.aa, x)), ticks = this.bitRate / this.sr;
    this.phase += ticks;
    let sum = 0, count = 0;
    while (this.phase >= 1) {
      this.phase -= 1;
      // The converter samples where its tick falls between this host sample and the last.
      const v = this.prev + (u - this.prev) * Math.min(1, Math.max(0, 1 - this.phase / ticks));
      const bit = this.integ >= 0 ? 1 : -1;
      this.integ = this.integ * this.keep + v - bit;
      const old = this.bits[this.at];
      this.bits[this.at] = bit;
      this.at = (this.at + 1) % PT2399_BITS;
      this.d1 += (old - this.d1) * this.dacA;
      this.d2 += (this.d1 - this.d2) * this.dacA;
      sum += this.d2, count++;
    }
    this.prev = u;
    // The DAC's output is continuous and the board's LPF2 smooths it before anything samples it: its ripple at the
    // bit rate averages out over the host's sample, and only what the converter put in the audio band is left.
    if (count) this.held = sum / count;
    return chain(this.recon, this.held);
  }
}

/**
 * A PT2399 echo pedal's chip side, as a rig link carries it (`Link.echo`): `ohms` on pin 6 (its Time pot and series
 * resistor), `repeats` how much of the echo goes back in (0 to 1.1: past 1 each repeat comes back louder, until the
 * chip's own squash holds it), `mix` how much of the echo joins the dry signal (0 to 1).
 */
export interface EchoSpec { ohms: number; repeats: number; mix: number }
/** The volts that are the PT2399's full scale: on its 5 V regulator it swings about 2 V either side of its 2.5 V bias. */
export const PT2399_VOLTS = 2;

/**
 * The chip with its board's feedback and mix around it: the dry signal plus the repeats fed back into the chip
 * (through a 40 Hz coupling cap) go in, and `mix` of the echo comes out on top of the dry. Volts in, volts out.
 * A new `ohms` turns the delay with the memory kept, as a pot on pin 6 does.
 */
export class Pt2399Echo {
  private readonly chip: Pt2399;
  private readonly dc: Biquad;
  private ohms: number;
  private fb = 0;
  constructor(sr: number, private spec: EchoSpec) {
    this.ohms = spec.ohms;
    this.chip = new Pt2399(sr, spec.ohms);
    this.dc = Biquad.make("hp", 40, Math.SQRT1_2, sr);
  }
  set(spec: EchoSpec): void {
    if (spec.ohms !== this.ohms) { this.chip.resistor(spec.ohms); this.ohms = spec.ohms; }
    this.spec = spec;
  }
  /** The delay now, seconds. */
  get delaySeconds(): number { return this.chip.delaySeconds; }
  run(x: number): number {
    const wet = PT2399_VOLTS * this.chip.run((x + this.fb) / PT2399_VOLTS);
    const fb = this.dc.run(wet) * this.spec.repeats;
    this.fb = Number.isFinite(fb) ? fb : 0;
    return x + this.spec.mix * wet;
  }
}

// ---- Compander chips ----
//
// A compressor squeezes a level's decibels by a ratio before a noisy stage (a bucket brigade, tape, a radio link)
// and an expander stretches them back out after it, so the hiss added between drops with the quiet parts.
// Two kinds by part number: the SA571 and the NE570 (one die, two grades), whose gain cell sits in an op-amp's
// feedback and is set by a full-wave rectifier's average; and the THAT4301, a decibel-law VCA driven by an
// RMS detector through the board's own divider, with op-amps around them.

/** The SA571/NE570 die (onsemi's datasheet): R1 into the rectifier, R2 into the gain cell, R3, the cell's bias, the rectifier's least bias current. */
export type GainCellChip = { kind: "cell"; r1: number; r2: number; r3: number; ib: number; leak: number };
/**
 * The THAT4301 (THAT's datasheet): its VCA's gain law and its detector's output, both volts a decibel (6.1 mV at 25 °C),
 * and its RMS detector's time constant, τ = VT · CT / IT, from the timing cap CT and current IT on the board.
 */
export type VcaChip = { kind: "vca"; voltsPerDb: number; vt: number };
export type CompanderChip = GainCellChip | VcaChip;

const SA571_DIE: GainCellChip = { kind: "cell", r1: 10e3, r2: 20e3, r3: 20e3, ib: 140e-6, leak: 0.1e-6 };
/** Compander chips by part number. A board names its chip (`companderChip`). */
export const COMPANDER_CHIPS = {
  SA571: SA571_DIE,
  NE570: SA571_DIE,
  THAT4301: { kind: "vca", voltsPerDb: 6.1e-3, vt: 0.0257 },
} satisfies Record<string, CompanderChip>;
export type CompanderPart = keyof typeof COMPANDER_CHIPS;

const isCompanderPart = (p: string): p is CompanderPart => Object.hasOwn(COMPANDER_CHIPS, p);
/** The chip on a board by its part number ("SA571", "ne570n", "THAT4301P16-U"), or undefined if the table hasn't got it. */
export function companderChip(part: string): CompanderChip | undefined {
  const p = part.trim().toUpperCase().replace(/^(SA571|NE570|THAT4301).*$/, "$1");
  return isCompanderPart(p) ? COMPANDER_CHIPS[p] : undefined;
}

/** A gain-cell chip's unity level: the rectified average at which its compressor and expander pass a signal as it is. */
export const cellUnity = (c: GainCellChip) => (c.r1 * c.r2 * c.ib) / (2 * c.r3);

const onePole = (tau: number, sampleRate: number) => 1 - Math.exp(-1 / (tau * sampleRate));

/**
 * One half of a gain-cell compander, `compress` or `expand`, a sample at a time, inverting as on the chip.
 * The compressor's cell is in its op-amp's feedback, so out = −in · unity / average(out): 2:1. The expander's cell
 * is in its input, so out = −in · average(in) / unity: 1:2. The average is the rectifier's, through R1 into `cap`,
 * never below its bias current through R1. The output stops at `swing` about where it rests (the board's rails).
 */
export class CellHalf {
  private readonly a: number;
  private readonly unity: number;
  private readonly floor: number;
  /** The rectified average now. */
  env: number;
  constructor(chip: GainCellChip, readonly mode: "compress" | "expand", cap: number, sampleRate: number, private readonly swing: [number, number]) {
    this.a = onePole(chip.r1 * cap, sampleRate);
    this.unity = cellUnity(chip);
    this.floor = chip.leak * chip.r1;
    this.env = this.floor;
  }
  run(u: number): number {
    const [lo, hi] = this.swing;
    if (this.mode === "compress") {
      const c = Math.min(hi, Math.max(lo, (-u * this.unity) / Math.max(this.env, this.floor)));
      this.env += this.a * (Math.abs(c) - this.env);
      return c;
    }
    this.env += this.a * (Math.abs(u) - this.env);
    return Math.min(hi, Math.max(lo, (-u * Math.max(this.env, this.floor)) / this.unity));
  }
}

/**
 * A THAT4301 wired as a compressor or an expander, feed-forward: the RMS detector reads the input (log of its mean
 * square, `voltsPerDb` a decibel above `ref` volts rms), the board's divider scales that by `slope`, and the VCA's gain
 * is that control over `voltsPerDb`, in decibels. A slope of −1/2 is 2:1 compression; +1 is its mirror, 1:2 expansion.
 * The detector averages the square with τ = VT · CT / IT.
 */
export class VcaCompander {
  private readonly a: number;
  private readonly ref2: number;
  private ms: number;
  constructor(private readonly chip: VcaChip, private readonly slope: number, opts: { ct: number; it: number; ref: number }, sampleRate: number) {
    this.a = onePole((chip.vt * opts.ct) / opts.it, sampleRate);
    this.ref2 = opts.ref * opts.ref;
    this.ms = this.ref2;
  }
  /** The detector's output now, volts: `voltsPerDb` a decibel of RMS level over the reference. */
  detector(): number { return this.chip.voltsPerDb * 10 * Math.log10(Math.max(this.ms, 1e-20) / this.ref2); }
  run(u: number): number {
    this.ms += this.a * (u * u - this.ms);
    const db = (this.slope * this.detector()) / this.chip.voltsPerDb;
    return u * 10 ** (db / 20);
  }
}

/** A compression ratio as the slope a feed-forward compander's divider sets: 2 (2:1) is −1/2; its mirror expander is `ratio − 1`. */
export const compressSlope = (ratio: number) => 1 / ratio - 1;
export const expandSlope = (ratio: number) => ratio - 1;

// ---- DSP chips ----
//
// Chips that run a program instead of a circuit: a 3-pot DSP (FV-1 style: 32 kHz, 24-bit, 128 instructions a
// sample, 32k words of delay memory) and a digital reverb brick (short, medium and long). The audio goes in
// through the chip's converter and out through another, so everything that comes out, the dry part too, is
// band-limited below its Nyquist, 16 kHz. The program runs at the chip's own rate inside the host's.

/** One program in a chip's memory. Pots run 0 to 1. A fixed `rt60` (seconds) is a brick's mode: no decay pot. */
export type DspProgram =
  | { kind: "reverb"; name: string; rt60?: number; damp?: number }
  | { kind: "chorus"; name: string }
  | { kind: "pitch"; name: string };

/** One DSP chip off its datasheet: its rate, word size, instructions a sample, delay memory and the programs it carries. */
export type DspChip = { sampleRate: number; bits: number; instructions: number; memory: number; programs: DspProgram[] };

/**
 * DSP chips by part number. A board picks one by part number and program number (`dspBlock`).
 * The brick's three modes are its decay times.
 */
export const DSP_CHIPS = {
  "FV-1": {
    sampleRate: 32000, bits: 24, instructions: 128, memory: 32768,
    programs: [{ kind: "reverb", name: "Reverb" }, { kind: "chorus", name: "Chorus" }, { kind: "pitch", name: "Pitch" }],
  },
  "BTDR-1": {
    sampleRate: 32000, bits: 24, instructions: 128, memory: 32768,
    programs: [
      { kind: "reverb", name: "Short", rt60: 1.2, damp: 0.25 },
      { kind: "reverb", name: "Medium", rt60: 2, damp: 0.25 },
      { kind: "reverb", name: "Long", rt60: 2.9, damp: 0.25 },
    ],
  },
} satisfies Record<string, DspChip>;
export type DspPart = keyof typeof DSP_CHIPS;

const isDspPart = (p: string): p is DspPart => Object.hasOwn(DSP_CHIPS, p);
/** The chip on a board by its part number ("FV-1", "fv1"), or undefined if the table hasn't got it. */
export function dspChip(part: string): DspChip | undefined {
  const p = part.trim().toUpperCase().replace(/^FV1$/, "FV-1");
  return isDspPart(p) ? DSP_CHIPS[p] : undefined;
}

/** A program as the chip runs it: one sample at the chip's rate, the instructions and delay words it takes. */
interface Firmware { instructions: number; memory: number; run(x: number, pots: [number, number, number]): number }

/** A circular delay in the chip's memory. */
class Line {
  private buf: Float64Array;
  private at = 0;
  constructor(readonly length: number) { this.buf = new Float64Array(length); }
  /** What went in `d` samples ago (1 to length), between samples when `d` isn't whole. */
  read(d: number): number {
    const n = this.length, i = Math.floor(d), f = d - i;
    const a = this.buf[(this.at - i + n * 2) % n], b = this.buf[(this.at - i - 1 + n * 2) % n];
    return a + (b - a) * f;
  }
  write(x: number) { this.at = (this.at + 1) % this.length; this.buf[this.at] = x; }
}

/** An all-pass on a delay line: two instructions, its length in words. */
class Allpass {
  private line: Line;
  constructor(length: number, private g: number) { this.line = new Line(length); }
  get length() { return this.line.length; }
  run(x: number): number {
    const d = this.line.read(this.line.length - 1);
    const w = x + this.g * d;
    this.line.write(w);
    return d - this.g * w;
  }
}

/** The decay pot's reverb time, seconds: 0.5 s at 0, 8 s at full, even steps on a log scale. */
export const dspReverbRt60 = (pot: number) => 0.5 * 16 ** Math.min(1, Math.max(0, pot));

/**
 * A reverb program: four all-passes to diffuse the input, then a tank of two all-pass-and-delay arms in a ring.
 * Each arm loses 60 dB over the reverb time for its own length, so the tail falls at the rate the decay pot asks
 * (pot 1), or the brick's mode fixes. Pot 2 darkens the tail (a low-pass in each arm), pot 3 is the mix.
 */
function reverb(fs: number, fixed?: number, fixedDamp?: number): Firmware & { rt60(pots: [number, number, number]): number } {
  const scale = fs / 32000;
  const ins = [156, 223, 332, 548].map((n) => new Allpass(Math.round(n * scale), 0.5));
  const arms = [[1251, 3720], [1443, 4453]].map(([ap, d]) => ({ ap: new Allpass(Math.round(ap * scale), 0.6), line: new Line(Math.round(d * scale)), lp: 0 }));
  const rt60 = (pots: [number, number, number]) => fixed ?? dspReverbRt60(pots[0]);
  let back = 0;
  return {
    // 2 per all-pass; per arm read, write, gain and the damping filter's two.
    instructions: ins.length * 2 + arms.length * (2 + 5) + 6,
    memory: [...ins, ...arms.map((a) => a.ap)].reduce((s, a) => s + a.length, 0) + arms.reduce((s, a) => s + a.line.length, 0),
    rt60,
    run(x, pots) {
      const t = rt60(pots), damp = (fixedDamp ?? pots[1]) * 0.7;
      let u = x;
      for (const a of ins) u = a.run(u);
      let v = u + back;
      for (const arm of arms) {
        const trip = arm.ap.length + arm.line.length;
        v = arm.ap.run(v);
        const out = arm.line.read(arm.line.length - 1);
        arm.line.write(v);
        v = out;
        arm.lp += (v - arm.lp) * (1 - damp);
        v = arm.lp * 10 ** ((-3 * trip) / (fs * t));
        if (arm === arms[0]) v += u;
      }
      back = v;
      const mix = fixed === undefined ? pots[2] : 1;
      return (1 - mix) * x + mix * 0.6 * v;
    },
  };
}

/** A chorus program: one tap sweeping 5 to 15 ms on a sine. Pot 1 is the rate (0.1 to 5 Hz), pot 2 the depth, pot 3 the mix. */
function chorus(fs: number): Firmware {
  const line = new Line(Math.ceil(0.02 * fs));
  let lfo = 0;
  return {
    instructions: 12, memory: line.length,
    run(x, [rate, depth, mix]) {
      lfo = (lfo + (2 * Math.PI * (0.1 * 50 ** rate)) / fs) % (2 * Math.PI);
      line.write(x);
      const wet = line.read(fs * (0.01 + 0.005 * depth * Math.sin(lfo)));
      return (1 - mix * 0.5) * x + mix * 0.5 * wet;
    },
  };
}

/**
 * A pitch program, the way these chips shift: two taps ramping through a 4096-word buffer half a ramp apart, each
 * faded in and out on a triangle so the jump back is silent. Pot 1 is the shift, an octave down to an octave up
 * (half way is none), pot 2 is unused, pot 3 the mix.
 */
function pitch(): Firmware {
  const size = 4096, line = new Line(size);
  let ramp = 0;
  return {
    instructions: 20, memory: size,
    run(x, [shift, , mix]) {
      const ratio = 2 ** (Math.round((shift * 2 - 1) * 12) / 12);
      line.write(x);
      const span = size - 8;
      ramp = (((ramp + (1 - ratio)) % span) + span) % span;
      let wet = 0;
      for (const off of [0, span / 2]) {
        const p = (ramp + off) % span;
        wet += line.read(4 + p) * (1 - Math.abs((2 * p) / span - 1));
      }
      return (1 - mix) * x + mix * wet;
    },
  };
}

/**
 * A DSP chip running one of its programs, as a block at the host's sample rate: an anti-aliasing filter and the
 * chip's converter in (24-bit, at its own rate), the program on each of the chip's samples, the converter and a
 * reconstruction filter out. `pots` turns its three pots (0 to 1); a brick's mode ignores them.
 */
export class DspBlock {
  readonly chip: DspChip;
  readonly program: DspProgram;
  readonly instructions: number;
  readonly memory: number;
  private fw: Firmware & { rt60?(pots: [number, number, number]): number };
  private aa: Biquad[];
  private recon: Biquad[];
  private phase = 0;
  private held = 0;
  private prev = 0;
  private knobs: [number, number, number] = [0.5, 0, 0.5];
  private readonly lsb: number;
  constructor(chip: DspChip, program: number, private sr: number) {
    const p = chip.programs[program];
    if (!p) throw new Error(`no program ${program} on this chip (it has ${chip.programs.length})`);
    this.chip = chip;
    this.program = p;
    const fs = chip.sampleRate;
    this.fw = p.kind === "reverb" ? reverb(fs, p.rt60, p.damp) : p.kind === "chorus" ? chorus(fs) : pitch();
    if (this.fw.instructions > chip.instructions) throw new Error(`${p.name} takes ${this.fw.instructions} instructions; the chip runs ${chip.instructions}`);
    if (this.fw.memory > chip.memory) throw new Error(`${p.name} takes ${this.fw.memory} words; the chip has ${chip.memory}`);
    this.instructions = this.fw.instructions;
    this.memory = this.fw.memory;
    this.lsb = 2 ** (1 - chip.bits);
    // Converters a little under the chip's Nyquist, steep (16th order) the way a sigma-delta's decimator is.
    const edge = Math.min(fs, sr) * 0.45;
    this.aa = [...butter8(edge, sr), ...butter8(edge, sr)];
    this.recon = [...butter8(edge, sr), ...butter8(edge, sr)];
  }
  pots(p1: number, p2: number, p3: number) { const c = (p: number) => Math.min(1, Math.max(0, p)); this.knobs = [c(p1), c(p2), c(p3)]; }
  /** The reverb time the program aims for now, seconds (reverb programs only). */
  rt60(): number | undefined { return this.fw.rt60?.(this.knobs); }
  private word(x: number): number { return Math.round(Math.min(1 - this.lsb, Math.max(-1, x)) / this.lsb) * this.lsb; }
  run(x: number): number {
    const u = chain(this.aa, x);
    this.phase += this.chip.sampleRate / this.sr;
    while (this.phase >= 1) {
      this.phase -= 1;
      // The converter samples where its clock falls between this host sample and the last.
      const f = 1 - this.phase / (this.chip.sampleRate / this.sr);
      this.held = this.word(this.fw.run(this.word(this.prev + (u - this.prev) * Math.min(1, Math.max(0, f))), this.knobs));
    }
    this.prev = u;
    return chain(this.recon, this.held);
  }
}

/** The DSP block on a board: its chip's part number and program number. Undefined if the table hasn't got the chip. */
export function dspBlock(part: string, program: number, sampleRate: number): DspBlock | undefined {
  const c = dspChip(part);
  return c ? new DspBlock(c, program, sampleRate) : undefined;
}
