// Sight: can this one see that one? Three questions, cheapest first: is it close enough, seeing how it hides; is it in
// front; and does anything stand between? Floor numbers x and y, heights apart, all in metres. Card: pieces/sight.md.
// Side: shared
import { wrapAngle } from "./angle.ts";
import { alongLine } from "./floor.ts";

/** How a hider cuts the distance it can be seen from: to a `share` of it, and never further than `most`. */
export interface Hiding { share: number; most: number }
/** Ways to hide, from our own games. A bush or a treetop beats any distance, so it is a `most`; staying low is a share. */
export const HIDING = {
  standing: { share: 1, most: Infinity },
  crouched: { share: 0.6, most: Infinity },
  prone: { share: 0.35, most: Infinity },
  inBush: { share: 1, most: 3.5 },
} as const satisfies Record<string, Hiding>;

/** How far off someone hiding like this is seen, by eyes that see `range` in the open. */
export const seenWithin = (range: number, how: Hiding): number => Math.min(range * how.share, how.most);

/** Is the heading `to` within `half` of the way they face? Half a cone, in radians, and right across the seam. */
export const inCone = (facing: number, to: number, half: number): boolean => Math.abs(wrapAngle(to - facing)) < half;

/** Something on the floor that can hide what is behind it: round, `r` across its middle to its edge, and `tall`. */
export interface Cover { x: number; y: number; r: number; tall: number }
/** Where you look: the ground's height, and the cover near a spot (`Near` in ./near.ts answers that fast; a few too many is fine). */
export interface Scene<C extends Cover> { height(x: number, y: number): number; near(x: number, y: number, reach: number): Iterable<C> }

/** How often the ground is looked at along the line, and the widest cover there is. */
const STEP = 1.5, WIDEST = 4;

/**
 * Nothing solid between two points, `ah` and `bh` their heights: no ridge, and no cover taller than the line where it
 * passes. `through` names cover you see past (a signpost, glass). Eyes at about 1.6 over the ground, 1 crouched; look at
 * the middle of a body, about 1.1, or 0.6 crouched, and a low wall hides only those who duck.
 */
export function clearLine<C extends Cover>(s: Scene<C>, ax: number, ay: number, ah: number, bx: number, by: number, bh: number, through?: (c: C) => boolean): boolean {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / STEP);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (s.height(ax + (bx - ax) * t, ay + (by - ay) * t) > ah + (bh - ah) * t + 0.05) return false;
  }
  for (const c of s.near((ax + bx) / 2, (ay + by) / 2, d / 2 + WIDEST)) {
    if (c.r <= 0 || through?.(c)) continue;
    const t = alongLine(c.x, c.y, ax, ay, bx, by);
    if (Math.hypot(c.x - (ax + (bx - ax) * t), c.y - (ay + (by - ay) * t)) >= c.r) continue;
    if (s.height(c.x, c.y) + c.tall <= ah + (bh - ah) * t) continue;
    // What you are pressed against doesn't hide you from someone right beside you.
    if (d < 2 && Math.hypot(c.x - bx, c.y - by) < c.r + 0.2) continue;
    return false;
  }
  return true;
}
