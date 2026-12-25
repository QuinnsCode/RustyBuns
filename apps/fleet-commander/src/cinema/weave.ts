// Ships that mind each other, as plain sums of the second asked for, so any film can lay them down as data: one steers
// round another, one closes the gap between a gun and its mark, craft run in where a hull hides them, and a ship that has lost
// her drives goes where she was pushed. Each takes ways and gives back a way; `track` turns one into an actor's `path`.
import type { Vec } from "./fx.ts";
import { add, unit } from "./flock.ts";
import { smooth, type Flight } from "./staging.ts";

/** Where something is at a second. */
export type Way = (t: number) => Vec;
/** A way as timed points, one every `every` seconds. */
export const track = (way: Way, from: number, to: number, every = 1): Flight["path"] => Array.from({ length: Math.round((to - from) / every) + 1 }, (_, i): [number, number, number, number] => { const t = from + i * every; return [t, ...way(t)]; });
/** Its place beside a ship that everybody keeps station on. */
export const beside = (lead: Way, off: Vec): Way => (t) => add(lead(t), off);
/** From one way over to another, between two seconds. */
export const over = (a: Way, b: Way, from: number, to: number): Way => (t) => { const k = smooth((t - from) / (to - from)), p = a(t); return k ? add(p, add(b(t), p, -1), k) : p; };
/** It gives way: `room` units to the side `way` of `other` by the time they are level, and back on its line after. */
export const round = (own: Way, other: Way, room: number, way: Vec): Way => (t) => { const p = own(t); return add(p, unit(way), room * smooth(1.2 - Math.hypot(...add(p, other(t), -1)) / (room * 2.2))); };
/** Between a gun and its mark, `share` of the way out from the mark: where a screen has to be. */
export const between = (mark: Way, gun: Way, share: number): Way => (t) => { const p = mark(t); return add(p, add(gun(t), p, -1), share); };
/** Out of `eye`'s sight behind a hull, `far` from its middle. */
export const behind = (hull: Way, eye: Way, far: number): Way => (t) => { const p = hull(t); return add(p, unit(add(p, eye(t), -1)), far); };
/** What her helm is told: the way her nose is, yaw and pitch in degrees, from one second to the next. A big ship slides one way while
 *  she comes round to another. For an actor's `steers`. */
export const helm = (orders: readonly (readonly [t: number, yaw: number, pitch?: number])[], from: number, to: number): Flight["path"] => {
  const at = (t: number) => { const i = Math.max(0, orders.findLastIndex((o) => o[0] <= t)), a = orders[i]!, b = orders[i + 1] ?? a, k = b === a ? 0 : smooth((t - a[0]) / (b[0] - a[0])), mix = (n: 1 | 2) => (((a[n] ?? 0) + ((b[n] ?? 0) - (a[n] ?? 0)) * k) * Math.PI) / 180; return [mix(1), mix(2)] as const; };
  const out: [number, number, number, number][] = [[from, 0, 0, 0]];
  for (let t = from + 1; t <= to; t++) { const [, x, y, z] = out.at(-1)!, [yaw, pitch] = at(t - 0.5); out.push([t, x + 10 * Math.cos(yaw) * Math.cos(pitch), y + 10 * Math.sin(pitch), z - 10 * Math.sin(yaw) * Math.cos(pitch)]); }
  return out;
};
/** Her drives are gone at `when`: she keeps the way she had, and what hit her adds `push` to it over a second or two. */
export const adrift = (own: Way, when: number, push: Vec, soft = 3): Way => (t) => {
  if (t <= when) return own(t);
  const on = t - when, had = add(own(when), own(when - 0.5), -1);
  return add(add(own(when), had, on * 2), push, on - soft * (1 - Math.exp(-on / soft)));
};
