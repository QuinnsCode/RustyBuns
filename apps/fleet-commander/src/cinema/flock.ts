// How the Duskwing's craft keep station: a display team's arrowhead flown by people who have had too much coffee. The
// places are tight, nobody is ever quite still in one, and every few seconds a pair breaks out, rolls right round the
// leader on opposite sides and drops back in. Sums of the second asked for, like everything in a film.
//
// A craft points where it pushes, not only where it is going: there is no air to lean on, so a turn is the nose swung
// into it and the drive opened up.
import type { Vec } from "./fx.ts";
import { along, chance, craftOf, smooth, type Flight } from "./staging.ts";

/** A craft at a second: where it is and which way its nose and its canopy are. */
export type Flown = {
  at: Vec; nose: Vec; up: Vec; speed: number;
  /** Its drive, 0 cold to 1 (a hard push goes over it). */
  burn: number;
  /** How far out its wings are, 0 wrapped to 1. Left out: out. */
  open?: number;
  /** The way it is being pushed sideways, 0 to 1 long: its thrusters fire away from it. */
  push?: Vec;
};

export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: Vec): Vec => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const ease = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
/** `up` made square to `nose`, then leaned over by `bank`. */
export const canopy = (nose: Vec, up: Vec, bank = 0): Vec => {
  const u = unit(add(up, nose, -dot(up, nose))), right = cross(nose, u);
  return [u[0] * Math.cos(bank) + right[0] * Math.sin(bank), u[1] * Math.cos(bank) + right[1] * Math.sin(bank), u[2] * Math.cos(bank) + right[2] * Math.sin(bank)];
};

/** Place `n` of an arrowhead at second `t`: ahead, up and to starboard of its leader (0), and how far it has rolled. */
export function place(n: number, t: number, seed: number): { off: Vec; roll: number } {
  const own = seed * 13 + n, w = 0.6 + chance(own, 71) * 0.7, p = chance(own, 72) * 6.28, wander: Vec = [Math.sin(t * w + p) * 1.3, Math.sin(t * w * 1.4 + p * 2) * 1.1, Math.cos(t * w * 1.2 + p) * 1.1];
  const rank = Math.ceil(n / 2), side = n % 2 ? 1 : -1;
  if (!rank) { const every = 7 + chance(own, 73) * 3, k = (t / every + chance(own, 74)) % 1; return { off: wander, roll: k < 0.2 ? Math.PI * 2 * smooth(k / 0.2) : 0 }; }
  // The pair goes round together, one over the leader as the other goes under.
  const pair = seed * 13 + rank, every = 5.5 + chance(pair, 75) * 3, k = (t / every + chance(pair, 76)) % 1, way = chance(pair, 77) < 0.5 ? 1 : -1, roll = k < 0.4 ? way * Math.PI * 2 * smooth(k / 0.4) : 0;
  const y = rank * 1.1, z = side * rank * 8.4, c = Math.cos(roll), s = Math.sin(roll);
  return { off: [-rank * 9.5 + wander[0], y + z * s + wander[1], z * c + wander[2]], roll };
}

/** Which way a craft that is standing still is about to go. */
function waits(where: (t: number) => Vec, t: number): Vec {
  const at = where(t);
  for (let s = 0.25; s < 120; s += 0.25) { const d = add(where(t + s), at, -1); if (Math.hypot(...d) > 6) return unit(d); }
  return [1, 0, 0];
}
/** A way flown from where it is at each second: its nose swung into the push, its canopy to the inside of the turn. */
export function flown(where: (t: number) => Vec, t: number, up: Vec = [0, 1, 0], roll = 0, h = 0.2): Flown {
  const p = where(t - h), at = where(t), q = where(t + h), v: Vec = [(q[0] - p[0]) / (2 * h), (q[1] - p[1]) / (2 * h), (q[2] - p[2]) / (2 * h)], speed = Math.hypot(...v), a: Vec = [(q[0] - 2 * at[0] + p[0]) / (h * h), (q[1] - 2 * at[1] + p[1]) / (h * h), (q[2] - 2 * at[2] + p[2]) / (h * h)];
  const fore = speed < 2 ? unit(add(waits(where, t), unit(v), speed / 2)) : unit(v), across = add(a, fore, -dot(a, fore)), hard = Math.hypot(...across), lead = Math.min(0.7, hard * 0.006);
  const nose = hard > 1e-6 ? unit(add(fore, across, lead / hard)) : fore;
  return { at, nose, up: canopy(nose, add(up, across, 1 / 55), roll), speed, burn: 0.42 + Math.min(0.9, Math.max(0, dot(a, fore)) / 70 + hard / 130), push: hard > 1e-6 ? add([0, 0, 0], across, Math.min(1, hard / 90) / hard) : [0, 0, 0] };
}

/** Craft of a flight in one arrowhead. */
export const TEAM = 5;
/** Where craft `i` of a flock is at second `t`: its arrowhead's own way through the flight's points, and its place in it. */
export function flockOf(f: Flight, i: number, t: number): Vec {
  const team = Math.floor(i / TEAM), seed = [...f.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) + team, late = chance(seed, 9) * 0.12;
  const mid = (s: number): Vec => { const p = along(f.path, s - late), w = chance(seed, 4) * 6.28, r = 0.8 + chance(seed, 5) * 0.8; return [p[0] + ((chance(seed, 1) - 0.5) * 2 + Math.sin(s * r + w) * 0.12) * f.spread[0], p[1] + ((chance(seed, 2) - 0.5) * 2 + Math.sin(s * r * 1.3 + w * 2) * 0.2) * f.spread[1], p[2] + ((chance(seed, 3) - 0.5) * 2 + Math.cos(s * r + w) * 0.12) * f.spread[2]]; };
  const a = mid(t - 0.15), b = mid(t + 0.15), fore = unit(add(b, a, -1)), up = canopy(fore, [0, 1, 0]), right = cross(fore, up), { off } = place(i % TEAM, t, seed);
  return add(add(add(mid(t), fore, off[0]), up, off[1]), right, off[2]);
}
/** Craft `i` of a flight, pointing. */
export function flightOf(f: Flight, i: number, t: number): Flown {
  const c = pointed(f, i, t);
  return f.quiet?.some((q) => t >= q.from && t < q.to) ? { ...c, burn: 0 } : c;
}
function pointed(f: Flight, i: number, t: number): Flown {
  if (!f.flock) return flown((s) => craftOf(f, i, s), t);
  const seed = [...f.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) + Math.floor(i / TEAM);
  return flown((s) => flockOf(f, i, s), t, [0, 1, 0], place(i % TEAM, t, seed).roll);
}
