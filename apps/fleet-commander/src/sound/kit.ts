// Every sound in the game as a recipe: plain arithmetic into a buffer of samples, no Web Audio and no files. The page
// renders the lot once in a worker (kit-worker.ts) and then only plays buffers, so a big battle costs a few nodes a
// shot, and a test can render one without a sound card.
//
// The feel is a hull you are inside of. Nothing here is bright: a gun is felt through the deck, a shield hit is a ring,
// a hull hit is a thud with metal in it, and a ship breaking up takes its time.
import { mulberry32 } from "@rustybuns/util";

/** Samples a second. Nothing here has anything to say above 12 kHz. */
export const RATE = 24_000;
const TAU = Math.PI * 2;
type Buf = Float32Array<ArrayBuffer>;
type Rand = () => number;

const buf = (seconds: number): Buf => new Float32Array(Math.ceil(seconds * RATE));
/** Up over `up` seconds, then dying away with a time constant of `fall`. */
const env = (t: number, up: number, fall: number) => (t < 0 ? 0 : Math.min(1, t / up) * Math.exp(-Math.max(0, t - up) / fall));

/** A sine whose pitch falls from `f0` to `f1` with time constant `drop`: a thump. `grit` bends it toward a growl. */
function thump(o: Buf, at: number, vol: number, f0: number, f1: number, drop: number, fall: number, grit = 0, up = 0.002) {
  let ph = 0;
  for (let i = Math.floor(at * RATE); i < o.length; i++) {
    const t = i / RATE - at, e = env(t, up, fall);
    if (t > up && e < 0.0005) break;
    ph += (f1 + (f0 - f1) * Math.exp(-t / drop)) / RATE;
    const s = Math.sin(TAU * ph);
    o[i]! += vol * e * (grit ? Math.tanh(s * (1 + grit * 4)) : s);
  }
}

/** Noise through a two-pole filter whose cutoff slides from `f0` to `f1`. `band`: the middle of it, not all below. */
function rush(o: Buf, r: Rand, at: number, vol: number, f0: number, f1: number, slide: number, up: number, fall: number, band = false, q = 0.8) {
  let a = 0, b = 0;
  for (let i = Math.floor(at * RATE); i < o.length; i++) {
    const t = i / RATE - at, e = env(t, up, fall);
    if (t > up && e < 0.0005) break;
    const g = Math.tan((Math.PI * Math.min(0.45 * RATE, f1 + (f0 - f1) * Math.exp(-t / slide))) / RATE), k = 1 / q, d = 1 / (1 + g * (g + k));
    const x = r() * 2 - 1 - b, v1 = d * a + g * d * x, v2 = b + g * v1;
    a = 2 * v1 - a; b = 2 * v2 - b;
    o[i]! += vol * e * (band ? v1 : v2);
  }
}

/** Struck metal: sines that don't sit in tune with each other, the high ones gone first. */
function metal(o: Buf, r: Rand, at: number, vol: number, partials: readonly number[], fall: number, up = 0.002, bend = 0) {
  partials.forEach((f, n) => {
    const f1 = f * (1 + (r() - 0.5) * 0.03), long = fall / (1 + n * 0.45);
    let ph = r();
    for (let i = Math.floor(at * RATE); i < o.length; i++) {
      const t = i / RATE - at, e = env(t, up, long);
      if (t > up && e < 0.0005) break;
      ph += (f1 * (1 + bend * t)) / RATE;
      o[i]! += (vol / (1 + n * 0.6)) * e * Math.sin(TAU * ph);
    }
  });
}

/** Down a radio: only the middle of the voice band, and clipped. */
function radio(o: Buf) {
  let lo = 0, hi = 0;
  for (let i = 0; i < o.length; i++) { lo += (o[i]! - lo) * 0.42; hi += (lo - hi) * 0.13; o[i] = Math.tanh((lo - hi) * 3.2) * 0.6; }
}

const HULL = [61, 97, 149, 233, 391], GLASS = [294, 443, 667, 1003], BELL = [55, 110.6, 163, 232, 329, 466];
/** Radio clicks, tones and squelch are quieter than guns by nature; `loud` is each sound's level in the mix. */
interface Recipe { seconds: number; takes: number; loud: number; make(o: Buf, r: Rand): void }
const recipe = (seconds: number, takes: number, loud: number, make: Recipe["make"]): Recipe => ({ seconds, takes, loud, make });

