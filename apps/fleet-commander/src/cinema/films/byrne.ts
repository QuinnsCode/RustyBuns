// Byrne, along the ice: our line goes by the book, one behind the other, past the ring of a pale giant. Far out on the
// right hand lies a chain of ice mountains, two deep, with a channel between, and one ship of theirs is drifting in there,
// dark, with a gun nearly as long as herself. She swings as she fires, so her slugs bow round the ice, and what comes in
// points back at a gap she was never in. The Anselm, second in line, takes all of it. He says to shoot the ice. She rolls
// and dives under it, and the big guns take down what she is making for before she gets there, until there is nothing left
// but open space. She was not the only one.
import type { Vec } from "../fx.ts";
import { surface } from "../rocks.ts";
import { along, belt, bow, chance, type Actor, type Lane, type Rock, type Staging, type Volley } from "../staging.ts";

const GO = 6.5;
/** Seconds of the world: the Anselm's shield, her plating and her back; the last of the ice in the way; the one behind it runs; her shield, plate and end. */
const BARE = 83, TORN = 88, ENDS = 90.6, OPEN = 124, RUNS = 114, DOWN = 143, THIN = 150, GONE = 155;
/** How far off the chain is: its near side, the channel, and its far side. */
const FRONT = 3000, CHANNEL = 3450, BACK = 3960;
type Way = NonNullable<Actor["path"]>;
/** She drifts, a ship's length in ten seconds; each throw kicks her back, and she lets it carry her. Then down under the ice, and up into the open. */
const SLY: Way = [[-10, 60, 24, 3480], [12, 330, 18, 3500], [24, 500, 14, 3500], [31, 600, 12, 3470], [39.4, 700, 14, 3400], [46, 735, 20, 3450], [54, 800, 26, 3480], [62, 935, 24, 3480], [68, 1040, 20, 3420], [73, 1090, 22, 3450], [80, 1200, 20, 3480], [84.6, 1270, 18, 3450], [92, 1400, 14, 3480], [104, 1600, 8, 3490], [112, 1760, 0, 3480], [116, 1880, -20, 3440], [119.5, 2050, -150, 3330], [123, 2270, -330, 3100], [126.5, 2480, -300, 2890], [130, 2650, -120, 2780], [135, 2830, 20, 2700], [140, 2990, 50, 2560], [145, 3220, 60, 2420], [160, 4000, 86, 2050], [200, 6400, 120, 1200]];
/** The mountains. In front: between them are the gaps she shoots through. */
const wall = (x: number, r: number, seed: number, z = FRONT): Rock => ({ at: [x, (chance(seed, 3) - 0.4) * 90, z + (chance(seed, 4) - 0.5) * 120], r, seed });
const HIDES = [wall(1673, 118, 12), wall(2130, 205, 6), wall(2510, 185, 23), wall(2875, 170, 9)];
/** The far side of the channel, behind her. */
const behind = (i: number) => wall(-1200 + i * 430 + chance(i, 7) * 120, 190 + chance(i, 8) * 120, 50 + i, BACK);
const KEEPS = [wall(-1010, 230, 1), wall(-560, 215, 17), wall(-130, 185, 3), wall(240, 205, 29), wall(785, 212, 15), wall(1280, 160, 34), wall(3260, 200, 41), wall(3700, 235, 2)];
/** Ours, over the ice: who is where at second `t`. */
const LINE = { vanguard: 700, anselm: 330, flagship: -260, vigil: -760 };
const ours = (who: keyof typeof LINE, t: number): Vec => [LINE[who] + GO * t, who === "flagship" ? 135 : 105, 0];
const FAST = 2400;
/** Three slugs to a mountain, and down it comes. */
const shells = (r: Rock, first: number, who: keyof typeof LINE) => {
  const hits = [0, 0.8, 1.5].map((late, i) => { const at = first + late, o = ours(who, at), d = [o[0] - r.at[0] + (i - 1) * 420, o[1] - r.at[1] + (i % 2) * 300, o[2] - r.at[2]] as const, n = Math.hypot(...d), way: Vec = [d[0] / n, d[1] / n, d[2] / n]; return { at, way, far: n }; });
  const rock: Rock = { ...r, shelled: hits.map(({ at, way }) => ({ at, way })), gone: first + 2.1, hard: 11 };
  const volleys = hits.map(({ at, way, far }, i): Volley => { const k = surface(r, way), start = at - (far - k) / FAST; return { from: { on: who, where: [0.4 - i * 0.5, 0.5, 0.4] }, to: [r.at[0] + way[0] * k, r.at[1] + way[1] * k, r.at[2] + way[2] * k], gun: "heat", side: "navy", size: 2.4, fast: FAST, start, end: start + 0.01, every: 9, spread: 0 }; });
  return { rock, volleys };
};
/** Always the one ahead of her, over her and past her, before she is there. */
const DOWNS = [shells(HIDES[0]!, 113.6, "vigil"), shells(HIDES[1]!, 116.4, "flagship"), shells(HIDES[2]!, 119, "flagship"), shells(HIDES[3]!, OPEN - 2.1, "vanguard"), shells(behind(8), 123.4, "flagship"), shells(behind(9), 125, "vigil")];

