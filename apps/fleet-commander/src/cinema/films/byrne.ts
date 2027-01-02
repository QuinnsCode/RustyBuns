// Byrne, along the ice: our line goes past the ring of a pale giant with the belt on its left hand. The belt is deep: thin
// broken stuff first, then boulders, then mountains, and three layers in there is a way through. One ship of theirs is
// drifting down it, dark, with a gun nearly as long as herself. She turns like a dancer as she fires, so her slugs bow
// round the ice, and what comes in points back at a gap she was never in. The Anselm runs for it and takes them all on
// one spot of her side, until her side gives. So he turns the line to meet the ice, shields and guns to the front, and
// takes the field down from the front of it to the back, metal and all, until there is nowhere left to dance but out in
// the open. She was not the only one. The other goes back in, and draws the light round herself.
import type { Vec } from "../fx.ts";
import { surface } from "../rocks.ts";
import { along, belt, bow, bowed, chance, poseOf, type Actor, type Lane, type Rock, type Staging, type Volley } from "../staging.ts";

type Way = NonNullable<Actor["path"]>;
/** Seconds of the world: the Anselm's side, her plating, her back; our line turns; the field starts to go; she runs; her shield, plate and end. */
const BARE = 83.6, TORN = 88.6, ENDS = 91.4, TURN = 107, WIPE = 128, RUNS = 147, DOWN = 174, THIN = 179, GONE = 184;
/** The way through, and what lies on either side of it: how far off each layer is, how big its ice is, how far it is strewn. */
const CHANNEL = -3650;
/** She drifts back along the belt, a ship's length in thirty seconds; then down, round and out, the only way that is left. */
const SLY: Way = [[-10, 2500, 20, CHANNEL], [10, 2440, 26, -3660], [23, 2400, 22, CHANNEL], [34, 2340, 18, -3640], [44, 2280, 24, CHANNEL], [61, 2120, 20, -3670], [70, 2030, 26, CHANNEL], [83, 1900, 20, -3640], [92, 1820, 16, CHANNEL], [107, 1720, 18, -3660], [118, 1650, 22, CHANNEL], [127, 1590, 20, -3645], [139, 1510, 16, CHANNEL], [146, 1445, 10, -3640], [150, 1340, -34, -3570], [154, 1165, -165, -3400], [158, 965, -240, -3150], [162, 780, -165, -2860], [166, 650, -30, -2560], [172, 590, 50, -2200], [178, 620, 80, -1950], [186, 700, 90, -1700], [220, 1100, 90, -700]];
/** Ours, by the second: which way they look (radians to the left of the line) and how fast they go. They gather way into the
 *  turn, have the front of the field ahead of them as it starts to go, and are still coming round as the last of it does. */
const HEADS: Way = [[-10, 0, 12, 0], [TURN - 7, 0, 13, 0], [TURN, 0.03, 22, 0], [TURN + 7, 0.42, 34, 0], [TURN + 14, 0.8, 32, 0], [WIPE, 0.98, 26, 0], [WIPE + 12, 1.3, 18, 0], [WIPE + 24, 1.62, 12, 0], [WIPE + 38, 1.8, 7, 0], [188, 1.84, 5, 0], [240, 1.84, 5, 0]];
/** `swing`: how much further round than the flagship a ship comes, so the two ends of the line bend in on the field. */
const comes = (x0: number, y: number, swing = 1): Way => { const out: [number, number, number, number][] = []; let x = x0 - 120, z = 0; for (let t = -10; t <= 230; t += 1) { out.push([t, x, y, z]); const [turned, fast] = along(HEADS, t + 0.5), yaw = turned * swing; x += Math.cos(yaw) * fast; z -= Math.sin(yaw) * fast; } return out; };
/** Three lengths of the flagship from each ship to the next: 1400. */
const PATHS = { vanguard: comes(2540, 105, 1.3), flagship: comes(-260, 135), vigil: comes(-1660, 105, 0.8) } as const;
/** The Anselm: in line, and then she runs for it, up and over and hard across. Nothing stops a wreck out here: from her last
 *  blow she keeps the way she had, outward, and the line has to turn inside her. */
