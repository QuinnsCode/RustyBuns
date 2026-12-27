// Byrne, along the ice: our line goes by the book, one behind the other, past the ring of a pale giant. Far out on the
// right hand lies a chain of ice mountains, two deep, with a channel between, and one ship of theirs is in there with a
// gun nearly as long as herself. She fires through a gap, slides on behind the ice, and fires through the next. The Anselm,
// second in line, takes all of it. He says to shoot the ice: the big guns knock down the mountains in front of her, and
// there she is, with nothing left to hide behind. She was not the only one.
import type { Vec } from "../fx.ts";
import { surface } from "../rocks.ts";
import { along, belt, chance, type Actor, type Lane, type Rock, type Staging, type Volley } from "../staging.ts";

const GO = 6.5;
/** Seconds of the world: the Anselm's shield, her plating and her back; the last of the ice in the way; the one behind it runs; her shield, plate and end. */
const BARE = 83, TORN = 88, ENDS = 90.6, OPEN = 124, RUNS = 121, DOWN = 143, THIN = 150, GONE = 155;
/** How far off the chain is: its near side, the channel, and its far side. */
const FRONT = 3000, CHANNEL = 3450, BACK = 3960;
type Way = NonNullable<Actor["path"]>;
/** Gap to gap, stopping to shoot; and out into the open when the ice comes down. */
const SLY: Way = [[-10, -180, 30, CHANNEL], [22, 250, 30, CHANNEL], [36, 480, 30, CHANNEL], [43, 530, 30, CHANNEL], [52, 1060, 30, CHANNEL], [58, 1110, 30, CHANNEL], [65.5, 1560, 30, CHANNEL], [76, 1640, 30, CHANNEL], [80, 1970, 30, CHANNEL], [85, 2020, 30, CHANNEL], [96, 2420, 30, CHANNEL], [RUNS, 2460, 30, CHANNEL], [127, 2580, 34, 3270], [135, 2790, 44, 2820], [145, 3220, 60, 2420], [160, 4000, 86, 2050], [200, 6400, 120, 1200]];
/** Where her nose is between shots: along the channel, however she stops and starts, and one long turn out of it. */
const ALONG: Way = [[-10, 0, 0, 0], [100, 1100, 0, 0], [112, 1220, 0, -6], [121, 1300, 3, -36], [130, 1362, 8, -100], [142, 1444, 16, -188], [160, 1592, 32, -290], [200, 1950, 74, -470]];
/** The mountains. In front: between them are the gaps she shoots through. */
const wall = (x: number, r: number, seed: number, z = FRONT): Rock => ({ at: [x, (chance(seed, 3) - 0.4) * 90, z + (chance(seed, 4) - 0.5) * 120], r, seed });
const HIDES = [wall(1673, 118, 12), wall(2130, 205, 6), wall(2510, 185, 23), wall(2875, 170, 9)];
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
const DOWNS = [shells(HIDES[1]!, 116.6, "flagship"), shells(HIDES[2]!, 118.8, "flagship"), shells(HIDES[0]!, 120, "vigil"), shells(HIDES[3]!, OPEN - 2.1, "vanguard")];

