// Byrne, under the ice: our line goes by the book, one behind the other, over the ring of a pale giant. Theirs wait
// below it. The Anselm puts her whole reactor into her shield, and it isn't enough: five torpedoes, then her plating, and the
// next go in where the plate is gone. He says to fire at the ice, not at them. What was under it runs down the ring from one berg
// to the next, and we take each of them away from over her.
import type { Vec } from "../fx.ts";
import { surface } from "../rocks.ts";
import { along, chance, type Rock, type Staging, type Volley } from "../staging.ts";

/** Where they lie in wait: thirty kilometers off down the ring, dark, under the one thing in it big enough to hide a ship. */
const HIDES: Vec = [2680, -42, 3240], UNDER: Vec = [2735, -190, 3300], GO = 6.5;
/** Seconds of the world: the Anselm's shield, her plate and her end; the ice opens; the one under it runs; her shield, plate and end. */
const BARE = 57, OPEN = 71, ENDS = 74.4, ICE_AT = 100, RUNS = 105, DOWN = 131.4, THIN = 146.5, GONE = 150.6;
/** Out from under the ice, and away down the ring as hard as she can go, a little from side to side. */
const EEL = Array.from({ length: 60 }, (_, i) => { const t = i * 4 - 4, on = Math.max(0, t - RUNS), k = Math.min(on, 10) ** 2 / 20 + Math.max(0, on - 10), sway = Math.min(1, on / 12); return [t, UNDER[0] + t * 0.3 + k * 24, UNDER[1] - k * 1.2 + Math.sin(on * 0.22) * 12 * sway, UNDER[2] + t * 0.15 + k * 12 + Math.sin(on * 0.16) * 30 * sway] as const; });
const flag = (t: number): Vec => [-260 + GO * t + 60, 150, 10];
const toward = (a: Vec, b: Vec): Vec => { const d: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.hypot(...d); return [d[0] / n, d[1] / n, d[2] / n]; };
/** The slab they sit under, and the rounds that open it. */
const SLAB: Rock = { at: HIDES, r: 125, seed: 14, shelled: ([[-0.62, 0.62, -0.48], [-0.8, 0.42, -0.42], [-0.5, 0.75, -0.43]] as Vec[]).map((way, i) => ({ at: ICE_AT + i * 1.5, way })), gone: ICE_AT + 4.2 };
/** Bergs she puts between herself and us, one after the next, and the second each is taken away. */
const COVER: Rock[] = ([[116.5, 62, 31], [123, 74, 22], [129.5, 58, 37]] as const).map(([t, r, seed]) => { const she = along(EEL, t + 1.2), w = toward(she, flag(t)), at: Vec = [she[0] + w[0] * (r + 62), she[1] + w[1] * (r + 62) + 8, she[2] + w[2] * (r + 62)], up = toward(at, flag(t)); return { at, r, seed, shelled: [0, 0.8].map((d, i) => ({ at: t + d, way: toward([0, 0, 0], [up[0] + (i - 0.5) * 0.3, up[1] + 0.2, up[2]]) })), gone: t + 1.3 }; });
/** One heavy round for each crater, let go early enough. */
const opens = (rock: Rock): Volley[] => (rock.shelled ?? []).map((s): Volley => { const d = surface(rock, s.way), to: Vec = [rock.at[0] + s.way[0] * d, rock.at[1] + s.way[1] * d, rock.at[2] + s.way[2] * d]; let at = s.at - 2; for (let i = 0; i < 4; i++) { const f = flag(at); at = s.at - Math.hypot(f[0] - to[0], f[1] - to[1], f[2] - to[2]) / 620; } return { from: { on: "flagship", where: [0.5, 0.5, 0.2] }, to, gun: "heat", side: "navy", size: 1.5, start: at, end: at + 0.01, every: 9, spread: 0 }; });

