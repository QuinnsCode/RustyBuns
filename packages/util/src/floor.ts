// Shapes on a floor: the three questions a walking or top-down game keeps asking. How far is this line, am I inside this
// outline, and how do I get out of this box. Flat sums on two numbers, in any unit; call them x and z or x and y.
// Card: pieces/floor.md.
import { clamp, clamp01 } from "./index.ts";

/** How far along the line from a to b the nearest point to p is: 0 at a, 1 at b, never past either end. */
export function alongLine(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  return len2 === 0 ? 0 : clamp01(((px - ax) * dx + (pz - az) * dz) / len2);
}

/** How far p is from the line from a to b: a wall, a path, a rail, a cable. */
export function toLine(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const t = alongLine(px, pz, ax, az, bx, bz);
  return Math.hypot(px - (ax + t * (bx - ax)), pz - (az + t * (bz - az)));
}

/** Is (x, z) inside this outline: a lake, a room, a park? Corners in order, any shape, and the last joins the first. */
export function inOutline(x: number, z: number, outline: readonly (readonly number[])[]): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i]!, b = outline[j]!, az = a[1]!, bz = b[1]!;
    if (az > z !== bz > z && x < ((b[0]! - a[0]!) * (z - az)) / (bz - az) + a[0]!) inside = !inside;
  }
  return inside;
}

/** A box on the floor seen from above: its middle, half its width and depth, and how far it is turned. */
export type Box = { cx: number; cz: number; hw: number; hd: number; turn: number };

/**
 * Push a round body out of a box it has walked into: straight back off a side or a corner, so it slides along, or out the
 * nearest side when its middle is already in. True if it moved. Move no more than half the radius between calls, or a fast
 * body goes through.
 */
export function outOfBox(p: { x: number; z: number }, box: Box, radius: number): boolean {
  const c = Math.cos(box.turn), s = Math.sin(box.turn), dx = p.x - box.cx, dz = p.z - box.cz;
  const lx = dx * c - dz * s, lz = dx * s + dz * c, px = clamp(lx, -box.hw, box.hw), pz = clamp(lz, -box.hd, box.hd);
  let ox = lx - px, oz = lz - pz;
  const far = Math.hypot(ox, oz);
  if (far >= radius) return false;
  if (far < 1e-6) [ox, oz] = box.hw - Math.abs(lx) < box.hd - Math.abs(lz) ? [Math.sign(lx) || 1, 0] : [0, Math.sign(lz) || 1];
  else { ox /= far; oz /= far; }
  const tx = px + ox * radius, tz = pz + oz * radius;
  p.x = box.cx + tx * c + tz * s;
  p.z = box.cz - tx * s + tz * c;
  return true;
}