const LOST = 88, WAY: Vec = [36, -3.5, 7.2], FROM: Vec = [2830, 133, 232];
const RUN: Way = [[-10, 1020, 105, 0], [0, 1140, 105, 0], [40, 1620, 105, 0], [56, 1812, 105, 0], [62, 1902, 108, 4], [66, 2005, 122, 34], [71, 2200, 148, 100], [77, 2430, 164, 152], [83, 2650, 150.5, 196], ...[0, 4, 8, 16, 32, 64, 132].map((k) => [LOST + k, FROM[0] + WAY[0] * k, FROM[1] + WAY[1] * k, FROM[2] + WAY[2] * k] as const)];
const at = (who: keyof typeof PATHS, t: number): Vec => along(PATHS[who], t);

/** Ice is not one thing: clear blue, white, dirty, and rock full of iron. */
const STUFF = ["#ffffff", "#c9e4ff", "#9fc6ee", "#dfe6ea", "#8f8a86", "#6d5a4c", "#4b4440"] as const;
/** Every piece its own shape: boulders, slabs, splinters. */
const vary = (r: Rock, i: number): Rock => { const k = chance(i, 31), s = chance(i, 32); const what = Math.floor(chance(i, 33) ** 1.5 * STUFF.length); return { ...r, tint: STUFF[what]!, iron: what > 4, long: k < 0.42 ? [1, 0.85 + s * 0.3, 1] : k < 0.68 ? [1.5 + s * 0.5, 0.62, 0.8] : k < 0.86 ? [1.25, 0.42 + s * 0.15, 1.2] : [0.7, 1.45 + s * 0.4, 0.75] }; };

const FAST = 2400;
/** Three slugs to a mountain, and down it comes. */
const shells = (r: Rock, first: number, who: keyof typeof PATHS) => {
  const long = r.long ?? [1, 1, 1], plain = { ...r, long: [Math.min(1.3, long[0]), Math.max(0.7, long[1]), Math.max(0.8, long[2])] as Vec };
  const hits = [0, 0.7, 1.3].map((late, i) => { const land = first + late, o = at(who, land), d = [o[0] - r.at[0] + (i - 1) * 420, o[1] - r.at[1] + (i % 2) * 300, o[2] - r.at[2]] as const, n = Math.hypot(...d), way: Vec = [d[0] / n, d[1] / n, d[2] / n]; return { at: land, way, far: n }; });
  const rock: Rock = { ...plain, shelled: hits.map(({ at, way }) => ({ at, way })), gone: first + 1.8, hard: 24 };
  const volleys = hits.map(({ at, way, far }, i): Volley => { const k = surface(plain, way), start = at - (far - k) / FAST; return { from: { on: who, where: [0.7 - i * 0.25, 0.5, i % 2 ? 0.2 : -0.2] }, to: [r.at[0] + way[0] * k, r.at[1] + way[1] * k, r.at[2] + way[2] * k], gun: "heat", side: "navy", size: 2.6, fast: FAST, start, end: start + 0.01, every: 9, spread: 0 }; });
  return { rock, volleys };
};
const big = (x: number, y: number, z: number, r: number, seed: number): Rock => vary({ at: [x, y, z], r, seed }, seed);
/** From the front of the field to the back of it, and from the near layer in: the mountains that go, and who takes them. */
const DOWNS = [
  shells(big(2560, 60, -2330, 120, 12), WIPE, "vanguard"), shells(big(2230, -70, -2700, 215, 6), WIPE + 2.4, "flagship"), shells(big(1880, 90, -2290, 105, 23), WIPE + 4.6, "flagship"), shells(big(1950, 40, -3130, 270, 9), WIPE + 6.4, "vanguard"),
  shells(big(1530, -110, -2720, 190, 18), WIPE + 9, "flagship"), shells(big(1440, 130, -3180, 245, 31), WIPE + 11.6, "vigil"), shells(big(1130, 20, -2350, 125, 14), WIPE + 14, "flagship"),
  shells(big(1010, 150, -3120, 285, 27), WIPE + 19.6, "flagship"), shells(big(760, 60, -2720, 180, 42), WIPE + 24.5, "vigil"), shells(big(330, 40, -3080, 230, 36), WIPE + 29, "flagship"),
] as const;

