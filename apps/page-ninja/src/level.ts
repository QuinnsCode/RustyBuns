// A level from the boxes on a page. A search plays the real physics from the start, so the switch, the door and the
// gold are where it got to, and mines and drones stay off the way it went: every level can be finished, on foot,
// without the rope.
import { mulberry32 } from "@rustybuns/util";
import { at, body, HH, HW, LEFT, RIGHT, step, UP, world, type Body, type Box, type Point, type World } from "./sim.ts";

export interface Solid extends Box {
  kind: "text" | "button" | "image";
  /** The rope can catch it: a button, a link or a picture. */
  hook: boolean;
}
export interface Drone { x0: number; x1: number; y: number; speed: number; from: number }
export interface Level {
  world: World; start: Point; switch: Point; door: Point; gold: Point[]; mines: Point[]; drones: Drone[];
  /** The keys for each step of one way through, start to switch to door. */
  way: Uint8Array;
}
export const GOLD_R = 5, MINE_R = 4, DRONE_R = 9, SWITCH_R = 8, DOOR_R = 11;

export const droneAt = (d: Drone, tick: number): Point => {
  const span = d.x1 - d.x0, along = (d.from + tick * d.speed) % (span * 2);
  return { x: d.x0 + (along < span ? along : span * 2 - along), y: d.y };
};
/** Whether the ninja's body touches a circle. */
export const touches = (b: Point, p: Point, r: number) => Math.hypot(Math.max(0, Math.abs(b.x - p.x) - HW), Math.max(0, Math.abs(b.y - p.y) - HH)) < r;

const HOLD = 6, CELL = 16, MOST = 140_000;
const TRIES = [0, LEFT, RIGHT, UP, UP | LEFT, UP | RIGHT] as const;
interface Node { b: Body; from: Node | null; keys: number }

/** Everywhere the ninja can get to from `b`, soonest first. */
function explore(w: World, b: Body): Node[] {
  const seen = new Set<number>(), out: Node[] = [{ b: { ...b }, from: null, keys: 0 }];
  const side = (v: number, by: number) => (v < -by ? 0 : v > by ? 2 : 1);
  for (let i = 0; i < out.length && out.length < MOST; i++) {
    const node = out[i]!;
    for (const keys of TRIES) {
      const b = { ...node.b };
      for (let k = 0; k < HOLD && !b.dead; k++) step(w, b, keys);
      if (b.dead) continue;
      const cell = Math.floor(b.y / CELL) * 1000 + Math.floor(b.x / CELL);
      // Speed in steps finer than one try adds, or a standing start would look like nothing happened.
      const key = ((cell * 16 + Math.max(0, Math.min(15, Math.round(b.vx / 0.75) + 8))) * 3 + side(b.vy, 1)) * 3 + (b.rise > 0 ? 2 : b.held ? 1 : 0);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ b, from: node, keys });
    }
  }
  return out;
}
function keysTo(node: Node): number[] {
  const out: number[] = [];
  for (let n: Node = node; n.from; n = n.from) out.push(n.keys);
  return out.reverse().flatMap((k) => Array<number>(HOLD).fill(k));
}
/** One visit to each place the search stood. */
function spots(nodes: readonly Node[]): Node[] {
  const seen = new Set<string>();
  return nodes.filter((n) => {
    const key = `${Math.floor(n.b.x / 24)},${Math.round(n.b.y)}`;
    return n.b.ground && !seen.has(key) && seen.add(key);
  });
}

