// What the sim rides on. A level answers "how high is the floor here" in any direction, lists its
// pieces (the view meshes them by sampling each piece's own height) and its rails, and says where
// to start and where the walls are. The sim imports this type, never a particular level.
import type { Gap } from "./levels/pieces.ts";

export type PieceKind = "ramp" | "box";

export type Piece = {
  kind: PieceKind;
  name: string;
  x: number; z: number; // centre on the floor
  yaw: number; // local +z points along (sin yaw, cos yaw), local +x along (cos yaw, -sin yaw)
  w: number; d: number; // footprint: width across x, depth along z, in local units
  h0: number; h1: number; // top height at local z = -d/2 and +d/2 (a straight rise)
  /** Top height at a point in the piece's own frame (centre origin); 0 outside the footprint. */
  height(localX: number, localZ: number): number;
  /** Which Blender module (src/render/kit.ts) dresses it; none keeps the sampled mesh. */
  look?: Look;
};

/**
 * A wooden ramp whose surface runs along z, a concrete block, stairs of `steps` treads `run` deep, a granite boulder,
 * a fallen log lying along z, a wooden hip, or a rhyolite stack: flat-topped, a tall column, or one with a boulder balanced on it.
 */
export type Look = { kind: "ramp" | "block" | "rock" | "log" | "hip" | "cliff" | "bowl" | "table" | "bench" | "boardwalk" | "stack" | "column" | "balanced" } | { kind: "stairs"; steps: number; run: number };

export type RailKind = "rail" | "ledge" | "coping";

export type Rail = {
  kind: RailKind;
  a: { x: number; z: number };
  b: { x: number; z: number };
  y: number; // height of the bar or lip at `a`
  y2?: number; // height at `b` when the bar slopes (a handrail down stairs); `y` when absent
  chain?: true; // one segment of a bar bent along a path: a grind runs on into the segment that meets its end
  post?: true; // a chained bar stands on a post under its `a` end (the other joints stand on the bar's own stiffness)
};

/** Something solid standing on the ground (a sequoia): the rider can't pass below its top. */
export type Obstacle = { x: number; z: number; r: number; tall: number; kind?: "post" };

/** The bar's height a fraction `t` (0..1) of the way from `a` to `b`. */
export const railY = (r: Rail, t: number) => r.y + ((r.y2 ?? r.y) - r.y) * Math.min(1, Math.max(0, t));

/** Where a rail's posts stand: a post every 4 m, none within 10 m of either end so the bar can be entered and left from the ground. */
export function railPosts(r: Rail): { x: number; y: number; z: number }[] {
  if (r.kind !== "rail") return [];
  if (r.chain) return r.post ? [{ x: r.a.x, y: r.y, z: r.a.z }] : []; // a bent bar stands on a post every few joints
  const len = Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z) || 1, out = [];
  for (let d = 10; d <= len - 10; d += 4) out.push({ x: r.a.x + ((r.b.x - r.a.x) * d) / len, y: railY(r, d / len), z: r.a.z + ((r.b.z - r.a.z) * d) / len });
  return out;
}

/** How far under the bar a post tops out, past the 0.25 m window in which a falling board is caught by the bar. */
const POST_GAP = 0.3;

/** The rail posts of a level as obstacles, standing from its floor to a hand's breadth under the bar: a grind passes over them, and a board dropping onto the bar is caught by it before its post can stop the board. */
export function postObstacles(rails: Rail[], floor: (x: number, z: number) => number): Obstacle[] {
  return rails.flatMap(railPosts).flatMap((p) => {
    const tall = p.y - floor(p.x, p.z) - POST_GAP;
    return tall > 0.05 ? [{ x: p.x, z: p.z, r: 0.05, tall, kind: "post" as const }] : [];
  });
}

export type Spawn = { name: string; x: number; z: number; yaw: number };
export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export type Level = {
  name: string;
  /** The floor's height at a world point: the highest piece there, or 0. */
  height(x: number, z: number): number;
  pieces: Piece[];
  rails: Rail[];
  obstacles?: Obstacle[];
  spawns: Spawn[];
  bounds: Bounds;
  /** Named gaps: a landing that clears one rides away however far it fell (a park's signature drop is meant to be ridden). */
  gaps?: Gap[];
};

/** A straight-rise piece (kicker, box, ramp): h0 to h1 along local z. */
export function piece(kind: PieceKind, name: string, x: number, z: number, yaw: number, w: number, d: number, h0: number, h1: number): Piece {
  return {
    kind, name, x, z, yaw, w, d, h0, h1,
    height: (lx, lz) => (Math.abs(lx) > w / 2 || Math.abs(lz) > d / 2 ? 0 : h0 + ((lz + d / 2) / d) * (h1 - h0)),
  };
}

