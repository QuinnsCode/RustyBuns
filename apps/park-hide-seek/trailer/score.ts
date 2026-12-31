// The trailer's score, made from code: one tune on a nylon-string guitar, and a mystery that gets into it. The same
// notes are played all the way through and only the scale under them changes: major for the parks, minor as the shadows
// come in, weird for the bush that isn't one, weirder for the chase. A stop for the find, a tiptoe for Bigfoot, then the
// tune in major again for the friends, and one wrong note under the title. Timed by timeline.ts, like the picture. The
// strings, the room and the master are scripts/studio.ts.
import { SR, Tape, cymbal, filter, hands, hz, master, room, string, struck } from "../../../scripts/studio.ts";
import film from "./film.json";
import { TIMELINE as T } from "./timeline.ts";

const beat = 60 / T.bpm, bar = beat * 4;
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

/** Writes the score to `file`. Answers how loud it came out, in LUFS. */
export function score(file: string): number {
  const h = hands(63), { rnd, noise, lean } = h, tape = () => new Tape(T.length);
  const picked = tape(), sung = tape(), low = tape(), hits = tape(), shakes = tape(), bells = tape(), winds = tape(), night = tape();
  const near = (at: number, s = 0.005) => Math.max(0, at + lean(s));

  // --- the players
  /** A nylon string under a finger. `nail` is how much of the nail catches it. */
  const pluck = (to: Tape, at: number, midi: number, hard: number, { pan = 0, len = 2.4, nail = 0.35, ring = 3.4 } = {}) => {
    const f = hz(midi); to.lay(at, string(h, { hz: f, len, ring: ring * (220 / f) ** 0.25, top: 0.3 + 0.25 * nail, edge: nail * (0.6 + 0.6 * hard), where: 0.2 }), hard, pan);
    if (hard > 0.55) { const skin = filter(["band", 1900, 0.8]); to.put(at - 0.004, 0.02, pan, (t) => skin(noise()) * 0.1 * hard * Math.exp(-t * 260)); } // the finger on the wood
  };
  /** An upright bass: a fat string, a wooden box, and the finger pulling it off the board. */
  const upright = (at: number, midi: number, len: number, hard = 0.85) => { low.lay(near(at, 0.004), string(h, { hz: hz(midi + lean(0.03)), len, ring: 2.1, top: 0.16, edge: 0.3 + 0.12 * hard, where: 0.24 }), hard); const finger = filter(["band", 750, 0.8]); low.put(near(at, 0.002), 0.03, 0, (t) => finger(noise()) * 0.25 * hard * Math.exp(-t * 130)); };
  /** The box somebody sits on and drums: `edge` is a slap at its top corner, where the snare wire is. */
  const box = (at: number, hard: number, edge = false) => {
    let ph = 0; const wire = filter(["band", 3300, 0.6]), palm = filter(["low", 700]);
    hits.put(at, 0.34, edge ? 0.12 : -0.04, (t) => { ph += (edge ? 172 + 40 * Math.exp(-t * 50) : 58 + 52 * Math.exp(-t * 42)) / SR; return hard * (Math.sin(2 * Math.PI * ph) * Math.exp(-t * (edge ? 26 : 12)) * (edge ? 0.45 : 1) + palm(noise()) * 0.55 * Math.exp(-t * 75) + (edge ? wire(noise()) * (0.9 * Math.exp(-t * 34) + 0.4 * Math.exp(-t * 14)) : 0)); });
  };
  /** Six people clapping, near enough together. */
  const claps = (at: number, hard: number, people = 6) => { for (let k = 0; k < people; k++) { const palms = filter(["band", 1100 + rnd() * 1300, 1.1]), pan = (k / Math.max(1, people - 1) - 0.5) * 1.3, on = at + Math.max(-0.012, lean(0.007)); hits.put(on, 0.13, pan, (t) => palms(noise()) * hard * 1.5 * (Math.exp(-t * 95) + 0.22 * Math.exp(-t * 30)) * Math.min(1, t * 2500)); } };
  /** Seeds in a shaker: they slide, then land. */
  const shaker = (at: number, hard: number) => { const seeds = filter(["band", 6800, 0.7]); shakes.put(at - 0.03, 0.11, 0.42, (t) => seeds(noise()) * hard * (t < 0.03 ? (t / 0.03) ** 2 * 0.55 : Math.exp(-(t - 0.03) * 48))); };
  const JINGLE = cymbal(h, 0.5, 4200, 13000, 0.001), jingle = (at: number, hard: number) => { shakes.lay(at, JINGLE, hard * 0.5, -0.45); };
  /** Wooden bars, for tiptoes: a soft mallet, a tube underneath. */
  const wood = (at: number, midi: number, hard: number, pan = 0.35) => bells.put(near(at, 0.003), 0.6, pan, ((y) => (t: number) => y(t) * hard * Math.min(1, t * 1500))(struck(hz(midi), [[1, 1, 0.5], [3.98, 0.32, 0.12], [9.9, 0.12, 0.045]])));
  /** Little steel bars, for sunshine. */
  const steel = (at: number, midi: number, hard: number, pan = -0.3) => bells.put(near(at, 0.003), 1.8, pan, ((y) => (t: number) => y(t) * hard * Math.min(1, t * 3000))(struck(hz(midi), [[1, 0.8, 1.7], [2.76, 0.3, 0.7], [5.4, 0.18, 0.3], [8.9, 0.08, 0.12]])));
  /** Somebody whistling: a breath, a slide up to the note, and a shake that only comes once it is held. */
  const whistle = (at: number, len: number, midi: number, hard: number, pan = -0.12) => {
    const breath = filter(["band", hz(midi), 7]), on = near(at, 0.012); let ph = 0;
    winds.put(on, len + 0.07, pan, (t) => {
      const shake = Math.min(1, Math.max(0, t - 0.16) * 5) * 0.0085 * Math.sin(2 * Math.PI * 5.4 * t); ph += hz(midi) * (1 - 0.045 * Math.exp(-t * 26) + shake) / SR;
      const env = Math.min(1, t / 0.035) * Math.min(1, Math.max(0, (len + 0.07 - t) / 0.07)) * (0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, t / len)));
      return hard * env * (Math.sin(2 * Math.PI * ph) + 0.06 * Math.sin(4 * Math.PI * ph) + breath(noise()) * 0.55);
    });
  };
  /** A cartoon ghost: one wobbling note that slides up to `midi` and sinks away again. */
  const ghost = (at: number, len: number, midi: number, hard: number, pan = 0.3) => {
    let ph = 0; const air = filter(["band", hz(midi), 3]);
    winds.put(at, len, pan, (t) => { const u = t / len; ph += hz(midi - 7 + 7 * Math.sin(Math.PI * Math.min(1, u) ** 0.8) + 0.4 * Math.sin(t * 37) * Math.min(1, t * 4)) / SR; return hard * Math.sin(Math.PI * u) ** 1.3 * (Math.sin(2 * Math.PI * ph) + 0.22 * Math.sin(4 * Math.PI * ph) + 0.08 * Math.sin(6 * Math.PI * ph) + air(noise()) * 0.3); });
  };
  /** A reed the size of a drainpipe, for creeping: short, nasal, a little rude. */
  const reed = (at: number, len: number, midi: number, hard: number, pan = -0.25) => {
    let ph = 0; const f = hz(midi), nose = filter(["bell", 480, 2.2, 11]), mouth = filter(["bell", 1150, 2.5, 6]), soft = filter(["low", 2100, 0.7]);
    winds.put(near(at), len, pan, (t) => { ph += f * (1 - 0.03 * Math.exp(-t * 45) + 0.003 * Math.sin(t * 34)) / SR; const p = ph % 1, puff = p < 0.36 ? Math.sin(Math.PI * p / 0.36) ** 2 : 0; return soft(mouth(nose(puff - 0.18))) * hard * 0.3 * Math.min(1, t / 0.018) * Math.min(1, Math.max(0, (len - t) / 0.04)) + noise() * 0.003 * hard; }, 0.02);
  };
  /** Low brass, for something big standing up: it opens as it gets louder. */
  const horn = (at: number, len: number, midi: number, hard: number) => {
    for (const [cents, pan] of [[-5, -0.35], [4, 0.3], [0, 0]] as const) {
      const f = hz(midi) * 2 ** (cents / 1200), ph = Array.from({ length: 14 }, () => rnd());
      winds.put(at + rnd() * 0.012, len, pan, (t) => {
        const push = Math.min(1, t / 0.09) * Math.min(1, Math.max(0, (len - t) / 0.16)) * (0.75 + 0.25 * Math.min(1, t * 2.5)), slide = 1 - 0.06 * Math.exp(-t * 14); let y = 0;
        for (let k = 0; k < 14; k++) { ph[k] = (ph[k]! + f * (k + 1) * slide / SR) % 1; y += Math.sin(2 * Math.PI * ph[k]!) * Math.exp(-k * (0.95 - 0.68 * push)) * (k === 0 ? 0.8 : 1); }
        return y * push * hard * 0.4;
      });
    }
  };

  // --- what they play
  interface Bar { scale: number[]; b: number; /** Notes to a beat. */ quick: number; gain: number; home?: number; until?: number; /** Seconds of lag on the beat's second half: a limp. */ limp?: number }
  const arpeggio = (t0: number, { scale, b, quick, gain, home = D, until = 4, limp = 0 }: Bar) => {
    for (let k = 0; k < until * quick; k++) {
      const s = FINGERS[k % 8]!, thumb = s === 0, swing = quick === 4 && k % 2 ? 0.012 : 0;
      pluck(picked, near(t0 + k / quick * beat + (k % 2 ? limp : 0) + swing, k ? 0.006 : 0), note(scale, ROOTS[b % 4]! + STRINGS[s]!, home), gain * (thumb ? 1.3 : k % 4 ? 0.74 : 0.95) * (0.9 + rnd() * 0.2), { pan: -0.42 + (s - 2) * 0.1, len: thumb ? 2.8 : 1.9, nail: thumb ? 0.32 : 0.5 });
    }
  };
  /** The tune on the guitar out front. Every so often a note is reached from the one below it. */
  const lead = (t0: number, scale: number[], b: number, gain: number, home = D, until = 4) => TUNE[b % 4]!.forEach(([at, len, step], i) => {
    if (at >= until) return; const on = t0 + at * beat, m = note(scale, step + 7, home), hard = gain * (at % 1 ? 0.86 : 1) * (0.94 + rnd() * 0.12);
    if (len >= 1 && i > 1) { pluck(sung, on - 0.055, note(scale, step + 6, home), hard * 0.45, { pan: 0.12, len: 0.07, nail: 0.5 }); }
    pluck(sung, near(on, 0.006), m, hard, { pan: 0.12, len: len * beat + 0.9, nail: 0.78, ring: 3 });
  });
  const roll = (to: Tape, at: number, notes: number[], hard: number, gap = 0.026) => notes.forEach((m, i) => pluck(to, at + i * gap * (0.85 + rnd() * 0.3), m, hard * (0.85 + i * 0.03), { pan: (i - 2.5) * 0.16, len: 4.2, nail: 0.5, ring: 4.4 }));
  /** A strum across the four top strings, down or up, for the camp. */
  const strum = (at: number, scale: number[], b: number, hard: number, up: boolean) => { const chord = [4, 7, 9, 11].map((s) => note(scale, ROOTS[b % 4]! + s)); (up ? chord.reverse() : chord).forEach((m, i) => pluck(picked, near(at, 0.003) + i * 0.011, m, hard * (up ? 0.6 : 0.8), { pan: 0.5, len: up ? 0.22 : 0.42, nail: 0.75, ring: 1.6 })); };

  // --- the night: a heart, crickets, and the guitar on its own, far too cheerful for the dark
  const heart = (at: number, hard: number) => { for (const [d, g, f] of [[0, 1, 46], [0.17, 0.62, 52]] as const) { let ph = 0; const wall = filter(["low", 160]); hits.put(at + d, 0.3, 0, (t) => { ph += f * (1 + 0.5 * Math.exp(-t * 30)) / SR; return hard * g * (Math.sin(2 * Math.PI * ph) * Math.exp(-t * 15) * Math.min(1, t * 220) + wall(noise()) * 0.8 * Math.exp(-t * 40)); }); } };
  const crickets = (from: number, to: number, hard: number) => { for (const [f, pan, every, far] of [[4310, 0.75, 0.71, 1], [4620, -0.8, 0.93, 0.6], [3980, 0.35, 1.17, 0.35], [4450, -0.35, 1.61, 0.25]] as const) for (let t = from + rnd() * 0.5; t < to - 0.2; t += every * (0.92 + rnd() * 0.16)) for (let k = 0; k < 3; k++) night.put(t + k * 0.047, 0.034, pan, (x) => Math.sin(2 * Math.PI * f * x) * Math.sin(Math.PI * x / 0.034) ** 2 * 0.05 * far * hard * (1 - 0.2 * k)); };
  const wind = (from: number, to: number, hard: number) => { for (const pan of [-0.8, 0.8]) { const pines = filter(["band", 480, 0.6]), low = filter(["low", 900]), p = rnd() * 6; night.put(from, to - from, pan, (t) => low(pines(noise())) * hard * (0.6 + 0.4 * Math.sin(t * 0.9 + p)) * Math.min(1, t / 0.6) * Math.min(1, (to - from - t) / 0.12)); } };
  for (let t = 0; t < T.day - 0.1; t += 1 - 0.09 * t) heart(t, 0.6 + 0.03 * t);
  crickets(0, T.day - 0.1, 1); wind(0, T.day, 0.11);
  [0, 3, 1].forEach((b, i) => { if (i * bar < T.day - 0.1) arpeggio(i * bar, { scale: MAJOR, b, quick: 2, gain: 0.74 + i * 0.05 }); });
  // One low note leans in, unsure, before the light comes up.
  { let ph = 0; winds.put(T.day - bar, bar, 0, (t) => { const u = t / bar; ph += hz(45 + u * u * 1) / SR; return (Math.sin(2 * Math.PI * ph) + 0.4 * Math.sin(4 * Math.PI * ph)) * 0.16 * u * u; }, 0.02); }

  // --- the band: bright, then shadier a scene at a time
  type Mood = "major" | "minor" | "weird";
  const SCALE: Record<Mood, number[]> = { major: MAJOR, minor: MINOR, weird: WEIRD };
  const band = (t0: number, b: number, mood: Mood, { until = 4, camp = false, first = false }: { until?: number; camp?: boolean; first?: boolean } = {}) => {
    const scale = SCALE[mood], root = ROOTS[b % 4]!, bright = mood === "major";
    const each = (beats: number[], f: (at: number, i: number) => void) => beats.forEach((k, i) => { if (k < until) f(t0 + k * beat, i); });
    arpeggio(t0, { scale, b, quick: bright ? 4 : 2, gain: bright ? 0.36 : 0.52, until, limp: mood === "weird" ? 0.045 : 0 });
    lead(t0, scale, b, camp ? 0.86 : 0.92, D, until);
    // The bass bounces in major, and creeps about on every beat once it isn't.
    if (bright) each([0, 1.5, 2, 3, 3.5], (at, i) => upright(at, note(scale, root + [0, 0, 4, 7, 5][i]!, D - 12), i === 4 ? 0.2 : 0.55, i ? 0.72 : 0.95));
    else each([0, 1, 2, 3], (at, i) => { upright(at, note(scale, root + [0, 2, 4, 3][i]!, D - 12), 0.34, 0.86); wood(at + beat / 2, note(scale, root + [7, 9, 11, 10][i]!, D + 12), mood === "weird" ? 0.34 : 0.2); });
    if (mood === "weird") each([0, 1, 2, 3], (at, i) => reed(at, 0.2, note(scale, root + [7, 9, 11, 10][i]!, D - 12), 0.8));
    each(bright ? [0, 1.5, 2, 2.5] : [0, 2], (at, i) => box(near(at, i ? 0.004 : 0), (bright ? 0.9 : 0.62) * (i % 2 && bright ? 0.45 : 1)));
    each([1, 3], (at) => { box(near(at), bright ? 0.6 : 0.34, true); if (bright) claps(at, camp ? 0.62 : 0.34, camp ? 9 : 5); });
    each([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], (at, k) => shaker(near(at, 0.004) + (k % 2 ? 0.006 : 0), (bright ? 0.62 : 0.34) * (k % 2 ? 1 : 0.58)));
    if (bright && !first) each([1, 3], (at) => jingle(near(at), camp ? 0.5 : 0.25));
    // The steel bars answer the tune where it breathes.
    if (bright) each([3, 3.25, 3.5], (at, i) => steel(at, note(scale, root + 14 + [4, 2, 7][i]!, D), camp ? 0.2 : 0.13));
    if (camp) { each([0.5, 1.5, 2.5, 3.5], (at, i) => strum(at, scale, b, 0.42, i % 2 === 1)); for (const [at, len, step] of TUNE[b % 4]!) if (at < until) { whistle(t0 + at * beat, len * beat * 0.96, note(MAJOR, step + 14), 0.17); whistle(t0 + at * beat, len * beat * 0.96, note(MAJOR, step + 12), 0.075, 0.4); } }
  };
  const run = T.dark - 2; // the shot of Moss running
  const MOODS: Mood[] = ["major", "major", "major", "major", "minor", "minor", "minor", "weird", "weird"];
  MOODS.forEach((mood, b) => { const t0 = T.day + b * bar; if (t0 < run) band(t0, b, mood, { until: Math.min(4, (run - t0) / beat), first: b === 0 }); });
  // The last bright bar turns into the first dark one with four soft knocks.
  [0, 1, 2, 3].forEach((k) => box(T.day + 4 * bar - (4 - k) * beat / 4, 0.3 + k * 0.1, true));
  ghost(T.day + 6.6 * bar, 1.1, 74, 0.2); ghost(T.day + 7.6 * bar, 1.3, 77, 0.24, -0.3);

  // The chase: weirder, twice as fast, up a half step every half bar, on hand drums.
  const bongo = (at: number, hard: number, high: boolean) => { let ph = 0; const slap = filter(["band", high ? 2600 : 1500, 0.8]); hits.put(at, 0.22, high ? 0.45 : -0.35, (t) => { ph += (high ? 395 : 250) * (1 + 0.3 * Math.exp(-t * 70)) / SR; return hard * (Math.sin(2 * Math.PI * ph) * Math.exp(-t * (high ? 30 : 20)) + 0.3 * Math.sin(2 * Math.PI * ph * 1.6) * Math.exp(-t * 48) + slap(noise()) * 0.7 * Math.exp(-t * 170)); }); };
  for (let k = 0; k < 2; k++) {
    arpeggio(run + k, { scale: WEIRDER, b: 0, quick: 4, gain: 0.72, home: D + k, until: 2 });
    for (let e = 0; e < 8; e++) {
      const at = run + k + e * 0.125; bongo(near(at, 0.003), 0.42 + e * 0.02 + k * 0.08 + (e % 3 === 0 ? 0.16 : 0), e % 3 === 0); shaker(at, 0.4 + 0.2 * (e % 2));
      if (e % 2 === 0) { upright(at, D - 12 + k + [0, 6, 7, 6][e / 2]!, 0.2, 0.95); box(at, 0.62); reed(at, 0.1, D - 12 + k + [0, 6, 7, 6][e / 2]!, 0.7); }
    }
  }
  // The torch closing in: the guitar alone again, round and round four notes that don't belong together, quicker and higher.
  for (let t = T.dark, k = 0; t < T.found - 0.12; k++) {
    const p = (t - T.dark) / (T.found - T.dark);
    pluck(sung, near(t, 0.003), D + 12 + [0, 6, 11, 13, 11, 6][k % 6]! + Math.floor(p * 5), 0.62 + 0.36 * p, { pan: k % 2 ? 0.45 : -0.45, len: 1.1, nail: 0.5 + 0.3 * p });
    t += 0.25 - 0.17 * p;
  }
  for (let t = T.dark; t < T.found - 0.2; t += 0.5) heart(t, 0.72);
  crickets(T.dark, T.dark + 0.9, 0.7); // and then even they stop
  for (const [m, pan] of [[62, -0.5], [63, 0.5], [68, 0]] as const) { let ph = rnd(), ph2 = rnd(); winds.put(T.dark, T.found - T.dark - 0.06, pan, (t) => { const u = t / (T.found - T.dark); ph += hz(m + u) / SR; ph2 += hz(m + u + 0.08) / SR; return (Math.sin(2 * Math.PI * ph) + Math.sin(2 * Math.PI * ph2)) * 0.09 * u ** 1.8 * (0.75 + 0.25 * Math.sin(t * 40)); }, 0.02); }

  // --- the hits: the cut to day, the find, Bigfoot, the title
  const CRASH = cymbal(h, 2.4, 900, 12000, 0.006);
  const hit = (at: number, hard: number, bright = 0.3) => { let ph = 0; const gut = filter(["low", 420]); hits.put(at, 1.6, 0, (t) => { ph += (38 + 48 * Math.exp(-t * 22)) / SR; return hard * (Math.sin(2 * Math.PI * ph) * Math.exp(-t * 4.2) + gut(noise()) * 1.1 * Math.exp(-t * 13)); }); shakes.lay(at, CRASH, hard * bright); };
  hit(T.day, 0.75, 0.32); hit(T.found, 1.25, 0.3); hit(T.title, 0.7, 0.3);
  roll(sung, T.found, [38, 44, 50, 56, 59, 65], 1.05, 0.009); horn(T.found, 0.5, 32, 0.6); // the jolt: every string at once, on the wrong chord
  [68, 67, 66, 65].forEach((m, i) => wood(T.found + 0.75 + i * 0.125, m, 0.36)); // knees knocking
  horn(T.bigfoot, 0.72, 38, 0.8); horn(T.bigfoot + 1, 1.35, 32, 0.9); hit(T.bigfoot, 0.85, 0); hit(T.bigfoot + 1, 1, 0.12);
  [0, 1, 2, 3, 4, 6].forEach((step, i) => { const at = T.bigfoot + 0.25 + i * 0.25; pluck(sung, near(at), note(WEIRD, step), 0.72, { pan: -0.2, len: 0.24, nail: 0.5 }); wood(at, note(WEIRD, step, D + 24), 0.3); });
  ghost(T.bigfoot + 1.2, 1.2, 74, 0.24);

  // --- the friends: the mystery solved, everyone in
  [0, 1, 2, 3].forEach((k) => box(T.friends - (4 - k) * beat / 4, 0.34 + k * 0.12, true));
  for (let b = 0; b < (T.title - T.friends) / bar; b++) band(T.friends + b * bar, b ? 3 : 0, "major", { camp: true });
  // The title: the tune's last line, slower; the chord climbs, settles, and a last note says it isn't quite over.
  roll(picked, T.title, [38, 50, 57, 62, 66, 69], 0.9); upright(T.title, 38, 2.4, 1);
  for (const [at, m] of [[0.5, 66], [1, 69], [1.5, 74], [2.5, 69]] as const) { pluck(sung, near(T.title + at), m, 0.86, { pan: 0.12, len: 2.6, nail: 0.55 }); whistle(T.title + at, at === 1.5 ? 0.92 : 0.44, m + 12, 0.13); steel(T.title + at, m + 12, 0.12); }
  roll(picked, T.title + 2.5, [38, 45, 50, 57, 62, 66], 0.78, 0.085); upright(T.title + 2.5, 38, 2.3, 0.8); crickets(T.title + 1.5, T.length - 0.3, 0.5);
  wood(T.title + 3.75, 80, 0.26); pluck(sung, T.title + 3.75, 68, 0.62, { pan: 0.3, len: 1.2, nail: 0.4 });

  // --- a little brush on every other cut, so the picture and the band turn together
  film.takes.reduce((at, t) => { if (at > T.day && at < T.dark) { const brush = filter(["band", 5200, 0.6]); shakes.put(at - 0.16, 0.24, -0.3, (x) => brush(noise()) * 0.3 * Math.sin(Math.PI * x / 0.24) ** 2); } return at + t.seconds; }, 0);

  // --- the mix: each guitar gets its wood, the drums their weight, and everyone the same clearing in the trees
  for (const g of [picked, sung]) g.eq(["high", 72], ["bell", 108, 2.4, 4], ["bell", 205, 1.8, 3], ["bell", 410, 2, -2], ["bell", 2600, 0.7, 5], ["shelfHigh", 5200, 0.7, 4], ["low", 13000, 0.7]);
  picked.wide(1.25).squash({ over: -16, ratio: 2, attack: 0.015, make: 1.5 }); sung.eq(["bell", 1500, 0.8, 1.5]).squash({ over: -14, ratio: 2.5, attack: 0.02, make: 2 });
  low.eq(["bell", 92, 1.2, 3], ["bell", 230, 1, 2], ["low", 2600, 0.7]).squash({ over: -16, ratio: 3.5, attack: 0.014, make: 3 }).drive((x) => Math.tanh(x * 1.5) / 1.3);
  hits.squash({ over: -10, ratio: 2.5, attack: 0.012, release: 0.1, make: 1 });
  const mix = tape().add(picked, 0.48).add(sung, 0.54).add(low, 0.4).add(hits, 0.78).add(shakes, 1).add(bells, 0.75).add(winds, 0.5).add(night, 1.7);
  const near2 = tape().add(picked, 0.3).add(sung, 0.32).add(hits, 0.2).add(low, 0.06).add(shakes, 0.16).add(bells, 0.34).add(winds, 0.42).add(night, 0.3);
  // Out in the dark the clearing is wide; by day it is close.
  const far = near2.copy().ride((t) => t < T.day || t >= T.dark && t < T.friends || t >= T.title ? 1 : 0.18);
  mix.add(room(near2, { seconds: 0.75, dark: 4200, size: 0.8, before: 0.008 }), 0.62).add(room(far, { seconds: 2.3, dark: 3300, size: 1.5, before: 0.03 }), 0.5);
  mix.eq(["high", 34], ["shelfHigh", 7000, 0.7, 2]).squash({ over: -14, ratio: 1.8, attack: 0.03, release: 0.2, make: 2 }).drive((x) => Math.tanh(x * 1.05) / 1.03);
  return master(file, mix, { lufs: -14 });
}
if (import.meta.main) console.log(`score.wav, ${score(`${import.meta.dir}/out/score.wav`).toFixed(1)} LUFS`);
