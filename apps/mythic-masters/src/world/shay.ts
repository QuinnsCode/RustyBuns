// The Shay's line (#8430): a trestle from Cass up to Bald Knob, and the train that runs on it. The engine is at the
// downhill end and pushes, as it does at Cass, so you ride in front of it on the flatcar. The grade is gentle at first
// and steep at the top. The knob is a small bald hill of its own, so the line has somewhere to arrive.
// No three.js: landform.ts raises the knob, shay-view.ts draws the rest, src/evening-desk.ts rides it.
import { clamp, lerp, smoothstep } from "@rustybuns/util";
import type { Pt } from "./trail.ts";

/** The region it stands in, and the middle of its section (Cass, between the stones of sections 4 and 5). */
export const SHAY_N = 2;
const MID = { x: 23600, z: 12500 };
/** Where the line runs, in metres from MID: down by the path, out through the trees, back round to the knob. */
const BENDS: readonly (readonly [number, number])[] = [[-21, 62], [-23, 32], [-42, 12], [-74, 12], [-106, 28], [-131, 14], [-132, -18], [-112, -39], [-92, -44]];
// (Cass stands clear of the wild ones' dens: nobody speaks to you while one is close)
const KNOB = { x: MID.x - 86, z: MID.z - 47, top: 8, foot: 40, h: 13 };

/** The line as points a metre or so apart, with the metres to each: a smooth curve through BENDS. */
const LINE: readonly (Pt & { s: number })[] = (() => {
  const out: (Pt & { s: number })[] = [], at = (i: number) => BENDS[clamp(i, 0, BENDS.length - 1)]!;
  for (let i = 0; i + 1 < BENDS.length; i++) for (let j = i ? 1 : 0; j <= 40; j++) {
    const t = j / 40, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const f = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    const x = MID.x + f(0), z = MID.z + f(1), p = out.at(-1);
    out.push({ x, z, s: p ? p.s + Math.hypot(x - p.x, z - p.z) : 0 });
  }
  return out;
})();
export const LENGTH = LINE.at(-1)!.s;

/** The line `s` metres up from Cass, and which way it runs there (radians, 0 is +x). */
export function lineAt(s: number): Pt & { yaw: number } {
  let i = LINE.findIndex((p) => p.s > s);
  if (i < 0) i = LINE.length - 1;
  const b = LINE[Math.max(1, i)]!, a = LINE[Math.max(1, i) - 1]!, u = (s - a.s) / (b.s - a.s); // past either end it runs straight on
  return { x: lerp(a.x, b.x, u), z: lerp(a.z, b.z, u), yaw: Math.atan2(b.z - a.z, b.x - a.x) };
}
const NEAR = LINE.filter((_, i) => i % 4 === 0);
/** How much of the climb is behind you `s` metres up: a third of an even grade at the bottom, over one and a half at the top. */
const climbed = (s: number) => { const u = clamp(s / LENGTH, 0, 1); return 0.35 * u + 0.65 * u * u; };
/** The height of the rails, on the ground as it is now. */
export const railY = (s: number, ground: (x: number, z: number) => number): number => { const a = LINE[0]!, b = LINE.at(-1)!; return lerp(ground(a.x, a.z) + 0.5, ground(b.x, b.z) + 0.45, climbed(s)); };

/** The flatcar's boards, this far over the rails. */
export const FLOOR = 1.12;
/** Where you stand on the flatcar `s` metres up, on its boards: for the world to carry you (view.ts `ride`). */
export function onBoards(s: number, ground: (x: number, z: number) => number) { const p = lineAt(s); return { x: p.x, z: p.z, yaw: p.yaw, y: railY(s, ground) + FLOOR, rise: (railY(s + 3, ground) - railY(s - 3, ground)) / 6 }; }
/** How far up the line (x, z) is, or undefined when it is not on it: a friend aboard sends only where they are. */
export function upAt(x: number, z: number): number | undefined {
  let best: number | undefined, near = 6;
  for (let i = 1; i < LINE.length; i++) {
    const a = LINE[i - 1]!, b = LINE[i]!, dx = b.x - a.x, dz = b.z - a.z, u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(a.x + dx * u - x, a.z + dz * u - z);
    if (d < near) { near = d; best = lerp(a.s, b.s, u); }
  }
  return best;
}

/** How high the knob stands at (x, z). */
export function knobAt(x: number, z: number): number {
  const d = Math.hypot(x - KNOB.x, z - KNOB.z);
  return d > KNOB.foot ? 0 : KNOB.h * (1 - smoothstep((d - KNOB.top) / (KNOB.foot - KNOB.top)));
}
/** Whether (x, z) is by the line or on the knob, which is bald: nothing grows there. */
export function byLine(x: number, z: number): boolean {
  if (Math.hypot(x - MID.x + 62, z - MID.z) > 130) return false;
  return Math.hypot(x - KNOB.x, z - KNOB.z) < KNOB.top + 22 || NEAR.some((p) => Math.hypot(p.x - x, p.z - z) < 7.5);
}

/** Where you board (beside the flatcar at Cass) and where you get off at the top. */
export const HALT = 14, CASS: Pt = beside(HALT, -5.5), TOP: Pt = { x: KNOB.x, z: KNOB.z };
/** The ground `off` metres to one side of the line, `s` metres up. */
export function beside(s: number, off: number): Pt { const p = lineAt(s); return { x: p.x + Math.sin(p.yaw) * off, z: p.z - Math.cos(p.yaw) * off }; }

/** Metres a second: up with you aboard, and home again without you. */
export const UP_V = 3.1, HOME_V = 9;
/** `s`: how far up the flatcar's middle is. `to`: where it is taking you, or null when you are not on it. */
export interface Train { s: number; to: number | null; v: number }
export const newTrain = (): Train => ({ s: HALT, to: null, v: 0 });
/** Metres up the line at share `u` of the ride (0 at Cass, 1 where the flatcar stops at the top). */
export const rideAt = (u: number) => lerp(HALT, LENGTH - 5, u);
/** Runs the train on by dt seconds: it gathers way and slows for its stop. True while you are aboard and it has got there. */
export function run(t: Train, dt: number, home = HALT): boolean {
  const to = t.to ?? home, left = to - t.s, top = t.to === null ? HOME_V : UP_V;
  const want = Math.sign(left) * Math.min(top, Math.sqrt(2 * 0.7 * Math.abs(left)) + 0.05), step = 0.9 * dt * (t.to === null ? 3 : 1);
  t.v = Math.abs(want) < Math.abs(t.v) && Math.sign(want) === Math.sign(t.v) ? want : clamp(want, t.v - step, t.v + step);
  if (Math.abs(left) < 0.06 || Math.abs(t.v * dt) >= Math.abs(left)) { t.s = to; t.v = 0; return t.to !== null; }
  t.s += t.v * dt;
  return false;
}