/** A world point in a piece's own frame. */
export function toLocal(p: Piece, x: number, z: number): [number, number] {
  const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return [dx * c - dz * s, dx * s + dz * c];
}

/** Metres a side of the cells `gridOf` files things under. */
const CELL = 16;

/** Files things by the grid cells a circle of `reach(t)` round each covers, in their own order, so a lookup at a point sees
 * only what is near it: a park of thousands of pieces or earthworks answers as fast as a plaza of five. */
export function gridOf<T extends { x: number; z: number }>(items: T[], reach: (t: T) => number): (x: number, z: number) => T[] {
  const grid = new Map<number, T[]>(), key = (i: number, j: number) => i * 65536 + j, none: T[] = [];
  for (const t of items) {
    const r = reach(t);
    for (let i = Math.floor((t.x - r) / CELL); i <= Math.floor((t.x + r) / CELL); i++) for (let j = Math.floor((t.z - r) / CELL); j <= Math.floor((t.z + r) / CELL); j++) {
      const k = key(i, j), cell = grid.get(k);
      if (cell) cell.push(t); else grid.set(k, [t]);
    }
  }
  return (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? none;
}

/** Builds a Level whose `height` is the highest piece under the point. */
export function makeLevel(l: Omit<Level, "height">): Level {
  const near = gridOf(l.pieces, (p) => Math.hypot(p.w, p.d) / 2);
  return {
    ...l,
    height(x, z) {
      let h = 0;
      for (const p of near(x, z)) {
        const [lx, lz] = toLocal(p, x, z);
        if (Math.abs(lx) > p.w / 2 || Math.abs(lz) > p.d / 2) continue;
        h = Math.max(h, p.height(lx, lz));
      }
      return h;
    },
  };
}

/** The board's footprint: half its length (along the heading) and half its width, in metres. The drawn deck
 * (`DECK` in models.ts) is exactly this big, so anything it touches on screen it touches in the ride. */
export const BOARD = { halfLen: 2.2, halfWid: 0.65 };
/** What the terrain tests (a box side, a ramp lip, a wall face) sample: the deck's width, but only the middle of its length,
 * since the ground follows under a long deck and its overhanging ends ride up over a rise instead of stopping at it. */
export const FOOT = { halfLen: 0.8, halfWid: BOARD.halfWid };

/**
 * The obstacle the board is inside, if any. The board is a rectangle pointing along `yaw`, so a tree
 * grazes its side or catches its nose well before the middle of the board gets there.
 */
export function hitObstacle(level: Level, x: number, z: number, y: number, yaw = 0) {
  const sn = Math.sin(yaw), cs = Math.cos(yaw);
  return level.obstacles?.find((o) => {
    if (y >= level.height(o.x, o.z) + o.tall) return false;
    const dx = o.x - x, dz = o.z - z;
    const along = dx * sn + dz * cs, across = dx * cs - dz * sn; // the tree in the board's frame
    const gx = Math.max(0, Math.abs(along) - BOARD.halfLen), gz = Math.max(0, Math.abs(across) - BOARD.halfWid);
    return gx * gx + gz * gz < o.r * o.r;
  });
}

/** The chained segment a grind carries on to when it leaves `r` at one end (`forward`: the `b` end), and the way it runs on it (+1 from its `a`, -1 from its `b`). */
export function nextRail(rails: Rail[], from: number, forward: boolean): { i: number; dir: 1 | -1 } | null {
  const r = rails[from]!;
  if (!r.chain) return null;
  const e = forward ? r.b : r.a;
  for (let i = 0; i < rails.length; i++) {
    const q = rails[i]!;
    if (i === from || !q.chain) continue;
    if (Math.hypot(q.a.x - e.x, q.a.z - e.z) < 0.05) return { i, dir: 1 };
    if (Math.hypot(q.b.x - e.x, q.b.z - e.z) < 0.05) return { i, dir: -1 };
  }
  return null;
}

/** Where along a rail (0..1) the point projects, and how far off its line it is. */
export function onRail(r: Rail, x: number, z: number) {
  const dx = r.b.x - r.a.x, dz = r.b.z - r.a.z, len = Math.hypot(dx, dz);
  const t = ((x - r.a.x) * dx + (z - r.a.z) * dz) / (len * len);
  return { t, off: Math.hypot(x - (r.a.x + dx * t), z - (r.a.z + dz * t)), dx: dx / len, dz: dz / len, len };
}
