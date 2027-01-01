import { test, expect } from "bun:test";
import { arm, armPlugin, armTone, ccValue, learnState, onCc, setLearning } from "../src/ui/learn.ts";
import { P, RANGES } from "../src/engine/params.ts";

test("MIDI learn: touch a slider, move a knob, and that knob drives it; the old pairing for that CC goes", () => {
  expect(onCc(74, 1)).toEqual({ i: P.CUTOFF, v: 1 }); // out of the box
  setLearning(true);
  arm(P.FOLD, false, "Fold");
  expect(onCc(74, 0.2)).toBeNull(); // learned, not played
  setLearning(false);
  expect(onCc(74, 0.5)).toEqual({ i: P.FOLD, v: 0.5 });
  expect(learnState().map.filter((m) => m.cc === 74)).toHaveLength(1);
  expect(onCc(21, 0.5)).toBeNull(); // unmapped
});

test("MIDI learn takes the Tone knob: the middle of the controller's knob is twelve o'clock, and a hi-cut learned before stays its own", () => {
  setLearning(true);
  arm(P.HICUT, false, "Cut");
  onCc(40, 0);
  armTone();
  onCc(41, 0);
  setLearning(false);
  expect([0, 63, 64, 127].map((v) => onCc(41, v / 127))).toEqual([{ tone: -1 }, { tone: 0 }, { tone: 0 }, { tone: 1 }]);
  expect(onCc(40, 0.5)).toEqual({ i: P.HICUT, v: 0.5 });
});

test("a log slider's knob follows the slider's travel", () => {
  const [lo, hi] = RANGES[P.attack(0)];
  expect(ccValue({ cc: 1, i: P.attack(0), log: true }, 0.5)).toBeCloseTo(Math.sqrt(lo * hi));
  expect(ccValue({ cc: 1, i: P.attack(0), log: true }, 0)).toBe(lo);
});

test("MIDI learn takes a plugin track's slider: the knob runs it over the plugin's own range", () => {
  setLearning(true);
  armPlugin(7, -12, 12, "Tune");
  expect(onCc(30, 0.3)).toBeNull();
  setLearning(false);
  expect(onCc(30, 0.75)).toEqual({ plug: 7, v: 6 });
  expect(onCc(74, 1)).not.toHaveProperty("plug"); // the FM pairings stay as they were
});
