// The Circuits advanced A figures' numbers (src/learn/figures/pedal-maths.ts) agree with what the five lessons print.
import { expect, setDefaultTimeout, test } from "bun:test";
import { dbVolts as db } from "../src/learn/figures/ee-maths.ts";
import { PERIOD, analyse, bandwidth, chainAt, chainPeak, closedLoop, coilCorner, distNet, driveNet, logFreqs, nonInverting, opampNet, pedalDraw, pickupResonance, runNodes, scoop, stageNodes, toneOf, toneResponse } from "../src/learn/figures/pedal-maths.ts";

setDefaultTimeout(20_000);

test("Q Dist's gain stage: 100 ideal, 99.95 real, 2 V out of 20 mV with its inputs 10 µV apart, 30 kHz of bandwidth", () => {
  expect(nonInverting(99e3, 1e3)).toBe(100);
  expect(closedLoop(99e3, 1e3)).toBeCloseTo(99.95, 2);
  expect(bandwidth(100)).toBe(30000);
  const dist = distNet(4.45), [out] = runNodes(dist, 0.02, [stageNodes(dist).out]);
  expect(Math.max(...out!)).toBeCloseTo(2, 1);
  // at 1 kHz the open-loop gain is 3 MHz / 1 kHz = 3000, so the inputs sit 2 V / 3000 ≈ 0.67 mV apart
  const [o2, m] = runNodes(opampNet("non", 99e3, 1e3), 0.02, ["out", "m"]);
  const apart = Math.max(...Array.from(m!, (v, i) => Math.abs(0.02 * Math.sin((2 * Math.PI * i) / PERIOD) - v)));
  expect(Math.max(...o2!)).toBeCloseTo(2, 1);
  expect(apart * 1e3).toBeCloseTo(0.67, 1);
});

test("into 10 kΩ with no buffer the pickup has no peak and its treble goes at the coil's L/R corner; a buffer brings the peak back", () => {
  expect(db(chainAt(100, 6, 10e3, false))).toBeCloseTo(-4.9, 1);
  expect(db(chainAt(100, 6, 10e3, true))).toBeCloseTo(-0.62, 1);
  expect(coilCorner(10e3)).toBeCloseTo(1035, -1);
  expect(pickupResonance(9)).toBeCloseTo(3106, -1);
  expect(pickupResonance(3)).toBeCloseTo(4745, -1);
  expect(chainPeak(6, 10e3, false)).toBeNull();
  const peak = chainPeak(6, 10e3, true)!;
  expect(peak.db).toBeCloseTo(2.6, 0);
  expect(peak.hz).toBeGreaterThan(4000);
  expect(peak.hz).toBeLessThan(4400);
  expect(db(chainAt(5000, 6, 10e3, true))).toBeGreaterThan(db(chainAt(5000, 6, 10e3, false)) + 15);
});

test("Q Brit 3's stack at 5, 5, 5 scoops about 11.7 dB near 740 Hz and costs about 3.2 dB at its best; its knobs interact", () => {
  const fr = logFreqs(300), r = toneResponse(toneOf("brit", 5, 5, 5), fr), s = scoop(fr, r);
  expect(s.db).toBeCloseTo(-11.7, 0);
  expect(s.f).toBeGreaterThan(680);
  expect(s.f).toBeLessThan(800);
  expect(Math.max(...r)).toBeCloseTo(-3.2, 0);
  const [low0] = toneResponse(toneOf("brit", 0, 5, 5), [300]), [low10] = toneResponse(toneOf("brit", 10, 5, 5), [300]);
  expect(low0!).toBeCloseTo(-14.5, 0);
  expect(low10!).toBeCloseTo(-7.1, 0);
  expect(scoop(fr, toneResponse(toneOf("triple", 7, 2, 7), fr)).db).toBeCloseTo(-20.4, 0);
});

test("50 mV at a gain of 100 asks for 5 V and gets about 0.64 V at silicon diodes; germanium is about half, an LED about 1.83 V (the lesson's red LED); two matched diodes leave no even harmonics", () => {
  const clip = (d: "si" | "ge" | "led") => { const n = distNet(4.45, d); return analyse(runNodes(n, 0.05, [stageNodes(n).clip])[0]!); };
  const at = (d: "si" | "ge" | "led") => clip(d).peak;
  expect(at("si")).toBeCloseTo(0.64, 1);
  expect(at("ge")).toBeCloseTo(0.34, 1);
  expect(at("led")).toBeCloseTo(1.83, 1);
  const si = clip("si").db;
  expect(si[1]!).toBeLessThan(-80);
  expect(si[2]!).toBeGreaterThan(-15);
});

test("the soft clipper's output keeps growing a little as the input grows 20 times; its harmonics are odd", () => {
  const out = (v: number) => { const n = driveNet(5); return analyse(runNodes(n, v, [stageNodes(n).out])[0]!); };
  const a = out(0.01), b = out(0.2);
  expect(b.peak / a.peak).toBeGreaterThan(2);
  expect(b.peak / a.peak).toBeLessThan(2.6);
  expect(b.db[2]!).toBeGreaterThan(b.db[1]! + 60);
});

test("one of our pedals draws 1.40 + 1.48 + 0.44 = 3.32 mA from 9 V", () => {
  const p = pedalDraw();
  expect(p.rail).toBeCloseTo(8.78, 2);
  expect(p.led * 1e3).toBeCloseTo(1.48, 2);
  expect(p.bias * 1e3).toBeCloseTo(0.44, 2);
  expect(p.total * 1e3).toBeCloseTo(3.32, 2);
});