const ICE: Rock[] = [SLAB, ...COVER];
// The ring itself is dust (`dust`, below). In it a scatter of stones, most of them no bigger than a room, a few as big as a ship's boat, and nothing else near the size of what they hide under.
for (let i = 0; i < 3000 && ICE.length < 2300; i++) {
  const near = i % 5 < 3, r = i < 16 ? 9 + chance(i, 4) ** 2 * 17 : 0.3 + chance(i, 4) ** 8 * 6, at: Vec = [near ? (i % 2 ? 0 : 1500) + chance(i, 1) * 2600 - 100 : chance(i, 1) * 7200 - 1300, (chance(i, 2) + chance(i, 5) - 1) * 26, near ? (i % 2 ? 0 : 2600) + chance(i, 3) * 1500 - 420 : chance(i, 3) * 6800 - 1700];
  // The line's own way is clear, and so is where a camera goes.
  if (at[1] + r > 52 && Math.abs(at[2]) < 210) continue;
  if (Math.hypot(at[0] - HIDES[0], at[2] - HIDES[2]) < r + 250 || Math.hypot(at[0] - 760, at[2] - 520) < r + 60 || Math.hypot(at[0] - 900, at[2] + 330) < r + 150) continue;
  // Nor between the Anselm and whoever watches from under her.
  if (at[0] > 480 && at[0] < 900 && at[2] > 0 && at[2] < 560 && r > 8) continue;
  // Nor in hers, or between her and the camera that follows.
  if (at[1] - r < -95 && at[0] > 2600 && at[2] > 3000) continue;
  if (ICE.every((o) => Math.hypot(o.at[0] - at[0], o.at[1] - at[1], o.at[2] - at[2]) > (o.r + r) * 1.15)) ICE.push({ at, r, seed: 60 + i });
}
/** Let go long before anyone sees them: nine seconds from the ice to us. */
const torp = (lands: number, x: number): Volley => ({ from: { on: "eel", where: [0.8, -0.4, 0] }, to: { on: "anselm", where: [x, -0.3, 0.5] }, gun: "torp", side: "rim", fast: 430, start: lands - 3, end: lands - 2.7, every: 0.2, spread: [6, 3, 4], size: 2 });
const beam = (start: number, end: number, x: number, stray = 0): Volley => ({ stray, from: { on: "flagship", where: [0.5, 0.2, 0.2] }, to: { on: "eel", where: [x, 0.4, -0.3] }, gun: "phase", side: "navy", start, end, every: 1 });
const rod = (start: number, x: number, on = "flagship"): Volley => ({ from: { on, where: [0.5, 0.45, 0.2] }, to: { on: "eel", where: [x, 0.05, 0] }, gun: "ballista", side: "navy", fast: 2600, start: start - 0.7, end: start - 0.69, every: 9, spread: [6, 3, 3] });

