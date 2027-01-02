// A track's recordings, pedals and amp on its own mixer (#8627): new work goes down the fader, Shape, Pan and Space, live
// (the worklet) and in a bounce; a track saved before that plays as it did until someone presses Use the mixer.
import { expect, setDefaultTimeout, test } from "bun:test";
import { BLOCK, SR, processor, useWorklet } from "./worklet-kit.ts";
import { skipsMixer } from "../src/amp/stack-rig.ts";
import { TrackAmp } from "../src/amp/track-amp.ts";
import { AMPS } from "../src/circuit/amps.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { flatEq } from "../src/engine/eq.ts";
import { renderProject } from "../src/engine/offline.ts";
import { P } from "../src/engine/params.ts";
import { demoProject } from "../src/presets.ts";
import { apply, decodeOp, sanitize, type Project, type TrackDoc } from "../src/project.ts";
import type { StackDevice } from "../src/stack.ts";
import { TAKE_RATE, clipsOf, deckClips } from "../src/take.ts";
import { loadMsg } from "../src/ui/load.ts";
import { check } from "@rustybuns/util/guard";

setDefaultTimeout(30_000);
useWorklet();

const T = 3, SECS = 0.5, TAKE = { id: "takeonetrack", beat: 0, frames: TAKE_RATE };
const pcm = Float32Array.from({ length: TAKE_RATE }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / TAKE_RATE));
const sound = (id: string) => (id === TAKE.id ? pcm : undefined);
const brit = check(TrackAmp, { amp: "brit", ...AMPS[0].knobs });
if (!brit) throw new Error("no amp");
const AMP: StackDevice = { id: "amp", on: true, kind: "amp", amp: brit };

/** Track `T` alone, no notes, its mixer plain but for what `to` sets. */
const bare = (to: Partial<Record<number, number>> = {}): Project => {
  const p = demoProject(), plain: Partial<Record<number, number>> = { [P.GAIN]: 1, [P.PAN]: 0, [P.SEND]: 0, ...to };
  return { ...p, space: 0, squash: 0, tracks: p.tracks.map((t, i) => ({ ...t, solo: i === T, mute: false, auto: [], notes: [], ...(i === T ? { params: t.params.map((v, j) => plain[j] ?? v) } : {}) })) };
};
const recorded = (p: Project) => apply(p, { t: "take", track: T, take: TAKE });
/** The same song as it was saved before the mark. */
const old = (p: Project): Project => ({ ...p, tracks: p.tracks.map((t): TrackDoc => { const { mixed: _, ...rest } = t; return rest; }) });

const rms = (x: Float32Array, side: number, from = 0) => { let e = 0, n = 0; for (let f = from; f < x.length >> 1; f++, n++) e += x[2 * f + side]! ** 2; return Math.sqrt(e / n); };
const bounce = (p: Project, secs = SECS) => renderProject(new TsEngine(SR), p, SR, secs, 1, sound);
function live(p: Project, secs = SECS) {
  const { p: proc, say } = processor();
  say(loadMsg(p));
  say({ t: "master", gain: 1 });
  say({ t: "take", track: T, clips: deckClips(clipsOf(p.tracks[T]!), sound) });
  say({ t: "play", countIn: 0 });
  const blocks = Math.round((secs * SR) / BLOCK), out = new Float32Array(2 * blocks * BLOCK);
  for (let b = 0; b < blocks; b++) {
    const L = new Float32Array(BLOCK), R = new Float32Array(BLOCK);
    proc.process([[new Float32Array(BLOCK)]], [[L, R]]);
    for (let f = 0; f < BLOCK; f++) { out[2 * (b * BLOCK + f)] = L[f]!; out[2 * (b * BLOCK + f) + 1] = R[f]!; }
  }
  return out;
}
const ways = [["live", live], ["bounced", bounce]] as const;