/** When she throws, where along the Anselm it goes in, and what she throws toward: past the ice, and it bends round behind it. The last is for the flagship. */
type Throw = readonly [at: number, x: number, off: Vec, finds?: Volley["finds"], on?: "flagship"];
/** What she is after is what runs along inside the Anselm: some go through plate, and some find the power to her guns or her drives. */
const GUNS = { mains: 1 } as const, DRIVES = { mains: -1 } as const;
const WIDE: Vec = [900, 420, 1700], BACK: Vec = [-2300, 520, 1500];
const THROWS: readonly Throw[] = [[40, -0.3, WIDE, "plate"], [66, 0.12, BACK, "plate"], [70.2, 0.1, BACK, GUNS], [73, 0.14, WIDE, "plate"], [76.4, 0.1, WIDE, DRIVES], [79.7, 0.12, WIDE, "plate"], [81.9, 0.1, WIDE, GUNS], [83.6, 0.2, WIDE, "plate"], [87.2, 0, WIDE, DRIVES], [118.4, 1.95, WIDE, undefined, "flagship"]];
const EACH = 0.16, SWINGS = 0.34;
const sent = ([t, x, off, finds, on]: Throw) => {
  const me = along(SLY, t), via: Vec = [me[0] + off[0], me[1] + off[1], me[2] + off[2]], d = [via[0] - me[0], via[2] - me[2]] as const, turn = off[0] < 0 ? 1 : -1, n = EACH * SWINGS * turn;
  return { t, x, on, finds, me, at: via, turn, yaw: Math.atan2(d[1], d[0]), rise: off[1] / Math.hypot(...d), fan: [-d[1] * n, 0, d[0] * n] as Vec };
};
/** Her gun is the ship, so she aims by turning all of herself. Seen from close, it is a dance: she winds up, comes round
 *  slowly, sweeps through the throw and lets the sweep carry her on. */
const NOSE: Way = (() => {
  const turns: [number, number, number, number][] = [[-10, 2.9, 0, 0], [30, 2.75, 0, 0]], out: [number, number, number, number][] = [];
  for (const s of THROWS.map(sent)) {
    const danced = s.t === 40 || s.t === 66 || s.on;
    if (danced) turns.push([s.t - 5, s.yaw - 1.25 * s.turn, 0, 0], [s.t - 2.4, s.yaw - 0.82 * s.turn, s.rise * 0.5, 0]);
    for (const k of danced ? [-0.6, 0, 0.6] : [-0.6, 0.5]) turns.push([s.t + k, s.yaw + k * SWINGS * s.turn, s.rise, 0]);
    if (danced && s.t !== 66) turns.push([s.t + 3, s.yaw + 0.8 * s.turn, 0, 0]);
  }
  turns.push([128, 2.9, 0, 0], [143, 2.95, 0, 0]);
  for (let t = 150; t < 220; t += 2) { const p = along(SLY, t - 1), q = along(SLY, t + 1); turns.push([t, Math.atan2(q[2] - p[2], q[0] - p[0]), (q[1] - p[1]) / (Math.hypot(q[0] - p[0], q[2] - p[2]) || 1), 0]); }
  // The short way round, always.
  for (let i = 1; i < turns.length; i++) { while (turns[i]![1] - turns[i - 1]![1] > Math.PI) turns[i]![1] -= Math.PI * 2; while (turns[i]![1] - turns[i - 1]![1] < -Math.PI) turns[i]![1] += Math.PI * 2; }
  let [x, y, z]: Vec = [0, 0, 0];
  for (let t = -10; t < 218; t += 0.5) { out.push([t, x, y, z]); const [yaw, rise] = along(turns, t + 0.25); x += Math.cos(yaw) * 5; y += rise * 5; z += Math.sin(yaw) * 5; }
  return out;
})();