export const byrne: Staging = {
  sky: { deep: "#04070c", dust: "#1d2c3a", glow: "#0d1c28", sun: [-0.35, 0.34, -0.62], sunTint: "#e6f2ff", sunSize: 0.9, fill: 0.2 },
  world: { at: [7000, 0, 21000], r: 8300, land: "#4a5c6a", sea: "#2c4458", air: "#6f9cc4", seed: 8.1, ring: { inner: 10600, outer: 36000, tint: "#a8c4d8" } },
  grade: { exposure: 1.05, dark: "#1f3a52", light: "#f0f6ff", bleach: 0.24 }, hand: 0.12, ice: true, rocks: ICE, dust: { y: 0, thick: 24, tint: "#b9d2e4" },
  actors: [
    { id: "vanguard", kind: "destroyer", at: [700, 105, 0], vel: [GO, 0, 0], drive: 0.5 },
    { id: "anselm", kind: "destroyer", at: [330, 105, 0], vel: [GO, 0, 0], dark: ENDS + 0.4, spin: [0, 0, 0], shield: { until: BARE, failing: 12 }, armor: OPEN, breaks: { at: ENDS, cuts: [-0.34, 0.36], apart: 0.3, lead: 2.2, how: "magazine" }, wounds: [{ at: 70.8, where: [0.66, -0.3, 0.4], size: 13 }, { at: 73.2, where: [0.7, -0.3, 0.4], size: 17 }],
      // Her belly to them, and all she makes into the shield; then a hard turn out of the line that she hasn't the power for.
      turns: [{ at: 46.5, over: 5, by: [0, 0, -0.3] }, { at: 51.5, over: 9, by: [-0.16, 0.05, 0.12] }],
      power: { cores: 1, plan: [{ at: -10, shield: 0.25, drive: 0.45, guns: 0.1 }, { at: 45, shield: 1, drive: 0, guns: 0 }, { at: 51, shield: 0.55, drive: 0.45, guns: 0 }, { at: BARE, shield: 0, drive: 0.6, guns: 0.4 }] } },
    { id: "flagship", kind: "dreadnought", at: [-260, 135, 0], vel: [GO, 0, 0], drive: 0.5, shield: { until: 1e4 } },
    { id: "vigil", kind: "destroyer", at: [-760, 105, 0], vel: [GO, 0, 0], drive: 0.5 },
    { id: "eel", kind: "cruiser", at: UNDER, path: EEL, heavy: 2, shield: { until: DOWN, failing: 14 }, armor: THIN, spin: [0.01, 0.01, 0.03], dark: GONE + 0.4, breaks: { at: GONE, cuts: [-0.25, 0.2], apart: 0.35, lead: 3, how: "burn" },
      power: { cores: 1, plan: [{ at: -10, shield: 0, drive: 0.02, guns: 0.8 }, { at: RUNS - 1.5, shield: 0.4, drive: 0.6, guns: 0 }, { at: 117.5, shield: 0.8, drive: 0.2, guns: 0 }, { at: 121.5, shield: 0.4, drive: 0.6, guns: 0 }, { at: DOWN, shield: 0, drive: 1, guns: 0 }] } },
  ],
  volleys: [
    ...[36.2, 38.6, 40.8, 43.2, 46, 49, 51.4, 53.8, 56.6, 58.8, 61.2, 63.6, 65.8].map((t, i) => torp(t, [-0.7, 0.6, 0.1, -0.4, 0.7, 0.5, -0.45, 0.1, 0.62, 0.66, 0.7, 0.64, 0.68][i]!)), ...[SLAB, ...COVER].flatMap(opens),
    // Everything small they have, down at the wakes.
    ...[0.6, 0.1, -0.5].map((x, i): Volley => ({ from: { on: "anselm", where: [x, -0.3, 0.8] }, to: [760 + i * 60, -80, 380], gun: "pdc", side: "navy", start: 38 + i * 0.7, end: 72, every: 0.09, spread: [150, 60, 120] })),
    { from: { on: "vanguard", where: [-0.3, -0.3, 0.8] }, to: [860, -70, 340], gun: "pdc", side: "navy", start: 40, end: 72, every: 0.11, spread: [150, 60, 120] },
    // A beam whenever there is nothing over her.
    beam(111.2, 115, 0.2, 380), beam(118.8, 121.6, -0.3), beam(125.2, 128, 0.1), beam(130.4, 133, -0.1),
    // She turns round and spits at us: most of it is shot down.
    { from: { on: "eel", where: [0, 0.5, -0.5] }, to: { on: "flagship", where: [0.6, 0.1, 0.4] }, gun: "missile", tip: "cluster", side: "rim", start: 108, end: 122, every: 1.7, spread: [40, 16, 30], downed: 0.6 },
    ...[0.6, 0.1].map((x): Volley => ({ from: { on: "flagship", where: [x, 0.1, 0.8] }, to: [1100, 40, 900], gun: "pdc", side: "navy", start: 116, end: 134, every: 0.08, spread: [160, 70, 120] })),
    ...[134.6, 136.4, 138.6, 140.4, 142.6, 144.2, 145.6, 147.4].map((t, i) => rod(t, [0.4, -0.2, 0.15, -0.4, 0.55, -0.05, -0.75, -0.7][i]!, i % 3 === 2 ? "vigil" : "flagship")),
    { from: { on: "vigil", where: [0.3, 0.7, 0.3] }, to: { on: "eel", where: [-0.2, 0.1, 0] }, gun: "missile", tip: "breach", side: "navy", start: 129.5, end: 132.5, every: 0.8, spread: [40, 12, 14], downed: 0.2 },
  ],
  bridge: [
    { from: 13, to: 30, tall: 1.5, side: -0.92, who: "cast.recruit", ahead: 0.2, others: [{ who: "cast.admiral", side: 0.8, ahead: 0.8 }, { who: "cast.flagcaptain", side: 1.7, ahead: 0.4 }] },
    { from: 80, to: 97, tall: [1.45, 1.15], side: [-0.9, -0.75], who: "cast.recruit", ahead: 0.4, others: [{ who: "cast.admiral", side: 0.95, ahead: 0.5 }] },
    { from: 137, to: 146.5, tall: 1.35, side: -0.85, who: "cast.recruit", ahead: 0.2, others: [{ who: "cast.flagcaptain", side: 0.95, ahead: 0.5 }] },
    { from: 162.5, to: 172, tall: 1.4, side: -0.85, who: "cast.recruit", ahead: 0.2, others: [{ who: "cast.flagcaptain", side: 0.95, ahead: 0.5 }] },
  ],
};
