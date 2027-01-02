// Angles the short way round, in radians. Two headings either side of the seam (179 and -179 degrees) are 2 degrees apart,
// not 358: anything that turns, follows or aims goes through here, or one day it spins the long way. Card: pieces/angle.md.
// A sim that must play the same on every machine needs its own trig (dmath.ts): Math.sin's last bit differs between them.
// Side: shared
import { clamp } from "./index.ts";

/** An angle brought within half a turn of 0. `wrapAngle(to - from)` is how far to turn, and which way. */
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** From heading `from` to `to` the short way, `k` of the way: 0 stays, 1 is there. */
export const turnToward = (from: number, to: number, k: number) => from + wrapAngle(to - from) * k;

/** From heading `from` to `to` the short way, by `most` at the most: a turn speed times the step's time. */
export const turnAtMost = (from: number, to: number, most: number) => from + clamp(wrapAngle(to - from), -most, most);