/** When she throws, where along the Anselm it goes in, and what she throws toward: past a mountain, and it bends round behind it. */
const THROWS: readonly (readonly [at: number, x: number, off: Vec])[] = [[39.4, 0.1, [-900, 500, 2100]], [51, -0.2, [-1200, 500, 1900]], [67, 0.35, [1500, 400, 2700]], [70.6, -0.35, [1500, 500, 2700]], [75.4, 0.2, [1500, 300, 1900]], [80.2, 0.4, [1500, 400, 3100]], [84.4, -0.05, [1500, 300, 3100]]];
const EACH = 0.16, SWINGS = 0.24;
const sent = ([t, x, off]: (typeof THROWS)[number]) => {
  const me = along(SLY, t), at: Vec = [me[0] + off[0], me[1] + off[1], off[2]], d = [at[0] - me[0], at[2] - me[2]] as const, turn = off[0] < 0 ? -1 : 1, n = EACH * SWINGS * turn;
  return { t, x, me, at, turn, yaw: Math.atan2(d[1], d[0]), rise: off[1] / Math.hypot(...d), fan: [-d[1] * n, 0, d[0] * n] as Vec };
};
/** Her gun is the ship, so she aims by turning all of herself: she comes round, sweeps through the throw, and lets the sweep run out. */
const NOSE: Way = (() => {
  const turns: [number, number, number, number][] = [[-10, 0.25, 0, 0], [24, 0.1, 0, 0]], out: [number, number, number, number][] = [];
  for (const s of THROWS.map(sent)) for (const k of [-1.5, 0, 1.5]) turns.push([s.t + k, s.yaw + k * SWINGS * s.turn, s.rise, 0]);
  turns.push([100, 0.05, 0, 0]);
  for (let t = 112; t < 200; t += 2) { const p = along(SLY, t - 1), q = along(SLY, t + 1); turns.push([t, Math.atan2(q[2] - p[2], q[0] - p[0]), (q[1] - p[1]) / (Math.hypot(q[0] - p[0], q[2] - p[2]) || 1), 0]); }
  let [x, y, z]: Vec = [0, 0, 0];
  for (let t = -10; t < 198; t += 0.5) { out.push([t, x, y, z]); const [yaw, rise] = along(turns, t + 0.25); x += Math.cos(yaw) * 5; y += rise * 5; z += Math.sin(yaw) * 5; }
  return out;
})();
/** Nothing else in the way of a hull, a slug or a lens. */
const LANES: Lane[] = [
  { along: SLY.map(([, x, y, z]) => [x, y, z]), r: 120 }, { along: [[-1300, 110, 0], [2300, 110, 0]], r: 330 },
  ...THROWS.map(sent).map(({ t, me, at }): Lane => ({ along: Array.from({ length: 13 }, (_, i) => bow(me, at, ours("anselm", t + 3.8), i / 12)), r: 46 })), ...[128, 134, 140, 146, 152].map((t): Lane => ({ along: [ours("flagship", t), along(SLY, t)], r: 60 })), ...DOWNS.map(({ rock }): Lane => ({ along: [[600, 120, 0], rock.at], r: 60 })),
];
const clear = (p: Vec, r: number) => LANES.every((l) => l.along.slice(1).every((b, i) => { const a = l.along[i]!, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, k = Math.min(1, Math.max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); return Math.hypot(p[0] - a[0] - d[0] * k, p[1] - a[1] - d[1] * k, p[2] - a[2] - d[2] * k) > l.r + r * 1.2; }));
const ICE: Rock[] = [...KEEPS, ...DOWNS.map((d) => d.rock)];
/** Behind her, and the chain going on both ways until it is lost in the haze. */
for (let i = 0; i < 13; i++) if (i !== 8 && i !== 9) ICE.push(behind(i));
for (let i = 0; i < 64; i++) { const s = i % 2 ? 1 : -1, x = s > 0 ? 4200 + (i >> 1) * 330 : -1500 - (i >> 1) * 330, z = (i % 4 < 2 ? FRONT : BACK) + (chance(i, 11) - 0.5) * 500, r = 110 + chance(i, 12) ** 2 * 210; ICE.push({ at: [x, (chance(i, 13) - 0.5) * 220, z], r, seed: 90 + i }); }
/** What has broken off them, thick along the chain, and the ring's own gravel between it and us. */
ICE.push(...belt({ from: [-1600, -230, 2620], to: [5200, 260, 4300], seed: 7, many: 1.1, lanes: LANES }));
for (let i = 0; i < 2600; i++) { const r = 0.5 + chance(i, 4) ** 6 * 15, p: Vec = [chance(i, 1) * 7600 - 2400, (chance(i, 2) + chance(i, 5) - 1) * 26, chance(i, 3) * 3900 - 1200]; if (clear(p, r)) ICE.push({ at: p, r, seed: 60 + i }); }

