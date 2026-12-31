// The Sound and mixing lessons' numbers (#8185): the song's parts rendered by the desk's engine, and what the lessons
// say of them. A lesson's worked example that stops matching its figure fails here.
import { expect, setDefaultTimeout, test } from "bun:test";
import { band, BANDS, BASS_HITS, clipped, curve, driven, echoed, echoesTo60, echoStep, farOff, gainOf, loudness, measure, mixdown, mono, leftOf, noteMs, NOTES_LONG, noteSpread, onPhone, PARTS, PHONE, RATE, ringLeft, roomed, roundBass, spectrum, squeeze, squeezedTo, swing, tailDb, turned, under, uneven, type PartId, type Squeeze, type Strip } from "../src/learn/figures/mix-maths.ts";
import { bakeSong } from "../src/learn/figures/mix-song.ts";
import { liftFor } from "../src/learn/figures/mix-ear.ts";
import { combDb } from "../src/learn/figures/mix-pan.ts";
import { STRIP_SHAPE } from "../src/room/desk.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { bounceFrames, renderProject } from "../src/engine/offline.ts";
import { newBoard } from "../src/amp/pedals.ts";
import { demoProject } from "../src/presets.ts";
import { apply, type Project } from "../src/project.ts";
import { bounceInserts } from "../src/ui/plugins.ts";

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

const standsOut = (m: { l: Float32Array; r: Float32Array }) => { const { peak, rms } = measure(m); return peak - rms; };
const most = (down: Float32Array) => down.reduce((a, v) => Math.max(a, v), 0);

test("What a compressor does: the rule, and why the drums' hits get past a 10 ms attack", () => {
  const c: Squeeze = { threshold: -20, ratio: 4, attackMs: 10, releaseMs: 100 }, drums = alone("drums");
  expect([-8, -26, -5.6].map((db) => squeezedTo(db, c))).toEqual([-17, -26, -16.4]);
  expect(squeezedTo(-10, { ...c, ratio: 20 })).toBe(-19.5);
  const { mix } = squeeze(drums, c);
  expect(measure(drums).peak).toBeCloseTo(-5.6, 1);
  expect(measure(mix).peak).toBeCloseTo(-5.9, 1);
  expect(measure(mix).rms).toBeLessThan(measure(drums).rms - 4);
  expect(standsOut(mix)).toBeGreaterThan(standsOut(drums) + 4);
  expect(most(squeeze(drums, { ...c, ratio: 1 }).down)).toBeCloseTo(0, 6);
  // a level that holds still comes out where the rule says
  const flat = new Float32Array(RATE).fill(gainOf(-8));
  expect(measure(squeeze({ l: flat, r: flat }, c).mix).rms).toBeCloseTo(-17, 1);
});

test("Compressing drums and a bass: a fast attack flattens, a slow release leaves the soft notes behind", () => {
  const drums = alone("drums"), hit = (attackMs: number) => standsOut(squeeze(drums, { threshold: -20, ratio: 4, attackMs, releaseMs: 30 }).mix);
  expect(standsOut(drums)).toBeCloseTo(18.7, 1);
  expect(hit(0.1)).toBeCloseTo(18.2, 1);
  expect(hit(10)).toBeGreaterThan(22);
  const bass = demoProject().tracks[5]!.notes.map((x) => x.s / 8);
  expect(BASS_HITS).toEqual(bass);
  expect((bass[1]! - bass[0]!) * (song.bass.length / 2 / RATE)).toBeCloseTo(0.381, 3);
  const part = mixdown({ ...song, bass: uneven(song.bass) }, { bass: { db: 0 } }), after = (releaseMs: number) => noteSpread(squeeze(part, { threshold: -34, ratio: 4, attackMs: 1, releaseMs }).mix);
  expect(noteSpread(part)).toBeCloseTo(12, 1);
  expect(after(1000)).toBeCloseTo(8, 1);
  expect(after(60)).toBeCloseTo(3.4, 1);
});

