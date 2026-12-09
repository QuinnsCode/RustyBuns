// Analyse (#7570): the numbers behind Q Amp's Analyse panel, on the circuit solver. The tone stack's sweep has its mid
// scoop where guitar amps put it, silicon diodes clip Q Dist near ±0.6 V, and the worker's messages are read through
// guards at both ends. Q Phase's sweep (#7615) moves its notches.
import { expect, setDefaultTimeout, test } from "bun:test";
import { check } from "@rustybuns/util/guard";
import { analyse, HZ, response, transfer } from "../src/circuit/analyse.ts";
import { PEDALS } from "../src/circuit/amps.ts";
import { toneStack } from "../src/circuit/circuits.ts";
import { AnalyseAsk, AnalyseReply, askKey, askedMods, askedNet } from "../src/amp/analyse-ask.ts";

setDefaultTimeout(30_000);

test("the tone stack at noon scoops the mids: its quietest point sits between 300 Hz and 1 kHz", () => {
  const r = response(toneStack({ bass: 5, mid: 5, treble: 5 }));
  const band = r.hz.map((f, i) => ({ f, db: r.db[i]! })).filter((p) => p.f >= 100 && p.f <= 4000);
  const low = band.reduce((a, b) => (b.db < a.db ? b : a));
  expect(low.f).toBeGreaterThan(300);
  expect(low.f).toBeLessThan(1000);
  // a real dip, not a slope: several dB under both ends of the band
  expect(band[0]!.db - low.db).toBeGreaterThan(3);
  expect(band[band.length - 1]!.db - low.db).toBeGreaterThan(3);
});

test("the amp tile's ask, Q Brit 3 at noon, is its tone stack: the dip sits between 300 Hz and 1 kHz", () => {
  const a = check(AnalyseAsk, { id: 1, pedal: "amp", drive: 0, amp: { head: "brit", bass: 5, mid: 5, treble: 5 }, level: 0.5 });
  if (!a) throw new Error("the amp ask was turned away");
  const r = response(askedNet(a));
  const band = r.hz.map((f, i) => ({ f, db: r.db[i]! })).filter((p) => p.f >= 100 && p.f <= 4000);
  const low = band.reduce((x, y) => (y.db < x.db ? y : x));
  expect(low.f).toBeGreaterThan(300);
  expect(low.f).toBeLessThan(1000);
  expect(check(AnalyseAsk, { ...a, amp: { ...a.amp, head: "stack" } })).toBeNull();
  expect(askKey(a)).not.toBe(askKey({ ...a, amp: { head: "brit", bass: 5, mid: 0, treble: 5 } }));
});

test("Q Dist with silicon diodes clips near ±0.6 V, and germanium ones lower", () => {
  const dist = PEDALS.find((p) => p.id === "dist")!;
  const tops = (swaps = {}) => {
    const net = dist.net(5, swaps), t = transfer(net, response(net));
    return [Math.max(...t.vout), Math.min(...t.vout)];
  };
  const [hi, lo] = tops();
  expect(hi).toBeGreaterThan(0.45); expect(hi).toBeLessThan(0.8);
  expect(lo).toBeLessThan(-0.45); expect(lo).toBeGreaterThan(-0.8);
  const [geHi] = tops({ D1: "germanium" });
  expect(geHi).toBeLessThan(hi - 0.1);
});

test("an ask and a reply are read through their guards, and the wrong shape is turned away", () => {
  const ask = { id: 3, pedal: "dist", drive: 5, level: 0.5 };
  expect(check(AnalyseAsk, ask)).toMatchObject(ask);
  expect(check(AnalyseAsk, { ...ask, pedal: "rat" })).toBeNull();
  expect(check(AnalyseAsk, { ...ask, drive: 11 })).toBeNull();
  expect(check(AnalyseAsk, { ...ask, edits: [{ t: "melt", part: "R1" }] })).toBeNull();
  const a = check(AnalyseAsk, ask)!;
  const reply = { id: 3, result: analyse(askedNet(a), a.level) };
  expect(check(AnalyseReply, reply)?.result?.harmonics.db).toHaveLength(10);
  expect(check(AnalyseReply, { id: 3, result: { ...reply.result, thd: { level: "lots", thd: [] } } })).toBeNull();
  // the cache key is the pedal as played: a knob turn is a new run
  expect(askKey(a)).not.toBe(askKey({ ...a, drive: 6 }));
});

test("Q Phase's sweep moves its upper notch more than an octave from rest to full, and the reply carries it", () => {
  const a = check(AnalyseAsk, { id: 4, pedal: "phase", drive: 5, level: 0.5 });
  if (!a) throw new Error("the phase ask was turned away");
  const result = analyse(askedNet(a), a.level, askedMods(a)), s = result.sweep;
  if (!s) throw new Error("Q Phase came back without a sweep");
  // The highest notch: a dip at least 10 dB under the curve's top.
  const notch = (db: number[]) => {
    const top = Math.max(...db);
    return HZ.filter((_, i) => i > 0 && i < HZ.length - 1 && db[i]! < db[i - 1]! && db[i]! < db[i + 1]! && db[i]! < top - 10).at(-1) ?? 0;
  };
  const rest = notch(s.db[0]!), full = notch(s.db.at(-1)!);
  expect(rest).toBeGreaterThan(0);
  expect(full / rest).toBeGreaterThan(2);
  expect(check(AnalyseReply, { id: 4, result })?.result?.sweep?.db).toHaveLength(s.at.length);
  expect(check(AnalyseReply, { id: 4, result: { ...result, sweep: { at: s.at, db: "wide" } } })).toBeNull();
});
