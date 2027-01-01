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

// ---- level over time: the compressor lessons (#8432) ----
export interface Squeeze { /** dBFS. */ threshold: number; /** 4 is 4:1. */ ratio: number; attackMs: number; releaseMs: number }
/** Where a steady level comes out, in dB: untouched under the threshold, and over it 1 dB for each `ratio` dB in. */
export const squeezedTo = (db: number, c: Squeeze) => (db <= c.threshold ? db : c.threshold + (db - c.threshold) / c.ratio);
/** How fast the level reading falls between a wave's peaks, so that a bass note reads as one level and not as its wave. */
const HOLD_MS = 15;
const falls = (ms: number) => Math.exp(-1 / ((ms / 1000) * RATE));
/**
 * A plain compressor over one seamless loop: both sides read together and turned down together. `down` is how many dB it
 * takes off at each moment. The loop runs twice and the second time is kept, so its start knows what its end did.
 * The lessons' own small sum, not a device on the desk: ours is the Leveler, which has none of these four controls.
 */
export function squeeze(m: Mix, c: Squeeze): { mix: Mix; down: Float32Array } {
  const n = m.l.length, l = new Float32Array(n), r = new Float32Array(n), down = new Float32Array(n);
  const hold = falls(HOLD_MS), attack = falls(c.attackMs), release = falls(c.releaseMs);
  let level = 0, off = 0;
  for (let i = -n; i < n; i++) {
    const k = i < 0 ? i + n : i, a = m.l[k]!, b = m.r[k]!;
    level = Math.max(Math.abs(a), Math.abs(b), level * hold);
    const db = dbOf(level), want = db - squeezedTo(db, c);
    off = want + (off - want) * (want > off ? attack : release);
    if (i < 0) continue;
    const g = gainOf(-off);
    l[k] = a * g; r[k] = b * g; down[k] = off;
  }
  return { mix: { l, r }, down };
}

/** The demo bass's twelve notes, as shares of the loop, and how long each is held. */
export const BASS_HITS: readonly number[] = [0, 0.75, 1.5, 2, 2.75, 3.5, 4, 4.75, 5.5, 6, 6.75, 7.5].map((b) => b / 8);
const HELD = 0.2 / 8;
/** How far below the first note each is, in dB: a hand that doesn't pluck evenly. Made for the lesson: the demo's bass is even. */
export const HAND: readonly number[] = [0, -9, -3, -12, -5, -10, 0, -8, -2, -11, -6, -4];
/** The bass as an uneven hand plays it: each note turned down by HAND, the change made in the 5 ms before it starts. */
export function uneven(bass: Float32Array): Float32Array<ArrayBuffer> {
  const n = bass.length >> 1, ramp = 0.005 * RATE, out = new Float32Array(bass.length);
  for (let h = 0; h < BASS_HITS.length; h++) {
    const from = Math.round(BASS_HITS[h]! * n), to = Math.round((BASS_HITS[h + 1] ?? 1) * n), g = gainOf(HAND[h]!), next = gainOf(HAND[(h + 1) % HAND.length]!);
    for (let i = from; i < to; i++) { const w = Math.max(0, 1 - (to - i) / ramp), k = g + (next - g) * w; out[i * 2] = bass[i * 2]! * k; out[i * 2 + 1] = bass[i * 2 + 1]! * k; }
  }
  return out;
}
/** Each bass note's average level while it is held, dBFS. */
export const noteLevels = (m: Mix): number[] => BASS_HITS.map((at) => {
  const a = Math.round(at * m.l.length), b = a + Math.round(HELD * m.l.length);
  return measure({ l: m.l.subarray(a, b), r: m.r.subarray(a, b) }).rms;
});
/** The loudest note over the quietest, in dB. */
export const noteSpread = (m: Mix) => { const all = noteLevels(m); return Math.max(...all) - Math.min(...all); };

// ---- a room: the reverb lesson (#8432) ----
/** The gain once round a loop `seconds` long that dies by 60 dB in `t60` seconds. */
export const roundGain = (seconds: number, t60: number) => 10 ** ((-3 * seconds) / t60);
/** How far down a reverb is after `seconds`, in dB. */
export const tailDb = (seconds: number, t60: number) => (-60 * seconds) / t60;
/** How far away a part stands against the distance where a room is as loud as the part itself: `send` is the reverb's level against the dry part, dB. */
export const farOff = (send: number) => gainOf(send);
/** Loops of eight different lengths in seconds, so their echoes never line up; the right side's are a little longer. */
const LOOPS = [0.0253, 0.0269, 0.029, 0.0307, 0.0322, 0.0338, 0.0353, 0.0367], PASSES = [0.0126, 0.01, 0.0077, 0.0051], WIDER = 0.0005;
/**
 * A part's reverb alone, one seamless loop, as loud as the part (so a send of 0 dB is as much reverb as part): eight
 * loops side by side, then four all-passes that thicken their echoes. Only 200 Hz to 6 kHz goes in, as a desk would send.
 */