test("Reverb and depth: the room dies away in the time set, as loud as its part at 0 dB, and late by the gap", () => {
  const frames = RATE * 2, click = new Float32Array(frames * 2);
  click[0] = click[1] = 1;
  const { l } = roomed(click, 1.5), left = new Float64Array(frames);
  for (let i = frames - 1, sum = 0; i >= 0; i--) { sum += l[i]! ** 2; left[i] = sum; }
  const down = (db: number) => left.findIndex((e) => 10 * Math.log10(e / left[0]!) < -db) / RATE;
  expect((down(35) - down(5)) * 2).toBeCloseTo(1.5, 1);
  const keys = alone("keys"), wet = roomed(song.keys, 1.5), none = turned(keys, -200);
  expect(measure(wet).rms).toBeCloseTo(measure(keys).rms, 1);
  const late = under(none, wet, -6, 20).l;
  expect(late[960 + 5000]!).toBeCloseTo(wet.l[5000]! * gainOf(-6), 5);
  // the lesson's own sums
  const t60 = (0.161 * 320) / 34.3, even = 0.057 * Math.sqrt(320 / 1.5);
  expect([t60, even, even * farOff(-6)].map((x) => x.toFixed(2))).toEqual(["1.50", "0.83", "0.42"]);
  const beat = song.keys.length / 2 / RATE / 8;
  expect(beat).toBeCloseTo(0.508, 3);
  expect(tailDb(beat, 1.5)).toBeCloseTo(-20.3, 1);
  expect(tailDb(beat, 4)).toBeCloseTo(-7.6, 1);
});

test("Delay in time: the note lengths, the steps down, and echoes that land where they are set", () => {
  expect(noteMs(NOTES_LONG.dotted, 118)).toBeCloseTo(381.4, 1);
  expect(noteMs(NOTES_LONG.sixteenth, 118)).toBeCloseTo(127, 0);
  expect([noteMs(NOTES_LONG.eighth, 120), noteMs(NOTES_LONG.dotted, 100)]).toEqual([250, 450]);
  expect(echoStep(0.5)).toBeCloseTo(-6.02, 2);
  expect([echoesTo60(0), echoesTo60(0.5)]).toEqual([1, 10]);
  const click = new Float32Array(RATE * 2);
  click[0] = click[1] = 1;
  const { l } = echoed(click, 250, 0.5), quarter = RATE / 4;
  // a one second loop: the fifth echo lands back on the first, a sixteenth as tall, and so on round
  [1, 0.5, 0.25, 0.125].forEach((tall, i) => expect(l[(quarter * (i + 1)) % RATE]! / l[quarter]!).toBeCloseTo(tall, 2));
  expect(l[quarter]!).toBeCloseTo(1 / (1 - 0.5 ** 4), 2);
  expect(l[quarter + 1]!).toBe(0);
});

test("Buses and glue: on the bus the pad moves with the drums, on its own it hardly does", () => {
  const glue: Squeeze = { threshold: -24, ratio: 2, attackMs: 25, releaseMs: 300 };
  expect(swing(squeeze(alone("pad"), glue).down)).toBeCloseTo(1.5, 1);
  expect(swing(squeeze(all(), glue).down)).toBeCloseTo(4.2, 1);
  const bus = 10 * Math.log10(10 ** -1.2 + 10 ** -2.6);
  expect(bus).toBeCloseTo(-11.8, 1);
  expect(bus - squeezedTo(bus, glue)).toBeCloseTo(6.1, 1);
});

