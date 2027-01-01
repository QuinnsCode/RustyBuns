// How the ninja moves: a body of momentum with a floaty jump, wall jumps and a rope. One step is 1/60 s, in page pixels.
// The level builder plays these same steps to prove a level can be finished, so nothing here may be random.

/** Half the ninja's width and height. */
export const HW = 5, HH = 9;
const RUN = 4, JUMP = 2.6, LIFT = 0.014, GRAVITY = 0.085, RISE = 45, FAST = 11, STEP_UP = 7;
/** Landing faster than this kills. */
const SPLAT = 8;
export const LEFT = 1, RIGHT = 2, UP = 4;
const REACH = 380;

export interface Box { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }

/** What is solid: `hull` at the ninja's centre (each box grown by half a ninja), `raw` at a point. 0 is air, else box + 1. */
export interface World { w: number; h: number; hull: Uint16Array; raw: Uint16Array }

const EDGE = 65535;
export function world(boxes: readonly Box[], w: number, h: number): World {
  const hull = new Uint16Array(w * h), raw = new Uint16Array(w * h);
  const fill = (into: Uint16Array, x0: number, y0: number, x1: number, y1: number, v: number) => {
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) into.fill(v, y * w + Math.max(0, x0), y * w + Math.max(0, Math.min(w, x1)));
  };
  boxes.forEach((b, i) => {
    fill(raw, b.x, b.y, b.x + b.w, b.y + b.h, i + 1);
    fill(hull, b.x - HW + 1, b.y - HH + 1, b.x + b.w + HW, b.y + b.h + HH, i + 1);
  });
  for (const [x0, y0, x1, y1] of [[0, 0, HW, h], [w - HW, 0, w, h], [0, 0, w, HH], [0, h - HH, w, h]] as const) fill(hull, x0, y0, x1, y1, EDGE);
  return { w, h, hull, raw };
}
/** The solid at a point: 0 is air, 65535 the edge of the level, else the box's number + 1. */
export const at = (w: World, map: Uint16Array, x: number, y: number): number => {
  const px = Math.round(x), py = Math.round(y);
  return px < 0 || py < 0 || px >= w.w || py >= w.h ? EDGE : map[py * w.w + px]!;
};

export interface Body {
  x: number; y: number; vx: number; vy: number;
  ground: boolean;
  /** The wall beside it: -1 left, 1 right, 0 none. */
  wall: number;
  /** Jump was down last step; steps left to press early, to jump late, and to keep rising. */
  held: boolean; early: number; late: number; rise: number;
  /** The rope's length while it hangs, 0 without one. */
  rope: number;
  dead: boolean;
}
export const body = (x: number, y: number): Body => ({ x, y, vx: 0, vy: 0, ground: true, wall: 0, held: false, early: 0, late: 0, rise: 0, rope: 0, dead: false });

/** One step. `keys` is LEFT | RIGHT | UP, `hook` where the rope is tied while it is held. */
export function step(w: World, b: Body, keys: number, hook: Point | null = null): void {
  const free = (x: number, y: number) => at(w, w.hull, x, y) === 0;
  const dir = (keys & RIGHT ? 1 : 0) - (keys & LEFT ? 1 : 0), up = (keys & UP) !== 0;
  b.early = up && !b.held ? 6 : Math.max(0, b.early - 1);
  b.held = up;
  b.late = b.ground ? 5 : Math.max(0, b.late - 1);

  if (dir && b.vx * dir < RUN) b.vx = Math.min(RUN, b.vx * dir + (b.ground ? (b.vx * dir < 0 ? 0.28 : 0.13) : 0.075)) * dir;
  if (b.ground) b.vx *= dir ? (Math.abs(b.vx) > RUN ? 0.97 : 1) : 0.88;
  if (!up) b.rise = 0;
  b.vy = Math.min(FAST, b.vy + (b.rise > 0 && b.vy < 0 ? LIFT : GRAVITY));
  if (b.rise > 0) b.rise--;

  if (b.early && b.late) { b.vy = -JUMP; b.rise = RISE; b.early = b.late = 0; }
  else if (b.early && b.wall) { b.vx = -b.wall * 2.7; b.vy = -2.45; b.rise = RISE; b.early = 0; }
  else if (b.wall && dir === b.wall && b.vy > 0.9) b.vy = Math.max(0.9, b.vy * 0.88);

  if (hook) {
    // The rope winds in while it is held, and never lets the body further out than its length. It pulls
    // no harder than 4 a step, so one caught on something can't slam him.
    const far = Math.hypot(b.x - hook.x, b.y - hook.y);
    b.rope = Math.max(26, far - 4, Math.min(b.rope || far, far + 2) - 1.5);
    const nx = b.x + b.vx - hook.x, ny = b.y + b.vy - hook.y, d = Math.hypot(nx, ny);
    if (d > b.rope) { b.vx = hook.x + nx / d * b.rope - b.x; b.vy = hook.y + ny / d * b.rope - b.y; }
    const v = Math.hypot(b.vx, b.vy);
    if (v > FAST) { b.vx *= FAST / v; b.vy *= FAST / v; }
  } else b.rope = 0;

  // A pixel at a time, so nothing is ever jumped through. Small ledges are walked up.
  const wasGround = b.ground;
  for (let left = Math.abs(b.vx), s = Math.sign(b.vx); left > 0; left--) {
    const nx = b.x + s * Math.min(1, left);
    if (free(nx, b.y)) { b.x = nx; continue; }
    let lift = 0;
    if (wasGround) for (let i = 1; i <= STEP_UP && !lift; i++) if (free(nx, b.y - i) && free(b.x, b.y - i)) lift = i;
    if (!lift) { b.x = Math.round(b.x); b.vx = 0; break; }
    b.x = nx; b.y -= lift;
  }
  for (let left = Math.abs(b.vy), s = Math.sign(b.vy); left > 0; left--) {
    const ny = b.y + s * Math.min(1, left);
    if (free(b.x, ny)) { b.y = ny; continue; }
    if (b.vy > SPLAT) b.dead = true;
    b.y = Math.round(b.y); b.vy = 0;
    if (s < 0) b.rise = 0;
    break;
  }
  // And small drops are walked down.
  if (wasGround && b.vy >= 0 && !hook && free(b.x, b.y + 1)) {
    for (let i = 2; i <= STEP_UP; i++) if (!free(b.x, b.y + i)) { b.y = Math.round(b.y) + i - 1; b.vy = 0; break; }
  }
  b.ground = b.vy >= 0 && !free(b.x, b.y + 1);
  b.wall = b.ground ? 0 : !free(b.x - 1, b.y) ? -1 : !free(b.x + 1, b.y) ? 1 : 0;
}

const nearest = (b: Box, p: Point): Point => ({ x: Math.max(b.x, Math.min(b.x + b.w, p.x)), y: Math.max(b.y, Math.min(b.y + b.h, p.y)) });

/** What the rope could catch, best guess first: near the cursor counts most, then near the ninja. */
export function guesses<T extends Box>(boxes: readonly T[], me: Point, cursor: Point, most = 4): { box: T; to: Point }[] {
  return boxes.flatMap((box) => {
    const to = nearest(box, me), far = Math.hypot(to.x - me.x, to.y - me.y), c = nearest(box, cursor);
    // More below than beside him is nothing to swing from.
    return far < 30 || far > REACH || to.y - me.y > Math.abs(to.x - me.x) ? [] : [{ box, to, score: Math.hypot(c.x - cursor.x, c.y - cursor.y) + far * 0.15 }];
  }).sort((a, b) => a.score - b.score).slice(0, most);
}
