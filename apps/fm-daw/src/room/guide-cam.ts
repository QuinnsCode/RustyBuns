// The lesson guide's camera in the 3D rooms (the gear room, the jam room's gear wall): told a step's target, the view
// glides from your eyes to a spot a little short of it, on the line between you and it so nothing stands in the way,
// looks at it, holds, and glides back to your eyes. Reduced motion cuts there and back instead. Moving, looking or
// pressing anything brings the view straight home. Pure: no three.js; the page sets its camera from `pose`.
import type { Vec3 } from "./room.ts";

/** A camera pose: where it is, and its yaw and pitch (three.js "YXZ" order, as both rooms set their cameras). */
export type Pose = { at: Vec3; yaw: number; pitch: number };

const FLY_S = 0.7, HOLD_S = 2.2, BACK_S = 0.6;
/** How far short of the target the view stops, and how far above it it looks down from, in metres. */
const SHORT_M = 0.85, UP_M = 0.3;

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const turn = (a: number, b: number, k: number) => a + (Math.atan2(Math.sin(b - a), Math.cos(b - a))) * k;
const mix = (a: Pose, b: Pose, k: number): Pose => ({
  at: [a.at[0] + (b.at[0] - a.at[0]) * k, a.at[1] + (b.at[1] - a.at[1]) * k, a.at[2] + (b.at[2] - a.at[2]) * k],
  yaw: turn(a.yaw, b.yaw, k), pitch: a.pitch + (b.pitch - a.pitch) * k,
});

/** The pose at `at` that looks straight at `target`. */
export function facing(at: Vec3, target: Vec3): Pose {
  const fx = target[0] - at[0], fy = target[1] - at[1], fz = target[2] - at[2];
  return { at, yaw: Math.atan2(-fx, -fz), pitch: Math.atan2(fy, Math.hypot(fx, fz)) };
}

/** The view on its way from `from` to `to`, `t` seconds in; it stays at `to` once there. */
export const glide = (from: Pose, to: Pose, t: number): Pose => (t >= FLY_S ? to : mix(from, to, ease(t / FLY_S)));

/** The pose that looks at `target` from a little short of it, coming from `eye`. */
export function viewOf(target: Vec3, eye: Vec3): Pose {
  const dx = eye[0] - target[0], dz = eye[2] - target[2], flat = Math.hypot(dx, dz) || 1;
  const back = Math.min(SHORT_M, flat);
  return facing([target[0] + (dx / flat) * back, target[1] + UP_M, target[2] + (dz / flat) * back], target);
}

/** Degrees between where a pose looks and the way to `target` (0: dead on). */
export function aimOff(p: Pose, target: Vec3): number {
  const f = [-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)];
  const d = [target[0] - p.at[0], target[1] - p.at[1], target[2] - p.at[2]], n = Math.hypot(...d) || 1;
  const dot = (f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) / n;
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
}

export class GuideCam {
  private shot: { to: Pose; t0: number; cut: boolean; back: number | null; from: Pose } | null = null;
  /** What the guide looks at now (null: the view is yours). */
  target: Vec3 | null = null;

  /** Fly to `target` and back; `now` in seconds. */
  show(target: Vec3, eye: Pose, now: number, cut: boolean) {
    const from = this.shot ? this.pose(eye, now) ?? eye : eye;
    this.shot = { to: viewOf(target, eye.at), t0: now, cut, back: null, from };
    this.target = target;
  }
  /** Bring the view home now (you moved or looked). */
  home(now: number) {
    const s = this.shot;
    if (!s || s.back !== null) return;
    s.back = now;
  }
  get on() { return !!this.shot; }

  /** The camera's pose this frame, or null when it is your eyes'. */
  pose(eye: Pose, now: number): Pose | null {
    const s = this.shot;
    if (!s) return null;
    const t = now - s.t0;
    if (s.back === null && t >= (s.cut ? 0 : FLY_S) + HOLD_S) s.back = now;
    if (s.back !== null) {
      const k = s.cut ? 1 : ease((now - s.back) / BACK_S);
      if (k >= 1) { this.shot = null; this.target = null; return null; }
      return mix(s.to, eye, k);
    }
    return s.cut ? s.to : mix(s.from, s.to, ease(t / FLY_S));
  }
}
