// The trailer's score, made from code. A clean guitar and a bass alone under the opening; a heavy band at 150 from the drop,
// everyone on one riff with the drums at half time; the tune, with an organ and a guitar through an envelope filter; two
// bars down low while strings open up through a phaser; the solo; a stop while the board hangs in the air; and the tune
// again on two guitars in harmony, a step higher, once it is a rocket car. Each part has its own stretch of the
// frequencies (the mix, at the bottom, says which), and what makes it wide cancels in mono, so a phone hears the same tune.
// The board's own clacks, landings and grinds are laid where the sim says they happened (shoot.ts hands over what each
// frame showed). Timed by timeline.ts, like the picture. The strings, the pedals, the room and the master are scripts/studio.ts.
import { type Eq, type Pluck, SR, Tape, bent, bowed, chorus, cymbal, echo, filter, follow, hands, hz, master, phaser, room, string, struck, wah, wheels } from "../../../scripts/studio.ts";
import film from "./film.json";
import type { Seen } from "./stage.ts";
import { TIMELINE as T } from "./timeline.ts";

const beat = 60 / T.bpm, bar = beat * 4;
/** Where the picture moves to another park, on a bar line: the band marks those with a crash. */
const MOVES = film.takes.reduce<{ at: number; name: string; on: number[] }>((m, { note, seconds }) => {
  const name = note.split(" ")[0]!;
  if (name !== m.name && Math.abs(m.at / bar - Math.round(m.at / bar)) < 0.01) m.on.push(m.at);
  return { at: m.at + seconds, name, on: m.on };
}, { at: 0, name: "", on: [] }).on;

/** A spring in a tin box: a note goes down it again and again, its low end arriving first, so it drips. */
function spring(dry: Tape): Tape {
  const wet = new Tape(dry.seconds);
  for (const [from, to, long] of [[dry.L, wet.R, 0.041], [dry.R, wet.L, 0.047]] as const) {
    const coils = new Float32Array(140), tail = new Float32Array(Math.round(long * SR)), low = filter(["low", 3600, 0.8]), high = filter(["high", 260]);
    for (let i = 0, k = 0; i < from.length; i++) {
      let x = high(from[i]!) + low(tail[k]!) * 0.66;
      // Seventy small steps that each hold the high notes back a little longer than the low.
      for (let c = 0; c < 140; c += 2) { const y = -0.62 * x + coils[c]!; coils[c] = coils[c + 1]!; coils[c + 1] = x + 0.62 * y; x = y; }
      tail[k] = x; k = k + 1 === tail.length ? 0 : k + 1; to[i] = x;
    }
  }
  return wet;
}

