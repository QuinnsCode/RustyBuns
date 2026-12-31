// Studio effects on a stereo track (#8562): a pedalboard with no amp keeps left and right apart, live and in the bounce,
// the Leveler turns both sides down together, and a mono sound is still played through the circuits once.
import { expect, setDefaultTimeout, test } from "bun:test";
import { Rig, type LoopSpec } from "@rustybuns/gear/circuit";
import { BLOCK, SR, processor, useWorklet } from "./worklet-kit.ts";
import { bounceRig } from "../src/amp/insert.ts";
import { newBoard, type BoxId } from "../src/amp/pedals.ts";
import { Head } from "../src/amp/ring.ts";
import { frontRig } from "../src/amp/stack-rig.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { renderProject } from "../src/engine/offline.ts";
import { P, TRACKS } from "../src/engine/params.ts";
import type { Project } from "../src/project.ts";
import { nightShift } from "../src/songs.ts";
import type { StackDevice } from "../src/stack.ts";
import { loadMsg } from "../src/ui/load.ts";

setDefaultTimeout(30_000);
useWorklet();

const board = (...boxes: BoxId[]): StackDevice[] => { let n = 0; return [{ id: "b", on: true, kind: "pedals", board: newBoard("Test", boxes, () => `p${n++}`) }]; };
const settings = (...boxes: BoxId[]) => { const s = frontRig({ stack: board(...boxes) }); if (!s) throw new Error("nothing to play"); return s; };
/** Interleaved stereo, from what each side is at a frame. */
const stereo = (n: number, l: (i: number) => number, r: (i: number) => number) => Float32Array.from({ length: 2 * n }, (_, i) => (i % 2 ? r : l)(i >> 1));
const tone = (level: number, hz = 220) => (i: number) => level * Math.sin((2 * Math.PI * hz * i) / SR);
/** Loudness of what `of` makes of each frame's left and right, over the second half. */
function rms(pcm: Float32Array, of: (l: number, r: number) => number): number {
  let e = 0, n = 0;
  for (let i = (pcm.length >> 2) * 2; i < pcm.length; i += 2, n++) e += of(pcm[i] ?? 0, pcm[i + 1] ?? 0) ** 2;
  return Math.sqrt(e / n);
}

/** One synth track alone, a note a step, with its chorus on: the chorus is all in the difference between its sides. */
const PAD = 6;
function pad(stack?: StackDevice[]): Project {
  const song = nightShift();
  return { ...song, space: 0, squash: 0, warmth: 0, eqLinear: false, tracks: song.tracks.map((t, i) => ({ ...t, solo: i === PAD, mute: false, auto: [], stack: i === PAD ? stack : undefined, ...(i === PAD ? { notes: Array.from({ length: 16 }, (_, s) => ({ s, l: 1, m: 60, v: 1 })), params: t.params.map((v, j) => (j === P.CHORUS ? 1 : v)) } : {}) })) };
}
function live(p: Project, seconds: number): Float32Array {
  const { p: proc, say } = processor();
  say(loadMsg(p));
  say({ t: "master", gain: 0.5 });
  say({ t: "play", countIn: 0 });
  const blocks = Math.round((seconds * SR) / BLOCK), out = new Float32Array(2 * blocks * BLOCK);
  for (let b = 0; b < blocks; b++) {
    const L = new Float32Array(BLOCK), R = new Float32Array(BLOCK);
    proc.process([[new Float32Array(BLOCK)]], [[L, R], Array.from({ length: 2 * TRACKS }, () => new Float32Array(BLOCK))]);
    for (let f = 0; f < BLOCK; f++) { out[2 * (b * BLOCK + f)] = L[f] ?? 0; out[2 * (b * BLOCK + f) + 1] = R[f] ?? 0; }
  }
  return out;
}

test("a chorus pad through the Exciter and the Leveler stays wide, and the bounce is what played live", () => {
  const width = (x: Float32Array) => rms(x, (l, r) => l - r) / rms(x, (l, r) => l + r);
  const played = live(pad(board("exciter", "opto")), 2), bounced = renderProject(new TsEngine(SR), pad(board("exciter", "opto")), SR, 2, 0.5);
  const dry = width(live(pad(), 2));
  expect(dry).toBeGreaterThan(0.1);
  expect(width(played) / dry).toBeGreaterThan(0.8);
  expect(width(bounced) / dry).toBeGreaterThan(0.8);
  for (const side of [0, 1]) {
    const of = (l: number, r: number) => (side ? r : l);
    expect(rms(played, of) / rms(bounced, of)).toBeCloseTo(1, 2);
  }
});

