// Smooth friends: another player, drawn from the few updates a second that reach you. They are shown a moment in the
// past, so there are nearly always two updates to walk between. After a lost one they skip a little to catch up.
// Card: pieces/friend.md.
// Side: shared
import { turnToward } from "./angle.ts";

/** A place on the floor, and a heading in radians. */
export interface Place { x: number; z: number; yaw: number }

/** One other player: updates in, a smooth place out. Times are in milliseconds, all from one clock: the page's own. */
export class Friend {
  private heard: (Place & { at: number })[] = [];
  private moving = false;
  /**
   * @param behind how far in the past they are drawn: a little over the gap between two updates
   * @param coast how long they walk on, the way they were going, when an update is late
   */
  constructor(private readonly behind: number, private readonly coast: number) {}

  /** They were here at `at`, when the update reached you. `moving`: still on the way, so a late update may coast. */
  hear(p: Place, at: number, moving: boolean): void {
    this.heard.push({ at, x: p.x, z: p.z, yaw: p.yaw });
    if (this.heard.length > 8) this.heard.shift();
    this.moving = moving;
  }

  /** They are somewhere else now (a door, a new map, a fresh start): don't glide there from the old place. */
  forget(): void { this.heard = []; }

  /** Where to draw them at `now`, or null before the first update. */
  at(now: number): Place | null {
    const s = this.heard, first = s[0], last = s[s.length - 1];
    if (!first || !last) return null;
    const t = now - this.behind;
    if (t <= first.at) return { x: first.x, z: first.z, yaw: first.yaw };
    for (let i = s.length - 1; i > 0; i--) {
      const a = s[i - 1]!, b = s[i]!;
      if (t >= a.at && t <= b.at) { const k = (t - a.at) / Math.max(1, b.at - a.at); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, yaw: turnToward(a.yaw, b.yaw, k) }; }
    }
    // Past the newest update: one who stopped stands there, one still moving walks on a little.
    const prev = s[s.length - 2];
    if (!this.moving || !prev) return { x: last.x, z: last.z, yaw: last.yaw };
    const over = Math.min(t - last.at, this.coast), span = Math.max(1, last.at - prev.at);
    return { x: last.x + ((last.x - prev.x) / span) * over, z: last.z + ((last.z - prev.z) / span) * over, yaw: last.yaw };
  }
}
