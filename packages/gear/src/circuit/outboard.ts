// Studio outboard as effects-loop machines (machines.ts): an exciter, an optical leveling compressor and a digital reverb. Behaviour
// written from published descriptions, not one unit's circuit, on the same line-level volts as the other machines.
//
// Sources: US 4,150,253 (expired; a high-pass into a harmonic generator, mixed back under the untouched sound); the
// two-stage light memory of an electro-optical cell, as in DAFx 2023's paper 50 on vactrol compressors;
// Jot & Chaigne (1991), "Digital delay networks for designing artificial reverberators".
import { Biquad, butter8, chain } from "./filters.ts";
import type { LoopSpec, Machine } from "./machines.ts";

/** `x` through a tube-like curve that bends one side sooner than the other: even harmonics first. Slope 1 at rest. */
const lopsided = (x: number, bias: number) => { const t = Math.tanh(bias); return (Math.tanh(x + bias) - t) / (1 - t * t); };

const OVER = 4;
/** Volts the generator gives at full Mix when it is driven flat out: about as loud as the treble it was made from. */
const MADE = 0.12;
/** Where Tune puts the corner: 1 kHz at 0, 8 kHz at 10, even steps to the ear. */
export const exciterHz = (tune: number) => 1000 * 8 ** (tune / 10);

/**
 * What's above Tune goes into a harmonic generator, and what that makes above Tune is added under the untouched sound:
 * treble that wasn't there, where an EQ can only turn up what was. Drive makes more and denser harmonics; a quiet
 * sound makes few, as the generator needs level to bend. It runs at 4 times the rate, so they don't fold back.
 */
export class Exciter implements Machine {
  readonly kind = "exciter";
  readonly misses = 0;
  private pre: Biquad[];
  private post: Biquad[];
  private up: Biquad[];
  private down: Biquad[];
  private tune = -1;
  private drive = 1;
  private mix = 0;
  constructor(private sr: number) {
    const hi = sr * OVER, hp = () => Biquad.make("hp", 3000, 0.7, sr);
    this.pre = [hp()]; this.post = [hp(), hp()];
    // twice over: one alone lets a high note's third harmonic fold back in at -39 dB
    const steep = () => [...butter8(0.42 * sr, hi), ...butter8(0.42 * sr, hi)];
    this.up = steep(); this.down = steep();
  }
  set(spec: LoopSpec): void {
    if (spec.kind !== "exciter") return;
    if (spec.tune !== this.tune) {
      this.tune = spec.tune;
      for (const f of [...this.pre, ...this.post]) f.retune(Biquad.make("hp", exciterHz(spec.tune), 0.7, this.sr));
    }
    this.drive = 3 * 15 ** (spec.drive / 10);
    this.mix = (spec.mix / 10) * MADE;
  }
  run(x: number): number {
    const { up, down, drive } = this, v = chain(this.pre, x) * drive;
    let y = 0;
    for (let k = 0; k < OVER; k++) y = chain(down, lopsided(chain(up, k ? 0 : v * OVER), 0.5));
    return x + this.mix * chain(this.post, y);
  }
}

/** The cell's light-sensitive side: ohms in the dark and fully lit, the resistor ahead of it, and its law, R ∝ light^−γ. */
const DARK = 10e6, LIT = 1.5e3, AHEAD = 68e3, GAMMA = 0.75;

/**
 * An optical leveling compressor. The output lights a panel, the light lowers a cell's resistance, and the cell pulls the
 * sound down: no threshold or ratio to set. The cell remembers: half of a squeeze lets go in some 60 ms and the rest
 * over seconds, more slowly the longer it was held down, so a single hit springs back and a long phrase is let up gently.
 * Then a tube stage makes the level up, a little warm.
 */
export class OptoLeveler implements Machine {
  readonly kind = "opto";
  readonly misses = 0;
  private side = 0;
  private makeup = 1;
  private quick = 0;
  private slow = 0;
  private gain = 1;
  private dc: Biquad;
  private rise: number;
  private fall: number;
  constructor(private sr: number) {
    this.rise = 1 - Math.exp(-1 / (0.01 * sr));
    this.fall = 1 - Math.exp(-1 / (0.06 * sr));
    this.dc = Biquad.make("hp", 10, 0.7, sr);
  }
  set(spec: LoopSpec): void {
    if (spec.kind !== "opto") return;
    this.side = spec.squeeze <= 0 ? 0 : 2 * 40 ** (spec.squeeze / 10);
    this.makeup = 10 ** (((spec.level - 4) * 3) / 20);
  }
  /** How far the cell holds the sound down now, decibels (0 or less). */
  get reduction(): number { return 20 * Math.log10(this.gain); }
  run(x: number): number {
    const y = x * this.gain;
    this.see(Math.abs(y));
    return this.tube(y);
  }
  /** One cell for both sides, lit by the louder: they come down together, so the sound doesn't lean. */
  pair(right: Machine, l: Float64Array, r: Float64Array, n: number): void {
    if (!(right instanceof OptoLeveler)) return;
    for (let s = 0; s < n; s++) {
      const a = l[s] * this.gain, b = r[s] * this.gain;
      this.see(Math.max(Math.abs(a), Math.abs(b)));
      l[s] = this.tube(a); r[s] = right.tube(b);
    }
  }
  /** What the panel does with an output this loud, and the cell with its light. */
  private see(loud: number): void {
    // The panel stays dark until its driver passes its knee, and can only get so bright.
    const over = Math.max(0, loud * this.side - 1), light = over / (8 + over);
    this.quick += (light - this.quick) * (light > this.quick ? this.rise : this.fall);
    this.slow += (this.quick - this.slow) / (this.sr * (this.quick > this.slow ? 0.4 : 0.5 + 12 * this.slow));
    this.gain = 1 / (1 + AHEAD * (1 / DARK + (0.5 * this.quick + 0.5 * this.slow) ** GAMMA / LIT));
  }
  private tube(y: number): number { return this.dc.run(2 * lopsided((y * this.makeup) / 2, 0.15)); }
}

