// The numbers behind the Sound and mixing figures (#8185): four parts of the desk's demo song mixed as the desk mixes
// them (its pan law, its Shape EQ), and what a meter, an ear and a mono speaker make of the result. No DOM and no
// engine: mix-song.ts renders the parts, mix-bench.ts plays them. test/mix-maths.test.ts checks this file.
import { obj, type Of } from "@rustybuns/util/guard";
import { Fft } from "../../engine/linear.ts";
import { response, TsEq, type EqBand, type EqDoc } from "../../engine/eq.ts";
import { samples } from "./samples.ts";

export const RATE = 48_000;
/** The four parts, and the desk tracks each one is (presets.ts KIT). */
export const PARTS = [
  { id: "drums", words: "Drums", tracks: [0, 1, 2, 3, 4] },
  { id: "bass", words: "Bass", tracks: [5] },
  { id: "keys", words: "Keys", tracks: [6] },
  { id: "pad", words: "Pad", tracks: [7] },
] as const;
export type PartId = (typeof PARTS)[number]["id"];
/** One loop of each part, interleaved stereo at RATE. All four are the same length. */
export const Stems = obj({ drums: samples, bass: samples, keys: samples, pad: samples });
export type Stems = Of<typeof Stems>;

export const gainOf = (db: number) => 10 ** (db / 20);
export const dbOf = (gain: number) => 20 * Math.log10(Math.max(gain, 1e-9));

/** The desk's pan law, its two gains: constant power, so 0.707 (−3 dB) each side in the middle and 1 hard over. */
export function panGains(pan: number): [number, number] {
  const a = ((pan + 1) * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
}

export interface Strip { db: number; pan?: number; eq?: EqDoc; /** The right side this many milliseconds late: the widening trick. */ lateMs?: number }
export interface Mix { l: Float32Array; r: Float32Array }

/** Frames played before a loop's start so an EQ's memory is as it would be mid-song. */
const RUN_IN = 4800;
/** One loop of a part through the desk's Shape, seamless. */
export function shaped(part: Float32Array, doc: EqDoc): Float64Array {
  const n = part.length, pre = Math.min(RUN_IN * 2, n), buf = new Float64Array(n + pre);
  buf.set(part.subarray(n - pre)); buf.set(part, pre);
  const eq = new TsEq(RATE);
  eq.set(doc); eq.reset();
  eq.insert(buf, buf.length >> 1);
  return buf.subarray(pre);
}

/** The parts through their strips into one stereo mix. A part with no strip is out. The stems sit in the middle, so a pan works from there. */
export function mixdown(stems: Stems, strips: Partial<Record<PartId, Strip>>): Mix {
  const n = stems.drums.length >> 1, l = new Float32Array(n), r = new Float32Array(n);
  for (const { id } of PARTS) {
    const s = strips[id];
    if (!s) continue;
    const src = s.eq?.some(Boolean) ? shaped(stems[id], s.eq) : stems[id], g = gainOf(s.db) * Math.SQRT2, [pl, pr] = panGains(s.pan ?? 0);
    const late = Math.round(((s.lateMs ?? 0) / 1000) * RATE) % n;
    for (let i = 0; i < n; i++) {
      l[i]! += src[i * 2]! * g * pl;
      r[i]! += src[((i - late + n) % n) * 2 + 1]! * g * pr;
    }
  }
  return { l, r };
}

/** Both sides turned by the same amount. */
export const turned = (m: Mix, db: number): Mix => { const g = gainOf(db); return { l: m.l.map((x) => x * g), r: m.r.map((x) => x * g) }; };
/** One speaker: the average of the two sides, on both. */
export function mono(m: Mix): Mix { const s = m.l.map((x, i) => (x + m.r[i]!) / 2); return { l: s, r: s }; }
/** What a converter does past full scale: flat tops. `over` is the share of moments that hit it. */
export function clipped(m: Mix): { mix: Mix; over: number } {
  let hit = 0;
  for (let i = 0; i < m.l.length; i++) if (Math.abs(m.l[i]!) > 1 || Math.abs(m.r[i]!) > 1) hit++;
  const cut = (x: Float32Array) => x.map((v) => Math.min(1, Math.max(-1, v)));
  return { mix: { l: cut(m.l), r: cut(m.r) }, over: hit / m.l.length };
}

/** Peak and RMS in dBFS (a full-scale square is 0 for both), and how alike the two sides are: 1 the same, 0 unrelated, −1 opposite. */
export function measure(m: Mix): { peak: number; rms: number; alike: number } {
  let pk = 0, ll = 0, rr = 0, lr = 0;
  for (let i = 0; i < m.l.length; i++) {
    const a = m.l[i]!, b = m.r[i]!;
    pk = Math.max(pk, Math.abs(a), Math.abs(b));
    ll += a * a; rr += b * b; lr += a * b;
  }
  return { peak: dbOf(pk), rms: 10 * Math.log10(Math.max((ll + rr) / (2 * m.l.length), 1e-18)), alike: ll && rr ? lr / Math.sqrt(ll * rr) : 0 };
}

// ---- frequency ----
/** Sixth-octave bands from 20 Hz to 20 kHz: each one's middle. */
export const BANDS: readonly number[] = Array.from({ length: 60 }, (_, i) => 20 * 2 ** ((i + 0.5) / 6));
const N = 16384;
/** The average power of a part in each of BANDS over its loop (a full-scale sine is 0.5). */
export function spectrum(part: Float32Array): Float64Array {
  const n = part.length >> 1, fft = new Fft(N), re = new Float64Array(N), im = new Float64Array(N), bins = new Float64Array(N / 2);
  const hop = N / 2, times = Math.max(1, Math.ceil(n / hop));
  let win = 0;
  for (let i = 0; i < N; i++) win += (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)) ** 2;
  for (let k = 0; k < times; k++) {
    for (let i = 0; i < N; i++) {
      const j = (k * hop + i) % n, w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
      re[i] = ((part[j * 2]! + part[j * 2 + 1]!) / 2) * w; im[i] = 0;
    }
    fft.run(re, im);
    for (let b = 1; b < N / 2; b++) bins[b]! += (2 * (re[b]! ** 2 + im[b]! ** 2)) / (N * win * times);
  }
  // a band takes the share of each bin that falls inside it: the low bands are narrower than a bin
  const hz = RATE / N;
  return Float64Array.from(BANDS, (f) => {
    const lo = f * 2 ** (-1 / 12) / hz, hi = f * 2 ** (1 / 12) / hz;
    let p = 0;
    for (let b = Math.max(1, Math.floor(lo + 0.5)); b - 0.5 < hi && b < N / 2; b++) p += bins[b]! * Math.max(0, Math.min(hi, b + 0.5) - Math.max(lo, b - 0.5));
    return p;
  });
}

