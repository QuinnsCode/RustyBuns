// Walking a room on foot, pure: a body on the floor pushed out of the walls and whatever stands in the way.
// Qollab Studio's gear room (../room/room.ts) and the jam room (./jam.ts) both walk with it (from PR #4985).
import { clamp } from "@rustybuns/util";

/**
 * How fast you go on foot in every walkable room (the gear room, the studios and the live rooms), metres a second:
 * a brisk walk, and running at twice that (Shift, the left stick pressed in or the right trigger, or a touch stick
 * pushed to its edge).
 */
export const PACE = { walk: 2.3, run: 4.6 } as const;
/** The gamepad's run buttons, each room's pad adds them: the left stick pressed in, and the right trigger. */
export const RUN_PAD = [{ id: "run", label: "Run (left stick in)", button: 10 }, { id: "runTrigger", label: "Run (right trigger)", button: 7 }];
/** Running this frame: Shift held, or a run button on the pad. */
export const runHeld = (keys: ReadonlySet<string>, held: ReadonlySet<string>) => keys.has("ShiftLeft") || keys.has("ShiftRight") || held.has("run") || held.has("runTrigger");
/** How far out a touch stick goes before it runs, 0 to 1. */
export const RUN_EDGE = 0.92;
/** A touch stick pushed to its edge runs. */
export const stickRuns = (s: { x: number; y: number }) => Math.hypot(s.x, s.y) >= RUN_EDGE;

/** A box on the floor seen from above: its middle, half its width and depth, and how far it is turned. */
export type Rect = { cx: number; cz: number; hw: number; hd: number; turn: number };

/**
 * Move a body by (dx, dz) and push it out, in steps no longer than half its radius, so a run or a long frame never
 * carries it through a wall or a piece of gear in one jump. `out` pushes it out of everything once.
 */
export function walkBy(p: { x: number; z: number }, dx: number, dz: number, radius: number, out: () => void) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius / 2)));
  for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; out(); }
}

/** Push a body of `radius` at `p` out of every rect, then keep it inside a room `halfW` by `halfD` from the middle. */
export function pushOut(p: { x: number; z: number }, solids: readonly Rect[], halfW: number, halfD: number, radius: number) {
  for (const s of solids) {
    const c = Math.cos(s.turn), sn = Math.sin(s.turn), dx = p.x - s.cx, dz = p.z - s.cz;
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    const px = clamp(lx, -s.hw, s.hw), pz = clamp(lz, -s.hd, s.hd);
    let ox = lx - px, oz = lz - pz;
    const dist = Math.hypot(ox, oz);
    if (dist >= radius) continue;
    if (dist < 1e-6) { // inside: out the nearest side
      const ex = s.hw - Math.abs(lx), ez = s.hd - Math.abs(lz);
      [ox, oz] = ex < ez ? [Math.sign(lx) || 1, 0] : [0, Math.sign(lz) || 1];
    } else { ox /= dist; oz /= dist; }
    const lx2 = px + ox * radius, lz2 = pz + oz * radius;
    p.x = s.cx + lx2 * c + lz2 * sn;
    p.z = s.cz - lx2 * sn + lz2 * c;
  }
  p.x = clamp(p.x, -halfW + radius, halfW - radius);
  p.z = clamp(p.z, -halfD + radius, halfD - radius);
}

/** Close enough to a goal, metres, and how many times a trip steps aside round something before it gives up. */
export const ARRIVE = 0.25, SIDESTEPS = 6;
/** A body steering itself to a point, frame by frame: how long it has gone, how far off it was last frame, how long
 *  it has made no headway, the seconds left of a step aside and which way, and how many it has tried. */
export interface Steer { to: readonly number[]; t: number; was: number; stuck: number; side: number; dir: number; tries: number }
export const steerTo = (to: readonly number[]): Steer => ({ to, t: 0, was: Infinity, stuck: 0, side: 0, dir: 1, tries: 0 });
export type Steered = { forward: number; right: number; left: number } | { end: "there" | "blocked"; left: number };

/**
 * One frame of a trip to `s.to`: turns `p` toward it and says which way to walk (forward and right, as a stick), or
 * that it is there, or blocked. When something stops it half a second, it steps mostly sideways a moment, each way
 * in turn. The walker (marks.ts trips) and everyone watching it (jam.ts walkOthers) steer with this, so they walk
 * the same way round the same walls.
 */
export function steer(s: Steer, p: { x: number; z: number; yaw: number }, dt: number): Steered {
  s.t += dt;
  const dx = s.to[0]! - p.x, dz = s.to[1]! - p.z, d = Math.hypot(dx, dz);
  if (d < ARRIVE) return { end: "there", left: d };
  s.stuck = d > s.was - 0.002 ? s.stuck + dt : 0;
  s.was = d;
  if (s.side > 0) s.side -= dt;
  else if (s.stuck > 0.5) {
    if (++s.tries > SIDESTEPS) return { end: "blocked", left: d };
    s.side = 0.4 + 0.2 * s.tries; s.dir = s.tries % 2 ? 1 : -1; s.stuck = 0;
  }
  // turn toward it as you go and walk at it; stepping aside, mostly sideways
  const want = Math.atan2(-dx, -dz);
  p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, 8 * dt);
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), ux = dx / d, uz = dz / d;
  const forward = ux * fx + uz * fz, right = -ux * fz + uz * fx;
  return s.side > 0 ? { forward: forward * 0.3, right: s.dir, left: d } : { forward, right, left: d };
}
