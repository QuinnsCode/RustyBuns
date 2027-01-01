// The crowd for the neighbour grid sample and its test: round bodies that push each other apart, and so spread out.
import { Near } from "../../src/near.ts";

export interface Dot { x: number; z: number; pushed: boolean }
export const SIZE = 5;

/** One step: everyone too close to somebody moves off a little. Returns how many pairs were looked at. */
export function settle(dots: Dot[], width: number, depth: number): number {
  const near = new Near<Dot>(SIZE * 2);
  for (const d of dots) { near.add(d, d.x, d.z); d.pushed = false; }
  let looked = 0;
  for (const d of dots) for (const o of near.within(d.x, d.z, SIZE)) {
    looked++;
    if (o === d) continue;
    if (d.x === o.x && d.z === o.z) d.x += d.x > width / 2 ? -0.1 : 0.1; // on the very same spot there is no way apart, so pick one
    const dx = d.x - o.x, dz = d.z - o.z, far = Math.hypot(dx, dz);
    if (far >= SIZE) continue;
    const by = (SIZE - far) / far / 4;
    d.x = Math.min(width, Math.max(0, d.x + dx * by)); d.z = Math.min(depth, Math.max(0, d.z + dz * by));
    d.pushed = true;
  }
  return looked;
}