/** Nothing else in the way of a hull, a slug or a lens. */
const struck = (s: ReturnType<typeof sent>) => (s.on ? at("flagship", s.t + 3.6) : along(RUN, s.t + 3.9));
const LANES: Lane[] = [
  { along: SLY.map(([, x, y, z]) => [x, y, z]), r: 135 }, { along: [[-2600, 110, 0], [4300, 110, 0]], r: 420 }, { along: RUN.map(([, x, y, z]) => [x, y, z]), r: 200 }, ...Object.values(PATHS).map((p): Lane => ({ along: p.filter(([t]) => t > TURN).map(([, x, y, z]) => [x, y, z]), r: 260 })),
  ...THROWS.map(sent).map((s): Lane => ({ along: Array.from({ length: 13 }, (_, i) => bow(s.me, s.at, struck(s), i / 12)), r: 46 })), ...[164, 168, 172, 178, 184].map((t): Lane => ({ along: [at("flagship", t), along(SLY, t)], r: 70 })), ...DOWNS.map(({ rock }): Lane => ({ along: [[rock.at[0], 120, -700], rock.at], r: 40 })),
  { along: [[300, 40, -4590], [-900, 60, -4760]], r: 150 }, { along: [[60, 110, -4330], [300, 40, -4590]], r: 60 },
  // The lens that runs ahead of her as she comes out.
  { along: SLY.filter(([t]) => t >= 146 && t < 190).map(([, x, y, z]) => [x - 270, y + 100, z + 240]), r: 120 }, 
  // And the one that looks in at her through the hole.
  { along: [[1560, 300, -1250], [1470, 12, CHANNEL]], r: 190 },
];
const clear = (p: Vec, r: number) => LANES.every((l) => l.along.slice(1).every((b, i) => { const a = l.along[i]!, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, k = Math.min(1, Math.max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); return Math.hypot(p[0] - a[0] - d[0] * k, p[1] - a[1] - d[1] * k, p[2] - a[2] - d[2] * k) > l.r + r * 1.25; }));
const apart = (p: Vec, r: number, from: readonly Rock[]) => from.every((o) => Math.hypot(p[0] - o.at[0], p[1] - o.at[1], p[2] - o.at[2]) > (r + o.r) * 0.95);
const PEAKS: Rock[] = DOWNS.map((d) => d.rock);
/** The layers: how far off, how deep, how high and low they lie, how many mountains, from what size to what size. */
const LAYERS = [[-2320, 260, 130, 34, 26, 120], [-2720, 200, 210, 30, 50, 230], [-3130, 190, 260, 26, 80, 330], [-4230, 240, 330, 30, 90, 400], [-4980, 300, 420, 34, 70, 460], [-5800, 500, 520, 40, 60, 520]] as const;
LAYERS.forEach(([z, deep, high, many, small, most], n) => {
  for (let i = 0; i < many * 3; i++) { const id = 400 + n * 200 + i, r = small + chance(id, 1) ** 2.6 * (most - small), p: Vec = [-2800 + chance(id, 2) * 8600, (chance(id, 3) + chance(id, 4) - 1) * high, z + (chance(id, 5) - 0.5) * deep]; if (clear(p, r * 1.2) && apart(p, r, PEAKS)) PEAKS.push(vary({ at: p, r, seed: id }, id)); }
});
/** What has broken off them, thick along the belt; and the ring's own gravel between it and us. */
const LOOSE: Rock[] = belt({ from: [-2600, -260, -4400], to: [5600, 280, -2150], seed: 7, many: 1.25, lanes: LANES }).map(vary);
for (let i = 0; i < 2200; i++) { const r = 0.5 + chance(i, 4) ** 6 * 13, p: Vec = [chance(i, 1) * 8200 - 2600, (chance(i, 2) + chance(i, 5) - 1) * 26, 1200 - chance(i, 3) * 3600]; if (clear(p, r)) LOOSE.push(vary({ at: p, r, seed: 60 + i }, i)); }
/** What bursts sweeps the small stuff near it away with it, so a layer that is gone is gone. */
const swept = (r: Rock): Rock => {
  if (r.gone !== undefined || r.r > 260) return r;
  let near: { at: number; way: Vec } | null = null;
  for (const { rock } of DOWNS) { const d = [r.at[0] - rock.at[0], r.at[1] - rock.at[1], r.at[2] - rock.at[2]] as const, n = Math.hypot(...d) || 1, reach = 420 + rock.r; if (n > reach) continue; const late = rock.gone! + n / 520; if (near && near.at < late) continue; const k = (70 + 130 * (1 - n / reach)) / (1 + r.r / 150); near = { at: late, way: [(d[0] / n) * k * 0.6, (Math.sign(d[1]) || 1) * k * (0.7 + chance(r.seed, 9) * 0.6), (d[2] / n) * k * 0.6] }; }
  return near ? { ...r, blown: near } : r;
};
/** One far mountain stood with its foot through the ring, right behind the second sniper, and the ring cut a straight line across it. */
const lifted = PEAKS.findIndex((r) => r.r > 265 && Math.hypot(r.at[0] - 850, r.at[2] + 5839) < 5);
const ICE = [...PEAKS, ...LOOSE].map((r, i) => swept(i === lifted ? { ...r, at: [r.at[0], r.at[1] + 175, r.at[2]] } : r));

