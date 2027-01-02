// A track's Amp insert on FM DAW's audio thread: the track's synth voices (the engine's tap, after the track's
// Shape), its take, and the guitar coming in live when the track is armed and Monitor is on, through one of Q Amp's heads (src/amp/live.ts builds and turns it),
// out to both sides at line level through the amp's own limiter. An amp hears a stereo track as one; a pedalboard alone keeps its sides apart. The bounce plays it the same way.
import { applySettings, heard, limit, type Live } from "./live.ts";
import type { AmpSettings } from "./messages.ts";
import type { TakeDeck } from "../take.ts";
import { TRACKS } from "../engine/params.ts";
import type { TakeStrip } from "../engine/take-strip.ts";

/** A rig with a studio echo or reverb in it goes on after its track is quiet, until it has been this quiet for this long (seconds): past the longest gap between two echoes. */
const RUNG = 1e-5, RING_FOR = 1.5;
const rings = (amp: AmpSettings) => !!amp.chain?.some((c) => "machine" in c && (c.machine.kind === "hall" || (c.machine.kind === "tape" && c.machine.age !== undefined)));

/** Quieter than this the whole block, a track's synth gives its amp nothing to play. */
const HUSH = 1e-6;

/** The live input heading into a track's amp this block: mono samples, and which track. */
export interface LiveIn { track: number; input: Float32Array }
/** Someone else's guitar coming in on its beat (src/engine/remote.ts), bound for a track's amp. */
export interface RemoteIn { has(track: number): boolean; add(track: number, dry: Float32Array, frames: number): void }

/** A sound's left and right. */
export type Sides = readonly [Float32Array, Float32Array];

export class AmpInserts {
  private live: (Live | null)[];
  /** Tracks whose rig is a pedalboard alone: as loud out as in. */
  private unity: boolean[] = [];
  /** Samples each track's rig still plays on for with nothing going in; absent where its tail stops with the track. */
  private tail = new Map<number, number>();
  private dry = new Float32Array(256);
  private wet = new Float32Array(256);
  private dryR = new Float32Array(256);
  private wetR = new Float32Array(256);
  constructor(tracks: number, private sampleRate: number) { this.live = Array.from({ length: tracks }, () => null); }

  /** The front of a track's stack (stack-rig.ts), or null to take it out. Knobs turn the rig in place; a new head or pedal builds a new one. */
  set(track: number, amp: AmpSettings | null) {
    if (track < 0 || track >= this.live.length) return;
    this.live[track] = amp ? applySettings(amp, this.live[track], this.sampleRate) : null;
    this.unity[track] = !!amp?.unity;
    if (amp && rings(amp)) this.tail.set(track, this.tail.get(track) ?? 0); else this.tail.delete(track);
  }

  has(track: number) { return !!this.live[track]; }
  get any() { return this.live.some(Boolean); }
  /** Newton steps that didn't converge, every track's amp together (0 when the circuits keep up). */
  get misses() { return this.live.reduce((n, l) => n + (l?.rig.misses ?? 0), 0); }

