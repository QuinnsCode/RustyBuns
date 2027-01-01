// The yard for the floor sample and its test: crates to walk round, a pond, and a path. In pixels.
import { type Box, inOutline, outOfBox, toLine } from "../../src/floor.ts";

export const YOU = 14;
export const CRATES: Box[] = [
  { cx: 200, cz: 110, hw: 70, hd: 16, turn: 0.5 },
  { cx: 330, cz: 250, hw: 34, hd: 34, turn: -0.3 },
  { cx: 120, cz: 270, hw: 16, hd: 50, turn: 0.2 },
];
export const POND: readonly (readonly [number, number])[] = [[430, 60], [590, 60], [590, 210], [530, 210], [530, 130], [430, 130]];
export const PATH: readonly (readonly [number, number])[] = [[20, 200], [250, 180], [400, 320], [620, 290]];

/** Walk by (dx, dz), sliding round the crates, in moves no longer than half your radius. */
export function walk(p: { x: number; z: number }, dx: number, dz: number): void {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (YOU / 2)));
  for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; for (const c of CRATES) outOfBox(p, c, YOU); }
}

/** What is underfoot: the pond, the path, or grass. */
export function ground(p: { x: number; z: number }): "pond" | "path" | "grass" {
  if (inOutline(p.x, p.z, POND)) return "pond";
  return PATH.some((b, i) => i > 0 && toLine(p.x, p.z, ...PATH[i - 1]!, ...b) < 12) ? "path" : "grass";
}
