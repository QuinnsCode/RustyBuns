import { afterEach, beforeEach, expect, test } from "bun:test";
import { effects, place } from "../src/sound.ts";

// A sound card that keeps notes: what was opened, what each sound was wired through and how it was set.
const real = globalThis.AudioContext;
let opened = 0, sources: { kind: string; through: string[]; pan: number; loud: number }[] = [], filter = { frequency: { value: 0 } };
class Node {
  next: Node | null = null;
  gain = { value: 1, setValueAtTime: (v: number) => { this.gain.value = v; }, exponentialRampToValueAtTime() {} };
  frequency = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  pan = { value: 0 };
  Q = { value: 0 };
  constructor(readonly kind: string) {}
  connect(to: Node) { return (this.next = to); }
  start() {
    const path: Node[] = [];
    for (let n = this.next; n; n = n.next) path.push(n);
    sources.push({ kind: this.kind, through: path.map((n) => n.kind), pan: path.find((n) => n.kind === "pan")!.pan.value, loud: path.find((n) => n.kind === "gain")!.gain.value });
  }
  stop() {}
}
class Card {
  currentTime = 0; sampleRate = 8000; state = "running"; destination = new Node("speakers");
  constructor() { opened++; }
  createGain() { return new Node("gain"); }
  createStereoPanner() { return new Node("pan"); }
  createOscillator() { return new Node("tone"); }
  createBufferSource() { return new Node("noise"); }
  createBiquadFilter() { return (filter = new Node("filter")); }
  createBuffer(_: number, n: number) { const d = new Float32Array(n); return { getChannelData: () => d }; }
}
beforeEach(() => { opened = 0; sources = []; Reflect.set(globalThis, "AudioContext", Card); });
afterEach(() => { Reflect.set(globalThis, "AudioContext", real); });

const shot = { tone: { wave: "square", from: 220, to: 120 }, noise: 1300, seconds: 0.05, volume: 0.2 } as const;

test("a shot to your right plays its tone and its noise on that side, quieter for the distance", () => {
  const { vol, pan } = place(20, 0, 0);
  effects().play(shot, vol, pan);
  expect(sources.map((s) => s.kind)).toEqual(["tone", "noise"]);
  for (const s of sources) { expect(s.pan).toBe(1); expect(s.loud).toBeCloseTo(0.2 * 0.75); }
});

test("turn to face it and it is in the middle; past its reach it plays nothing", () => {
  expect(place(20, 0, -Math.PI / 2).pan).toBeCloseTo(0);
  const fx = effects();
  fx.play(shot, place(0, -80, 0).vol);
  expect(sources).toEqual([]);
  expect(opened).toBe(0);
});

test("a blast dulls the world but not the ringing in your ears, and one card is opened for all of it", () => {
  const fx = effects();
  fx.wake();
  const world = filter;
  fx.muffle(1);
  expect(world.frequency.value).toBeLessThan(500);
  fx.play({ tone: shot.tone, seconds: 1, volume: 0.1 });
  fx.play({ tone: shot.tone, seconds: 1, volume: 0.1 }, 1, 0, true);
  expect(sources.map((s) => s.through)).toEqual([["gain", "pan", "filter", "speakers"], ["gain", "pan", "speakers"]]);
  expect(opened).toBe(1);
});
