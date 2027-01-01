// Studio outboard as effects-loop machines (machines.ts): an exciter and an optical leveling compressor. Behaviour
// written from published descriptions, not one unit's circuit, on the same line-level volts as the other machines.
//
// Sources: US 4,150,253 (expired; a high-pass into a harmonic generator, mixed back under the untouched sound); the
// two-stage light memory of an electro-optical cell, as in DAFx 2023's paper 50 on vactrol compressors.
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
