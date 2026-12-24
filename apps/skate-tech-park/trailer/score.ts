// The trailer's score, made from code: a lone bass and the sound of wheels under the opening, a garage band at 150 (drums,
// bass, a fuzz guitar, a surf lead with a shaking amp) from the drop, a stop while the board hangs in the air, and the band
// again, a step higher, once it is a rocket car. The board's own clacks, landings and grinds are laid where the sim says they
// happened (shoot.ts hands over what each frame showed). Timed by timeline.ts, like the picture.
import { mulberry32 } from "@rustybuns/util";
import { writeWav } from "../../../scripts/wav.ts";
import type { Seen } from "./stage.ts";
import { TIMELINE as T } from "./timeline.ts";

const SR = 48000, N = Math.round(T.length * SR), beat = 60 / T.bpm, bar = beat * 4;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export function score(file: string, seen: readonly Seen[]): number {
  const L = new Float32Array(N), R = new Float32Array(N), rnd = mulberry32(63), noise = () => rnd() * 2 - 1;
  /** Adds a sound: `f(seconds in)` for `len` seconds from `at`, panned -1..1. */
  const put = (at: number, len: number, pan: number, f: (t: number) => number) => {
    const from = Math.round(at * SR), n = Math.min(Math.round(len * SR), N - from), l = Math.sqrt((1 - pan) / 2), r = Math.sqrt((1 + pan) / 2);
    for (let i = 0; i < n; i++) { const s = f(i / SR) * Math.min(1, (n - i) / 240); L[from + i]! += s * l; R[from + i]! += s * r; }
  };
  const tone = (at: number, len: number, pan: number, gain: number, f: (t: number) => number, env: (t: number) => number) => {
    let ph = 0; put(at, len, pan, (t) => { ph += f(t) / SR; return Math.sin(2 * Math.PI * ph) * env(t) * gain; });
  };
  const hiss = (at: number, len: number, pan: number, gain: number, cut: number, decay: number) => {
    let lp = 0; put(at, len, pan, (t) => { const n = noise(); lp += (n - lp) * cut; return (n - lp) * gain * Math.exp(-t * decay); });
  };

  // --- the kit
  const kick = (at: number, g = 0.75) => { tone(at, 0.28, 0, g, (t) => 48 + 130 * Math.exp(-t * 45), (t) => Math.exp(-t * 13)); hiss(at, 0.02, 0, g * 0.3, 0.3, 200); };
  const snare = (at: number, g = 0.5) => { tone(at, 0.16, 0.05, g * 0.8, (t) => 185 + 60 * Math.exp(-t * 60), (t) => Math.exp(-t * 26)); hiss(at, 0.24, 0.05, g, 0.25, 19); };
  const hat = (at: number, g = 0.12, open = false) => hiss(at, open ? 0.3 : 0.06, 0.35, g, 0.75, open ? 11 : 65);
  const crash = (at: number, g = 0.3) => { hiss(at, 2, -0.3, g, 0.6, 2.6); hiss(at, 2, 0.4, g * 0.8, 0.7, 3); };
  const tom = (at: number, m: number, g = 0.5) => tone(at, 0.3, (m - 45) / 20, g, (t) => hz(m) * (1 + 0.5 * Math.exp(-t * 30)), (t) => Math.exp(-t * 11));

  // --- the guitars: strings plucked by the loop-of-noise way, then an amp
  const pluck = (at: number, midi: number, len: number, amp: (y: number, t: number) => number, pan: number, dull = 0.35) => {
    const loop = Float32Array.from({ length: Math.round(SR / hz(midi)) }, noise);
    let k = 0; put(at, len, pan, (t) => { const a = k++ % loop.length, b = (a + 1) % loop.length, y = loop[a]!; loop[a] = (y * (1 - dull) + loop[b]! * dull) * 0.9985; return amp(y, t); });
  };
  /** A power chord through fuzz: saws a hair apart, driven hard and rolled off. */
  const fuzz = (at: number, root: number, len: number, g: number, mute = false) => {
    for (const pan of [-0.75, 0.75]) {
      const f = [0, 7, 12].map((s) => hz(root + s) * (1 + pan * 0.003)), ph = f.map(() => rnd()); let lp = 0, lp2 = 0;
      put(at, len, pan, (t) => {
        let y = 0; f.forEach((h, i) => { ph[i] = (ph[i]! + h / SR) % 1; y += ph[i]! * 2 - 1; });
        y = Math.tanh(y * 2.6) * Math.exp(-t * (mute ? 22 : 1.4)); lp += (y - lp) * 0.3; lp2 += (lp - lp2) * 0.35; return lp2 * g;
      });
    }
  };
  const bass = (at: number, m: number, len: number, g = 0.5) => pluck(at, m, len, (y, t) => Math.tanh(y * 1.8) * g * Math.exp(-t * 1.5), 0, 0.5);
  const lead = (at: number, m: number, len: number, g = 0.32) => pluck(at, m, len + 0.25, (y, t) => Math.tanh(y * 1.5) * g * (0.72 + 0.28 * Math.sin(t * 2 * Math.PI * 7.5)) * Math.exp(-t * 1.2), -0.15, 0.22);

  // --- the opening: a bass figure alone, then toms up to the drop
  const RIFF = [[0, 40], [1.5, 40], [2, 43], [3, 45], [3.5, 43]] as const;
  for (let b = 0; b < 3; b++) for (const [at, m] of RIFF) bass(b * bar + at * beat, m, 0.5, 0.45 + b * 0.05);
  for (let k = 0; k < 8; k++) hat(bar + k * beat, 0.05 + k * 0.006);
  for (let k = 0; k < 8; k++) tom(T.drop - bar / 2 + k * beat / 4, 40 + k, 0.22 + k * 0.04);

  // --- the band: E G A C, a bar each
  const ROOTS = [40, 43, 45, 48];
  /** The surf tune, a bar at a time: [beat, beats, note]. */
  const TUNE: [number, number, number][][] = [
    [[0, 0.5, 76], [0.5, 0.5, 76], [1, 0.5, 79], [1.5, 1, 76], [2.5, 0.5, 74], [3, 1, 76]], [[0, 0.5, 74], [0.5, 0.5, 74], [1, 0.5, 79], [1.5, 1, 74], [2.5, 1.4, 71]],
    [[0, 0.5, 69], [0.5, 0.5, 72], [1, 0.5, 76], [1.5, 1, 81], [2.5, 0.5, 79], [3, 1, 76]], [[0, 0.5, 79], [0.5, 0.5, 76], [1, 1, 72], [2, 0.5, 74], [2.5, 0.5, 75], [3, 1, 76]],
  ];
  const band = (from: number, to: number, up: number, tune: (bar: number) => boolean) => {
    for (let b = 0, t0 = from; t0 < to - 0.01; b++, t0 += bar) {
      const root = ROOTS[b % 4]! + up, go = (at: number, f: (t: number) => void) => { const t = t0 + at * beat; if (t < to - 0.02) f(t); };
      if (b % 4 === 0) crash(t0, 0.26);
      for (const at of [0, 1.5, 2]) go(at, (t) => kick(t));
      for (const at of [1, 3]) go(at, (t) => snare(t));
      if (b % 4 === 3) for (const at of [3.25, 3.5, 3.75]) go(at, (t) => snare(t, 0.3));
      for (let k = 0; k < 8; k++) { go(k / 2, (t) => hat(t, k % 2 ? 0.09 : 0.13, k === 7)); go(k / 2, (t) => bass(t, root - 12 + (k === 7 ? 7 : 0), beat / 2 + 0.05, 0.42)); }
      for (const [at, len, mute] of [[0, 1, false], [1, 0.5, true], [1.5, 1, false], [2.5, 0.5, true], [3, 0.5, true], [3.5, 0.5, false]] as const) go(at, (t) => fuzz(t, root, len * beat, 0.13, mute));
      if (tune(b)) for (const [at, len, m] of TUNE[b % 4]!) go(at, (t) => lead(t, m + up, len * beat));
    }
  };
  band(T.drop, T.hush, 0, (b) => b >= 4);
  band(T.swap, T.title, 2, () => true);

  // --- the stop: everything rings off, then a jet winds up into the swap
  crash(T.hush, 0.22); kick(T.hush, 0.9); fuzz(T.hush, 40, 1.4, 0.14);
  const wind = T.swap - T.hush;
  { let lp = 0; put(T.hush + 0.3, wind - 0.3, 0, (t) => { const u = t / (wind - 0.3); lp += (noise() - lp) * (0.02 + 0.3 * u * u); return lp * 0.55 * u * u; }); }
  tone(T.hush + 0.3, wind - 0.3, 0, 0.12, (t) => 90 * 2 ** (t * 2.4), (t) => (t / wind) ** 2);
  // --- the swap: a boom, and the jets behind the band
  tone(T.swap, 1.2, 0, 0.8, (t) => 38 + 50 * Math.exp(-t * 18), (t) => Math.exp(-t * 4)); crash(T.swap, 0.35);
  { let lp = 0; put(T.swap, T.title - T.swap, 0, (t) => { lp += (noise() - lp) * 0.12; return lp * 0.16 * Math.exp(-t * 0.35); }); }

  // --- the title: one chord left to ring, and the tune's last word
  kick(T.title, 0.9); crash(T.title, 0.34); fuzz(T.title, 40, 4.4, 0.17); bass(T.title, 28, 4, 0.55);
  [[1, 0.5, 76], [1.5, 0.5, 79], [2, 1, 83], [3, 4, 88]].forEach(([at, len, m]) => lead(T.title + at! * beat, m!, len! * beat, 0.28));

  // --- the board itself: a clack off the tail, both trucks as it lands, steel while it grinds
  const clack = (at: number, g: number) => { tone(at, 0.07, 0, g, (t) => 900 + 500 * Math.exp(-t * 90), (t) => Math.exp(-t * 75)); hiss(at, 0.05, 0, g * 0.8, 0.5, 90); };
  for (let i = 1; i < seen.length; i++) {
    const a = seen[i - 1]!, b = seen[i]!, at = i / T.fps, quiet = at < T.drop || (at >= T.hush && at < T.swap) ? 1.3 : 0.8;
    if (at >= T.title) break;
    if (b.air && !a.air) clack(at, 0.42 * quiet);
    if (!b.air && a.air) { clack(at, 0.34 * quiet); clack(at + 0.035, 0.26 * quiet); tone(at, 0.15, 0, 0.3 * quiet, () => 75, (t) => Math.exp(-t * 26)); }
    if (b.grind) { let lp = 0; put(at, 1 / T.fps + 0.005, 0.1, (t) => { const n = noise(); lp += (n - lp) * 0.4; return (n - lp) * 0.13 * quiet * (0.7 + 0.3 * Math.sin((at + t) * 2 * Math.PI * 2300)); }); }
    else if (!b.air && at < T.drop) { let lp = 0; put(at, 1 / T.fps + 0.005, 0, () => { lp += (noise() - lp) * 0.09; return lp * 0.3; }); } // the wheels, before the band
  }

  // --- the room: three short echoes across the stereo field
  for (const [ms, g] of [[67, 0.14], [113, 0.1], [181, 0.07]] as const) {
    const d = Math.round(ms * SR / 1000);
    for (let i = N - 1; i >= d; i--) { const l = L[i]!, r = R[i]!; L[i] = l + R[i - d]! * g; R[i] = r + L[i - d]! * g; }
  }
  return writeWav(file, L, R, SR);
}