/** Nothing else in the way of a hull, a shot or a lens. */
const at = (p: Way, t: number): Vec => { const i = Math.max(0, p.findLastIndex((s) => s[0] <= t)), a = p[i]!, b = p[Math.min(p.length - 1, i + 1)]!, k = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; };
const SHOTS = [[39.6, 0.1], [54, -0.2], [66.6, 0.35], [71, -0.35], [75.2, 0.2], [80, 0.4], [81.2, -0.3], [82.4, 0.1], [83.9, 0.45], [84.9, -0.05]] as const;
/** Her gun is the ship, so she aims by turning all of herself: broadside to the way she is going, coasting, then back along it to run. */
const AIMS = [[27, 38, 44, 53], [55, 65.4, 86.5, 97]] as const;
const NOSE: Way = (() => {
  const soft = (k: number) => { const u = Math.min(1, Math.max(0, k)); return u * u * u * (u * (6 * u - 15) + 10); }, out: [number, number, number, number][] = [];
  let [x, y, z]: Vec = [0, 0, 0];
  for (let t = -10; t < 200; t += 0.5) {
    out.push([t, x, y, z]);
    const a = along(ALONG, t), b = along(ALONG, t + 0.5), v: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], me = at(SLY, t), it = ours("anselm", t + 3.6);
    const w = Math.max(...AIMS.map(([from, on, off, back]) => soft((t - from) / (on - from)) * (1 - soft((t - off) / (back - off))))), yaw = Math.atan2(it[2] - me[2], it[0] - me[0]) * w + Math.atan2(v[2], v[0]) * (1 - w), rise = ((it[1] - me[1]) / CHANNEL) * w + (v[1] / (Math.hypot(v[0], v[2]) || 1)) * (1 - w);
    x += Math.cos(yaw) * 5; y += rise * 5; z += Math.sin(yaw) * 5;
  }
  return out;
})();
const LANES: Lane[] = [
  { along: SLY.map(([, x, y, z]) => [x, y, z]), r: 120 }, { along: [[-1300, 110, 0], [2300, 110, 0]], r: 330 },
  ...SHOTS.map(([t]): Lane => ({ along: [at(SLY, t), ours("anselm", t + 3.6)], r: 46 })), ...[128, 134, 140, 146, 152].map((t): Lane => ({ along: [ours("flagship", t), at(SLY, t)], r: 60 })), ...DOWNS.map(({ rock }): Lane => ({ along: [[600, 120, 0], rock.at], r: 60 })),
];
const clear = (p: Vec, r: number) => LANES.every((l) => l.along.slice(1).every((b, i) => { const a = l.along[i]!, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, k = Math.min(1, Math.max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); return Math.hypot(p[0] - a[0] - d[0] * k, p[1] - a[1] - d[1] * k, p[2] - a[2] - d[2] * k) > l.r + r * 1.2; }));
const ICE: Rock[] = [...KEEPS, ...DOWNS.map((d) => d.rock)];
/** Behind her, and the chain going on both ways until it is lost in the haze. */
for (let i = 0; i < 13; i++) ICE.push(wall(-1200 + i * 430 + chance(i, 7) * 120, 190 + chance(i, 8) * 120, 50 + i, BACK));
for (let i = 0; i < 64; i++) { const s = i % 2 ? 1 : -1, x = s > 0 ? 4200 + (i >> 1) * 330 : -1500 - (i >> 1) * 330, z = (i % 4 < 2 ? FRONT : BACK) + (chance(i, 11) - 0.5) * 500, r = 110 + chance(i, 12) ** 2 * 210; ICE.push({ at: [x, (chance(i, 13) - 0.5) * 220, z], r, seed: 90 + i }); }
/** What has broken off them, thick along the chain, and the ring's own gravel between it and us. */
ICE.push(...belt({ from: [-1600, -230, 2620], to: [5200, 260, 4300], seed: 7, many: 1.1, lanes: LANES }));
for (let i = 0; i < 2600; i++) { const r = 0.5 + chance(i, 4) ** 6 * 15, p: Vec = [chance(i, 1) * 7600 - 2400, (chance(i, 2) + chance(i, 5) - 1) * 26, chance(i, 3) * 3900 - 1200]; if (clear(p, r)) ICE.push({ at: p, r, seed: 60 + i }); }

const boom = ([start, x]: readonly [number, number], big = 1): Volley => ({ from: { on: "eel", where: [0.2, 0.6, 0] }, to: { on: "anselm", where: [x, 0.05, 0.5] }, gun: "boom", side: "rim", start, end: start + 0.01, every: 9, spread: [6, 3, 2], size: big });
const beam = (start: number, end: number, x: number): Volley => ({ from: { on: "flagship", where: [0.36, 0.3, 0.27] }, to: { on: "eel", where: [x, 0.3, -0.4] }, gun: "phase", side: "navy", start, end, every: 1, size: 1.1 });
const rod = (lands: number, x: number, on: "flagship" | "vigil" = "flagship"): Volley => ({ from: { on, where: [0.5, 0.45, 0.2] }, to: { on: "eel", where: [x, 0.05, 0] }, gun: "ballista", side: "navy", size: 2, fast: 2300, start: lands - 1.3, end: lands - 1.29, every: 9, spread: [5, 3, 3] });
const lost = { shield: { until: 1e4 } };