/** Three slugs down one swing, each let go a little further round it, and all of them come in at one place. */
const sling = (s: ReturnType<typeof sent>): Volley => ({ from: { on: "eel", where: [0.2, 0.6, 0] }, to: s.on ? { on: s.on, where: [s.x, 0.1, 0] } : { on: "anselm", where: [s.x, 0.05, -0.5] }, gun: "sling", side: "rim", start: s.t, end: s.t + EACH * 2.1, every: EACH, spread: [1.5, 1, 1], size: s.on ? 1.6 : 0.5, held: Boolean(s.on), ...(s.finds && { finds: s.finds }), via: { at: s.at, fan: s.fan } });
/** How dark the side away from the sun is: 1 is one sun and nearly black, as it would be. The owner's rule for the games holds
 *  here too: cheat the light just enough that everything can be seen. Only its strength is cheated, never its grey. */
export const SHADE = 0.45;
/** What turns heads on the bridge (the first wake in the ring, the Anselm coming apart, the sniper's end), and the orders the crew bend to: "Keep formation tight!" and "Destroy the field". */
const STIRS = [{ at: 53.5, across: -1.2 }, { at: ENDS + 1.2, across: -0.1 }, { at: GONE + 1.6, across: 0 }], ORDERS = [94.9, 105.6];
/** What each throw at the Anselm does to her as it goes through: she swings away from the blow and leans over, a little
 *  further each time, and a little longer before her thrusters have her back. The blows land ahead of her middle. */
