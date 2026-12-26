// A plot's land as data: the shapes a world built with @world/kit hands the page, and its mood (sky, light, weather,
// chimney smoke), so Agent Galaxy can stand everyone's land side by side in one 3D scene. Shapes, colours and bounded
// numbers only. A neighbour's code never runs in that scene, and what a frame sends is checked here like anything else
// from outside. No DOM.
import { arr, bool, check, int, num, obj, oneOf, opt, raw, str, type Of } from "@rustybuns/util/guard";
import { Game, Tune } from "./play.ts";

/** A plot is this many units square, centred on 0: the kit's SIZE and the galaxy's. */
export const PLOT = 200;
const coord = num(-4000, 4000);
const colour = str(7, { re: /^#[0-9a-f]{6}$/ });

/** One mesh: its corners (x, y, z), faces, colour, see-through amount, glow, `s` for shapes that are never the ground
 *  (many merged into one), and for many copies a 4x4 matrix each. */
const Part = obj({ p: arr(coord, 60_000), i: opt(arr(int(0, 20_000), 120_000)), c: colour, o: opt(num(0, 1)), e: opt(num(0, 4)), s: opt(bool()), m: opt(arr(coord, 48_000)), a: opt(int(0, 63)) });
/** One mesh; `a` names the mover (`Land.moves`) it rides on, its corners then round that mover's spot, not the plot's. */
export type Part = Of<typeof Part>;

/** Something that moves (the kit's `move`), as numbers only: a neighbour's code never runs in the galaxy. Its parts go
 *  round a loop of points (`path`, x y z after x y z, `s` seconds a lap, a point twice is a stop, `face` turns them the
 *  way they go) or stay at `at`, and about that spot spin (`spin` radians a second), swing (`swing` radians either way,
 *  or with `slam` lifted slowly and dropped, a hammer's beat), bob (`bob` units up and down) and pulse (`pulse`, a
 *  share of their size). `axis` is what spin and swing turn round; `rate` is radians a second for swing, bob and pulse;
 *  `yaw` faces it (radians about y, on top of the way a path turns it), and `axis` with it; `phase` a head start in seconds. */
const Mover = obj({
  at: arr(coord, 3, { min: 3 }), path: opt(arr(coord, 192, { min: 6 })), s: opt(num(1, 600)), face: opt(bool()),
  spin: opt(num(-6, 6)), axis: opt(oneOf(["x", "y", "z"])), swing: opt(num(0, Math.PI)), slam: opt(bool()),
  bob: opt(num(0, 40)), pulse: opt(num(0, 0.9)), rate: opt(num(0, 20)), phase: opt(num(0, 600)), yaw: opt(num(-Math.PI, Math.PI)),
});
export type Mover = Of<typeof Mover>;

/** A spot that rings as a walker comes within `r` of it: `f`, the note in hertz. */
const Chime = obj({ x: num(-PLOT / 2, PLOT / 2), z: num(-PLOT / 2, PLOT / 2), r: num(1, 40), f: num(100, 2000) });
export type Chime = Of<typeof Chime>;

/** A stop where a walker who stands still gets on mover `a` as it comes by (within `r`), and rides it, `h` over its
 *  spot (on a carriage's roof), till they walk. */
const Ride = obj({ a: int(0, 63), x: num(-PLOT / 2, PLOT / 2), z: num(-PLOT / 2, PLOT / 2), r: num(1, 30), h: opt(num(0, 20)) });
export type Ride = Of<typeof Ride>;

/** Water that may reach the plot's edge, where the galaxy stands it up as a wall: its surface, colour, middle and size. */
const Sea = obj({ y: num(-50, 250), c: colour, x: coord, z: coord, w: num(0, 4000), d: num(0, 4000) });

const lap = (u: number) => ((u % 1) + 1) % 1;

/** Where a mover is at `t` seconds: its spot, the way it faces (radians about y), how far it has turned about its axis
 *  and its size. The galaxy and the kit (kit.ts, the same sums in its own words) both draw from this. */
export function pose(m: Mover, t: number) {
  const k = t + (m.phase ?? 0), w = (m.rate ?? 1) * k, p = m.path;
  let x = m.at[0]!, y = m.at[1]!, z = m.at[2]!, yaw = m.yaw ?? 0;
  if (p && p.length >= 6) {
    const n = Math.floor(p.length / 3), u = lap(k / (m.s ?? 20)) * n, i = Math.floor(u), f = u - i;
    const at = (j: number) => (j % n) * 3, a = at(i), b = at(i + 1);
    x = p[a]! + (p[b]! - p[a]!) * f; y = p[a + 1]! + (p[b + 1]! - p[a + 1]!) * f; z = p[a + 2]! + (p[b + 2]! - p[a + 2]!) * f;
    // The way to the next point that isn't straight up or a stop.
    if (m.face !== false) for (let d = 0; d < n; d++) {
      const c = at(i + d), e = at(i + d + 1), dx = p[e]! - p[c]!, dz = p[e + 2]! - p[c + 2]!;
      if (dx || dz) { yaw += Math.atan2(dx, dz); break; }
    }
  }
  const beat = m.slam ? (lap(w / (2 * Math.PI)) < 0.8 ? lap(w / (2 * Math.PI)) / 0.8 : 1 - (lap(w / (2 * Math.PI)) - 0.8) / 0.2) : Math.sin(w);
  return { x, y: y + (m.bob ?? 0) * Math.sin(w), z, yaw, turn: (m.spin ?? 0) * k + (m.swing ?? 0) * beat, scale: 1 + (m.pulse ?? 0) * Math.sin(w) };
}

/** Whether a ride's mover came within reach of its stop at any time from `from` to `to` seconds, not only at the ends: a
 *  slow device's frames can be further apart than the moment a train is at its platform. */
export function cameBy(m: Mover, ride: Ride, from: number, to: number): boolean {
  // One lap back is every spot it passes.
  for (let t = to, end = Math.max(from, to - (m.s ?? 20)); ; t = Math.max(end, t - 1 / 30)) {
    const p = pose(m, t);
    if (Math.hypot(p.x - ride.x, p.z - ride.z) <= ride.r) return true;
    if (t <= end) return false;
  }
}

const Spot = obj({ x: num(-PLOT / 2, PLOT / 2), y: num(0, 120), z: num(-PLOT / 2, PLOT / 2) });
/** The air over a plot: the sky's two colours, fog, the sun and the sky's fill, how much lights bloom, what falls or
 *  floats there, where chimneys smoke and whether cars fly. */
export const Mood = obj({
  top: colour, low: colour, fog: colour, near: num(40, 800), far: num(200, 1500),
  sun: colour, power: num(0, 4), sky: colour, dirt: colour, fill: num(0, 3), bloom: num(0, 1.2),
  weather: oneOf(["clear", "rain", "snow", "fireflies"]), smoke: opt(arr(Spot, 12)), cars: opt(bool()),
});
export type Mood = Of<typeof Mood>;

/** A land with no mood of its own, and open land: a clear day. */
export const DAY: Mood = {
  top: "#5b97d6", low: "#d6e8fb", fog: "#c4dcf0", near: 260, far: 900,
  sun: "#fff0d0", power: 1.8, sky: "#dfeaff", dirt: "#6b6a45", fill: 1.2, bloom: 0.25, weather: "clear",
};

/** The kit's walls: a WALLS by WALLS grid over the plot, row by row from the north-west, "1" where nobody walks. */
export const WALLS = 32;
const Solid = str(WALLS * WALLS, { min: WALLS * WALLS, re: /^[01]+$/ });
/** `hop`: how high a walker bounces there (low gravity). */
export const Land = obj({ parts: arr(Part, 300), mood: opt(Mood), solid: opt(Solid), moves: opt(arr(Mover, 64)), hop: opt(num(0, 6)), chimes: opt(arr(Chime, 16)), ride: opt(Ride), sea: opt(Sea), game: opt(Game), tune: opt(Tune) });
export type Land = Of<typeof Land>;
const Said = obj({ parts: arr(Part, 300), mood: opt(raw), solid: opt(raw), moves: opt(raw), hop: opt(raw), chimes: opt(raw), ride: opt(raw), sea: opt(raw), game: opt(raw), tune: opt(raw) });
const Moves = arr(Mover, 64), Hop = num(0, 6), Chimes = arr(Chime, 16);

/** Whether a walker may stand at (x, z) on this land, each from 0 to 1 across the plot (x east, z south). */
export const walkable = (land: Land | null | undefined, x: number, z: number) => {
  if (!land?.solid) return true;
  const cell = (v: number) => Math.max(0, Math.min(WALLS - 1, Math.floor(v * WALLS)));
  return land.solid[cell(z) * WALLS + cell(x)] !== "1";
};

/** Most triangles one plot may put in the shared scene. */
const TRIANGLES = 250_000;
/** How high a plot's shape may reach. How far out doesn't matter: the galaxy cuts every land at its border (border.ts). */
const HIGH = 250;

/** Where a part's corners (or its copies) reach: the farthest east-west or north-south, and the highest. */
export function reach({ p, m }: Part) {
  let out = 0, up = 0;
  const see = (x: number, y: number, z: number, wide = 0) => { out = Math.max(out, Math.abs(x) + wide, Math.abs(z) + wide); up = Math.max(up, y + wide); };
  if (!m) for (let i = 0; i + 2 < p.length; i += 3) see(p[i]!, p[i + 1]!, p[i + 2]!);
  else {
    let size = 0;
    for (const v of p) size = Math.max(size, Math.abs(v));
    // A copy is its place plus the shape stretched by its longest column.
    for (let i = 0; i + 15 < m.length; i += 16) see(m[i + 12]!, m[i + 13]!, m[i + 14]!, size * Math.max(Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!), Math.hypot(m[i + 8]!, m[i + 9]!, m[i + 10]!)) - size);
  }
  return { out, up };
}

/** How far a moving part's corners (or copies) reach from its mover's spot, any way it turns. */
function radius({ p, m }: Part) {
  let size = 0;
  for (let i = 0; i + 2 < p.length; i += 3) size = Math.max(size, Math.hypot(p[i]!, p[i + 1]!, p[i + 2]!));
  if (!m) return size;
  let out = 0;
  for (let i = 0; i + 15 < m.length; i += 16) out = Math.max(out, Math.hypot(m[i + 12]!, m[i + 13]!, m[i + 14]!) + size * Math.max(Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!), Math.hypot(m[i + 4]!, m[i + 5]!, m[i + 6]!), Math.hypot(m[i + 8]!, m[i + 9]!, m[i + 10]!)));
  return out;
}

