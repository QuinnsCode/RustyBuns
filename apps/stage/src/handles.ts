// Dragging things in the viewport: where a point of the scene is on the canvas, which handle is under the pointer, and
// where a drag has taken it. Numbers only (no DOM, no three.js), so the journey test drags as the page does.
//
// It reads a shot the way a game's stage draws one: `fov` is the vertical lens in degrees (45 when a shot has none), and
// a canvas narrower than 1.3 to 1 keeps what a 1.3 one sees across.
import type { SceneShot } from "@rustybuns/util/director";
import type { Handle, Vec } from "./edit.ts";

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: Vec, b: Vec): Vec => add(a, b, -1);
const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => times(a, 1 / (Math.hypot(...a) || 1));
export const vec = (p: SceneShot["from"]): Vec => [p.x, p.y, p.z];

/** A camera over a canvas `w` by `h` pixels. `scale`: pixels to a metre, one metre away. */
export interface View { eye: Vec; right: Vec; up: Vec; ahead: Vec; scale: number; w: number; h: number }

export function viewOf(shot: SceneShot, w: number, h: number): View {
  const eye = vec(shot.from), ahead = unit(sub(vec(shot.at), eye));
  const flat = cross(ahead, [0, 1, 0]), level: Vec = Math.hypot(...flat) < 1e-6 ? [1, 0, 0] : unit(flat), over = cross(level, ahead);
  const c = Math.cos(shot.roll ?? 0), s = Math.sin(shot.roll ?? 0), aspect = w / Math.max(1, h);
  const half = Math.tan(((shot.fov ?? 45) * Math.PI) / 360) * (aspect < 1.3 ? 1.3 / aspect : 1);
  return { eye, ahead, right: add(times(level, c), over, s), up: add(times(over, c), level, -s), scale: h / 2 / half, w, h };
}

/** Where `p` is on the canvas and how far ahead, or null when it is behind the camera or at it. */
export function project(v: View, p: Vec): { x: number; y: number; depth: number } | null {
  const to = sub(p, v.eye), depth = dot(to, v.ahead);
  if (depth < 0.15) return null;
  return { x: v.w / 2 + (dot(to, v.right) / depth) * v.scale, y: v.h / 2 - (dot(to, v.up) / depth) * v.scale, depth };
}
/** The way the pixel (x, y) looks. */
const ray = (v: View, x: number, y: number): Vec => unit(add(add(v.ahead, v.right, (x - v.w / 2) / v.scale), v.up, (v.h / 2 - y) / v.scale));

export type Part = "x" | "y" | "z" | "free";
const AXES: readonly { part: Exclude<Part, "free">; along: Vec }[] = [{ part: "x", along: [1, 0, 0] }, { part: "y", along: [0, 1, 0] }, { part: "z", along: [0, 0, 1] }];
/** An arm's length in pixels when it lies across the view, and how near a press must be to a dot or an arm's tip. */
const ARM = 72, REACH = 18;
/** The tips of the arms on the point `at`, in the scene. */
export const arms = (v: View, at: Vec): { part: Exclude<Part, "free">; tip: Vec }[] => {
  const seen = project(v, at);
  return seen ? AXES.map(({ part, along }) => ({ part, tip: add(at, along, (ARM * seen.depth) / v.scale) })) : [];
};

/** What a press at (x, y) takes hold of: the nearest dot, or the nearest tip of the picked handle's arms. */
export function grab(v: View, handles: readonly Handle[], picked: string | null, x: number, y: number): { handle: Handle; part: Part } | null {
  const far = (p: Vec) => { const s = project(v, p); return s ? Math.hypot(s.x - x, s.y - y) : Infinity; };
  const near: { handle: Handle; part: Part; d: number }[] = handles.map((handle) => ({ handle, part: "free", d: far(handle.at) }));
  const on = handles.find((k) => k.id === picked);
  if (on) near.push(...arms(v, on.at).map(({ part, tip }) => ({ handle: on, part, d: far(tip) })));
  const best = near.filter((k) => k.d <= REACH).sort((a, b) => a.d - b.d)[0];
  return best ? { handle: best.handle, part: best.part } : null;
}

/** A drag of the point `at` from the pixel (x, y): answers where it is with the pointer at another. An arm moves it along
 *  that axis; the dot moves it across the view, at the distance it was. The view is the one the drag began in. */
export function drag(v: View, at: Vec, part: Part, x: number, y: number): (x: number, y: number) => Vec {
  const axis = AXES.find((a) => a.part === part)?.along, to = sub(at, v.eye);
  const reach = (px: number, py: number): Vec | null => {
    const d = ray(v, px, py);
    if (!axis) return add(v.eye, d, dot(to, v.ahead) / dot(d, v.ahead));
    // The point on the axis nearest the pointer's line; none when the axis points at the camera.
    const b = dot(axis, d), den = 1 - b * b;
    return den < 1e-3 ? null : add(at, axis, (b * dot(d, to) - dot(axis, to)) / den);
  };
  const from = reach(x, y);
  return (px, py) => { const now = reach(px, py); return from && now ? add(at, sub(now, from)) : at; };
}

/** The studio's own camera, for standing back from the scene's: it turns about a point. */
export class FreeCamera {
  private target: Vec = [0, 0, 0];
  private yaw = 0.7;
  private pitch = 0.45;
  private far = 10;

  shot(): SceneShot {
    const c = Math.cos(this.pitch), [x, y, z] = add(this.target, [Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c], this.far);
    return { from: { x, y, z }, at: { x: this.target[0], y: this.target[1], z: this.target[2] }, mix: 1, fov: 45, roll: 0 };
  }
  /** Stands back far enough to see every one of `points`. */
  frame(points: readonly Vec[]): void {
    if (!points.length) return;
    const span = ([0, 1, 2] as const).map((i) => { const on = points.map((p) => p[i]); return { mid: (Math.min(...on) + Math.max(...on)) / 2, size: Math.max(...on) - Math.min(...on) }; });
    this.target = [span[0]!.mid, span[1]!.mid, span[2]!.mid];
    this.far = Math.max(3, Math.hypot(...span.map((s) => s.size)) * 1.6);
  }
  /** Turns by a drag of `dx`, `dy` pixels. */
  turn(dx: number, dy: number): void {
    this.yaw -= dx * 0.006;
    this.pitch = Math.min(1.5, Math.max(-1.5, this.pitch + dy * 0.006));
  }
  /** Slides across the view with the pointer. */
  slide(dx: number, dy: number, w: number, h: number): void {
    const v = viewOf(this.shot(), w, h), k = this.far / v.scale;
    this.target = add(add(this.target, v.right, -dx * k), v.up, dy * k);
  }
  /** Nearer (under 1) or further. */
  zoom(k: number): void { this.far = Math.min(8000, Math.max(0.5, this.far * k)); }
}