  /**
   * Every audible track's take into interleaved stereo `out`, through its amp when it has one, plus the live
   * input and the track's synth (`synth`, the engine's taps: `[f * TRACKS + t]`, before master) through its
   * track's amp, and `remote`: the other players' guitars plugged into a track. An amp only runs while it has
   * something to play: a take while the transport runs, the input, a remote guitar, or its synth sounding. `gain` is the master's, as on a take without an amp.
   * `to`: where a track's sound goes instead of `out` when more of its stack plays in the page (src/stack.ts): the same
   * sound, amped or not, before its pan and the master. `sides`: each track's synth in stereo (FmEngine.render's), for a
   * track with no amp here; a take, the input and a player's guitar are in the middle of it.
   * `strip`: the mixer of the tracks marked for it (src/engine/take-strip.ts), `send` the Space bus; any other track's
   * take and rig skip the track's mixer, as they did before the mark.
   */
  mix(deck: TakeDeck, out: Float32Array, frames: number, pos: number, bpm: number, loopBeats: number, audible: (t: number) => boolean, gain: number, playing: boolean, input?: LiveIn, synth?: Float32Array, remote?: RemoteIn, duck?: (t: number) => Float32Array | undefined, to?: (t: number) => Sides | undefined, sides?: Float32Array, strip?: TakeStrip, send?: Float32Array) {
    const n = TRACKS;
    if (playing && deck.any) deck.mix(out, frames, pos, bpm, loopBeats, (t) => audible(t) && !this.live[t] && !to?.(t) && !strip?.has(t), gain, duck);
    if (this.dry.length < frames) for (const k of ["dry", "wet", "dryR", "wetR"] as const) this[k] = new Float32Array(frames);
    for (let t = 0; t < this.live.length; t++) {
      const l = this.live[t], sent = to?.(t), own = strip?.has(t) ? strip : undefined;
      sent?.[0].fill(0, 0, frames); sent?.[1].fill(0, 0, frames);
      if (!(l || sent || own) || !audible(t)) continue;
      const hear = input?.track === t, take = playing && deck.has(t), far = !!remote?.has(t);
      let voice = false;
      // with nothing in its stack the track's synth is in the engine's sum already: only its take plays here
      if (synth && (l || sent)) for (let f = 0; f < frames && !voice; f++) voice = Math.abs(synth[f * n + t]) > HUSH;
      const fed = hear || take || voice || far, left = this.tail.get(t) ?? 0;
      if (!fed && left <= 0) continue;
      const dry = this.dry, wet = this.wet;
      if (hear) dry.set(input.input.subarray(0, frames)); else dry.fill(0, 0, frames);
      if (take) deck.one(t, dry, frames, pos, bpm, loopBeats, 1);
      if (far && remote) remote.add(t, dry, frames);
      // the sidechain where the engine ducks the synth: into the amp (the synth's tap is ducked already)
      const g = duck?.(t);
      if (g) for (let f = 0; f < frames; f++) dry[f] *= g[f];
      own?.before(t, dry, frames);
      const amp = l && !this.unity[t], { dryR, wetR } = this;
      if (!amp) dryR.set(dry.subarray(0, frames));
      // the tap is (L+R)/√2, as an amp hears it; without one (L+R)/2, so a centred track comes back as loud
      if (voice && synth) for (let f = 0; f < frames; f++) {
        const i = f * n + t;
        if (amp) { dry[f] += synth[i]; continue; }
        dry[f] += (sides ? sides[2 * i] : synth[i]) * Math.SQRT1_2;
        dryR[f] += (sides ? sides[2 * i + 1] : synth[i]) * Math.SQRT1_2;
      }
      if (l) l.rig.process(dry, wet, frames, amp ? undefined : wetR, amp ? undefined : dryR);
      const right = amp ? wet : wetR;
      if (this.tail.has(t)) {
        let loud = fed;
        for (let f = 0; f < frames && !loud; f++) loud = Math.abs(wet[f]) > RUNG || Math.abs(right[f]) > RUNG;
        this.tail.set(t, loud ? RING_FOR * this.sampleRate : left - frames);
      }
      if (sent) for (let f = 0; f < frames; f++) { sent[0][f] = l ? limit(wet[f] / l.scale) : dry[f]; sent[1][f] = l ? limit(right[f] / l.scale) : dryR[f]; }
      else if (own) {
        if (l) for (let f = 0; f < frames; f++) { wet[f] = limit(wet[f] / l.scale); if (!amp) wetR[f] = limit(wetR[f] / l.scale); }
        own.after(t, l ? wet : dry, l ? right : dryR, out, frames, send);
      } else if (l) for (let f = 0; f < frames; f++) {
        out[f * 2] += limit(wet[f] / l.scale) * gain; out[f * 2 + 1] += limit(right[f] / l.scale) * gain;
      }
    }
  }
}

/** `pcm` (interleaved stereo) through a fresh rig, for a bounce, as the page's amp node does it: an amp hears the sides as one, a pedalboard alone keeps them apart. */
export function bounceRig(settings: AmpSettings, pcm: Float32Array, sampleRate: number): Float32Array {
  const l = applySettings(settings, null, sampleRate), n = pcm.length >> 1, out = new Float32Array(pcm.length);
  const dry = new Float32Array(128), wet = new Float32Array(128), dryR = new Float32Array(128), wetR = new Float32Array(128);
  for (let at = 0; at < n; at += 128) {
    const k = Math.min(128, n - at);
    dry.fill(0); dryR.fill(0);
    for (let f = 0; f < k; f++) {
      const a = pcm[2 * (at + f)], b = pcm[2 * (at + f) + 1];
      dry[f] = settings.unity ? a : (a + b) / 2; dryR[f] = settings.unity ? b : dry[f];
    }
    l.rig.process(dry, wet, 128, wetR, dryR);
    for (let f = 0; f < k; f++) { out[2 * (at + f)] = heard(l, wet[f] / l.scale); out[2 * (at + f) + 1] = heard(l, wetR[f] / l.scale); }
  }
  return out;
}