test("A finished mix on small speakers: a phone loses a round bass, drive brings it back, and ours needs Mid instead", () => {
  const knob = STRIP_SHAPE[1]!, phone = curve(PHONE), kept = (part: Float32Array, mid = 0) => { const eq = curve([band(knob.kind, knob.f, mid, knob.q)]); return leftOf(spectrum(part), phone.map((d, i) => d + eq[i]!)); };
  const round = roundBass(song.bass), dirty = driven(round, 12), played = (bass: Float32Array<ArrayBuffer>) => measure(mixdown({ ...song, bass }, { bass: { db: 0 } })).rms;
  expect(kept(round)).toBeCloseTo(-38.6, 1);
  expect(kept(dirty)).toBeCloseTo(-22.5, 1);
  expect(played(dirty)).toBeCloseTo(played(round), 2);
  expect([kept(song.bass), kept(driven(song.bass, 12)), kept(song.bass, 6)].map((x) => x.toFixed(1))).toEqual(["-9.1", "-9.1", "-5.9"]);
  // on a full pair the same Mid does far less
  expect(leftOf(spectrum(song.bass), curve([band(knob.kind, knob.f, 6, knob.q)]))).toBeLessThan(1);
  expect(80 * Math.log10(110 / 400)).toBeCloseTo(-45, 0);
  // and what the figure plays loses what its curve says
  expect(Math.abs(measure(onPhone(alone("bass"))).rms - measure(alone("bass")).rms - kept(song.bass))).toBeLessThan(1);
});

/** The demo song with one track heard, through the desk's own Leveler at Squeeze 5 or without it: its second time round. */
async function levelled(track: number, squeezeTo: number | null, edit: (p: Project) => Project = (p) => p): Promise<Float32Array> {
  let p = edit(demoProject()), k = 0;
  if (squeezeTo !== null) {
    const board = newBoard("Leveler", ["opto"], () => `x${k++}`);
    p = apply(p, { t: "device", track, device: { id: "lev", on: true, kind: "pedals", board: { ...board, pedals: board.pedals.map((b) => ({ ...b, knobs: [squeezeTo, 4] })) } } });
  }
  p = { ...p, space: 0, squash: 0, tracks: p.tracks.map((t, i) => ({ ...t, solo: i === track, mute: false })) };
  const secs = (16 * 60) / p.bpm, frames = bounceFrames(p, RATE, secs), tap = new Map<number, Float32Array>();
  const ins = await bounceInserts(p, RATE, frames, async () => { renderProject(new TsEngine(RATE), p, RATE, secs, 0.5, undefined, undefined, null, { tap }); return tap; }, null);
  return renderProject(new TsEngine(RATE), p, RATE, secs, 0.5, undefined, undefined, null, { back: (t) => ins.back.get(t) });
}
/** Peak and average of `beats` beats from beat `at` of the second time round. */
const heard = (x: Float32Array, at: number, beats: number) => {
  const beat = (60 / 118) * RATE, a = Math.round((8 + at) * beat) * 2, cut = x.subarray(a, a + Math.round(beats * beat) * 2);
  return measure({ l: cut.filter((_, i) => i % 2 === 0), r: cut.filter((_, i) => i % 2 === 1) });
};

test("the desk's Leveler does what the two compressor lessons send you to hear", async () => {
  const [plain, held] = await Promise.all([levelled(1, null), levelled(1, 5)]).then((all) => all.map((x) => heard(x, 1, 1)));
  expect(held!.rms).toBeLessThan(plain!.rms - 3);
  expect(held!.peak - held!.rms).toBeGreaterThan(plain!.peak - plain!.rms + 1);
  const softer = (p: Project): Project => ({ ...p, tracks: p.tracks.map((t, i) => (i === 5 ? { ...t, notes: t.notes.map((x, j) => (j % 2 ? { ...x, v: x.v / 4 } : x)) } : t)) });
  const apart = (x: Float32Array) => heard(x, 0, 0.2).rms - heard(x, 0.75, 0.2).rms;
  const [uneven, even] = (await Promise.all([levelled(5, null, softer), levelled(5, 5, softer)])).map(apart);
  expect(uneven!).toBeGreaterThan(3.5);
  expect(even!).toBeLessThan(uneven! * 0.6);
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