/** An EQ's gain in dB at each of `freqs` (the desk's own response, eq.ts). */
export const curve = (doc: EqDoc, freqs: readonly number[] = BANDS) => response(doc, RATE, freqs).db;
export const band = (kind: EqBand["kind"], f: number, g = 0, q = Math.SQRT1_2, slope = 12): EqBand => ({ kind, f, g, q, slope, on: true });

/**
 * A-weighting (IEC 61672): how much less a quiet tone at `f` counts than one at 1 kHz, in dB. A rough stand-in for the
 * ear at low volume; at high volume the ear is flatter than this.
 */
export function aWeight(f: number): number {
  const s = f * f, r = (12194 ** 2 * s * s) / ((s + 20.6 ** 2) * Math.sqrt((s + 107.7 ** 2) * (s + 737.9 ** 2)) * (s + 12194 ** 2));
  return 20 * Math.log10(r) + 2;
}
/** How loud a spectrum is to the ear, in dB: its bands' power added up, A-weighted, through an EQ curve if given. */
export const loudness = (power: ArrayLike<number>, eqDb?: ArrayLike<number>) =>
  10 * Math.log10(Math.max(BANDS.reduce((s, f, i) => s + power[i]! * 10 ** ((aWeight(f) + (eqDb?.[i] ?? 0)) / 10), 0), 1e-18));

const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
/** The piano note nearest to `f` (A4 is 440 Hz). */
export function noteName(f: number): string { const m = Math.round(69 + 12 * Math.log2(f / 440)); return `${NOTES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`; }

/** The ring planted in the keys for the "EQ to cut" lesson: a narrow bump someone has to find. */
export const RING = band("bell", 640, 12, 5);
/** Fine steps to look for what is left of a bump. */
const FINE = Array.from({ length: 400 }, (_, i) => 200 * 2 ** (i / 80));
/** How far the ring and your bell together still are from flat, 200 Hz to 6 kHz: the biggest bump and the deepest hole, in dB. */
export function ringLeft(cut: EqBand): { bump: number; hole: number } {
  const both = curve([RING, cut], FINE);
  return { bump: Math.max(0, ...both), hole: Math.min(0, ...both) };
}
