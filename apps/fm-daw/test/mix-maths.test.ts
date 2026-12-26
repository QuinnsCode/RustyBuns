// The Sound and mixing lessons' numbers (#8185): the song's parts rendered by the desk's engine, and what the lessons
// say of them. A lesson's worked example that stops matching its figure fails here.
import { expect, setDefaultTimeout, test } from "bun:test";
import { band, BANDS, clipped, curve, gainOf, loudness, measure, mixdown, mono, PARTS, ringLeft, spectrum, turned, type PartId, type Strip } from "../src/learn/figures/mix-maths.ts";
import { bakeSong } from "../src/learn/figures/mix-song.ts";
import { liftFor } from "../src/learn/figures/mix-ear.ts";
import { combDb } from "../src/learn/figures/mix-pan.ts";
import { STRIP_SHAPE } from "../src/room/desk.ts";

setDefaultTimeout(30_000); // slow: the desk's engine renders the four parts twice round, about 1.5 s on a laptop
const song = bakeSong();
const all = (over: Partial<Record<PartId, Strip>> = {}) => mixdown(song, { drums: { db: 0 }, bass: { db: 0 }, keys: { db: 0 }, pad: { db: 0 }, ...over });
const alone = (id: PartId, s: Partial<Strip> = {}) => mixdown(song, { [id]: { db: 0, ...s } });

test("What a mix is: the parts' averages, their sum, and a beat lost for 2 dB", () => {
  const avg = PARTS.map((p) => measure(alone(p.id)).rms);
  [-24.3, -25.6, -28.9, -27.7].forEach((db, i) => expect(avg[i]!).toBeCloseTo(db, 1));
  const added = 10 * Math.log10(avg.reduce((s, db) => s + 10 ** (db / 10), 0));
  expect(added).toBeCloseTo(-20.2, 1);
  expect(measure(all()).rms).toBeCloseTo(-20.1, 1);
  expect(measure(all()).rms - measure(all({ drums: { db: -15 } })).rms).toBeCloseTo(2.1, 1);
});

test("Level and headroom: +9 dB on the tracks clips, and the master brings the same mix back whole", () => {
  expect(measure(all()).peak).toBeCloseTo(-4.4, 1);
  expect(clipped(all()).over).toBe(0);
  const hot = turned(all(), 9);
  expect(measure(hot).peak).toBeCloseTo(4.6, 1);
  expect(clipped(hot).over).toBeGreaterThan(0);
  const saved = turned(hot, -5.6);
  expect(measure(saved).peak).toBeCloseTo(-1, 1);
  expect(clipped(saved).over).toBe(0);
  // the problem set: the pad adds power and takes a little off the peak
  const three = measure(mixdown(song, { drums: { db: 0 }, bass: { db: 0 }, keys: { db: 0 } }));
  expect(measure(all()).rms).toBeGreaterThan(three.rms);
  expect(measure(all()).peak).toBeLessThan(three.peak);
});

test("Pan and width: constant power across, 3 dB lost in mono, and a late side combs the pad", () => {
  const mid = alone("keys"), left = alone("keys", { pan: -1 });
  expect(measure(left).rms).toBeCloseTo(measure(mid).rms, 5);
  expect(measure(mono(left)).rms - measure(mono(mid)).rms).toBeCloseTo(-3.01, 1);
  expect(Math.max(...left.r)).toBeLessThan(1e-6);
  expect(combDb(100, 5)).toBeLessThan(-60);
  expect(combDb(200, 5)).toBeCloseTo(0, 6);
  expect(measure(mono(alone("pad", { lateMs: 5 }))).rms - measure(alone("pad")).rms).toBeCloseTo(-4.9, 1);
});

test("EQ to cut: the cut the lesson names takes the ring out exactly, a wide one leaves a hole", () => {
  expect(ringLeft(band("bell", 640, -12, 5)).bump).toBeLessThan(0.01);
  expect(ringLeft(band("bell", 640, -12, 5)).hole).toBeGreaterThan(-0.01);
  expect(ringLeft(band("bell", 640, 0, 5)).bump).toBeCloseTo(12, 1);
  expect(ringLeft(band("bell", 640, -12, 1)).hole).toBeLessThan(-4);
  const low = curve([band("lowCut", 120)], [30, 60, 120]);
  [-24.1, -12.3, -3].forEach((db, i) => expect(low[i]!).toBeCloseTo(db, 1));
});

test("EQ to shape: how much louder the strip's knobs make a part, and that matching takes it away", () => {
  const eq = (g: readonly number[]) => STRIP_SHAPE.map((s, i) => band(s.kind, s.f, g[i]!, s.q));
  const up = (id: PartId, g: readonly number[]) => { const p = spectrum(song[id]); return loudness(p, curve(eq(g))) - loudness(p); };
  expect(up("drums", [6, 6, 6])).toBeCloseTo(3.2, 1);
  expect(up("bass", [0, 0, 6])).toBeCloseTo(0, 1);
  // the matched part, measured from its sound and not from the curve
  const doc = eq([6, 6, 6]), m = alone("drums", { db: -up("drums", [6, 6, 6]), eq: doc }), both = new Float32Array(m.l.length * 2);
  m.l.forEach((x, i) => { both[i * 2] = x; both[i * 2 + 1] = m.r[i]!; });
  expect(loudness(spectrum(both))).toBeCloseTo(loudness(spectrum(song.drums)), 0);
});

test("a part's spectrum adds up to its power, and the loop joins without a click", () => {
  for (const { id } of PARTS.slice(1)) {
    expect(10 * Math.log10(spectrum(song[id]).reduce((a, b) => a + b, 0))).toBeCloseTo(measure(alone(id)).rms, 0);
    const x = song[id], n = x.length;
    let step = 0;
    for (let i = 2; i < n; i += 2) step = Math.max(step, Math.abs(x[i]! - x[i - 2]!));
    expect(Math.abs(x[0]! - x[n - 2]!)).toBeLessThanOrEqual(step);
  }
  expect(BANDS.length).toBe(60);
});

test("the ear's window is never turned up past full scale", () => {
  for (const [peak, rms] of [[-3, -40], [-30, -60], [0, -20], [2, -10]] as const) expect(peak + liftFor(peak, rms)).toBeLessThanOrEqual(Math.max(0, peak));
  expect(liftFor(-30, -60)).toBe(12);
  expect(gainOf(-6)).toBeCloseTo(0.501, 3);
});