/** The hall's eight paths, seconds: no two share a beat, so the echoes never line up into a ring. */
const PATHS = [0.0411, 0.0473, 0.0539, 0.0601, 0.0677, 0.0743, 0.0829, 0.0907];
/** The little all-passes each side goes through first, seconds: one hit becomes a patter. */
const SMEAR = [[0.0047, 0.0036, 0.0127, 0.0093], [0.0049, 0.0034, 0.0131, 0.0089]];
/** The longest gap Pre can leave, seconds. */
const PRE = 0.12;
/** How long the room rings at a Decay, seconds to fall 60 dB: 0.3 at 0, 1.9 in the middle, 12 at 10. */
export const hallSeconds = (decay: number) => 0.3 * 40 ** (decay / 10);

class Ring {
  private buf: Float32Array;
  private at = 0;
  constructor(readonly length: number) { this.buf = new Float32Array(length + 2); }
  /** What was written `back` samples ago (a fraction is fine), at most `length`. */
  read(back: number): number {
    const n = this.buf.length, pos = this.at - back + n, i = Math.floor(pos), f = pos - i;
    return this.buf[i % n] * (1 - f) + this.buf[(i + 1) % n] * f;
  }
  write(x: number): void { this.buf[this.at] = x; this.at = (this.at + 1) % this.buf.length; }
}

/**
 * A digital reverb, wide out of one sound: the two sides are smeared, then run round eight delays that all feed each other
 * through a matrix that keeps the energy, so the echoes thicken into a room. Each trip round loses what Decay says, and the
 * highs sooner, as Tone says. Half the paths drift a few samples, which keeps a long tail from ringing like metal.
 */
export class Hall implements Machine {
  readonly kind = "hall";
  readonly misses = 0;
  private pre: Ring[];
  private smear: Ring[][];
  private paths: Ring[];
  private held = new Float64Array(8);
  private out = new Float64Array(8);
  private keep = new Float64Array(8);
  private damp = 0.5;
  private level = 0;
  private mix = 0.4;
  private gap = 0;
  private gapTo = 0;
  private t = 0;
  private fresh = true;
  private other = 0;
  constructor(private sr: number) {
    const ring = (s: number) => new Ring(Math.round(s * sr));
    this.pre = [ring(PRE + 0.001), ring(PRE + 0.001)];
    this.smear = SMEAR.map((side) => side.map(ring));
    this.paths = PATHS.map((s) => ring(s + 0.001));
  }
  set(spec: LoopSpec): void {
    if (spec.kind !== "hall") return;
    const seconds = hallSeconds(spec.decay);
    let all = 0;
    PATHS.forEach((s, i) => { this.keep[i] = 10 ** ((-3 * s) / seconds); all += this.keep[i] ** 2 / 8; });
    // a longer tail piles up more sound: turned down by as much, so Decay makes it longer, not louder
    this.level = 1.4 * Math.sqrt(1 - all);
    this.damp = 1 - Math.exp((-2 * Math.PI * Math.min(0.45 * this.sr, 1800 * 9 ** (spec.tone / 10))) / this.sr);
    this.mix = spec.mix / 10;
    this.gapTo = Math.max(1, (spec.pre / 10) * PRE * this.sr);
    if (this.fresh) { this.gap = this.gapTo; this.fresh = false; }
  }
  /** One sound in, the left side of the room out (after an amp, which hears one side). */
  run(x: number): number { return x + this.mix * this.room(x, x); }
  pair(right: Machine, l: Float64Array, r: Float64Array, n: number): void {
    if (!(right instanceof Hall)) return;
    for (let s = 0; s < n; s++) {
      const left = this.room(l[s], r[s]);
      l[s] += this.mix * left; r[s] += this.mix * this.other;
    }
  }
  private into(side: number, x: number): number {
    const pre = this.pre[side];
    pre.write(x);
    let y = pre.read(this.gap);
    this.smear[side].forEach((ring, k) => {
      const was = ring.read(ring.length), g = k < 2 ? 0.72 : 0.6, v = y - g * was;
      ring.write(v);
      y = was + g * v;
    });
    return y;
  }
  /** Once round: the left side comes back, the right is kept in `other`. */
  private room(l: number, r: number): number {
    this.gap += (this.gapTo - this.gap) * 0.0002;
    this.t += 1 / this.sr;
    const a = this.into(0, l), b = this.into(1, r), { held, out, keep, paths } = this;
    for (let i = 0; i < 8; i++) {
      const drift = i % 2 ? 0 : 7 * Math.sin(2 * Math.PI * (0.31 + 0.11 * i) * this.t + i);
      held[i] += (paths[i].read(PATHS[i] * this.sr + drift) - held[i]) * this.damp;
      out[i] = held[i] * keep[i];
    }
    const left = held[0] - held[2] + held[4] - held[6] + 0.4 * (held[1] - held[5]);
    this.other = held[1] - held[3] + held[5] - held[7] + 0.4 * (held[2] - held[6]);
    // each path into every other, in pairs, then fours, then eights
    for (let w = 1; w < 8; w *= 2) for (let i = 0; i < 8; i++) if (!(i & w)) { const p = out[i], q = out[i + w]; out[i] = p + q; out[i + w] = p - q; }
    for (let i = 0; i < 8; i++) paths[i].write(out[i] * Math.SQRT1_2 * 0.5 + 0.5 * (i % 2 ? b : a));
    this.other *= this.level;
    return left * this.level;
  }
}