/** Whether a part riding `mover` stays under the plot's ceiling wherever the mover takes it. */
function staysUnder(part: Part, mover: Mover) {
  const r = radius(part) * (1 + (mover.pulse ?? 0)), spots = mover.path ?? mover.at, lift = mover.bob ?? 0;
  if (spots.length % 3) return false;
  for (let i = 1; i < spots.length; i += 3) if (spots[i]! + lift + r > HIGH) return false;
  return true;
}

/** The land from what a frame said, or null: what stays under the ceiling, up to a plot's worth of
 *  triangles. What passes the plot's edge is kept: the scene cuts it there, so nobody's shape covers a neighbour. A mood or walls that don't check out are left behind; the shapes still stand. Moves
 *  that don't check out are left behind with the parts that ride them. */
export function landFrom(said: unknown): Land | null {
  const land = check(Said, said);
  if (!land) return null;
  const moves = check(Moves, land.moves) ?? [];
  let left = TRIANGLES;
  const parts = land.parts.filter((part) => {
    const corners = part.p.length / 3;
    if (part.i?.some((i) => i >= corners)) return false;
    if (part.a !== undefined) {
      const mover = moves[part.a];
      if (!mover || !staysUnder(part, mover)) return false;
    } else if (reach(part).up > HIGH) return false;
    left -= ((part.i?.length ?? corners) / 3) * (part.m ? part.m.length / 16 : 1);
    return left >= 0;
  });
  if (!parts.length) return null;
  const mood = check(Mood, land.mood), solid = check(Solid, land.solid), hop = check(Hop, land.hop), chimes = check(Chimes, land.chimes), sea = check(Sea, land.sea);
  // A ride only on a mover that goes somewhere, and never off the plot (a rider is a walker).
  const ride = check(Ride, land.ride), carried = ride ? moves[ride.a] : undefined;
  // A game only when every mover it speaks of came too.
  const game = check(Game, land.game), named = game ? [...game.spots.flatMap((s) => s.a ?? []), ...game.gates.map((g) => g.a), ...(game.items ?? []).map((i) => i.a)] : [], tune = check(Tune, land.tune);
  const onPlot = (p: readonly number[]) => p.every((v, i) => i % 3 === 1 || Math.abs(v) < PLOT / 2);
  return {
    parts, ...(mood ? { mood } : {}), ...(solid ? { solid } : {}), ...(parts.some((p) => p.a !== undefined) ? { moves } : {}),
    ...(hop ? { hop } : {}), ...(chimes?.length ? { chimes } : {}), ...(ride && carried?.path && onPlot(carried.path) ? { ride } : {}),
    ...(sea ? { sea } : {}),
    ...(game && named.every((a) => moves[a] && parts.some((p) => p.a === a)) ? { game } : {}),
    ...(tune ? { tune } : {}),
  };
}

/** Whether a part is nearly half the plot across, both ways: a big fish out by the edge isn't. */
function wide({ p }: Part) {
  const across = (axis: number) => { let lo = Infinity, hi = -Infinity; for (let i = axis; i < p.length; i += 3) { lo = Math.min(lo, p[i]!); hi = Math.max(hi, p[i]!); } return hi - lo; };
  return across(0) >= PLOT * 0.45 && across(2) >= PLOT * 0.45;
}
/** A part that covers most of the plot: its ground. */
export const isGround = (part: Part) => !part.m && !part.s && part.a === undefined && part.p.length > 300 && reach(part).out >= PLOT * 0.45 && wide(part);