for (const [way, play] of ways) {
  test(`${way}, a new recording goes down its track's Pan, fader, Shape and Space`, () => {
    const centre = play(recorded(bare())), left = play(recorded(bare({ [P.PAN]: -1 }))), half = play(recorded(bare({ [P.GAIN]: 0.5 })));
    expect(rms(centre, 0)).toBeCloseTo(0.3 / Math.SQRT2, 2);              // full fader, centred: as it was recorded
    expect(rms(centre, 1)).toBeCloseTo(rms(centre, 0), 5);
    expect(rms(left, 1)).toBeLessThan(0.001);
    expect(rms(left, 0)).toBeGreaterThan(0.25);
    expect(rms(half, 0) / rms(centre, 0)).toBeCloseTo(0.5, 2);
    const cut = flatEq().map((b, i) => (i === 0 ? { on: true, kind: "bell" as const, f: 440, g: -18, q: 1, slope: 12 } : b));
    expect(rms(play(apply(recorded(bare()), { t: "eq", track: T, bands: cut })), 0) / rms(centre, 0)).toBeLessThan(0.3);
    // Space rings into the quiet after the recording's second
    const tail = (send: number) => rms(play({ ...recorded(bare({ [P.SEND]: send })), space: 1 }, 1.6), 0, Math.round(1.3 * SR));
    expect(tail(0)).toBeLessThan(0.0005);
    expect(tail(1)).toBeGreaterThan(0.002);
  });

  test(`${way}, a new amp's sound goes down its track's Pan, and a full, centred track is as it was`, () => {
    const through = (pan: number) => apply(recorded(bare({ [P.PAN]: pan })), { t: "device", track: T, device: AMP });
    const left = play(through(-1)), now = play(through(0)), was = play(old(through(0)));
    expect(rms(left, 1)).toBeLessThan(0.001);
    expect(rms(left, 0)).toBeGreaterThan(0.05);
    expect(rms(now, 0)).toBeCloseTo(rms(was, 0), 5);
    expect(rms(now, 1)).toBeCloseTo(rms(was, 1), 5);
  });

  test(`${way}, a song saved before the mark sounds as it did, whatever its mixer says, until the button`, () => {
    const set = { [P.PAN]: -1, [P.GAIN]: 0.5, [P.SEND]: 1 }, saved = old(recorded(bare(set)));
    const was = play(old(recorded(bare()))), now = play(saved);
    expect(now).toEqual(was);
    expect(rms(now, 1)).toBeCloseTo(0.3 / Math.SQRT2, 2);
    expect(rms(play(apply(saved, { t: "mixed", track: T })), 1)).toBeLessThan(0.001);
  });
}

test("a synth through a pedal isn't played twice by the mark", () => {
  const note = (p: Project): Project => ({ ...p, tracks: p.tracks.map((t, i) => (i === T ? { ...t, notes: [{ s: 0, l: 2, m: 60, v: 1 }] } : t)) });
  const p = note(apply(bare(), { t: "device", track: T, device: AMP }));
  expect(rms(bounce(p), 0)).toBeCloseTo(rms(bounce(old(p)), 0), 5);
  // a recording beside a synth with nothing in its stack: the synth stays in the engine's sum, once
  const both = note(recorded(bare()));
  expect(rms(bounce(both), 0)).toBeCloseTo(rms(bounce(old(both)), 0), 3);
});

test("the mark comes with a track's first work, stays off an older one, and is saved", () => {
  const fresh = recorded(bare()).tracks[T]!;
  expect(fresh.mixed).toBe(true);
  expect(apply(bare(), { t: "device", track: T, device: AMP }).tracks[T]!.mixed).toBe(true);
  expect(sanitize(JSON.parse(JSON.stringify(recorded(bare()))))?.tracks[T]!.mixed).toBe(true);

  // an older track keeps its sound through every edit to what it has, and through a delete and its undo
  const saved = old(recorded(bare())), cut = apply(apply(saved, { t: "clips", track: T, clips: [{ ...TAKE, from: 100 }] }), { t: "device", track: T, device: AMP });
  expect(cut.tracks[T]!.mixed).toBeUndefined();
  expect(skipsMixer(cut.tracks[T]!)).toBe(true);
  const gone = apply(saved, { t: "take", track: T, take: null });
  expect(apply(gone, { t: "replace", project: saved }).tracks[T]!.mixed).toBeUndefined();
  expect(sanitize(JSON.parse(JSON.stringify(saved)))?.tracks[T]!.mixed).toBeUndefined();

  const op = decodeOp({ t: "mixed", track: T });
  if (!op) throw new Error("the button's edit doesn't read");
  expect(skipsMixer(apply(cut, op).tracks[T]!)).toBe(false);
  expect(skipsMixer(bare().tracks[T]!)).toBe(false);                     // nothing on it: no button
});
