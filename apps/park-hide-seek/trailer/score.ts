// The trailer's score, made from code: one tune on a nylon-string guitar, and a mystery that gets into it. The same
// notes are played all the way through and only the scale under them changes: major for the parks, minor as the shadows
// come in, weird for the bush that isn't one, weirder for the chase. A stop for the find, a tiptoe for Bigfoot, then the
// tune in major again for the friends, and one wrong note under the title. Timed by timeline.ts, like the picture.
import { mulberry32 } from "@rustybuns/util";
import { writeWav } from "../../../scripts/wav.ts";
import film from "./film.json";
import { TIMELINE as T } from "./timeline.ts";

const SR = 48000, N = T.length * SR, beat = 60 / T.bpm, bar = beat * 4;
const L = new Float32Array(N), R = new Float32Array(N), rnd = mulberry32(63);
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Adds a sound: `f(seconds in)` for `len` seconds from `at`, panned -1..1. */
function put(at: number, len: number, pan: number, f: (t: number, i: number) => number): void {
  const from = Math.round(at * SR), n = Math.min(Math.round(len * SR), N - from), l = Math.sqrt((1 - pan) / 2), r = Math.sqrt((1 + pan) / 2);
  for (let i = 0; i < n; i++) { const s = f(i / SR, i) * Math.min(1, (n - i) / 480); L[from + i]! += s * l; R[from + i]! += s * r; }
}
/** One bump of a guitar's wooden body: rings at `f` when the string shakes it. */
function wood(f: number, q: number): (x: number) => number {
  const w = 2 * Math.PI * f / SR, a = Math.sin(w) / (2 * q), a0 = 1 + a, b1 = 2 * Math.cos(w) / a0, b2 = (1 - a) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = a / a0 * (x - x2) + b1 * y1 - b2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
/**
 * A nylon string (Karplus-Strong): a soft burst of noise going round a loop as long as the note, duller each time, heard
 * through the guitar's body. `ring` is how long it takes to die away; `soft` 0..1 is how much flesh is on the finger.
 */
function pluck(at: number, midi: number, gain: number, pan = 0, ring = 2.2, soft = 0.62): void {
  const period = SR / hz(midi), size = Math.floor(period - 0.8), part = period - size - 0.5, tune = (1 - part) / (1 + part);
  let lp = 0;
  const burst = Float32Array.from({ length: size * 2 }, () => (lp += (rnd() * 2 - 1 - lp) * (1 - soft))).slice(size);
  // Plucked about a sixth of the way along, which takes out every sixth overtone: rounder, less like wire.
  const loop = burst.map((x, i) => x - burst[(i + size - Math.round(size / 6)) % size]!);
  const loud = Math.sqrt(loop.reduce((s, x) => s + x * x, 0) / size) || 1, keep = 10 ** (-3 * period / SR / (ring * 1.7));
  const low = wood(104, 4), mid = wood(212, 5), top = wood(430, 3);
  let last = 0, apX = 0, apY = 0;
  put(at, Math.min(ring, 3.5), pan, (t, i) => {
    const k = i % size, y = loop[k]!, dull = (y + last) / 2; last = y;
    apY = tune * dull + apX - tune * apY; apX = dull; loop[k] = apY * keep;
    const s = y / loud * Math.min(1, t * 700);
    return (s * 0.6 + low(s) * 0.9 + mid(s) * 0.8 + top(s) * 0.5) * gain * 0.42;
  });
}
const sine = (at: number, len: number, gain: number, pan: number, f: (t: number) => number, env: (t: number) => number) => {
  let ph = 0; put(at, len, pan, (t) => { ph += f(t) / SR; return Math.sin(2 * Math.PI * ph) * env(t) * gain; });
};
const thump = (at: number, gain: number, low = 48) => sine(at, 0.4, gain, 0, (t) => low * (1 + 2.2 * Math.exp(-t * 32)), (t) => Math.exp(-t * 9));
function clap(at: number, gain: number): void {
  let lp = 0, last = 0;
  put(at, 0.22, 0.15, (t) => { const n = rnd() * 2 - 1; lp += (n - lp) * 0.45; const hp = lp - last; last = lp; return hp * gain * (Math.exp(-t * 30) + 0.8 * Math.exp(-Math.abs(t - 0.012) * 260)); });
}
/** A whistle: nearly a pure tone, a little breath and a slow shake on held notes. */
const whistle = (at: number, len: number, midi: number, gain = 0.12) => sine(at, len + 0.08, gain, -0.1, (t) => hz(midi) * (1 - 0.03 * Math.exp(-t * 40)) * (1 + 0.006 * Math.sin(t * 36) * Math.min(1, t * 3)), (t) => Math.min(1, t * 40) * Math.min(1, Math.max(0, (len + 0.08 - t) * 14)));
/** Tiptoes: a dry wooden bar, struck once. */
const tock = (at: number, midi: number, gain: number, pan = 0.35) => { sine(at, 0.22, gain, pan, () => hz(midi), (t) => Math.exp(-t * 26)); sine(at, 0.08, gain * 0.4, pan, () => hz(midi) * 3.93, (t) => Math.exp(-t * 60)); };
/** A hand drum, for running. */
const bongo = (at: number, gain: number, high: boolean) => sine(at, 0.16, gain, high ? 0.4 : -0.3, (t) => (high ? 390 : 260) * (1 + 0.25 * Math.exp(-t * 60)), (t) => Math.exp(-t * 28));
/** A cartoon ghost: one wobbling note that slides up to `midi` and sinks away again. */
const ghost = (at: number, len: number, midi: number, gain: number, pan = 0.3) => sine(at, len, gain, pan, (t) => hz(midi - 7 + 7 * Math.sin(Math.PI * Math.min(1, t / len) ** 0.8) + 0.45 * Math.sin(t * 38)), (t) => Math.sin(Math.PI * t / len));

// --- the tune, in steps of a scale, so changing the scale changes its mood and nothing else
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 11], WEIRD = [0, 1, 3, 6, 7, 8, 11], WEIRDER = [0, 1, 3, 4, 6, 7, 9];
const D = 50;
const note = (scale: number[], step: number, home = D) => home + 12 * Math.floor(step / 7) + scale[((step % 7) + 7) % 7]!;
/** The chord under each bar, by the step it stands on: D A Bm G in major. */
const ROOTS = [0, -3, -2, -4];
/** The tune, a bar at a time: [beat, beats, step above the D over middle C]. */
const TUNE: [number, number, number][][] = [
  [[0, 0.5, 4], [0.5, 0.5, 2], [1, 1, 4], [2, 0.5, 5], [2.5, 1.2, 4]], [[0, 0.5, 1], [0.5, 0.5, 2], [1, 1, 1], [2, 1.6, -1]],
  [[0, 0.5, 0], [0.5, 0.5, 1], [1, 1, 2], [2, 0.5, 4], [2.5, 1.2, 2]], [[0, 0.5, 3], [0.5, 0.5, 2], [1, 0.5, 1], [1.5, 0.5, 0], [2, 1.7, 1]],
];
/** Which strings the fingers take, over and over: thumb, then up and back down the chord. */
const FINGERS = [0, 2, 3, 4, 3, 2, 1, 2], STRINGS = [0, 4, 7, 9, 11];
interface Bar { scale: number[]; b: number; /** Notes to a beat. */ quick: number; gain: number; home?: number; until?: number; /** Seconds of lag on the beat's second half: a limp. */ limp?: number }
function arpeggio(t0: number, { scale, b, quick, gain, home = D, until = 4, limp = 0 }: Bar): void {
  for (let k = 0; k < until * quick; k++) {
    const s = FINGERS[k % 8]!, thumb = s === 0;
    pluck(t0 + k / quick * beat + (k % 2 ? limp : 0) + rnd() * 0.006, note(scale, ROOTS[b % 4]! + STRINGS[s]!, home), gain * (thumb ? 1.35 : k % 4 ? 0.8 : 1), (s - 2) * 0.2, thumb ? 2.8 : 2);
  }
}
const lead = (t0: number, scale: number[], b: number, gain: number, home = D, until = 4) => {
  for (const [at, , step] of TUNE[b % 4]!) if (at < until) pluck(t0 + at * beat, note(scale, step + 7, home), gain, 0.12, 2.6, 0.45);
};
function roll(at: number, notes: number[], gain: number, gap = 0.028): void { notes.forEach((m, i) => pluck(at + i * gap, m, gain, (i - 2) * 0.18, 3.4)); }

