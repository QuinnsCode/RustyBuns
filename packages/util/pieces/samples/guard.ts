// The yard for the sight sample and its test: a guard, two pillars, a low wall of crates and a bush. Metres.
import { clearLine, HIDING, inCone, seenWithin, type Cover, type Scene } from "../../src/sight.ts";

export const YARD = { w: 32, h: 18, range: 15, half: 0.6 } as const;
export const GUARD = { x: 6, y: 9 } as const;
export const BUSH = { x: 15, y: 4, r: 1.4 } as const;
export const COVERS: readonly Cover[] = [{ x: 12, y: 11, r: 1, tall: 4 }, { x: 20, y: 5, r: 1, tall: 4 }, ...[7.4, 8.4, 9.4].map((y) => ({ x: 14, y, r: 0.7, tall: 0.95 }))];
const yard: Scene<Cover> = { height: () => 0, near: () => COVERS };

/** What the guard, facing this way (0 along x), makes of you, and why. */
export function look(facing: number, x: number, y: number, crouched: boolean): "seen" | "too far" | "behind its back" | "hidden behind something" {
  const inBush = crouched && Math.hypot(x - BUSH.x, y - BUSH.y) < BUSH.r, how = inBush ? HIDING.inBush : crouched ? HIDING.crouched : HIDING.standing;
  const dx = x - GUARD.x, dy = y - GUARD.y;
  if (Math.hypot(dx, dy) > seenWithin(YARD.range, how)) return "too far";
  if (!inCone(facing, Math.atan2(dy, dx), YARD.half)) return "behind its back";
  return clearLine(yard, GUARD.x, GUARD.y, 1.6, x, y, crouched ? 0.6 : 1.1) ? "seen" : "hidden behind something";
}