export function score(file: string, seen: readonly Seen[]): number {
  const h = hands(63), { rnd, noise } = h, tape = () => new Tape(T.length);
  const drums = tape(), air = tape(), low = tape(), left = tape(), right = tape(), surf = tape(), boom = tape(), board = tape();
  const highL = tape(), highR = tape(), clean = tape(), funk = tape(), keys = tape(), bows = tape(), solo = tape(), twin = tape();

  // --- the kit. `hard` is how hard it is hit: it changes the sound as well as the loudness.
  const near = (at: number, s = 0.004) => Math.max(0, at + h.lean(s));
  const kick = (at: number, hard = 1) => {
    let ph = 0; const skin = filter(["band", 3400, 0.9]), felt = filter(["low", 900]);
    drums.put(at, 0.42, 0, (t) => {
      ph += (47 + 95 * Math.exp(-t * 60) + 60 * Math.exp(-t * 260)) / SR;
      return hard * (Math.sin(2 * Math.PI * ph) * Math.exp(-t * 8.5) * 1.15 + felt(noise()) * Math.exp(-t * 70) * 0.7 + skin(noise()) * Math.exp(-t * 240) * 1.6 * hard);
    });
  };
  const snare = (at: number, hard = 1) => {
    const wires = filter(["band", 4300, 0.45]), crack = filter(["high", 2200]), shell = struck(186 + h.lean(1.5), [[1, 0.62, 0.17], [1.77, 0.36, 0.11], [2.4, 0.2, 0.07], [3.3, 0.12, 0.05]]);
    drums.put(at, 0.36, 0.04, (t) => hard * (shell(t) + wires(noise()) * (0.95 * Math.exp(-t * 17) + 0.5 * Math.exp(-t * 46)) * (0.5 + 0.5 * hard) + crack(noise()) * Math.exp(-t * 210) * 1.3 * hard));
  };
  const HATS = [0.055, 0.05, 0.07, 0.4].map((len) => cymbal(h, len * 2.2, 5200, 15000, 0.0004)), CRASH = [cymbal(h, 2.6, 520, 13500, 0.004), cymbal(h, 2.2, 700, 14500, 0.003)], RIDE = cymbal(h, 1.1, 2600, 13000, 0.0008);
  const hat = (at: number, hard = 0.6, open = false) => air.lay(at, HATS[open ? 3 : Math.floor(rnd() * 3)]!, hard * (open ? 0.5 : 0.62), 0.38);
  const crash = (at: number, hard = 1, side = 0) => { const s = side || (rnd() < 0.5 ? 1 : -1); air.lay(at, CRASH[s > 0 ? 0 : 1]!, hard * 0.95, s * 0.5); };
  const ride = (at: number, hard = 0.6) => { air.lay(at, RIDE, hard * 0.5, -0.42); };
  const tom = (at: number, m: number, hard = 0.8) => {
    let ph = 0; const f = hz(m), stick = filter(["band", 2600, 0.7]);
    drums.put(at, 0.5, Math.max(-0.7, Math.min(0.7, (50 - m) / 11)), (t) => { ph += f * (1 + 0.42 * Math.exp(-t * 26)) / SR; return hard * (Math.sin(2 * Math.PI * ph) * Math.exp(-t * 7.5) + 0.35 * Math.sin(2 * Math.PI * ph * 1.59) * Math.exp(-t * 15) + stick(noise()) * Math.exp(-t * 120) * 0.8); });
  };

  // --- the strings, before their amps
  const pick = (to: Tape, at: number, m: number, gain: number, p: Omit<Pluck, "hz">, bend = 0) => { to.lay(Math.max(0, at), string(h, { hz: hz(m + bend), ...p }), gain); };
  const bass = (at: number, m: number, len: number, hard = 0.8) => pick(low, near(at, 0.003), m, hard, { len: Math.max(0.09, len * 0.94), ring: 3.2, top: 0.5, edge: 0.55 + 0.25 * hard, where: 0.11 });
  /** A chord on each fuzz guitar, played twice by two different hands: strings down in turn, or up. `mute` is the heel of the hand on them. */
  const chord = (at: number, root: number, len: number, hard = 0.8, mute = false, up = false) => {
    for (const to of [left, right]) {
      const t0 = near(at, 0.005) + (to === left ? 0 : 0.004), strings = mute ? [0, 7] : [0, 7, 12, 19];
      (up ? [...strings].reverse() : strings).forEach((s, i) => pick(to, t0 + i * (up ? 0.005 : 0.007), root + s, hard * (s === 19 ? 0.5 : 1), mute ? { len: 0.13, ring: 0.28, top: 0.05, edge: 0.6 } : { len: len + 0.02, ring: 4, top: 0.9, edge: 0.75 }, h.lean(0.025)));
    }
  };
  const lead = (at: number, m: number, len: number, hard = 0.8, under = false) => {
    pick(surf, near(at, 0.005), m, hard, { len: len * 0.98 + 0.03, ring: 2.8, top: 0.75, edge: 0.9, where: 0.1 });
    if (under) pick(surf, near(at + 0.006, 0.005), m - 12, hard * 0.7, { len: len * 0.98 + 0.03, ring: 3, top: 0.7, edge: 0.8, where: 0.12 });
  };

  /** The high guitars: the same riff an octave up, two more takes, thinner. They sit above the fuzz, not on it. */
  const high = (at: number, notes: readonly number[], len: number, hard = 0.8) => { for (const to of [highL, highR]) notes.forEach((m, i) => pick(to, near(at, 0.006) + i * 0.006, m, hard, { len: len + 0.02, ring: 3.4, top: 1, edge: 0.8 }, h.lean(0.03))); };
  /** A clean guitar picked a string at a time, each note left to ring over the next. */
  const arp = (at: number, notes: readonly number[], hard: number) => notes.forEach((m, k) => pick(clean, near(at + k * beat / 2, 0.006), m, hard * (k % 4 ? 0.8 : 1), { len: beat * 2.6, ring: 3.2, top: 1.3, edge: 0.55, where: 0.2 }));
  /** Two muted strings, hit short: what the envelope filter speaks through. */
  const chop = (at: number, m: number, hard: number, len = 0.11) => { for (const k of [0, 5]) pick(funk, near(at, 0.004), m + k, hard, { len, ring: 1.2, top: 0.5, edge: 0.75 }); };
  const organ = (at: number, notes: readonly number[], len: number, g: number) => { for (const m of notes) keys.lay(at, wheels(hz(m), len, [0.5, 0.35, 0.9, 0.5, 0.16, 0.2]), g / notes.length); };
  const strings = (at: number, notes: readonly number[], len: number, g: number, rise = 0.25) => notes.forEach((m, i) => bows.lay(at, bowed(h, hz(m), Math.min(len, T.length - at), { rise }), g / Math.sqrt(notes.length), notes.length > 1 ? 0.7 * (2 * i / (notes.length - 1) - 1) : 0));
  /** A sung note on the lead guitar: `from` semitones below, pushed up to pitch in `by` seconds, then shaken once it has settled. */
  const sing = (to: Tape, at: number, m: number, len: number, hard = 0.9, from = 0, shake = len > 0.35 ? 0.28 : 0, pan = 0, by = 0.13) => {
    const t0 = Math.max(0, at), lasts = Math.min(len, T.length - t0);
    to.lay(t0, bent(string(h, { hz: hz(m), len: lasts * 1.1 + 0.1, ring: 6, top: 1.6, edge: 0.95, where: 0.12 }), lasts, (t) => (from ? -from * (1 - Math.min(1, t / by)) ** 2 : 0) + shake * Math.min(1, Math.max(0, t - 0.22) * 4) * Math.sin(2 * Math.PI * 5.6 * (t - 0.22))), hard, pan);
  };

  // --- the opening: a bass figure and a clean guitar, a little fuller each bar, then toms up to the drop
  /** The chord of each bar, spread for the clean guitar, the organ and the strings: E minor, G, A minor, C. */
  const SPREAD = [[52, 59, 64, 67, 71, 67, 64, 59], [55, 62, 67, 71, 74, 71, 67, 62], [57, 64, 69, 72, 76, 72, 69, 64], [60, 64, 67, 72, 76, 72, 67, 64]] as const;
  const HELD = [[64, 67, 71], [62, 67, 71], [64, 69, 72], [64, 67, 72]] as const, BOWS = [[76, 83, 88], [74, 83, 86], [76, 81, 88], [79, 84, 88]] as const;
  const RIFF = [[0, 40, 1.4], [1.5, 40, 0.45], [2, 43, 0.9], [3, 45, 0.45], [3.5, 43, 0.45]] as const, intro = Math.round(T.drop / bar);
  for (let b = 0; b < intro; b++) for (const [at, m, len] of RIFF) { const t = b * bar + at * beat; if (t < T.drop - 0.75 * beat) bass(t, m - 12, len * beat, 0.45 + b * 0.08); }
  for (let b = 0; b < intro; b++) arp(b * bar, SPREAD[[0, 1, 3][b % 3]!]!.slice(0, b === intro - 1 ? 5 : 8), 0.6 + b * 0.1);
  for (let k = 0; k < 4 * (intro - 1); k++) { const t = bar + k * beat; if (t < T.drop - bar / 2) hat(near(t), 0.12 + 0.02 * k); if (k % 2) snare(near(t), 0.06 + 0.015 * k); }
  strings(T.drop - bar, BOWS[3], bar - beat / 4, 0.5, bar * 0.8);
  // The toms stop half a beat short: the band lands in a hole, not on top of a roll.
  [43, 43, 47, 47, 50, 45].forEach((m, k) => tom(near(T.drop - bar / 2 + k * beat / 4, 0.003), m, 0.16 + k * 0.045));
  // The pick dragged down a string, into the drop.
  for (const to of [left, right]) { const scrape = filter(["band", 2100, 2.2]); let ph = 0; to.put(T.drop - beat, beat, 0, (t) => { const u = t / beat; ph += (900 - 560 * u) / SR; return scrape(noise() * (0.4 + 0.6 * Math.max(0, Math.sin(2 * Math.PI * ph)))) * 0.22 * u; }); }

  // --- the band: E G A C, a bar each
  const ROOTS = [40, 43, 45, 48];
  /** The riff, a bar at a time, bass and guitars together: [beat, beats, note]. The first two hits are chords, the rest single notes. */
  const LICK: [number, number, number][][] = [
    [[0, 0.7, 40], [0.75, 0.25, 40], [1, 0.5, 52], [1.5, 0.45, 50], [2, 0.5, 40], [2.5, 0.5, 43], [3, 0.5, 45], [3.5, 0.5, 43]],
    [[0, 0.7, 43], [0.75, 0.25, 43], [1, 0.5, 55], [1.5, 0.45, 50], [2, 0.5, 43], [2.5, 0.5, 47], [3, 0.5, 50], [3.5, 0.5, 47]],
    [[0, 0.7, 45], [0.75, 0.25, 45], [1, 0.5, 57], [1.5, 0.45, 55], [2, 0.5, 45], [2.5, 0.5, 48], [3, 0.5, 50], [3.5, 0.5, 48]],
    [[0, 0.7, 48], [0.75, 0.25, 48], [1, 0.5, 60], [1.5, 0.45, 55], [2, 0.5, 48], [2.5, 0.5, 50], [3, 0.5, 51], [3.5, 0.5, 52]],
  ];
  /** The solo, a bar at a time: [beat, beats, note, semitones it is bent up from]. */
  const SOLO: [number, number, number, number?][][] = [
    [[0, 1, 83, 2], [1, 0.25, 81], [1.25, 0.25, 79], [1.5, 1.25, 76], [2.75, 0.25, 79], [3, 0.25, 81], [3.25, 0.25, 79], [3.5, 0.5, 76]],
    [[0, 0.25, 74], [0.25, 0.25, 76], [0.5, 1, 79, 1], [1.5, 0.25, 81], [1.75, 0.25, 83], [2, 1.5, 86, 2], [3.5, 0.25, 83], [3.75, 0.25, 81]],
    [[0, 0.5, 84, 2], [0.5, 0.25, 81], [0.75, 0.25, 79], [1, 0.25, 81], [1.25, 0.25, 79], [1.5, 0.25, 76], [1.75, 0.25, 74], [2, 0.25, 76], [2.25, 0.25, 79], [2.5, 0.25, 81], [2.75, 0.25, 83], [3, 1, 88, 2]],
    [[0, 0.5, 88], [0.5, 0.25, 86], [0.75, 0.25, 84], [1, 0.5, 88, 2], [1.5, 0.25, 86], [1.75, 0.25, 84], [2, 0.5, 86], [2.5, 0.5, 87], [3, 1, 91, 3]],
  ];
  /** The note a third above `m` in E minor, for the second guitar. */
  const SCALE = [0, 2, 3, 5, 7, 8, 10], third = (m: number) => { const d = (m - 40 + 120) % 12, k = SCALE.findLastIndex((x) => x <= d), n = k + 2; return m - d + SCALE[n % 7]! + (n > 6 ? 12 : 0); };
  /** The surf tune, a bar at a time: [beat, beats, note]. */
  const TUNE: [number, number, number][][] = [
    [[0, 0.5, 76], [0.5, 0.5, 76], [1, 0.5, 79], [1.5, 1, 76], [2.5, 0.5, 74], [3, 1, 76]], [[0, 0.5, 74], [0.5, 0.5, 74], [1, 0.5, 79], [1.5, 1, 74], [2.5, 1.4, 71]],
    [[0, 0.5, 69], [0.5, 0.5, 72], [1, 0.5, 76], [1.5, 1, 81], [2.5, 0.5, 79], [3, 1, 76]], [[0, 0.5, 79], [0.5, 0.5, 76], [1, 1, 72], [2, 0.5, 74], [2.5, 0.5, 75], [3, 1, 76]],
  ];
  /** What a bar is for: everyone on the riff, the tune, everyone down low so the next one lands, the solo, or the tune in harmony. */
  type Part = "riff" | "tune" | "low" | "solo" | "twin";
  /** Fills: a drum's note or "s" for the snare, and the beat. The long one is in threes, against the band. */
  const FILLS: [number, "s" | number][][] = [
    [[3, "s"], [3.25, "s"], [3.5, 50], [3.75, 45]], [[2.5, "s"], [3, 52], [3.25, 50], [3.5, 47], [3.75, 43]],
    [[2, "s"], [2 + 1 / 3, 52], [2 + 2 / 3, 50], [3, "s"], [3 + 1 / 3, 45], [3 + 2 / 3, 41]],
    [[2.5, 50], [2.75, 47], [3, 45], [3.25, 41]], // up to a hole, out of the quiet bars
  ];
  const band = (t0: number, b: number, up: number, part: Part, fill = -1) => {
    const c = b % 4, root = ROOTS[c]! + up, on = (k: number) => t0 + k * beat, quiet = part === "low", heavy = part === "riff" || part === "solo", busy = fill >= 0 ? FILLS[fill]![0]![0] : 4;
    if (!quiet && (c === 0 || part === "twin" || part === "solo" && c === 2) || MOVES.some((m) => Math.abs(m - t0) < 0.02)) crash(t0, quiet ? 0.18 : c === 0 ? 1 : 0.8);
    // Half time under the riff and the solo: one great snare a bar, and the kick on the riff's own hits. Straight under the tune.
    for (const k of quiet ? [0] : heavy ? (c % 2 ? [0, 0.75, 1.5, 3, 3.5] : [0, 0.75, 1.5, 2.5, 3.5]) : c % 2 ? [0, 1.5, 2, 2.75] : [0, 1.5, 2.5]) if (k < busy) kick(k ? near(on(k)) : t0, quiet ? 0.3 : k ? 0.88 : 1.05);
    if (!quiet) for (const k of heavy ? [2] : [1, 3]) if (k < busy) snare(near(on(k) + 0.005), heavy ? 1.12 : 0.95 + rnd() * 0.08);
    if (!quiet) for (const k of heavy ? [1.25, 2.75, 3.25] : [0.75, 2.25]) if (k < busy && rnd() < 0.7) snare(near(on(k)), 0.13 + rnd() * 0.08); // the wires, barely touched
    if (fill >= 0) FILLS[fill]!.forEach(([k, what], i) => { const hard = (quiet ? 0.2 : 0.7) + i * 0.06 + rnd() * 0.08; if (what === "s") snare(near(on(k)), hard); else tom(near(on(k)), what, hard + 0.2); });
    if (quiet) for (const k of [0, 1.5, 2, 3.5]) tom(near(on(k)), k % 2 ? 45 : 41, 0.11 + c * 0.05);
    for (let k = 0; k < 8; k++) { const t = near(on(k / 2) - 0.002, 0.003), hard = (k % 2 ? 0.42 : 0.68) * (0.9 + rnd() * 0.2); if (k / 2 >= busy) continue; if (part === "solo" || part === "twin") ride(t, hard * 1.15); else if (quiet) { if (k % 2 === 0) hat(t, 0.13); } else if (!heavy) hat(t, hard, k === 7); else if (k % 2 === 0) hat(t, 0.8, true); }

    // The low end: bass and both fuzz guitars on the riff as one, or the bass alone, down low.
    if (quiet) { bass(t0, root - 12, bar * 0.95, 0.5); arp(t0, SPREAD[c]!.map((m) => m + up), 0.7); }
    else LICK[c]!.forEach(([k, len, m], i) => {
      bass(on(k), m + up - 12, len * beat, i % 2 ? 0.8 : 0.95);
      if (part === "riff" || part === "solo") { if (i < 2) chord(on(k), root, len * beat, 0.9, i === 1); else for (const to of [left, right]) pick(to, near(on(k), 0.005), m + up, 1, { len: len * beat + 0.02, ring: 4, top: 0.9, edge: 0.8 }, h.lean(0.025)); }
    });
    // Under a tune the fuzz only strums, and leaves the gaps to the filtered guitar.
    if (part === "tune" || part === "twin") for (const [k, len, mute, back] of [[0, 1, false, false], [1.5, 0.95, false, true], [2.5, 0.4, true, false], [3, 0.4, true, false], [3.5, 0.5, false, true]] as const) chord(on(k), root, len * beat, k ? 0.74 : 0.9, mute, back);
    if (part === "riff") LICK[c]!.forEach(([k, len, m], i) => high(on(k), i < 2 ? [m + up + 12, m + up + 19] : [m + up + 12], len * beat, i === 1 ? 0.5 : 0.8));
    if (part === "tune" || part === "twin") for (const [k, hard] of [[0.5, 0.5], [0.75, 0.9], [1.25, 0.45], [2, 0.65], [2.25, 0.95], [2.75, 0.5], [3.25, 0.8]] as const) chop(on(k), root + (hard > 0.7 ? 24 : 19), hard);
    if (part !== "riff") organ(t0, HELD[c]!.map((m) => m + up), bar, quiet ? 0.5 + c * 0.15 : 1);
    if (quiet || part === "solo" || part === "twin") strings(t0, BOWS[c]!.map((m) => m + up), bar + 0.15, quiet ? 0.45 + c * 0.35 : part === "solo" ? 0.7 : 1, quiet ? 0.6 : 0.12);
    if (part === "tune") for (const [k, len, m] of TUNE[c]!) lead(on(k), m + up, len * beat, k % 1 ? 0.72 : 0.86);
    if (part === "solo") for (const [k, len, m, from] of SOLO[c]!) sing(solo, near(on(k), 0.003), m + up, len * beat * 0.98, k % 1 ? 0.82 : 1, from);
    if (part === "twin") for (const [k, len, m] of TUNE[c]!) { sing(solo, near(on(k), 0.003), m + up, len * beat * 0.98, k % 1 ? 0.8 : 0.95, k === 0 ? 1 : 0); sing(twin, near(on(k), 0.006), third(m) + up, len * beat * 0.98, 0.8, k === 0 ? 1 : 0); }
  };
  // From the drop to the stop: four bars of riff, four of the tune, more riff if the film is long, two down low, and the solo.
  const bars = Math.round((T.hush - T.drop) / bar), rest = Math.max(0, bars - 12);
  for (let b = 0; b < bars; b++) {
    const part: Part = b < 4 ? "riff" : b < 8 ? "tune" : b < 8 + rest - 2 ? "riff" : b < 8 + rest ? "low" : "solo", c = b < 8 ? b : b < 8 + rest ? b - 8 : b - 8 - rest;
    band(T.drop + b * bar, c, 0, part, b === bars - 1 ? 2 : b === 7 + rest ? 3 : b === 3 ? 0 : b === 7 ? 1 : -1);
  }
  const after = Math.round((T.title - T.swap) / bar);
  for (let b = 0; b < after; b++) band(T.swap + b * bar, b, 2, "twin", b === after - 1 ? 2 : -1);

  // --- the stop: everything rings off, then a jet winds up into the swap
  const wind = T.swap - T.hush;
  crash(T.hush, 1); kick(T.hush, 1.05); chord(T.hush, 40, wind * 0.75, 0.95); bass(T.hush, 28, wind * 0.7, 1);
  { const cut = [0, 1].map(() => { let a = 0, b = 0; return (g: number) => { a += (noise() - a) * g; b += (a - b) * g; return a - b * 0.6; }; }); [-0.8, 0.8].forEach((pan, i) => boom.put(T.hush + 0.3, wind - 0.3, pan, (t) => { const u = t / (wind - 0.3); return cut[i]!(0.015 + 0.42 * u ** 2.2) * 1.5 * u ** 1.7; }, 0.012)); }
  { let a = 0, b = 0; boom.put(T.hush + 0.3, wind - 0.3, 0, (t) => { const f = 70 * 2 ** (t * 2.9); a += f / SR; b += f * 1.503 / SR; const u = t / (wind - 0.3); return (Math.sin(2 * Math.PI * a) + 0.5 * Math.sin(2 * Math.PI * b)) * 0.22 * u * u; }, 0.012); }
  // --- the swap: a boom, and the jets behind the band
  { let ph = 0; boom.put(T.swap, 1.5, 0, (t) => { ph += (36 + 60 * Math.exp(-t * 16)) / SR; return Math.tanh(Math.sin(2 * Math.PI * ph) * 1.6) * 0.8 * Math.exp(-t * 3.2); }); }
  for (const pan of [-0.7, 0.7]) { const roar = filter(["low", 900, 0.5]), body = filter(["band", 170, 0.8]); boom.put(T.swap, T.title - T.swap + 0.6, pan, (t) => { const n = noise(); return (roar(n) * 0.16 + body(n) * 0.3) * (0.3 + 0.7 * Math.exp(-t * 0.8)) * Math.min(1, (T.title - T.swap + 0.6 - t) / 0.6); }); }

  // --- the title: one chord left to ring, and the tune's last word
  kick(T.title, 1.05); crash(T.title, 1.1, 1); crash(T.title, 1, -1); chord(T.title, 40, T.length - T.title - 0.4, 1); bass(T.title, 28, T.length - T.title - 0.4, 1);
  for (const [at, len, m] of [[1, 0.5, 76], [1.5, 0.5, 79], [2, 1, 83], [3, 7, 88]] as const) { sing(solo, T.title + at * beat, m, len * beat, 0.95, at === 3 ? 2 : 0); sing(twin, T.title + at * beat + 0.005, third(m), len * beat, 0.8, at === 3 ? 2 : 0); }
  high(T.title, [52, 59, 64], T.length - T.title - 0.4); organ(T.title, HELD[0], T.length - T.title, 1); strings(T.title, BOWS[0], T.length - T.title, 1, 0.08);
  [47, 45, 43, 41].forEach((m, k) => tom(T.title + (3 + k / 4) * beat, m, 0.5 + k * 0.06)); kick(T.title + 4 * beat, 0.9); crash(T.title + 4 * beat, 0.6, -1);

  // --- the board itself: maple off the tail, both trucks as it lands, urethane rolling, steel while it grinds
  const under = (at: number) => at < T.drop || at >= T.hush && at < T.swap ? 1 : 0.62;
  const tap = (at: number, g: number, f: number, pan = 0) => { const wood = struck(f, [[1, 0.8, 0.09], [2.32, 0.55, 0.05], [3.9, 0.35, 0.035], [6.1, 0.2, 0.02]]), skin = filter(["high", 1800]); board.put(at, 0.16, pan, (t) => g * (wood(t) + skin(noise()) * Math.exp(-t * 330) * 0.9)); };
  const roll = tape(), grind = tape(), rolls = filter(["band", 420, 0.5]), grit = filter(["band", 1900, 0.6]), steel = [1840, 2790, 4350].map((f) => filter(["band", f, 14]));
  for (let i = 1; i < seen.length; i++) {
    const a = seen[i - 1]!, b = seen[i]!, at = i / T.fps, g = under(at);
    if (at >= T.title) break;
    if (b.air && !a.air) tap(at, 0.5 * g, 440);
    if (!b.air && a.air) { tap(at, 0.42 * g, 330, -0.12); tap(at + 0.031, 0.34 * g, 390, 0.12); let ph = 0; board.put(at, 0.2, 0, (t) => { ph += (62 + 50 * Math.exp(-t * 40)) / SR; return Math.sin(2 * Math.PI * ph) * Math.exp(-t * 20) * 0.5 * g; }); }
    if (b.grind) grind.put(at, 1 / T.fps, 0.1, () => { const n = noise(); return g * (n * 0.03 + steel.reduce((y, f) => y + f(n), 0) * 0.5); }, 0.0001);
    if (!b.air && !b.grind && g === 1) roll.put(at, 1 / T.fps, 0, () => { const n = noise(); return rolls(n) * 0.5 + grit(n) * 0.12; }, 0.0001);
  }
  // The wheels fade in and out over a few hundredths, never switch.
  for (const [t, len] of [[roll, 0.012], [grind, 0.004]] as const) { let open = 0; const k = 1 / (len * SR); for (let i = 0; i < t.L.length; i++) { const on = t.L[i] !== 0; open = Math.max(0, Math.min(1, open + (on ? k : -k))); t.L[i]! *= open; t.R[i]! *= open; } }
  board.add(roll).add(grind);

  // --- the amps
  const cab: Eq[] = [["high", 95, 0.8], ["bell", 125, 1, 1], ["bell", 420, 0.9, -4], ["bell", 2400, 1.1, 5], ["low", 4700, 0.9], ["low", 5600, 0.7]];
  for (const [t, body, hot] of [[left, 760, 26], [right, 940, 20]] as const) {
    t.eq(["high", 110], ["bell", body, 0.7, 7]).drive((x) => Math.tanh(x * hot + 0.25) - 0.245).eq(["high", 60], ["low", 6500]).drive((x) => Math.tanh(x * 1.7)).eq(...cab).squash({ over: -12, ratio: 2.5 });
  }
  const guitars = tape(); // both amps were played in the middle; now they stand at the sides
  const sides = (to: Tape, a: Tape, b: Tape, k: number) => { for (let i = 0; i < to.L.length; i++) { const l = a.L[i]!, r = b.L[i]!; to.L[i] = l * 0.98 + r * k; to.R[i] = r * 0.98 + l * k; } return to; };
  sides(guitars, left, right, 0.05);
  guitars.ride((t) => t > T.hush + 0.1 && t < T.swap ? Math.exp(-(t - T.hush - 0.1) * 2.2) : 1); // the last chord lets the board have the air
  for (const [t, hot] of [[highL, 9], [highR, 7]] as const) t.eq(["high", 320]).drive((x) => Math.tanh(x * hot + 0.15) - 0.149).eq(["high", 520, 0.8], ["bell", 1500, 0.9, 3], ["low", 5200, 0.8]).squash({ over: -12, ratio: 2.5 });
  // They go through a phaser that turns once in two bars, so a riff played four times is never the same colour twice.
  const highs = chorus(phaser(sides(tape(), highL, highR, 0.15), { low: 350, high: 3200, stages: 4, back: 0.35, mix: 0.45, apart: 0.12, sweep: (t) => 0.5 - 0.5 * Math.cos(Math.PI * (t - T.drop) / bar) }), { rate: 0.55, depth: 2.2, wide: 0.35, middle: 0.06 });
  surf.eq(["high", 170], ["bell", 2600, 0.8, 4]).drive((x) => Math.tanh(x * 2.6 + 0.12) * 0.7 - 0.083).eq(["low", 6200, 0.7], ["bell", 480, 0.9, -2]).squash({ over: -16, ratio: 3, attack: 0.012, make: 3 });
  { let ph = 0; surf.ride(() => { ph += 7.2 / SR; return 0.8 + 0.2 * Math.sin(2 * Math.PI * ph); }); }
  const drip = spring(surf);

  // The lead guitars: an amp near its limit so the notes hold, then a filter that opens as each one is struck, so it speaks.
  const sung = (t: Tape) => wah(t.eq(["high", 240], ["bell", 1000, 0.8, 5]).drive((x) => Math.tanh(x * 11 + 0.2) - 0.197).eq(["low", 5200, 0.7]), { low: 900, high: 3000, sense: 0.95, q: 1.5, attack: 0.012, release: 0.2, dry: 0.45 }).eq(["high", 420], ["bell", 2100, 0.9, 3], ["low", 5600, 0.7]).squash({ over: -14, ratio: 3, attack: 0.02, release: 0.1, make: 3 });
  const front = sung(solo), second = sung(twin), rings = follow(front.copy().add(second).add(surf, 0.6), 0.01, 0.18);
  const repeats = echo(front.copy().add(second, 0.7), { time: beat * 0.75, back: 0.3 });
  // In harmony they step apart, one a little to each side; alone, the solo has the middle.
  for (let i = 0; i < second.L.length; i++) { second.L[i]! *= 0.55; second.R[i]! *= 1.2; }
  // The echoes stop with the band: the board hangs in the air alone.
  const still = (t: Tape) => t.ride((at) => at < T.hush || at >= T.swap ? 1 : Math.max(0, 1 - (at - T.hush) / 0.5));
  still(repeats);
  // Everyone else steps back a little while a lead note rings, most of all in the lead's own octaves.
  const giveWay = (t: Tape, k: number) => { for (let i = 0; i < t.L.length; i++) { const g = 1 - k * Math.min(1, rings[i]! / 0.4); t.L[i]! *= g; t.R[i]! *= g; } return t; };

  // The filtered guitar, the clean one, the organ and the strings.
  const spoken = chorus(wah(funk.eq(["high", 260]).drive((x) => Math.tanh(x * 2.2)), { low: 420, high: 2600, sense: 0.42, q: 4.5, release: 0.09, dry: 0.06 }).eq(["high", 380], ["low", 4200]).squash({ over: -18, ratio: 3, make: 4 }), { rate: 0.9, depth: 1.4, wide: 0.25, middle: 0 });
  const bells = chorus(clean.eq(["high", 210], ["bell", 3200, 0.8, 4], ["bell", 420, 1, -2]).squash({ over: -20, ratio: 2.5, attack: 0.015, make: 3 }), { rate: 0.7, depth: 3, delay: 11, wide: 0.7, middle: 0.16 });
  // A turning speaker: slow down low, fast when the band is up.
  const turn = (t: number) => t > T.hush && t < T.swap || t >= T.drop + (6 + rest) * bar && t < T.drop + (8 + rest) * bar ? 0.9 : 6.4;
  { let ph = 0; const spin = tape(); keys.eq(["high", 230]).drive((x) => Math.tanh(x * 2.4 + 0.1) * 0.7 - 0.07).eq(["bell", 800, 0.8, 2], ["low", 3400]); for (let i = 0; i < keys.L.length; i++) { ph += turn(i / SR) / SR; const s = Math.sin(2 * Math.PI * ph); spin.L[i] = keys.L[i]! * (0.82 + 0.18 * s); spin.R[i] = keys.R[i]! * (0.82 - 0.18 * s); } keys.L.set(spin.L); keys.R.set(spin.R); }
  const pipes = chorus(keys, { rate: 0.8, depth: 1.2, wide: 0.45, middle: 0.1 });
  // The strings go round a phaser that takes four bars to turn, and opens over the two quiet bars.
  const lowAt = T.drop + (6 + rest) * bar, lowTo = lowAt + 2 * bar;
  const swirl = phaser(bows.eq(["high", 700, 0.7], ["bell", 2800, 0.7, 2]), { low: 500, high: 5200, stages: 8, back: 0.55, mix: 0.5, apart: 0.35, sweep: (t) => t >= lowAt && t < lowTo ? (t - lowAt) / (lowTo - lowAt) : 0.5 - 0.5 * Math.cos(2 * Math.PI * t / (4 * bar)) });
  const sub = low.copy().eq(["low", 210, 0.6]).squash({ over: -18, ratio: 4, make: 5 }), growl = low.copy().eq(["high", 190]).drive((x) => Math.tanh(x * 5 + 0.15) * 0.5 - 0.074).eq(["low", 3200, 0.7], ["bell", 850, 0.8, 3]);
  const bassed = sub.add(growl, 0.62);

  // --- the mix. The kit is heard three ways: close, crushed in a small hard room, and over it.
  const live = drums.copy().add(air, 0.4), crushed = room(live, { seconds: 0.9, dark: 6000, size: 0.8, before: 0.006, under: 100 }).add(live, 0.3).squash({ over: -26, ratio: 7, attack: 0.006, release: 0.16, make: 12 });
  drums.eq(["bell", 58, 1.1, 1.5], ["bell", 380, 1, -3.5], ["shelfHigh", 6000, 0.7, 2]).squash({ over: -9, ratio: 2.5, attack: 0.022, release: 0.09, make: 1.5 });
  // The jet winds up through the same phaser, faster and higher as it goes.
  const jet = phaser(boom, { low: 250, high: 7000, stages: 6, back: 0.6, mix: 0.45, apart: 0.04, sweep: (t) => t < T.hush || t > T.swap ? 0.4 : 0.1 + 0.8 * ((t - T.hush) / wind) ** 2 });
  giveWay(guitars, 0.3); giveWay(swirl, 0.35); giveWay(pipes, 0.35); giveWay(spoken, 0.3);
  /** Every part and how loud it is. From the bottom up: kick and bass under 200 Hz, the fuzz to 1 kHz, organ and filtered guitar around 1, leads from 1 to 3, strings above, cymbals on top. */
  const MIX: [name: string, part: Tape, gain: number][] = [
    ["drums", drums, 0.8], ["crushed", crushed, 0.72], ["cymbals", air, 0.85], ["bass", bassed, 0.86], ["fuzz", guitars, 0.46], ["high fuzz", highs, 0.32], ["surf", surf, 0.76], ["spring", drip, 0.28],
    ["clean", bells, 0.36], ["filter guitar", spoken, 0.5], ["organ", pipes, 0.27], ["strings", swirl, 0.9], ["solo", chorus(front, { rate: 0.6, depth: 1.8, delay: 13, wide: 0.28, middle: 0 }), 0.34], ["second", second, 0.29], ["echoes", repeats, 0.13],
  ];
  // Wide where it costs the middle nothing: the cymbals, the drums' room, and a shimmer round the solo that isn't there in mono.
  air.wide(2.2); crushed.wide(1.5);
  const played = tape(); for (const [, part, gain] of MIX) played.add(part, gain);
  // Everyone stops for half a beat before the drop and before the solo, and only the room rings: what comes next lands in that.
  const holes = [T.drop, lowTo];
  played.ride((t) => { for (const to of holes) if (t > to - beat / 2 && t < to) return Math.max(0.06, 1 - (t - to + beat / 2) / 0.03, 1 - (to - t) / 0.003); return 1; });
  const hall = tape().add(drums, 0.16).add(air, 0.06).add(guitars, 0.08).add(surf, 0.3).add(front, 0.16).add(second, 0.14).add(bells, 0.4).add(swirl, 0.2).add(board, 0.55).add(jet, 0.2);
  played.add(still(room(hall, { seconds: 1.6, dark: 5200, size: 1.3, before: 0.022 })), 0.6);
  // Lightly held together: the loud bars are meant to be louder than the quiet ones.
  played.eq(["high", 30], ["shelfHigh", 7000, 0.7, 3]).squash({ over: -7, ratio: 1.7, attack: 0.035, release: 0.18, make: 1 });
  played.add(jet, 0.6).add(board, 0.8).drive((x) => Math.tanh(x * 0.95));
  return master(file, played, { lufs: -14, ceiling: -4 });
}