// --- the night: a heart, crickets, and the guitar on its own, far too cheerful for the dark
for (let t = 0; t < T.day - 0.1; t += 1 - 0.09 * t) { thump(t, 0.24, 42); thump(t + 0.17, 0.14, 40); }
for (let t = 0.2; t < T.day - 0.3; t += 0.7) for (let k = 0; k < 3; k++) sine(t + k * 0.055, 0.04, 0.014, 0.7, () => 4300, (x) => Math.sin(Math.PI * x / 0.04));
[0, 3, 1].forEach((b, i) => arpeggio(i * bar, { scale: MAJOR, b, quick: 2, gain: 0.34 + i * 0.03 }));

// --- the band: bright, then shadier a scene at a time
type Mood = "major" | "minor" | "weird";
const SCALE: Record<Mood, number[]> = { major: MAJOR, minor: MINOR, weird: WEIRD };
function band(t0: number, b: number, mood: Mood, o: { until?: number; whistled?: boolean } = {}): void {
  const { until = 4, whistled = false } = o, scale = SCALE[mood], root = ROOTS[b % 4]!, bright = mood === "major";
  const each = (beats: number[], f: (at: number, i: number) => void) => beats.forEach((k, i) => { if (k < until) f(t0 + k * beat, i); });
  arpeggio(t0, { scale, b, quick: bright ? 4 : 2, gain: bright ? 0.13 : 0.2, until, limp: mood === "weird" ? 0.045 : 0 });
  lead(t0, scale, b, 0.34, D, until);
  // The bass bounces in major, and creeps about on every beat once it isn't.
  if (bright) each([0, 1.5, 2, 3], (at, i) => pluck(at, note(scale, root + [0, 0, 4, 7][i]!, D - 12), 0.4, 0, 0.8, 0.85));
  else each([0, 1, 2, 3], (at, i) => { pluck(at, note(scale, root + [0, 2, 4, 3][i]!, D - 12), 0.44, 0, 0.5, 0.85); tock(at + beat / 2, note(scale, root + [7, 9, 11, 10][i]!, D + 12), mood === "weird" ? 0.1 : 0.06); });
  each(bright ? [0, 2, 2.5] : [0, 2], (at) => thump(at, bright ? 0.45 : 0.36));
  each([1, 3], (at) => clap(at, bright ? 0.7 : 0.4));
  each([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], (at, k) => put(at, 0.05, 0.4, (t) => (rnd() * 2 - 1) * 0.03 * (k % 2 ? 1 : 0.6) * Math.exp(-t * 70)));
  if (whistled) for (const [at, len, step] of TUNE[b % 4]!) if (at < until) whistle(t0 + at * beat, len * beat, note(MAJOR, step + 14), 0.075);
}
const run = T.dark - 2; // the shot of Moss running
const MOODS: Mood[] = ["major", "major", "major", "major", "minor", "minor", "minor", "weird", "weird"];
MOODS.forEach((mood, b) => { const t0 = T.day + b * bar; if (t0 < run) band(t0, b, mood, { until: Math.min(4, (run - t0) / beat) }); });
ghost(T.day + 6.6 * bar, 1.1, 74, 0.05); ghost(T.day + 7.6 * bar, 1.3, 77, 0.07, -0.3);

