// The trailer's score, made from code: a heartbeat and a low drone while the torch goes by, a campfire band (plucked
// guitar, bass, stamps and claps, a whistled tune) from the cut to daylight, a stop for the find, two low notes for
// Bigfoot, the band again for the friends, and a last chord under the title. Timed by timeline.ts, like the picture.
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
/** A plucked string (Karplus-Strong): a burst of noise going round a loop as long as the note, duller each time. */
function pluck(at: number, midi: number, gain: number, pan = 0, len = 1.6, dull = 0.5): void {
  const loop = Float32Array.from({ length: Math.round(SR / hz(midi)) }, () => rnd() * 2 - 1);
  for (let k = 0; k < 2; k++) for (let i = 0; i < loop.length; i++) loop[i] = (loop[i]! + loop[(i + 1) % loop.length]!) / 2;
  put(at, len, pan, (_, i) => { const a = i % loop.length, b = (a + 1) % loop.length, y = loop[a]!; loop[a] = (y * (1 - dull) + loop[b]! * dull) * 0.997; return y * gain; });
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

// --- the night: a heart that quickens, a drone, crickets, and strings climbing until the cut
function night(from: number, to: number, heart: (t: number) => number, climb: number): void {
  for (let t = from; t < to - 0.1; t += heart(t)) { thump(t, 0.5, 42); thump(t + 0.17, 0.3, 40); }
  const len = to - from, up = (t: number) => (t / len) ** 2;
  for (const [m, pan] of [[38, 0], [38.12, -0.5], [45, 0.5], [39, 0.2]] as const) sine(from, len, 0.07, pan, () => hz(m), (t) => Math.min(1, t * 2) * (m === 39 ? up(t) : 1));
  for (const m of [74, 75, 81]) for (const pan of [-0.6, 0.6]) sine(from, len, climb, pan, (t) => hz(m + pan * 0.1) * 2 ** (up(t) * 5 / 12) * (1 + 0.004 * Math.sin(t * 40)), up);
  for (let t = from + 0.2; t < to - 0.3; t += 0.7) for (let k = 0; k < 3; k++) sine(t + k * 0.055, 0.04, 0.018, 0.7, () => 4300, (x) => Math.sin(Math.PI * x / 0.04));
}
night(0, T.day, (t) => 1 - 0.09 * t, 0.028);
night(T.dark, T.found, () => 0.5, 0.05);

// --- the band
const CHORDS = [[50, 57, 62, 66, 69], [45, 52, 57, 61, 64], [47, 54, 59, 62, 66], [43, 50, 55, 59, 67]]; // D A Bm G
const BASS = [38, 33, 35, 31];
/** The tune, a bar at a time: [beat, beats, note]. */
const TUNE: [number, number, number][][] = [
  [[0, 0.5, 81], [0.5, 0.5, 78], [1, 1, 81], [2, 0.5, 83], [2.5, 1.2, 81]], [[0, 0.5, 76], [0.5, 0.5, 78], [1, 1, 76], [2, 1.6, 73]],
  [[0, 0.5, 74], [0.5, 0.5, 76], [1, 1, 78], [2, 0.5, 81], [2.5, 1.2, 78]], [[0, 0.5, 79], [0.5, 0.5, 78], [1, 0.5, 76], [1.5, 0.5, 74], [2, 1.7, 76]],
];
function strum(at: number, chord: number[], gain: number, down = true): void {
  (down ? chord : [...chord].reverse().slice(0, 3)).forEach((m, i) => pluck(at + i * 0.011, m, gain, (i - 2) * 0.22, 1.3));
}
function band(from: number, to: number, tune: (bar: number) => boolean): void {
  for (let b = 0, t0 = from; t0 < to - 0.01; b++, t0 += bar) {
    const c = CHORDS[b % 4]!, root = BASS[b % 4]!, go = (at: number, f: () => void) => { if (t0 + at * beat < to - 0.05) f(); };
    for (const [at, down, g] of [[0, true, 0.2], [1, true, 0.13], [1.5, false, 0.11], [2.5, false, 0.12], [3, true, 0.15], [3.5, false, 0.1]] as const) go(at, () => strum(t0 + at * beat, c, g, down));
    for (const [at, m] of [[0, root], [1.5, root], [2, root + 7], [3, root + 12]] as const) go(at, () => pluck(t0 + at * beat, m, 0.42, 0, 0.7, 0.7));
    for (const at of [0, 2, 2.5]) go(at, () => thump(t0 + at * beat, 0.5));
    for (const at of [1, 3]) go(at, () => clap(t0 + at * beat, 0.75));
    for (let k = 0; k < 8; k++) go(k / 2, () => put(t0 + k / 2 * beat, 0.05, 0.4, (t) => (rnd() * 2 - 1) * 0.035 * (k % 2 ? 1 : 0.6) * Math.exp(-t * 70)));
    if (tune(b)) for (const [at, len, m] of TUNE[b % 4]!) go(at, () => whistle(t0 + at * beat, len * beat, m));
  }
}
band(T.day, T.dark - 1, (b) => b > 0);
// The chase: the bar before the dark is all stamps, twice as fast.
for (let k = 0; k < 8; k++) { thump(T.dark - 1 + k * 0.125, 0.3 + k * 0.03, 60); if (k % 2) clap(T.dark - 1 + k * 0.125, 0.3); }
band(T.friends, T.title, () => true);

// --- the hits: the cut to day, the find, Bigfoot, the title
function hit(at: number, gain: number): void {
  let lp = 0;
  thump(at, gain, 36); sine(at, 1.6, gain * 0.5, 0, () => 36.7, (t) => Math.exp(-t * 2.4));
  put(at, 1.4, 0, (t) => { lp += ((rnd() * 2 - 1) - lp) * 0.25; return lp * gain * 0.5 * Math.exp(-t * 4.5); });
}
hit(T.day, 0.6); hit(T.found, 0.9); hit(T.title, 0.6);
for (const m of [74, 75, 80, 81]) sine(T.found, 0.9, 0.09, m % 2 ? 0.5 : -0.5, () => hz(m), (t) => Math.exp(-t * 3.4)); // the jolt
/** A low horn: a few harmonics that open and shut. */
const horn = (at: number, len: number, midi: number, gain: number) => [1, 2, 3, 4, 5].forEach((h) => sine(at, len, gain / h, 0, () => hz(midi) * h, (t) => Math.min(1, t * 12) * Math.min(1, (len - t) * 6) * Math.exp(-(h - 1) * (0.25 + t))));
horn(T.bigfoot, 0.7, 38, 0.2); horn(T.bigfoot + 1, 1.3, 32, 0.23); thump(T.bigfoot, 0.6); thump(T.bigfoot + 1, 0.7);
// The title: the tune's last line, slower, over a chord left to ring.
strum(T.title, CHORDS[0]!, 0.3); pluck(T.title, 38, 0.5, 0, 3, 0.6);
for (const [at, len, m] of [[0.5, 0.45, 78], [1, 0.45, 81], [1.5, 0.95, 86], [2.5, 1.6, 81]] as const) whistle(T.title + at, len, m, 0.1);
strum(T.title + 2.5, [50, 57, 62, 66, 74], 0.26); strum(T.title + 3.5, [50, 57, 62, 66, 74], 0.12);

// --- a little brush on every other cut, so the picture and the band turn together
film.takes.reduce((at, t) => { if (at > T.day && at < T.dark) put(at - 0.12, 0.2, -0.3, (x) => (rnd() * 2 - 1) * 0.06 * Math.sin(Math.PI * x / 0.2)); return at + t.seconds; }, 0);

// --- the room: four short echoes across the stereo field
for (const [ms, g] of [[83, 0.2], [127, 0.16], [191, 0.12], [263, 0.08]] as const) {
  const d = Math.round(ms * SR / 1000);
  for (let i = N - 1; i >= d; i--) { const l = L[i]!, r = R[i]!; L[i] = l + R[i - d]! * g; R[i] = r + L[i - d]! * g; }
}
/** Writes the score to `file`. */
export const score = (file: string) => writeWav(file, L.slice(), R.slice(), SR);
if (import.meta.main) console.log(`score.wav, peak ${score(`${import.meta.dir}/out/score.wav`).toFixed(2)}`);
