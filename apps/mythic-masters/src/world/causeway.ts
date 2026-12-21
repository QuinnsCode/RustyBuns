// The trail as a road (#8259): you run faster on it, and where it meets water it goes over on planks instead of leaving
// you to wade (the north woods' trail crossed nearly ten minutes of lake). One list of planks is both what is drawn and
// what holds you up. No three.js: view.ts draws the planks and asks `deck` how high you stand.
import type { Trail } from "./trail.ts";

export interface Plank { x: number; y: number; z: number; yaw: number; /** Half its width, where it isn't the trail's. */ half?: number }
/** Metres from one plank to the next, half the deck's width, and how far it stands over the water. */
export const GAP = 0.9, HALF = 1.7, LIFT = 0.45;
/** Running on the trail, this many times your pace; and how near its line counts as on it, metres. */
export const ROAD_PACE = 1.8, ROAD_WIDTH = 5;
const CELL = 2;
const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

/** The planks of trail `t`: over water deeper than `deep`, and a few more each side so both ends land on the bank. */
export function planksOf(t: Pick<Trail, "pts">, ground: (x: number, z: number) => number, water: (x: number, z: number) => number, deep = 0.05): Plank[] {
  const all: (Plank & { wet: boolean })[] = [];
  for (let i = 0; i + 1 < t.pts.length; i++) {
    const a = t.pts[i]!, b = t.pts[i + 1]!, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.floor(L / GAP), yaw = Math.atan2(dz, dx);
    for (let j = 0; j < n; j++) {
      const x = a.x + (dx * j) / n, z = a.z + (dz * j) / n, wl = water(x, z);
      all.push({ x, z, y: wl + LIFT, yaw, wet: wl - ground(x, z) > deep });
    }
  }
  const over = 4, out: Plank[] = [];
  let last = -Infinity;
  all.forEach((p, i) => {
    if (p.wet) last = i;
    const next = all.slice(i + 1, i + 1 + over).some((q) => q.wet);
    if (p.wet || i - last <= over || next) out.push({ x: p.x, y: Math.max(p.y, ground(p.x, p.z) + 0.08), z: p.z, yaw: p.yaw });
  });
  return out;
}

/** How high the deck stands at (x, z), or undefined off it. `under`: only planks no higher than this count, so you can
 *  walk below a bridge. */
export function deckOf(planks: readonly Plank[]): (x: number, z: number, under?: number) => number | undefined {
  const cells = new Map<string, Plank[]>();
  for (const p of planks) {
    const h = p.half ?? HALF, n = Math.ceil(h / CELL) * 2, c = Math.cos(p.yaw), s = Math.sin(p.yaw), into = new Set<string>();
    for (let i = -n; i <= n; i++) for (const g of [-GAP, 0, GAP]) { const v = (i / n) * h; into.add(key(p.x + g * c - v * s, p.z + g * s + v * c)); }
    for (const k of into) { const at = cells.get(k); if (at) at.push(p); else cells.set(k, [p]); }
  }
  return (x, z, under = Infinity) => {
    let y: number | undefined;
    for (const p of cells.get(key(x, z)) ?? []) {
      const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      if (p.y <= under && Math.abs(dx * c + dz * s) <= GAP && Math.abs(dz * c - dx * s) <= (p.half ?? HALF) && (y === undefined || p.y > y)) y = p.y;
    }
    return y;
  };
}

/** Whether (x, z) is on the trail's line, near enough to run it as a road. */
export function onRoad(t: Pick<Trail, "pts"> | undefined, x: number, z: number): boolean {
  if (!t) return false;
  for (let i = 0; i + 1 < t.pts.length; i++) {
    const a = t.pts[i]!, b = t.pts[i + 1]!, dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - a.x - dx * u, z - a.z - dz * u) <= ROAD_WIDTH) return true;
  }
  return false;
}
