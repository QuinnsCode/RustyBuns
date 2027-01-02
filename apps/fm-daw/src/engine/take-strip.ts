// The track's own mixer strip for what the engine doesn't play: its recordings, and what its front rig (src/amp/insert.ts)
// gives back (#8627). In the order a synth has it: fader and Shape before the stack, PAN and SEND after it. Only tracks
// marked `mixed` (src/project.ts) have one; a track saved before the mark plays as it always did. The audio thread and
// the bounce both play it from here.
import { TsEq, type EqDoc } from "./eq.ts";
import { InsertReturns } from "./insert-return.ts";
import type { Strip } from "./plugin-route.ts";

/** How fast the fader follows its slider, per sample, as the pan does. */
const SMOOTH = 0.002;

export class TakeStrip {
  private on: readonly boolean[] = [];
  private docs: EqDoc[] = [];
  private eqs: (TsEq | undefined)[] = [];
  private faders = new Map<number, number>();
  private returns = new InsertReturns();
  private wide = new Float64Array(256);
  /** `fader`: the track's own, without the master; the rest as a plugin track's strip has it, `gain` the master alone. */
  constructor(private sampleRate: number, private strip: Pick<Strip, "gain" | "pan" | "send"> & { fader(t: number): number }) {}

  set(mixed: readonly boolean[]) {
    this.on = mixed;
    mixed.forEach((m, t) => { if (!m) { this.faders.delete(t); this.returns.drop(t); this.eqs[t] = undefined; } });
  }
  has(t: number) { return !!this.on[t]; }
  get any() { return this.on.some(Boolean); }
  shape(t: number, doc: EqDoc) { this.docs[t] = doc; this.eqs[t]?.set(doc); }

  /** The fader, then Shape, on track `t`'s mono sound, in place: before its stack, where the engine has a synth's. */
  before(t: number, dry: Float32Array, frames: number) {
    const to = this.strip.fader(t);
    let g = this.faders.get(t) ?? to;
    for (let f = 0; f < frames; f++) { g += (to - g) * SMOOTH; dry[f] *= g; }
    this.faders.set(t, g);
    let eq = this.eqs[t];
    if (!eq) {
      const doc = this.docs[t];
      if (!doc?.some((b) => b?.on)) return;
      eq = this.eqs[t] = new TsEq(this.sampleRate);
      eq.set(doc); eq.reset();
    }
    if (!eq.live()) return;
    if (this.wide.length < 2 * frames) this.wide = new Float64Array(2 * frames);
    const w = this.wide;
    for (let f = 0; f < frames; f++) w[2 * f] = w[2 * f + 1] = dry[f];
    eq.insert(w, frames);
    for (let f = 0; f < frames; f++) dry[f] = w[2 * f];
  }

  /** PAN into `out` under the master, and SEND into Space: after the stack. */
  after(t: number, l: Float32Array, r: Float32Array, out: Float32Array, frames: number, send?: Float32Array) {
    this.returns.mix(t, l, r, 0, out, frames, this.strip, send);
  }
}