export const KIT = {
  // ---- guns: ours are tight and electric, theirs slower and rough
  "bolt.navy": recipe(0.7, 4, 0.5, (o, r) => { thump(o, 0, 0.9, 190 + r() * 30, 48, 0.035, 0.11); rush(o, r, 0, 0.8, 2600, 380, 0.04, 0.001, 0.06, true, 1.6); metal(o, r, 0.01, 0.12, [410, 617], 0.12); }),
  "bolt.rim": recipe(0.9, 4, 0.55, (o, r) => { thump(o, 0, 0.8, 105 + r() * 15, 36, 0.09, 0.19, 1, 0.012); rush(o, r, 0, 0.7, 700, 130, 0.12, 0.012, 0.16); rush(o, r, 0.05, 0.25, 420, 160, 0.1, 0.02, 0.12, true, 3); }),
  "gun.navy": recipe(0.22, 3, 0.2, (o, r) => { thump(o, 0, 0.5, 330 + r() * 60, 130, 0.02, 0.035); rush(o, r, 0, 0.5, 2400, 700, 0.02, 0.001, 0.025, true, 1.4); }),
  "gun.rim": recipe(0.26, 3, 0.2, (o, r) => { thump(o, 0, 0.6, 190 + r() * 40, 80, 0.04, 0.05, 1, 0.004); rush(o, r, 0, 0.4, 900, 300, 0.03, 0.004, 0.04); }),
  pdc: recipe(0.5, 3, 0.2, (o, r) => { for (let i = 0; i < 9; i++) { const at = i * 0.043 + r() * 0.008; thump(o, at, 0.5, 170, 70, 0.012, 0.018); rush(o, r, at, 0.5, 1100, 400, 0.01, 0.001, 0.014); } }),
  rake: recipe(1.8, 2, 0.6, (o, r) => { thump(o, 0, 0.9, 120, 30, 0.12, 0.4, 0.3); rush(o, r, 0.05, 0.5, 900, 90, 0.4, 0.03, 0.45); rush(o, r, 0.5, 0.35, 160, 60, 0.4, 0.2, 0.4); }),
  // ---- being hit: a shield rings, a hull thuds
  shield: recipe(1.5, 3, 0.32, (o, r) => { metal(o, r, 0, 0.42, GLASS, 0.42, 0.012, -0.05); metal(o, r, 0.004, 0.3, GLASS.map((f) => f * 1.011), 0.4, 0.02, -0.05); thump(o, 0, 0.3, 90, 60, 0.05, 0.1); }),
  hull: recipe(1.7, 4, 0.6, (o, r) => { thump(o, 0, 1, 95, 34, 0.05, 0.2, 0.4); rush(o, r, 0, 0.6, 900, 120, 0.06, 0.001, 0.1); metal(o, r, 0.008, 0.3, HULL, 0.45); }),
  torp: recipe(2.6, 3, 0.8, (o, r) => { thump(o, 0, 1.1, 130, 26, 0.09, 0.5, 0.6); rush(o, r, 0, 0.9, 2200, 70, 0.16, 0.002, 0.4); metal(o, r, 0.05, 0.28, HULL, 0.8, 0.01, -0.04); }),
  // ---- dying
  pop: recipe(0.8, 4, 0.34, (o, r) => { thump(o, 0, 0.7, 160, 48, 0.04, 0.09); rush(o, r, 0, 0.9, 1500, 160, 0.08, 0.002, 0.13); }),
  break: recipe(2.8, 3, 0.75, (o, r) => { for (const at of [0, 0.22 + r() * 0.1, 0.5]) { thump(o, at, 0.8, 120, 32, 0.07, 0.3, 0.5); rush(o, r, at, 0.7, 1300, 90, 0.14, 0.002, 0.3); } metal(o, r, 0.1, 0.25, HULL, 0.8, 0.05, -0.08); }),
  // A capital ship: blasts walking down her, her back going (long metal, sagging), then the magazine, then nothing much.
  breakup: recipe(7, 2, 1, (o, r) => {
    for (let i = 0; i < 6; i++) { const at = i * 0.24 + r() * 0.08; thump(o, at, 0.5 + i * 0.05, 110, 34, 0.06, 0.25, 0.4); rush(o, r, at, 0.45, 1100, 110, 0.1, 0.002, 0.24); }
    metal(o, r, 0.4, 0.34, [73, 118, 171, 262], 1.5, 0.5, -0.1); metal(o, r, 0.9, 0.2, [139, 223, 347], 1.1, 0.4, -0.13);
    thump(o, 1.55, 1.6, 92, 21, 0.2, 1.3, 0.7); rush(o, r, 1.55, 1.2, 1800, 55, 0.3, 0.004, 1.1);
    for (let i = 0; i < 9; i++) { const at = 2.4 + r() * 3.2; metal(o, r, at, 0.07 * (1 - (at - 2.4) / 4), [180 + r() * 240, 510 + r() * 200], 0.2); }
  }),
  // A warhead in the open: a crack, the air gone out of it, and then the floor.
  nuke: recipe(7, 1, 1, (o, r) => { rush(o, r, 0, 0.9, 6000, 900, 0.02, 0.001, 0.03); thump(o, 0.16, 1.7, 80, 18, 0.35, 1.9, 0.6, 0.02); rush(o, r, 0.16, 1.1, 900, 45, 0.5, 0.03, 1.5); }),
  dark: recipe(2.6, 1, 0.45, (o, r) => { let ph = 0; for (let i = 0; i < o.length; i++) { const t = i / RATE; ph += (28 + 92 * Math.exp(-t / 0.7)) / RATE; o[i]! += 0.7 * Math.min(1, t * 20) * Math.exp(-t / 0.8) * Math.tanh(2 * Math.sin(TAU * ph)); } rush(o, r, 0, 0.12, 1200, 200, 0.6, 0.05, 0.6, true, 2); }),
  // ---- coming and going
  jump: recipe(2.6, 2, 0.8, (o, r) => { rush(o, r, 0, 0.5, 90, 700, 0.18, 0.28, 0.03); thump(o, 0.3, 1.3, 150, 24, 0.12, 0.6, 0.4); rush(o, r, 0.3, 0.7, 1800, 80, 0.12, 0.002, 0.4); metal(o, r, 0.32, 0.16, HULL, 0.9); }),
  launch: recipe(1.7, 3, 0.45, (o, r) => { metal(o, r, 0, 0.4, [118, 187, 301], 0.1); thump(o, 0, 0.6, 100, 46, 0.03, 0.08); rush(o, r, 0.08, 0.8, 140, 620, 0.35, 0.18, 0.4); thump(o, 0.08, 0.4, 44, 74, 0.4, 0.4, 0.5, 0.12); }),
  flyby: recipe(1.8, 3, 0.4, (o, r) => { rush(o, r, 0, 1, 520, 170, 0.75, 0.75, 0.24, true, 1.8); thump(o, 0, 0.4, 104, 62, 0.8, 0.25, 0.8, 0.75); }),
  // ---- the bridge: a key, an answer, a carrier wave that stops, a horn behind a bulkhead
  click: recipe(0.1, 2, 0.24, (o, r) => { rush(o, r, 0, 1, 1900, 900, 0.01, 0.001, 0.008, true, 2); rush(o, r, 0.045, 0.6, 1300, 800, 0.01, 0.001, 0.007, true, 2); }),
  ack: recipe(0.34, 2, 0.17, (o, r) => { for (let i = 0; i < 0.17 * RATE; i++) o[i]! += 0.55 * Math.sin((TAU * (i < 0.08 * RATE ? 466 : 415) * i) / RATE); rush(o, r, 0, 0.35, 1500, 1500, 1, 0.004, 0.2); for (let i = Math.floor(0.2 * RATE); i < o.length; i++) o[i] = 0; radio(o); rush(o, r, 0.2, 0.3, 1200, 700, 0.02, 0.001, 0.02, true); }),
  winglost: recipe(1.3, 1, 0.26, (o, r) => { let ph = 0; for (let i = 0; i < 0.78 * RATE; i++) { const t = i / RATE; ph += (392 - 85 * t) / RATE; o[i]! += 0.5 * Math.sin(TAU * ph) * (r() < 0.004 + t * 0.02 ? 0 : 1); } rush(o, r, 0, 0.7, 1500, 1200, 1, 0.01, 0.5); for (let i = Math.floor(0.78 * RATE); i < o.length; i++) o[i] = 0; radio(o); }),
  alarm: recipe(2.7, 1, 0.4, (o) => {
    for (const at of [0, 0.85, 1.7]) {
      let ph = 0, low = 0;
      for (let i = Math.floor(at * RATE), end = i + 0.62 * RATE; i < Math.min(end, o.length); i++) { const t = i / RATE - at; ph += 185 / RATE; low += (Math.tanh(3 * Math.sin(TAU * ph)) + 0.6 * Math.tanh(3 * Math.sin(TAU * ph * 1.189)) - low) * 0.16; o[i]! += low * Math.min(1, t * 30, (0.62 - t) * 9) * 0.6; }
    }
  }),
  // ---- the score: a struck thing far below, a heart, a lamp calling
  toll: recipe(7, 1, 0.6, (o, r) => { metal(o, r, 0, 0.6, BELL, 2.6, 0.006); thump(o, 0, 0.8, 70, 36.7, 0.06, 1.1); rush(o, r, 0, 0.2, 500, 80, 0.1, 0.004, 0.3); }),
  pulse: recipe(1.3, 1, 0.5, (o) => { thump(o, 0, 1, 66, 36.7, 0.05, 0.16, 0.2, 0.008); thump(o, 0.27, 0.55, 60, 36.7, 0.05, 0.14, 0.2, 0.008); }),
  ping: recipe(2.4, 1, 0.14, (o) => { for (const [at, vol] of [[0, 1], [0.42, 0.28], [0.84, 0.09]] as const) for (let i = Math.floor(at * RATE); i < o.length; i++) { const t = i / RATE - at; o[i]! += vol * env(t, 0.02, 0.16) * (Math.sin(TAU * 587.3 * t) + 0.2 * Math.sin(TAU * 1176 * t)); } }),
  // ---- a chase at long range: a heavy slug let go, a beam held, and a shield that gives like deep water
  heat: recipe(3.4, 3, 0.9, (o, r) => { thump(o, 0, 1.2, 74, 23, 0.14, 0.85, 0.5, 0.012); rush(o, r, 0, 0.7, 620, 60, 0.3, 0.02, 0.7); rush(o, r, 0.2, 0.3, 200, 70, 0.8, 0.3, 0.8); metal(o, r, 0.03, 0.14, HULL.slice(0, 3), 1.1, 0.03, -0.03); }),
  // An iron rod thrown down the length of a ship: the rails let go all at once, and she rings from it. What comes after is the other end.
  rail: recipe(3.2, 3, 0.95, (o, r) => { rush(o, r, 0, 1, 5200, 700, 0.03, 0.001, 0.035); thump(o, 0, 1.5, 150, 25, 0.06, 0.6, 0.7, 0.002); metal(o, r, 0.012, 0.3, [61, 97, 158, 241], 1.1, 0.004, -0.05); rush(o, r, 0.04, 0.5, 900, 60, 0.4, 0.02, 0.6); }),
  // ---- the place itself: lightning in a cloud, the sun, and a mine that has noticed
  thunder: recipe(5, 3, 0.8, (o, r) => { for (const at of [0, 0.15, 0.42]) { rush(o, r, at, 0.8 - at, 6500, 1200, 0.03, 0.001, 0.05, true, 1.2); thump(o, at, 0.9 - at, 90, 24, 0.12, 0.8, 0.5, 0.01); } rush(o, r, 0.2, 0.55, 260, 45, 1.8, 0.2, 1.5); for (let i = 0; i < 7; i++) thump(o, 0.7 + r() * 2.6, 0.3 * r(), 60, 28, 0.2, 0.5, 0.3, 0.08); }),
  flare: recipe(9, 1, 0.5, (o, r) => { rush(o, r, 0, 0.7, 300, 5200, 2.4, 2.2, 3.2, true, 0.8); for (let i = 0; i < 46; i++) rush(o, r, 0.6 + r() * 6.4, 0.3 * r(), 3000 + r() * 3000, 1500, 0.03, 0.002, 0.03, true, 3); thump(o, 0, 0.5, 38, 31, 2, 3, 0.4, 1.4); }),
  wakes: recipe(1.6, 2, 0.4, (o, r) => { metal(o, r, 0, 0.4, [94, 151, 263], 0.35, 0.002); thump(o, 0, 0.6, 80, 41, 0.04, 0.14); metal(o, r, 0.34, 0.2, [94, 151], 0.3, 0.002); }),
  crack: recipe(5.5, 2, 0.95, (o, r) => { thump(o, 0, 1, 64, 21, 0.2, 1.2, 0.5, 0.02); rush(o, r, 0, 0.8, 480, 48, 0.5, 0.05, 1.4); for (let i = 0; i < 11; i++) { const at = 0.1 + r() * 2.6; thump(o, at, 0.35, 90 + r() * 40, 34, 0.05, 0.16, 0.5); rush(o, r, at, 0.3, 500 + r() * 300, 90, 0.08, 0.004, 0.2); } }),
  phase: recipe(4.2, 2, 0.55, (o) => { let a = 0, b = 0, c = 0; for (let i = 0; i < o.length; i++) { const t = i / RATE, e = Math.min(1, t / 0.5) * Math.min(1, Math.max(0, 4.1 - t) / 0.9); a += 55 / RATE; b += 82.6 / RATE; c += (110 + 2 * Math.sin(t * 9)) / RATE; o[i]! += e * (0.5 * Math.sin(TAU * a) + 0.3 * Math.tanh(2 * Math.sin(TAU * b)) + 0.22 * Math.sin(TAU * c) * (0.7 + 0.3 * Math.sin(t * 40))); } }),
  give: recipe(5, 3, 0.8, (o, r) => { let ph = 0, two = 0; for (let i = 0; i < o.length; i++) { const t = i / RATE, sway = Math.exp(-t * 0.5) * Math.cos(t * 2.3), e = Math.min(1, t / 0.12) * Math.exp(-t / 1.5); ph += (43 + 15 * sway) / RATE; two += (86 + 34 * sway) / RATE; o[i]! += e * (0.95 * Math.sin(TAU * ph) + 0.28 * Math.sin(TAU * two)); } rush(o, r, 0, 0.35, 260, 70, 0.5, 0.12, 0.9); }),
  // The shockwave gun: a crack, the floor going out from under you, and a low roll that shakes slower and slower as it goes away.
  boom: recipe(6, 3, 1, (o, r) => { rush(o, r, 0, 0.7, 3200, 260, 0.03, 0.001, 0.05); thump(o, 0, 1.5, 96, 19, 0.22, 1.1, 0.5, 0.004); thump(o, 0.11, 0.9, 70, 24, 0.16, 0.7, 0.4, 0.01); let ph = 0; for (let i = 0; i < o.length; i++) { const t = i / RATE; ph += (4 + 9 * Math.exp(-t / 1.1)) / RATE; o[i]! *= 1 - 0.55 * Math.min(1, t / 0.25) * (0.5 + 0.5 * Math.sin(TAU * ph)); } rush(o, r, 0.12, 0.75, 240, 42, 1.4, 0.1, 1.6); }),
} as const satisfies Record<string, Recipe>;

export type Kind = keyof typeof KIT;
export const KINDS = Object.keys(KIT) as Kind[];

/** One take of a sound: the same samples every time, its peak at 0.9, its ends silent. */
export function render(kind: Kind, take: number): Buf {
  const k: Recipe = KIT[kind], o = buf(k.seconds);
  k.make(o, mulberry32(KINDS.indexOf(kind) * 101 + take * 7919 + 1));
  let peak = 0;
  for (const v of o) peak = Math.max(peak, Math.abs(v));
  const up = peak ? 0.9 / peak : 0, tail = Math.min(o.length, Math.floor(0.03 * RATE));
  for (let i = 0; i < o.length; i++) o[i]! *= up * Math.min(1, (o.length - 1 - i) / tail);
  return o;
}
