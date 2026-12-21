// Easing for what walks the world (#8226): the creatures (walker3d.ts) and the player's figure (bearer.ts).

/** An angle brought within half a turn of 0. */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A value drawn to its goal by a critically damped spring, solved exactly, so any frame length gives the same curve. */
export class Eased {
  v = 0;
  constructor(public x = 0) {}
  put(x: number) { this.x = x; this.v = 0; }
  to(goal: number, k: number, dt: number) {
    const d = this.x - goal, n = this.v + k * d, e = Math.exp(-k * dt);
    this.x = goal + (d + n * dt) * e;
    this.v = (this.v - k * n * dt) * e;
    return this.x;
  }
}