/** A level on these boxes, or null when there is too little here to stand on. `hard` adds mines and drones. */
export function build(solids: readonly Solid[], w: number, h: number, seed: number, hard: number): Level | null {
  const map = world(solids, w, h), random = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T | undefined => list[Math.floor(random() * list.length)];
  const open = (x: number, y: number) => at(map, map.hull, x, y) === 0;
  const apart = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

  const stands: Point[] = [];
  for (let x = HW + 8; x < w - HW; x += 24) for (let y = HH + 1; y < h - HH; y++) if (open(x, y) && !open(x, y + 1)) stands.push({ x, y });
  if (stands.length < 12 || solids.length < 4) return null;

  // Start high on the left if that gets somewhere, else wherever gets furthest.
  let start = stands[0]!, all: Node[] = [];
  for (const [fx, fy] of [[0.1, 0.1], [0.9, 0.1], [0.5, 0.4], [0.1, 0.95], [0.9, 0.95]] as const) {
    const aim = { x: fx * w, y: fy * h }, s = stands.reduce((a, b) => (apart(a, aim) <= apart(b, aim) ? a : b));
    const got = explore(map, body(s.x, s.y));
    if (got.length > all.length) { all = got; start = s; }
    if (spots(all).length > stands.length * 0.4) break;
  }

  // The switch goes on one of the page's own buttons when it can, and the door far from it.
  const standing = spots(all).filter((n) => apart(n.b, start) > Math.min(w, h) * 0.3);
  const on = (n: Node) => solids[at(map, map.hull, n.b.x, n.b.y + 1) - 1];
  const toSwitch = pick(standing.filter((n) => on(n)?.kind === "button")) ?? pick(standing);
  if (!toSwitch) return null;
  const sw = { x: toSwitch.b.x, y: toSwitch.b.y };
  const doors = spots(explore(map, toSwitch.b)).filter((n) => apart(n.b, sw) > 80 && apart(n.b, start) > 60).sort((a, b) => apart(b.b, sw) - apart(a.b, sw));
  const toDoor = pick(doors.slice(0, Math.ceil(doors.length / 4)));
  if (!toDoor) return null;
  const door = { x: toDoor.b.x, y: toDoor.b.y };

  const way = Uint8Array.from([...keysTo(toSwitch), ...keysTo(toDoor)]), walked: Point[] = [], me = body(start.x, start.y);
  for (const k of way) { step(map, me, k); walked.push({ x: me.x, y: me.y }); }

  // Gold in short rows, where the search has been.
  const gold: Point[] = [], rest = all.filter((n) => apart(n.b, start) > 40);
  for (let i = 0; i < 11; i++) {
    const n = pick(rest);
    if (!n) break;
    const many = 2 + Math.floor(random() * 4), tall = random() < 0.35 ? 2 : 1;
    for (let c = 0; c < many; c++) for (let r = 0; r < tall; r++) {
      const p = { x: Math.round(n.b.x) + c * 15, y: Math.round(n.b.y) + 2 - r * 15 };
      if (open(p.x, p.y) && gold.every((g) => apart(g, p) > 13) && apart(p, sw) > 22 && apart(p, door) > 24) gold.push(p);
    }
  }

  const clear = (p: Point, r: number) => !walked.some((q) => touches(q, p, r));
  const mines: Point[] = [], drones: Drone[] = [];
  const many = Math.round(w * h / 75_000 * (1 + hard * 0.25));
  for (let i = 0; i < 400 && mines.length < many; i++) {
    const s = pick(stands)!, p = { x: s.x, y: s.y + HH - 1 };
    if (apart(p, start) > 90 && apart(p, sw) > 45 && apart(p, door) > 45 && clear(p, MINE_R + 9) && mines.every((m) => apart(m, p) > 55)) mines.push(p);
  }
  // A drone walks a flat run back and forth.
  for (let i = 0; i < 300 && drones.length < Math.min(5, 1 + hard); i++) {
    const s = pick(stands)!, y = s.y;
    let x0 = s.x, x1 = s.x;
    while (x0 > s.x - 130 && open(x0 - 1, y) && !open(x0 - 1, y + 1)) x0--;
    while (x1 < s.x + 130 && open(x1 + 1, y) && !open(x1 + 1, y + 1)) x1++;
    if (x1 - x0 < 90) continue;
    const d: Drone = { x0, x1, y, speed: 0.8 + random() * 0.5, from: Math.floor(random() * 200) };
    const near = (p: Point, far: number) => Math.abs(p.y - y) < 40 && p.x > x0 - far && p.x < x1 + far;
    if (near(start, 60) || near(sw, 20) || near(door, 20) || drones.some((o) => near({ x: o.x0, y: o.y }, 130))) continue;
    if (!walked.some((q, t) => touches(q, droneAt(d, t + 1), DRONE_R + 5))) drones.push(d);
  }
  return { world: map, start, switch: sw, door, gold, mines, drones, way };
}
