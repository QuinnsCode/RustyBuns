// The trailer's score, made from code: a lone bass and the sound of wheels under the opening, a garage band at 150 (drums,
// bass, two fuzz guitars, a surf lead through a spring) from the drop, a stop while the board hangs in the air, and the band
// again, a step higher, once it is a rocket car. The board's own clacks, landings and grinds are laid where the sim says they
// happened (shoot.ts hands over what each frame showed). Timed by timeline.ts, like the picture. The strings, the room
// and the master are scripts/studio.ts.
import { type Eq, type Pluck, SR, Tape, cymbal, filter, hands, hz, master, room, string, struck } from "../../../scripts/studio.ts";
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

  // --- the kit. `hard` is how hard it is hit: it changes the sound as well as the loudness.
  const near = (at: number, s = 0.004) => Math.max(0, at + h.lean(s));
  const kick = (at: number, hard = 1) => {
    let ph = 0; const skin = filter(["band", 3400, 0.9]), felt = filter(["low", 900]);
    drums.put(at, 0.42, 0, (t) => {
      ph += (47 + 95 * Math.exp(-t * 60) + 60 * Math.exp(-t * 260)) / SR;
      return hard * (Math.sin(2 * Math.PI * ph) * Math.exp(-t * 10.5) * 1.05 + felt(noise()) * Math.exp(-t * 70) * 0.7 + skin(noise()) * Math.exp(-t * 240) * 1.6 * hard);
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

  // --- the opening: a bass figure alone, a little fuller each bar, then toms up to the drop
  const RIFF = [[0, 40, 1.4], [1.5, 40, 0.45], [2, 43, 0.9], [3, 45, 0.45], [3.5, 43, 0.45]] as const, intro = Math.round(T.drop / bar);
  for (let b = 0; b < intro; b++) for (const [at, m, len] of RIFF) { const t = b * bar + at * beat; if (t < T.drop - 0.75 * beat) bass(t, m - 12, len * beat, 0.7 + b * 0.1); }
  for (let k = 0; k < 4 * (intro - 1); k++) { const t = bar + k * beat; if (t < T.drop - bar / 2) hat(near(t), 0.22 + 0.03 * k); if (k % 2) snare(near(t), 0.1 + 0.02 * k); }
  [43, 43, 47, 47, 50, 50, 45, 41].forEach((m, k) => { tom(near(T.drop - bar / 2 + k * beat / 4, 0.003), m, 0.5 + k * 0.06); if (k > 3) snare(near(T.drop - bar / 2 + k * beat / 4), 0.3 + 0.08 * k); });
  // The pick dragged down a string, into the drop.
  for (const to of [left, right]) { const scrape = filter(["band", 2100, 2.2]); let ph = 0; to.put(T.drop - beat, beat, 0, (t) => { const u = t / beat; ph += (900 - 560 * u) / SR; return scrape(noise() * (0.4 + 0.6 * Math.max(0, Math.sin(2 * Math.PI * ph)))) * 0.5 * u; }); }

  // --- the band: E G A C, a bar each
  const ROOTS = [40, 43, 45, 48];
  /** The surf tune, a bar at a time: [beat, beats, note]. */
  const TUNE: [number, number, number][][] = [
    [[0, 0.5, 76], [0.5, 0.5, 76], [1, 0.5, 79], [1.5, 1, 76], [2.5, 0.5, 74], [3, 1, 76]], [[0, 0.5, 74], [0.5, 0.5, 74], [1, 0.5, 79], [1.5, 1, 74], [2.5, 1.4, 71]],
    [[0, 0.5, 69], [0.5, 0.5, 72], [1, 0.5, 76], [1.5, 1, 81], [2.5, 0.5, 79], [3, 1, 76]], [[0, 0.5, 79], [0.5, 0.5, 76], [1, 1, 72], [2, 0.5, 74], [2.5, 0.5, 75], [3, 1, 76]],
  ];
  /** What a bar is for: the riff alone, the tune, the tune at full tilt, or everyone down low so the next one lands. */
  type Part = "riff" | "tune" | "full" | "low";
  const FILLS: [number, "s" | number][][] = [
    [[3, "s"], [3.25, "s"], [3.5, 50], [3.75, 45]], [[2.5, "s"], [3, 52], [3.25, 50], [3.5, 47], [3.75, 43]],
    [[2, "s"], [2.25, "s"], [2.5, "s"], [2.75, 52], [3, 50], [3.25, 47], [3.5, 45], [3.75, 41]],
  ];
  const band = (t0: number, b: number, up: number, part: Part, fill = -1) => {
    const c = b % 4, root = ROOTS[c]! + up, next = ROOTS[(c + 1) % 4]! + up, on = (k: number) => t0 + k * beat, quiet = part === "low", busy = fill >= 0 ? FILLS[fill]![0]![0] : 4;
    if (c === 0 || part === "full" && c === 2 || MOVES.some((m) => Math.abs(m - t0) < 0.02)) crash(t0, c === 0 ? 1 : 0.75);
    for (const k of quiet ? [0, 2] : c % 2 ? [0, 1.5, 2, 2.75] : [0, 1.5, 2.5]) if (k < busy) kick(k ? near(on(k)) : t0, k ? 0.86 : 1);
    if (!quiet) for (const k of [1, 3]) if (k < busy) snare(near(on(k) + 0.004), 0.95 + rnd() * 0.08);
    if (!quiet) for (const k of [0.75, 2.25]) if (rnd() < 0.7) snare(near(on(k)), 0.13 + rnd() * 0.08); // the wires, barely touched
    if (fill >= 0) FILLS[fill]!.forEach(([k, what], i) => { const hard = 0.62 + i * 0.05 + rnd() * 0.08; if (what === "s") snare(near(on(k)), hard); else tom(near(on(k)), what, hard + 0.15); });
    if (quiet) for (let k = 0; k < 8; k++) tom(near(on(k / 2)), k % 4 === 3 ? 45 : 41, 0.42 + (k % 2 ? 0 : 0.14) + c * 0.05);
    for (let k = 0; k < 8; k++) { const t = near(on(k / 2) - 0.002, 0.003), hard = (k % 2 ? 0.42 : 0.68) * (0.9 + rnd() * 0.2); if (k / 2 < busy) { if (part === "full") ride(t, hard * 1.2); else hat(t, quiet ? hard * 0.5 : hard, !quiet && k === 7); } }
    // The bass pushes eighths, and walks up or down into the next chord.
    for (let k = 0; k < 8; k++) bass(on(k / 2), root - 12 + (k === 7 ? Math.sign(next - root) * 2 + (next - root - Math.sign(next - root) * 2 > 5 ? 2 : 0) : k === 5 ? 7 : 0), beat / 2, k % 2 ? 0.72 : 0.92);
    const strums = quiet ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k / 2, 0.4, true, false] as const) : [[0, 1, false, false], [1, 0.4, true, false], [1.5, 0.95, false, true], [2.5, 0.4, true, false], [3, 0.4, true, false], [3.5, 0.5, false, true]] as const;
    for (const [k, len, mute, back] of strums) chord(on(k), root, len * beat, k ? 0.74 : 0.9, mute, back);
    if (part === "tune" || part === "full") for (const [k, len, m] of TUNE[c]!) lead(on(k), m + up, len * beat, k % 1 ? 0.72 : 0.86, part === "full");
  };
  // From the drop to the stop: four bars of riff, four of the tune, a rest from it as long as the film allows, and the tune at full tilt.
  const bars = Math.round((T.hush - T.drop) / bar), rest = Math.max(0, bars - 12);
  for (let b = 0; b < bars; b++) {
    const part: Part = b < 4 ? "riff" : b < 8 ? "tune" : b < 8 + rest - 2 ? "riff" : b < 8 + rest ? "low" : "full", c = b < 8 ? b : b < 8 + rest ? b - 8 : b - 8 - rest;
    band(T.drop + b * bar, c, 0, part, b === bars - 1 ? 2 : b === 7 + rest ? 2 : b === 3 ? 0 : b === 7 ? 1 : -1);
  }
  const after = Math.round((T.title - T.swap) / bar);
  for (let b = 0; b < after; b++) band(T.swap + b * bar, b, 2, "full", b === after - 1 ? 2 : -1);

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
  for (const [at, len, m] of [[1, 0.5, 76], [1.5, 0.5, 79], [2, 1, 83], [3, 6, 88]] as const) lead(T.title + at * beat, m, len * beat, 0.85, true);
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
  const cab: Eq[] = [["high", 85, 0.8], ["bell", 125, 1, 3], ["bell", 420, 0.9, -4], ["bell", 2400, 1.1, 5], ["low", 4700, 0.9], ["low", 5600, 0.7]];
  for (const [t, body, hot] of [[left, 760, 26], [right, 940, 20]] as const) {
    t.eq(["high", 110], ["bell", body, 0.7, 7]).drive((x) => Math.tanh(x * hot + 0.25) - 0.245).eq(["high", 60], ["low", 6500]).drive((x) => Math.tanh(x * 1.7)).eq(...cab).squash({ over: -12, ratio: 2.5 });
  }
  const guitars = tape(); // both amps were played in the middle; now they stand at the sides
  for (let i = 0; i < guitars.L.length; i++) { const l = left.L[i]!, r = right.L[i]!; guitars.L[i] = l * 0.98 + r * 0.17; guitars.R[i] = r * 0.98 + l * 0.17; }
  surf.eq(["high", 170], ["bell", 2600, 0.8, 4]).drive((x) => Math.tanh(x * 2.6 + 0.12) * 0.7 - 0.083).eq(["low", 6200, 0.7], ["bell", 480, 0.9, -2]).squash({ over: -16, ratio: 3, attack: 0.012, make: 3 });
  { let ph = 0; surf.ride(() => { ph += 7.2 / SR; return 0.8 + 0.2 * Math.sin(2 * Math.PI * ph); }); }
  const drip = spring(surf);
  const sub = low.copy().eq(["low", 210, 0.6]).squash({ over: -18, ratio: 4, make: 5 }), growl = low.copy().eq(["high", 190]).drive((x) => Math.tanh(x * 5 + 0.15) * 0.5 - 0.074).eq(["low", 3200, 0.7], ["bell", 850, 0.8, 3]);
  const bassed = sub.add(growl, 0.62);

  // --- the mix. The kit is heard three ways: close, crushed in a small hard room, and over it.
  const live = drums.copy().add(air, 0.5), crushed = room(live, { seconds: 0.5, dark: 7000, size: 0.62, before: 0.004, under: 120 }).add(live, 0.35).squash({ over: -26, ratio: 9, attack: 0.004, release: 0.13, make: 13 });
  drums.eq(["bell", 62, 1.1, 2.5], ["bell", 380, 1, -3.5], ["shelfHigh", 6000, 0.7, 2]).squash({ over: -10, ratio: 3, attack: 0.018, release: 0.09, make: 2 });
  const played = tape().add(drums, 0.6).add(crushed, 0.75).add(air, 0.8).add(bassed, 0.62).add(guitars, 0.42).add(surf, 0.56).add(drip, 0.3);
  const hall = tape().add(drums, 0.12).add(air, 0.08).add(guitars, 0.12).add(surf, 0.3).add(board, 0.55).add(boom, 0.2);
  played.add(room(hall, { seconds: 1.15, dark: 5200, size: 1.1, before: 0.018 }), 0.6);
  played.eq(["high", 32], ["shelfHigh", 7500, 0.7, 1.5]).squash({ over: -11, ratio: 2, attack: 0.03, release: 0.16, make: 2 });
  played.add(boom, 0.6).add(board, 0.95).drive((x) => Math.tanh(x * 1.05) / 1.02);
  return master(file, played, { lufs: -13.5 });
}