test("a sound on the left only stays there, and the Leveler turns both sides down together", () => {
  const one = bounceRig(settings("exciter", "opto"), stereo(SR, tone(0.3), () => 0), SR);
  expect(rms(one, (l) => l)).toBeGreaterThan(0.05);
  expect(rms(one, (_, r) => r)).toBeLessThan(1e-4);
  // 12 dB louder on the left going in, and still coming out: on its own the quiet side would come up
  const lean = bounceRig(settings("opto"), stereo(SR, tone(0.4), tone(0.1)), SR);
  expect(rms(lean, (l) => l) / rms(lean, (_, r) => r)).toBeCloseTo(4, 0);
  expect(rms(lean, (l) => l)).toBeLessThan(0.4 * Math.SQRT1_2 * 0.9);
});

test("the page's board plays a stereo sound as the bounce does", () => {
  const s = settings("exciter", "opto"), pcm = stereo(SR, tone(0.3), tone(0.2, 330)), head = new Head(SR), out = new Float32Array(pcm.length);
  head.set({ t: "set", settings: s });
  for (let at = 0; at + BLOCK <= SR; at += BLOCK) {
    const [l, r, a, b] = [0, 1, 2, 3].map(() => new Float32Array(BLOCK)) as [Float32Array, Float32Array, Float32Array, Float32Array];
    for (let f = 0; f < BLOCK; f++) { l[f] = pcm[2 * (at + f)] ?? 0; r[f] = pcm[2 * (at + f) + 1] ?? 0; }
    head.play(l, a, b, BLOCK, r);
    for (let f = 0; f < BLOCK; f++) { out[2 * (at + f)] = a[f] ?? 0; out[2 * (at + f) + 1] = b[f] ?? 0; }
  }
  const same = bounceRig(s, pcm, SR);
  for (const side of [0, 1]) { const of = (l: number, r: number) => (side ? r : l); expect(rms(out, of) / rms(same, of)).toBeCloseTo(1, 4); }
});

test("a mono sound runs once; a second side starts where the first is, echoes and all, and goes when it isn't needed", () => {
  const machines: LoopSpec[] = [{ kind: "tape", time: 3, repeats: 5, mix: 6, heads: [1] }, { kind: "opto", squeeze: 6, level: 4 }];
  const rig = new Rig({ inputVolts: 0.5, links: [], power: 0, cab: null, slots: machines.map((machine) => ({ machine })) }, SR);
  const L = new Float32Array(BLOCK), R = new Float32Array(BLOCK), a = new Float32Array(BLOCK), b = new Float32Array(BLOCK);
  let at = 0, apart = 0, loud = 0;
  const play = (seconds: number, left: (i: number) => number, right: (i: number) => number) => {
    apart = loud = 0;
    for (const end = at + seconds * SR; at < end; at += BLOCK) {
      for (let f = 0; f < BLOCK; f++) { L[f] = left(at + f); R[f] = right(at + f); }
      rig.process(L, a, BLOCK, b, R);
      for (let f = 0; f < BLOCK; f++) { apart = Math.max(apart, Math.abs((a[f] ?? 0) - (b[f] ?? 0))); loud = Math.max(loud, Math.abs(a[f] ?? 0)); }
    }
  };
  play(1, tone(0.3), tone(0.3));
  expect(rig.stereo).toBe(false);
  play(0.3, (i) => tone(0.3)(i) + 1e-4, tone(0.3));   // hardly stereo at all: the new side has to have the old one's echoes
  expect(rig.stereo).toBe(true);
  expect(loud).toBeGreaterThan(0.02);
  expect(apart / loud).toBeLessThan(0.02);
});

test("a board drops its second side a second after the sound is mono again", () => {
  const rig = new Rig({ inputVolts: 0.5, links: [], power: 0, cab: null, slots: [{ machine: { kind: "exciter", tune: 5, drive: 5, mix: 5 } }] }, SR);
  const x = Float32Array.from({ length: SR }, (_, i) => tone(0.3)(i)), y = new Float32Array(SR), out = new Float32Array(SR);
  rig.process(x, out, SR, out, y);
  expect(rig.stereo).toBe(true);
  for (let i = 0; i < 3; i++) rig.process(x, out, SR, out, x);
  expect(rig.stereo).toBe(false);
});