export function roomed(part: Float32Array, t60: number): Mix {
  const n = part.length >> 1, out: Mix = { l: new Float32Array(n), r: new Float32Array(n) }, runIn = Math.ceil((t60 * RATE) / n) * n;
  const lo = 1 - Math.exp((-2 * Math.PI * 200) / RATE), hi = 1 - Math.exp((-2 * Math.PI * 6000) / RATE);
  [out.l, out.r].forEach((side, s) => {
    const loops = LOOPS.map((sec) => { const len = Math.round((sec + s * WIDER) * RATE); return { buf: new Float64Array(len), g: roundGain(len / RATE, t60), at: 0 }; });
    const passes = PASSES.map((sec) => ({ buf: new Float64Array(Math.round((sec + s * WIDER) * RATE)), at: 0 }));
    let low = 0, high = 0;
    for (let i = -runIn; i < n; i++) {
      const k = ((i % n) + n) % n, x = (part[k * 2]! + part[k * 2 + 1]!) / 2;
      low += (x - low) * lo; high += (x - low - high) * hi;
      let y = 0;
      for (const c of loops) { const was = c.buf[c.at]!; y += was; c.buf[c.at] = high + was * c.g; if (++c.at === c.buf.length) c.at = 0; }
      for (const p of passes) { const was = p.buf[p.at]!, inn = y + was * 0.5; p.buf[p.at] = inn; y = was - inn * 0.5; if (++p.at === p.buf.length) p.at = 0; }
      if (i >= 0) side[k] = y;
    }
  });
  return turned(out, 10 * Math.log10(Math.max(part.reduce((p, x) => p + x * x, 0) / part.length, 1e-18)) - measure(out).rms);
}
/** `wet` added under `dry` at `send` dB, `lateMs` after it. */
export function under(dry: Mix, wet: Mix, send: number, lateMs: number): Mix {
  const n = dry.l.length, late = Math.round((lateMs / 1000) * RATE), g = gainOf(send);
  return { l: dry.l.map((x, i) => x + g * wet.l[(i - late + n) % n]!), r: dry.r.map((x, i) => x + g * wet.r[(i - late + n) % n]!) };
}

// ---- echoes: the delay lesson (#8432) ----
/** Note lengths a delay can be set to, in beats. */
export const NOTES_LONG = { sixteenth: 0.25, eighth: 0.5, dotted: 0.75, quarter: 1 } as const;
/** A note length in milliseconds at a tempo. */
export const noteMs = (beats: number, bpm: number) => (60_000 / bpm) * beats;
/** How far each echo falls under the one before, dB, when `back` (0 to 1) of it is fed in again. */
export const echoStep = (back: number) => dbOf(back);
/** How many echoes until they are 60 dB under the first. */
export const echoesTo60 = (back: number) => (back <= 0 ? 1 : 1 + Math.floor(60 / -echoStep(back)));
/** A part's echoes alone, one seamless loop: the part `ms` late, and again each `ms` after that, `back` times as tall each time. */
export function echoed(part: Float32Array, ms: number, back: number): Mix {
  const n = part.length >> 1, d = Math.max(1, Math.round((ms / 1000) * RATE)), l = new Float32Array(n), r = new Float32Array(n);
  // the loop runs until what it still remembers of its start is gone; each round is written over the last
  const rounds = 1 + Math.ceil((echoesTo60(back) * d) / n);
  for (let i = 0; i < n * rounds; i++) {
    const k = i % n, was = (((i - d) % n) + n) % n;
    l[k] = part[was * 2]! + back * l[was]!; r[k] = part[was * 2 + 1]! + back * r[was]!;
  }
  return { l, r };
}

// ---- a bus: the glue lesson (#8432) ----
/** A mix turned down moment by moment by `down` dB, what a bus compressor does to each part in it. */
export const turnedBy = (m: Mix, down: Float32Array): Mix => ({ l: m.l.map((x, i) => x * gainOf(-down[i]!)), r: m.r.map((x, i) => x * gainOf(-down[i]!)) });
/** How far a compressor's hold swings over the loop, dB: its most less its least. */
export const swing = (down: Float32Array) => down.reduce((a, v) => Math.max(a, v), 0) - down.reduce((a, v) => Math.min(a, v), Infinity);

// ---- small speakers: the last lesson (#8432) ----
/** A phone's own speaker, roughly: almost nothing under 400 Hz, and one of it. */
export const PHONE = [band("lowCut", 400, 0, Math.SQRT1_2, 24)];
/** A part driven into a soft curve, as loud on average as it was. `drive` 0 leaves it alone; more adds harmonics, multiples of each note. */
export function driven(part: Float32Array, drive: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(part.length);
  if (drive <= 0) { out.set(part); return out; }
  const top = part.reduce((a, x) => Math.max(a, Math.abs(x)), 1e-9), push = gainOf(drive) / top;
  let was = 0, is = 0;
  for (let i = 0; i < part.length; i++) { out[i] = Math.tanh(part[i]! * push); was += part[i]! ** 2; is += out[i]! ** 2; }
  const g = Math.sqrt(was / Math.max(is, 1e-18));
  return out.map((x) => x * g);
}
/** How much of a spectrum's level is left through an EQ curve, dB. */
export const leftOf = (power: ArrayLike<number>, eqDb: ArrayLike<number>) =>
  10 * Math.log10(BANDS.reduce((s, _, i) => s + power[i]! * 10 ** (eqDb[i]! / 10), 0) / Math.max(BANDS.reduce((s, _, i) => s + power[i]!, 0), 1e-18));
/** A bass with its top taken off: nearly only the notes themselves, as a deep synth bass has them. */
export const roundBass = (bass: Float32Array) => Float32Array.from(shaped(bass, [band("highCut", 120, 0, Math.SQRT1_2, 24)]));
/** A mix as one phone speaker plays it: both sides added, and PHONE's curve. */
export function onPhone(m: Mix): Mix {
  const one = mono(m).l, both = new Float32Array(one.length * 2);
  one.forEach((x, i) => { both[i * 2] = both[i * 2 + 1] = x; });
  const out = shaped(both, PHONE), l = one.map((_, i) => out[i * 2]!);
  return { l, r: l };
}