export const byrne: Staging = {
  sky: { deep: "#04070c", dust: "#1d2c3a", glow: "#0d1c28", sun: [-0.78, 0.36, -0.3], sunTint: "#e6f2ff", sunSize: 0.9, fill: 0.4 },
  world: { at: [7000, 0, 21000], r: 8300, land: "#4a5c6a", sea: "#2c4458", air: "#6f9cc4", seed: 8.1, shine: 0.12, ring: { inner: 10600, outer: 36000, tint: "#64798a" } },
  grade: { exposure: 1.1, dark: "#1f3a52", light: "#f0f6ff", bleach: 0.24 }, hand: 0.08, ice: true, rocks: ICE, dust: { y: 0, thick: 20, tint: "#b9d2e4", cover: 0.26 },
  actors: [
    { id: "vanguard", kind: "destroyer", at: [LINE.vanguard, 105, 0], vel: [GO, 0, 0], drive: 0.5, seeks: [{ from: 92, to: 121, at: [2500, 20, 2700], bright: 0.5 }, { from: 121, to: 170, at: { on: "eel" }, bright: 0.35 }], ...lost },
    { id: "anselm", kind: "destroyer", at: [LINE.anselm, 105, 0], vel: [GO, 0, 0], dark: ENDS + 0.4, shield: { until: BARE, failing: 26 }, armor: TORN, breaks: { at: ENDS, cuts: [-0.34, 0.36], apart: 0.3, lead: 2.4, how: "spine" },
      jolts: SHOTS.map(([t], i) => ({ at: t + 3.55, by: i > 4 ? 0.09 : 0.05 })),
      power: { cores: 1, plan: [{ at: -10, shield: 0.25, drive: 0.45, guns: 0.1 }, { at: 56, shield: 1, drive: 0, guns: 0 }, { at: BARE, shield: 0, drive: 0.6, guns: 0.4 }] } },
    { id: "flagship", kind: "dreadnought", at: [LINE.flagship, 135, 0], vel: [GO, 0, 0], drive: 0.5, ready: 108, seeks: [{ from: 91, to: 116, at: [1900, 40, 2700], bright: 0.5 }, { from: 116, to: 170, at: { on: "eel" }, bright: 0.35 }], ...lost },
    { id: "vigil", kind: "destroyer", at: [LINE.vigil, 105, 0], vel: [GO, 0, 0], drive: 0.5, seeks: [{ from: 93, to: 121, at: [700, 20, 2700], bright: 0.5 }, { from: 121, to: 170, at: { on: "eel" }, bright: 0.35 }], ...lost },
    // Her lamp is her sight: it comes on before each shot, on the place she is about to hit.
    { id: "eel", kind: "cruiser", wears: "sniper", seeks: SHOTS.map(([t, x]) => ({ from: t - 2.6, to: t + 0.5, at: { on: "anselm", where: [x, 0.05, 0.5] } })), at: [0, 0, 0], path: SLY, steers: NOSE, heavy: 1.5, shield: { until: DOWN, failing: 12 }, armor: THIN, spin: [0.01, 0.01, 0.03], dark: GONE + 0.4, breaks: { at: GONE, cuts: [-0.25, 0.2], apart: 0.35, lead: 3, how: "burn" },
      power: { cores: 1, plan: [{ at: -10, shield: 0, drive: 0.25, guns: 0.7 }, { at: RUNS - 1.5, shield: 0.4, drive: 0.6, guns: 0 }, { at: DOWN, shield: 0, drive: 1, guns: 0 }] } },
    // Another of them, further on, who has not fired yet.
    { id: "other", kind: "cruiser", wears: "sniper", at: [6100, 40, CHANNEL - 60], vel: [0, 0, 0], turns: [{ at: -30, over: 1, by: [2.48, 0, 0] }], drive: 0.03, ready: 146, power: { cores: 1, plan: [{ at: -10, shield: 0, drive: 0.03, guns: 0.97 }] } },
  ],
  volleys: [
    ...SHOTS.map((s, i) => boom(s, i > 4 ? 1.25 : 1)), { ...boom([900, 0]), from: { on: "other", where: [0.2, 0.6, 0] }, to: { on: "vanguard" } },
    ...DOWNS.flatMap((d) => d.volleys),
    beam(131, 136.4, 0.2), beam(137.6, DOWN + 0.8, -0.2),
    ...[145, 146.6, 148.2, 149.6, 151, 152.6, 154].map((t, i) => rod(t, [0.4, -0.2, 0.15, -0.4, 0.3, -0.75, -0.7][i]!, i % 3 === 2 ? "vigil" : "flagship")),
  ],
  bridge: ([[11, 24], [50, 62], [90, 110], [158, 168]] as const).map(([from, to]) => ({ from, to, tall: 1.35, side: -0.82, who: "cast.recruit", ahead: 0.3, others: [{ who: "cast.admiral", side: 0.62, ahead: 0.9 }, { who: "cast.flagcaptain", side: 1.5, ahead: 0.5 }] })),
};