// The chase: weirder, twice as fast, up a half step every half bar, on hand drums.
for (let h = 0; h < 2; h++) {
  arpeggio(run + h, { scale: WEIRDER, b: 0, quick: 4, gain: 0.27, home: D + h, until: 2 });
  for (let k = 0; k < 8; k++) { bongo(run + h + k * 0.125, 0.22 + k * 0.015, k % 3 === 0); if (k % 2 === 0) { pluck(run + h + k * 0.125, D - 12 + h + [0, 6, 7, 6][k / 2]!, 0.42, 0, 0.35, 0.85); thump(run + h + k * 0.125, 0.3, 56); } }
}
// The torch closing in: the guitar alone again, round and round four notes that don't belong together, quicker and higher.
for (let t = T.dark, k = 0; t < T.found - 0.12; k++) {
  const p = (t - T.dark) / (T.found - T.dark);
  pluck(t, D + 12 + [0, 6, 11, 13, 11, 6][k % 6]! + Math.floor(p * 5), 0.36 + 0.2 * p, k % 2 ? 0.4 : -0.4, 1.1, 0.5);
  t += 0.25 - 0.17 * p;
}
for (let t = T.dark; t < T.found - 0.2; t += 0.5) { thump(t, 0.3, 42); thump(t + 0.17, 0.18, 40); }