/** Three slugs down one swing, each let go a little further round it, and all of them come in at one place. */
const sling = (s: ReturnType<typeof sent>): Volley => ({ from: { on: "eel", where: [0.2, 0.6, 0] }, to: { on: "anselm", where: [s.x, 0.05, 0.5] }, gun: "sling", side: "rim", start: s.t, end: s.t + EACH * 2.1, every: EACH, spread: [1.5, 1, 1], size: 0.5, via: { at: s.at, fan: s.fan } });
const beam = (start: number, end: number, x: number): Volley => ({ from: { on: "flagship", where: [0.36, 0.3, 0.27] }, to: { on: "eel", where: [x, 0.3, -0.4] }, gun: "phase", side: "navy", start, end, every: 1, size: 1.1 });
const rod = (lands: number, x: number, on: "flagship" | "vigil" = "flagship"): Volley => ({ from: { on, where: [0.5, 0.45, 0.2] }, to: { on: "eel", where: [x, 0.05, 0] }, gun: "ballista", side: "navy", size: 2, fast: 2300, start: lands - 1.3, end: lands - 1.29, every: 9, spread: [5, 3, 3] });
const lost = { shield: { until: 1e4 } };

export const byrne: Staging = {
  sky: { deep: "#04070c", dust: "#1d2c3a", glow: "#0d1c28", sun: [-0.78, 0.36, -0.3], sunTint: "#e6f2ff", sunSize: 0.9, fill: 0.4 },
  world: { at: [7000, 0, 21000], r: 8300, land: "#4a5c6a", sea: "#2c4458", air: "#6f9cc4", seed: 8.1, shine: 0.12, ring: { inner: 10600, outer: 36000, tint: "#64798a" } },
  grade: { exposure: 1.1, dark: "#1f3a52", light: "#f0f6ff", bleach: 0.24 }, hand: 0.05, still: true, ice: true, rocks: ICE, dust: { y: 0, thick: 20, tint: "#b9d2e4", cover: 0.26 },
  actors: [
    { id: "vanguard", kind: "destroyer", at: [LINE.vanguard, 105, 0], vel: [GO, 0, 0], drive: 0.5, seeks: [{ from: 92, to: 121, at: [2500, 20, 2700], bright: 0.5 }, { from: 121, to: 170, at: { on: "eel" }, bright: 0.35 }], ...lost },
    { id: "anselm", kind: "destroyer", at: [LINE.anselm, 105, 0], vel: [GO, 0, 0], dark: ENDS + 0.4, shield: { until: BARE, failing: 26 }, armor: TORN, breaks: { at: ENDS, cuts: [-0.34, 0.36], apart: 0.3, lead: 2.4, how: "spine" },
      power: { cores: 1, plan: [{ at: -10, shield: 0.25, drive: 0.45, guns: 0.1 }, { at: 56, shield: 1, drive: 0, guns: 0 }, { at: BARE, shield: 0, drive: 0.6, guns: 0.4 }] } },
    { id: "flagship", kind: "dreadnought", at: [LINE.flagship, 135, 0], vel: [GO, 0, 0], drive: 0.5, ready: 108, seeks: [{ from: 91, to: 116, at: [1900, 40, 2700], bright: 0.5 }, { from: 116, to: 170, at: { on: "eel" }, bright: 0.35 }], ...lost },
    { id: "vigil", kind: "destroyer", at: [LINE.vigil, 105, 0], vel: [GO, 0, 0], drive: 0.5, seeks: [{ from: 93, to: 121, at: [700, 20, 2700], bright: 0.5 }, { from: 121, to: 170, at: { on: "eel" }, bright: 0.35 }], ...lost },
    // Dark, and no lamp on her: a light would tell them where she is.
    { id: "eel", kind: "cruiser", wears: "sniper", at: [0, 0, 0], path: SLY, steers: NOSE, heavy: 0.01, edge: { from: 115.5, to: 125, tilt: 1.25, over: 5 }, shield: { until: DOWN, failing: 12 }, armor: THIN, spin: [0.01, 0.01, 0.03], dark: GONE + 0.4, breaks: { at: GONE, cuts: [-0.25, 0.2], apart: 0.35, lead: 3, how: "burn" },
      power: { cores: 1, plan: [{ at: -10, shield: 0, drive: 0.04, guns: 0.9 }, { at: RUNS - 1.5, shield: 0.4, drive: 0.6, guns: 0 }, { at: DOWN, shield: 0, drive: 1, guns: 0 }] } },
    // Another of them, further on, who has not fired yet.
    { id: "other", kind: "cruiser", wears: "sniper", at: [6100, 40, CHANNEL - 60], vel: [0, 0, 0], turns: [{ at: -30, over: 1, by: [2.48, 0, 0] }], drive: 0.03, ready: 146, power: { cores: 1, plan: [{ at: -10, shield: 0, drive: 0.03, guns: 0.97 }] } },
  ],
  volleys: [
    ...THROWS.map((s) => sling(sent(s))), { ...sling({ ...sent(THROWS[0]!), t: 900 }), from: { on: "other", where: [0.2, 0.6, 0] }, to: { on: "vanguard" } },
    ...DOWNS.flatMap((d) => d.volleys),
    beam(131, 136.4, 0.2), beam(137.6, DOWN + 0.8, -0.2),
    ...[145, 146.6, 148.2, 149.6, 151, 152.6, 154].map((t, i) => rod(t, [0.4, -0.2, 0.15, -0.4, 0.3, -0.75, -0.7][i]!, i % 3 === 2 ? "vigil" : "flagship")),
  ],
  bridge: ([[11, 24], [50, 62], [90, 110], [158, 168]] as const).map(([from, to]) => ({ from, to, tall: 1.35, side: -0.82, who: "cast.recruit", ahead: 0.3, others: [{ who: "cast.admiral", side: 0.62, ahead: 0.9 }, { who: "cast.flagcaptain", side: 1.5, ahead: 0.5 }] })),
};