const SHOVES = THROWS.flatMap((thrown, i) => { if (thrown[4]) return []; const s = sent(thrown); const hard = 0.022 + i * 0.005; return [{ at: s.t + bowed(s.me, s.at, struck(s)) / 1000 + EACH, by: [-hard, hard * 0.25, hard * 1.6] as Vec, over: 2.6 + i * 0.35 }]; });
/** Held on one spot of her, from the front of the flagship, however she turns. */
const SPOT = 0.12;
const beam = (start: number, end: number, from: number): Volley => ({ from: { on: "flagship", where: [0.5, 0.3, from] }, to: { on: "eel", where: [SPOT, 0.2, 0.4] }, gun: "phase", side: "navy", start, end, every: 1, size: 1.1 });
const rod = (lands: number, x: number, finds: NonNullable<Volley["finds"]>, on: "flagship" | "vigil"): Volley => ({ finds, from: { on, where: [0.6, 0.45, 0.2] }, to: { on: "eel", where: [x, 0.05, 0] }, gun: "ballista", side: "navy", size: 2, fast: 2300, start: lands - 0.8, end: lands - 0.79, every: 9, spread: [4, 3, 3] });
/** When the slugs thrown at the flagship get to her. */
const HELD = 122;
const lost = { shield: { until: 1e4 } };
const FIELD = [2100, 30, -2700] as const, seeks = (from: number) => [{ from, to: TURN + 6, at: FIELD, bright: 0.45 }, { from: 150, to: 183, at: { on: "eel" }, bright: 0.35 }];
export const byrne: Staging = {
  sky: { deep: "#04070c", dust: "#1d2c3a", glow: "#0d1c28", sun: [-0.78, 0.36, 0.3], sunTint: "#e6f2ff", sunSize: 0.9, fill: 0.4 - 0.35 * SHADE, around: 1.6 - SHADE, thrown: { tint: "#9fb4c4", k: 0.9 - 0.6 * SHADE } },
  world: { at: [7000, 0, -21000], r: 8300, land: "#4a5c6a", sea: "#2c4458", air: "#6f9cc4", seed: 8.1, shine: 0.12, ring: { inner: 10600, outer: 36000, tint: "#64798a" } },
  grade: { exposure: 1.1, dark: "#1f3a52", light: "#f0f6ff", bleach: 0.24 }, hand: 0.05, still: true, vacuum: true, adrift: [0.24, 0, 0.03], ice: true, rocks: ICE, dust: { y: 0, thick: 20, tint: "#b9d2e4", cover: 0.26 },
  actors: [
    { id: "vanguard", kind: "destroyer", at: [0, 0, 0], path: PATHS.vanguard, heavy: 0.8, drive: 0.8, seeks: seeks(96), ...lost },
    { id: "anselm", kind: "destroyer", at: [0, 0, 0], path: RUN, runs: true, shoves: SHOVES, heavy: 0.8, edge: { from: 62, to: 76, tilt: -0.5, over: 9 }, dark: ENDS + 0.4, spin: [0.01, 0.004, 0.03], shield: { until: BARE, failing: 14 }, armor: TORN, breaks: { at: ENDS, cuts: [-0.3, 0.34], apart: 0.3, lead: 2.4, how: "spine" },
      power: { cores: 1, plan: [{ at: -10, shield: 0.25, drive: 0.4, guns: 0.1 }, { at: 57, shield: 0.3, drive: 0.7, guns: 0 }, { at: BARE, shield: 0, drive: 0.8, guns: 0.1 }] } },
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: PATHS.flagship, heavy: 0.8, drive: 0.85, ready: 108, seeks: seeks(95), ...lost },
    { id: "vigil", kind: "destroyer", at: [0, 0, 0], path: PATHS.vigil, heavy: 0.8, drive: 0.8, seeks: seeks(97), ...lost },
    // Dark, and no lamp on her: a light would tell them where she is.
    { id: "eel", kind: "cruiser", wears: "sniper", at: [0, 0, 0], path: SLY, steers: NOSE, heavy: 0.01, turns: [{ at: 34.6, over: 9.5, by: [0, 0, Math.PI * 2] }, { at: 60.6, over: 9.5, by: [0, 0, -Math.PI * 2] }, { at: 148, over: 9, by: [0, 0, -Math.PI * 2] }], shield: { until: DOWN, failing: 9 }, armor: THIN, spin: [0.01, 0.01, 0.03], dark: GONE + 0.4, breaks: { at: GONE, cuts: [-0.25, 0.2], apart: 0.35, lead: 3, how: "burn" },
      power: { cores: 1, plan: [{ at: -10, shield: 0, drive: 0.04, guns: 0.9 }, { at: RUNS - 1.5, shield: 0.2, drive: 0.8, guns: 0 }, { at: 163, shield: 0.5, drive: 0.5, guns: 0 }, { at: DOWN, shield: 0, drive: 1, guns: 0 }] } },
    // Another of them, two layers further in. She has seen it all, and she backs away.
    { id: "other", kind: "cruiser", wears: "sniper", at: [0, 0, 0], path: [[-10, 300, 40, -4590], [190, 260, 40, -4595], [196, 235, 41, -4600], [202, 180, 43, -4608], [210, 80, 47, -4622], [230, -240, 58, -4668]], steers: [[-10, 0, 0, 0], [230, 2400, 0, 700]], heavy: 0.01, veil: { from: 197.5, over: 5.5, show: 0.35 }, drive: 0.03, power: { cores: 1, plan: [{ at: -10, shield: 0, drive: 0.03, guns: 0.97 }] } },
  ],
  // All of her shield is in front, and it holds: each slug sinks into it over her bow and stops.
  touches: [0, 0.17, 0.34].map((late, i) => ({ on: "flagship", at: HELD + late, where: [0.93, 0.12 - i * 0.05, -0.3 + i * 0.08], size: 1.1, hold: 0.5 })),
  volleys: [
    ...THROWS.map((s) => sling(sent(s))), { ...sling({ ...sent(THROWS[0]!), t: 900 }), from: { on: "other", where: [0.2, 0.6, 0] }, to: { on: "vanguard" } },
    ...DOWNS.flatMap((d) => d.volleys),
    beam(164.5, DOWN + 0.8, 0.27), beam(166, DOWN + 0.8, -0.27),
    ...[175.4, 176.4, 177.4, 178.3, 179.8, 181.2, 182.6].map((t, i) => rod(t, [0.12, 0.05, 0.2, -0.1, 0.3, -0.3, 0.1][i]!, i === 1 ? GUNS : i === 4 ? DRIVES : "plate", i % 3 === 2 ? "vigil" : "flagship")),
  ],
  bridge: ([[10, 23], [52, 61], [92, 107], [185, 194]] as const).map(([from, to]) => ({ from, to, tall: 1.35, side: -0.82, who: "cast.recruit", ahead: 0.3, others: [{ who: "cast.admiral", side: 0.62, ahead: 0.9 }, { who: "cast.flagcaptain", side: 1.5, ahead: 0.5 }], stirs: STIRS, orders: ORDERS })),
};
/** Where the flagship is and which way she looks, for whoever sets the cameras. */
export const headed = (t: number) => poseOf(byrne.actors.find((a) => a.id === "flagship")!, t);
