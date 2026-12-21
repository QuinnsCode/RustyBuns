// The real amp, baked (#7509, the Tour's "Why it sounds like that"): the dry riff Circuit Lab plays when no guitar is
// plugged in (circuit/riff.ts) run through one of Q Amp's heads at five knobs, on the same rig Q Amp plays through
// (@rustybuns/gear/circuit headRig: the tube stages, the tone stack, the push-pull power stage, the cab through a mic).
// It is heavy (a Newton solve per tube per sample, four times oversampled: about 1.5 s for the 4.7 s riff), so the
// figure (amp-hear.ts) runs it in a worker (amp-bake-worker.ts). This file is the asking and answering shapes both
// ends check, and the bake itself. Plain data, no DOM.
import { head, headRig, runRig } from "@rustybuns/gear/circuit";
import { Bad, type Guard, type Of, int, num, obj, oneOf } from "@rustybuns/util/guard";
import { riff } from "../../circuit/riff.ts";

/** The heads you can pick: one tone-stack-last crunch, one scooped modern. */
export const BAKE_HEADS = [{ id: "brit", words: "Q Brit 3" }, { id: "triple", words: "Q Triple" }] as const;
export type BakeHead = (typeof BAKE_HEADS)[number]["id"];
export const KNOBS = ["gain", "bass", "mid", "treble", "master"] as const;
export type Knob = (typeof KNOBS)[number];

/** The riff's and the bake's sample rate: low enough to bake fast, and the cab has rolled everything off by 8 kHz. */
export const BAKE_RATE = 32000;

const knob = num(0, 10);
/** The figure to the worker: bake the riff through `head` at these knobs (ask `id`; a later ask drops this one). */
export const AmpAsk = obj({ id: int(0, Number.MAX_SAFE_INTEGER), head: oneOf(BAKE_HEADS.map((h) => h.id)), gain: knob, bass: knob, mid: knob, treble: knob, master: knob });
export type AmpAsk = Of<typeof AmpAsk>;
const samples: Guard<Float32Array<ArrayBuffer>> = (v) => {
  if (!(v instanceof Float32Array)) throw new Bad("samples, as a Float32Array");
  return new Float32Array(v);
};
/** The worker to the figure: the riff out of the cab for ask `id`, its peak scaled to 1, and the peak before (volts). */
export const AmpReply = obj({ id: int(0, Number.MAX_SAFE_INTEGER), out: samples, peak: num(0, 1e6) });
export type AmpReply = Of<typeof AmpReply>;

/** The dry riff, as it goes in (peaks at 0.8 of a full-scale pickup, 0.4 V). */
export const dryRiff = () => riff(BAKE_RATE);

/** The riff through the head at the ask's knobs, with no hiss and no tremolo, scaled so its peak is 1. */
export function bake(ask: AmpAsk, di: Float32Array = dryRiff()): { out: Float32Array<ArrayBuffer>; peak: number } {
  const h = head(ask.head);
  const { out } = runRig(headRig(h, { gain: ask.gain, bass: ask.bass, mid: ask.mid, treble: ask.treble, master: ask.master, noise: 0, rate: 0, depth: 0 }), di, BAKE_RATE);
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const k = peak > 0 ? 1 / peak : 0;
  return { out: Float32Array.from(out, (v) => v * k), peak };
}
