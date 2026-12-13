// The demo wall (WALL.md, Planning a rack): cases patched and ready, as a music shop hangs them on a wall to try. Each
// is a real patch on the sound wall's modules, in a case it fits with a supply it stays under, so the builder plays it
// as it stands and the studio's Eurorack wall draws it. test/eurorack.test.ts plays every one and checks it.
import { type Rack, knobsOf } from "./eurorack.ts";

type M = [id: string, kind: string, row: number, at: number, knobs?: Record<string, number>];
type C = [from: string, fromJack: string, to: string, toJack: string];

export interface Demo { id: string; name: string; what: string; rack: Rack }

const rack = (caseId: string, psu: string, mods: M[], cables: C[]): Rack => ({
  case: caseId, psu,
  modules: mods.map(([id, kind, row, at, knobs]) => ({ id, kind, row, at, knobs: { ...knobsOf(kind), ...knobs } })),
  cables: cables.map(([a, ja, b, jb]) => ({ from: [a, ja], to: [b, jb] })),
});

export const DEMOS: readonly Demo[] = [
  {
    id: "first-voice", name: "First voice",
    what: "The classic subtractive voice: the sequencer plays the oscillator, the filter darkens it, the envelope opens the level on every step.",
    rack: rack("case-2x84", "mid", [
      ["seq", "seq", 0, 0], ["vco", "vco", 0, 12], ["vcf", "vcf", 0, 22], ["vca", "vca", 0, 32], ["env", "env", 0, 38],
      ["mix", "mix", 0, 44], ["out", "out", 0, 60], ["blank-4", "blank-4", 0, 66], ["blank-8", "blank-8", 0, 70], ["blank-4-2", "blank-4", 0, 78], ["blank-2", "blank-2", 0, 82],
    ], [
      ["seq", "cv", "vco", "voct"], ["vco", "saw", "vcf", "in"], ["vcf", "lp", "vca", "in"], ["seq", "gate", "env", "gate"],
      ["env", "out", "vca", "cv"], ["vca", "out", "mix", "in-1"], ["mix", "main", "out", "in-l"],
    ]),
  },
  {
    id: "acid-line", name: "Acid line",
    what: "A skiff: the sequencer through the four-pole ladder with its resonance high, so each step squelches.",
    rack: rack("skiff-84", "small", [
      ["seq", "seq", 0, 0, { rate: 0.93 }], ["vco", "vco", 0, 12, { tune: 0.42 }], ["ladder", "ladder", 0, 22, { freq: 0.4, res: 0.78 }],
      ["vca", "vca", 0, 32], ["env", "env", 0, 38, { release: 0.12 }], ["out", "out", 0, 44],
      ["blank-8", "blank-8", 0, 50], ["blank-8-2", "blank-8", 0, 58], ["blank-8-3", "blank-8", 0, 66], ["blank-8-4", "blank-8", 0, 74], ["blank-2", "blank-2", 0, 82],
    ], [
      ["seq", "cv", "vco", "voct"], ["vco", "saw", "ladder", "in"], ["ladder", "out", "vca", "in"], ["seq", "gate", "env", "gate"],
      ["env", "out", "vca", "cv"], ["vca", "out", "out", "in-l"],
    ]),
  },
  {
    id: "echo-chorus", name: "Echo and chorus",
    what: "The first voice into the bucket-brigade delay: short time and a slow sweep make a chorus, more Repeats an echo.",
    rack: rack("case-2x84", "mid", [
      ["seq", "seq", 0, 0], ["vco", "vco", 0, 12], ["vcf", "vcf", 0, 22, { freq: 0.6 }], ["vca", "vca", 0, 32], ["env", "env", 0, 38],
      ["mix", "mix", 0, 44], ["out", "out", 0, 60], ["bbd", "bbd", 1, 0, { time: 0.55, repeats: 0.45, mod: 0.25, mix: 0.55 }],
    ], [
      ["seq", "cv", "vco", "voct"], ["vco", "saw", "vcf", "in"], ["vcf", "lp", "vca", "in"], ["seq", "gate", "env", "gate"],
      ["env", "out", "vca", "cv"], ["vca", "out", "bbd", "in"], ["bbd", "out", "mix", "in-1"], ["mix", "main", "out", "in-l"],
    ]),
  },
  {
    id: "random-melody", name: "Random melody",
    what: "Sample and hold: the keys' clock grabs a new noise voltage on every beat and the oscillator plays it, a tune nobody wrote.",
    rack: rack("skiff-84", "small", [
      ["keys", "keys", 0, 0], ["noise", "noise", 0, 6], ["vco", "vco", 0, 12, { tune: 0.45 }], ["vcf", "vcf", 0, 22, { freq: 0.5, res: 0.5 }],
      ["vca", "vca", 0, 32], ["env", "env", 0, 38, { release: 0.2 }], ["out", "out", 0, 44],
    ], [
      ["keys", "clock", "noise", "clock"], ["noise", "out", "vco", "voct"], ["vco", "pulse", "vcf", "in"], ["vcf", "lp", "vca", "in"],
      ["keys", "clock", "env", "gate"], ["env", "out", "vca", "cv"], ["vca", "out", "out", "in-l"],
    ]),
  },
  {
    id: "wobble-drone", name: "Wobble drone",
    what: "No notes at all: one held saw, and the LFO sweeping the filter's band-pass up and down.",
    rack: rack("skiff-84", "tiny", [
      ["vco", "vco", 0, 0, { tune: 0.35 }], ["lfo", "lfo", 0, 10, { rate: 0.3 }], ["vcf", "vcf", 0, 16, { freq: 0.45, res: 0.8, cv: 0.7 }],
      ["vca", "vca", 0, 26, { level: 0.8 }], ["out", "out", 0, 32],
    ], [
      ["vco", "saw", "vcf", "in"], ["lfo", "tri", "vcf", "cv"], ["vcf", "bp", "vca", "in"], ["vca", "out", "out", "in-l"],
    ]),
  },
];

export const demo = (id: string): Demo | null => DEMOS.find((d) => d.id === id) ?? null;