// --- the hits: the cut to day, the find, Bigfoot, the title
function hit(at: number, gain: number): void {
  let lp = 0;
  thump(at, gain, 36); sine(at, 1.6, gain * 0.5, 0, () => 36.7, (t) => Math.exp(-t * 2.4));
  put(at, 1.4, 0, (t) => { lp += ((rnd() * 2 - 1) - lp) * 0.25; return lp * gain * 0.5 * Math.exp(-t * 4.5); });
}
hit(T.day, 0.5); hit(T.found, 0.85); hit(T.title, 0.5);
roll(T.found, [38, 44, 50, 56, 59, 65], 0.42, 0.012); // the jolt: every string at once, on the wrong chord
[68, 67, 66, 65].forEach((m, i) => tock(T.found + 0.75 + i * 0.125, m, 0.12)); // knees knocking
/** A low horn: a few harmonics that open and shut. */
const horn = (at: number, len: number, midi: number, gain: number) => [1, 2, 3, 4, 5].forEach((h) => sine(at, len, gain / h, 0, () => hz(midi) * h, (t) => Math.min(1, t * 12) * Math.min(1, (len - t) * 6) * Math.exp(-(h - 1) * (0.25 + t))));
horn(T.bigfoot, 0.7, 38, 0.18); horn(T.bigfoot + 1, 1.3, 32, 0.2); thump(T.bigfoot, 0.6); thump(T.bigfoot + 1, 0.7);
[0, 1, 2, 3, 4, 6].forEach((step, i) => { const at = T.bigfoot + 0.25 + i * 0.25; pluck(at, note(WEIRD, step), 0.36, -0.2, 0.3, 0.7); tock(at, note(WEIRD, step, D + 24), 0.09); });
ghost(T.bigfoot + 1.2, 1.2, 74, 0.08);

// --- the friends: the mystery solved, everyone in
for (let b = 0; b < (T.title - T.friends) / bar; b++) band(T.friends + b * bar, b ? 3 : 0, "major", { whistled: true });
// The title: the tune's last line, slower; the chord climbs, settles, and a last note says it isn't quite over.
roll(T.title, [38, 50, 57, 62, 66, 69], 0.34);
for (const [at, m] of [[0.5, 66], [1, 69], [1.5, 74], [2.5, 69]] as const) { pluck(T.title + at, m, 0.34, 0.1, 3, 0.45); whistle(T.title + at, at === 1.5 ? 0.9 : 0.42, m + 12, 0.05); }
roll(T.title + 2.5, [38, 45, 50, 57, 62, 66], 0.3, 0.09);
tock(T.title + 3.75, 80, 0.07); pluck(T.title + 3.75, 68, 0.3, 0.3, 1.2);

// --- a little brush on every other cut, so the picture and the band turn together
film.takes.reduce((at, t) => { if (at > T.day && at < T.dark) put(at - 0.12, 0.2, -0.3, (x) => (rnd() * 2 - 1) * 0.06 * Math.sin(Math.PI * x / 0.2)); return at + t.seconds; }, 0);

// --- the room: four short echoes across the stereo field
for (const [ms, g] of [[83, 0.2], [127, 0.16], [191, 0.12], [263, 0.08]] as const) {
  const d = Math.round(ms * SR / 1000);
  for (let i = N - 1; i >= d; i--) { const l = L[i]!, r = R[i]!; L[i] = l + R[i - d]! * g; R[i] = r + L[i - d]! * g; }
}
/** Writes the score to `file`, driven a little so the guitar sits forward. */
export const score = (file: string) => writeWav(file, L.map((x) => x * 1.4), R.map((x) => x * 1.4), SR);
if (import.meta.main) console.log(`score.wav, peak ${score(`${import.meta.dir}/out/score.wav`).toFixed(2)}`);
