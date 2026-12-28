// The close fight camera (#8261): low, just behind the shoulder, the foe held in the frame's centre, easing back as the
// two part. No three.js here: `frameDuel` says where the shot stands for two bodies, `DuelCamera` eases it from frame to
// frame, leans it into a circle and moves it for a blow, a guard and a dodge. main.ts draws from what it returns; the
// wide camera (lock-camera.ts) still takes giants, ring-outs and anyone who picks it in Settings.
import { clamp } from "@rustybuns/util";
import type { V3 } from "./sim.ts";

type Body = { radius: number; height: number };
/** The lens: the tangent of half its height (55 degrees). */
const HALF = Math.tan((55 * Math.PI) / 360);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** `share`: how much of the frame's height your fighter fills when the two stand near. `mean`: small ones are shot a
 * little wider and tall ones closer, this far toward a middling body, so neither end of the roster looks lost or cut.
 * `eye`: the lens's height, of your own. `out`: how much further back each metre they part takes it. `swing`: off the
 * line to them, radians. `pad`: how much wider than its hurtbox a body is drawn (tails, wings, a long back); on a
 * `phone` most of your own has to stay in, not its ends, so the shot can still stand near. `top` and `foot`: how far up and down the
 * half-frame the two may reach (the bars are above, a phone's buttons below), `edge` how far out to the side. */
export const CLOSE = { share: 0.5, mean: { height: 1.9, k: 0.45 }, eye: 0.58, floor: 0.7, out: 0.03, pad: { mine: 1.4, theirs: 1.15, phone: 0.7 }, near: 2.5, swing: 0.42, most: 1, top: 0.7, foot: 0.86, phoneFoot: 0.5, edge: 0.94, far: 17 } as const;

export interface Shot { back: number; eye: number; swing: number }
type Spot = { x: number; y: number; z: number };

export const standAt = (me: V3, line: number, s: Shot): Spot =>
  ({ x: me.x - Math.cos(line + s.swing) * s.back, y: me.y + s.eye, z: me.z - Math.sin(line + s.swing) * s.back });

/** Which way to look from `cam`: at the foe, turned (and tipped) only as far as it takes to keep your own body in.
 * `fits`: both are inside the frame's margins; `clear`: the angle between their edges, below 0 when they overlap. */
export function aimFrom(cam: Spot, me: V3, them: V3, mine: Body, theirs: Body, aspect: number) {
  const to = Math.atan2(them.z - cam.z, them.x - cam.x), side = Math.atan(HALF * aspect) * CLOSE.edge;
  const of = (p: V3, b: Body, pad: number) => {
    const d = Math.max(0.3, Math.hypot(p.x - cam.x, p.z - cam.z)), at = wrap(Math.atan2(p.z - cam.z, p.x - cam.x) - to), half = Math.asin(Math.min(1, (b.radius * pad) / d));
    return { lo: at - half, hi: at + half, head: Math.atan((p.y + b.height - cam.y) / d), feet: Math.atan((p.y - cam.y) / d) };
  };
  const a = of(me, mine, CLOSE.pad.mine), b = of(them, theirs, CLOSE.pad.theirs), held = aspect < 1 ? of(me, mine, CLOSE.pad.phone) : a;
  // the foe in the centre unless your own edge would leave the frame; then both share it, evenly if even that is too little
  const lo = Math.min(held.lo, b.lo), hi = Math.max(held.hi, b.hi);
  const yaw = hi - lo > side * 2 ? (lo + hi) / 2 : clamp(0, hi - side, lo + side);
  const up = Math.atan(HALF * CLOSE.top), down = Math.atan(HALF * (aspect < 1 ? CLOSE.phoneFoot : CLOSE.foot));
  const head = Math.max(a.head, b.head), feet = Math.min(a.feet, b.feet);
  const pitch = head - feet > up + down ? (head - up + feet + down) / 2 : clamp((b.head + b.feet) / 2, head - up, feet + down);
  return { yaw: to + yaw, pitch, fits: hi - lo <= side * 2 && head - feet <= up + down, clear: Math.max(a.lo - b.hi, b.lo - a.hi) };
}

/** The shot for two bodies where they stand: your fighter at `CLOSE.share` of the frame, further back only as they part
 * or when a tall foe, a flyer overhead or a phone's narrow screen would put one of them outside it. */
export function frameDuel(me: V3, them: V3, mine: Body, theirs: Body, aspect: number): Shot {
  const d = Math.hypot(them.x - me.x, them.z - me.z), line = Math.atan2(them.z - me.z, them.x - me.x);
  // against a taller one it stands a little further off, so the small one looks small
  const h = mine.height + (CLOSE.mean.height - mine.height) * CLOSE.mean.k + Math.max(0, theirs.height - mine.height) * 0.25;
  const s: Shot = {
    back: (h / (2 * HALF * CLOSE.share)) * (1 + Math.max(0, d - CLOSE.near) * CLOSE.out),
    eye: Math.max(CLOSE.floor, mine.height * CLOSE.eye), swing: aspect < 1 ? CLOSE.swing * 0.8 : CLOSE.swing,
  };
  const look = () => aimFrom(standAt(me, line, s), me, them, mine, theirs, aspect);
  // your own body off the foe, by the least swing that clears it
  while (s.swing < CLOSE.most && look().clear < -0.03) s.swing += 0.04;
  while (s.back < CLOSE.far && !look().fits) s.back += 0.15;
  return s;
}

/** What moves the camera besides the two of them: a blow you land or take, one you guard, a dodge that slips one. */
export type Kick = "land" | "hurt" | "guard" | "dodge";
/** Each kick's shove on the springs (metres toward the foe, up and along, radians over, a second): a blow landed punches
 * in, one taken knocks it back and tips it, a guard sinks and holds, a dodge slides past. */
const KICKS: Record<Kick, { push: number; lift: number; roll: number; slide: number }> = {
  land: { push: 5.5, lift: 0, roll: 0, slide: 0 },
  hurt: { push: -4.5, lift: 0.8, roll: 0.42, slide: 0 },
  guard: { push: -1.6, lift: -2.2, roll: 0, slide: 0 },
  dodge: { push: 1.2, lift: -0.5, roll: -0.3, slide: 4.5 },
};
/** The lean into a circle: `yaw` radians ahead of where you go, `roll` radians over, `slide` metres along, and how fast it comes and settles. */
export const LEAD = { yaw: 0.05, roll: 0.03, slide: 0.3, rate: 3.5 } as const;

/** Pulled back to 0 (stiffness 90, most of the ring damped out), stepped in quarters so a slow frame can't blow it up. */
class Spring {
  at = 0;
  v = 0;
  step(dt: number) { for (let i = 0; i < 4; i++) { this.v += (-90 * this.at - 15 * this.v) * (dt / 4); this.at += this.v * (dt / 4); } }
}

export interface Seat { pos: V3; vel: V3; b: Body & { topSpeed: number } }
export class DuelCamera {
  private s: Shot | null = null;
  private line = 0;
  /** Metres it has stepped back past its shot, to keep a dash that would leave the frame in it. */
  private room = 0;
  private readonly me = { x: 0, y: 0, z: 0 };
  private readonly them = { x: 0, y: 0, z: 0 };
  private readonly spring = { push: new Spring(), lift: new Spring(), roll: new Spring(), slide: new Spring() };
  /** How far into a circle: -1 (going left round them) to 1. */
  lead = 0;

  /** The next step starts from where the two stand, not from the last fight's shot. */
  reset() { this.s = null; this.room = 0; this.settle(); this.lead = 0; }
  private settle() { for (const k of Object.values(this.spring)) k.at = k.v = 0; }
  /** `size` 0 to 1; `side` which way it tips or slides (+1 the camera's right). */
  kick(kind: Kick, size: number, side: 1 | -1 = 1) {
    const k = KICKS[kind], s = this.spring;
    s.push.v += k.push * size; s.lift.v += k.lift * size; s.roll.v += k.roll * size * side; s.slide.v += k.slide * size * side;
  }
  /** A frame of `dt` seconds later. `still`: Reduce motion is on, so nothing leans, leads or kicks. */
  step(me: Seat, them: Seat, aspect: number, dt: number, still: boolean) {
    const want = frameDuel(me.pos, them.pos, me.b, them.b, aspect), sp = this.spring;
    const dx = them.pos.x - me.pos.x, dz = them.pos.z - me.pos.z, dist = Math.hypot(dx, dz), line = Math.atan2(dz, dx);
    if (!this.s) { this.s = want; this.line = line; Object.assign(this.me, me.pos); Object.assign(this.them, them.pos); }
    else {
      for (const k of ["x", "y", "z"] as const) { const r = ease(k === "y" ? 10 : 20, dt); this.me[k] += (me.pos[k] - this.me[k]) * r; this.them[k] += (them.pos[k] - this.them[k]) * r; }
      // back out quickly (nobody leaves the frame), come in slowly (it doesn't pump with every step)
      // mid-dash the line has swung further than the camera has: the two spread across the frame, most of all on a phone
      const back = want.back + Math.abs(wrap(line - this.line)) * dist * 1.2;
      this.s.back += (back - this.s.back) * ease(back > this.s.back ? (aspect < 1 ? 18 : 9) : 2.2, dt);
      this.s.eye += (want.eye - this.s.eye) * ease(4, dt);
      this.s.swing += (want.swing - this.s.swing) * ease(3, dt);
      // crossing over each other spins the line between them through half a turn: the camera walks round after it
      const most = (3.6 + 2.4 * clamp((dist - 2) / 4, 0, 1)) * dt;
      this.line = wrap(this.line + clamp(wrap(line - this.line) * ease(12, dt), -most, most));
    }
    // which way you go round them, as a share of your pace; right on screen is +
    const across = clamp((me.vel.z * Math.cos(line) - me.vel.x * Math.sin(line)) / Math.max(1, me.b.topSpeed * 0.7), -1, 1);
    this.lead += ((still ? 0 : across) - this.lead) * ease(LEAD.rate, dt);
    if (still) this.settle(); else for (const k of Object.values(sp)) k.step(dt);
    const at = (room: number) => { const p = standAt(this.me, this.line, { ...this.s!, back: this.s!.back + room }); return { p, aim: aimFrom(p, me.pos, them.pos, me.b, them.b, aspect) }; };
    let need = 0;
    while (need < 8 && !at(need).aim.fits) need += 0.25;
    this.room += clamp(need - this.room, -3 * dt, 40 * dt);
    const { p: pos, aim } = at(this.room);
    const fx = Math.cos(aim.yaw), fz = Math.sin(aim.yaw), along = this.lead * LEAD.slide + sp.slide.at;
    pos.x += fx * sp.push.at - fz * along; pos.z += fz * sp.push.at + fx * along;
    pos.y = Math.max(0.45, pos.y + sp.lift.at);
    const yaw = aim.yaw + this.lead * LEAD.yaw * Math.min(1, aspect), flat = Math.cos(aim.pitch) * 10;
    return { pos, look: { x: pos.x + Math.cos(yaw) * flat, y: pos.y + Math.sin(aim.pitch) * 10, z: pos.z + Math.sin(yaw) * flat }, roll: sp.roll.at - this.lead * LEAD.roll };
  }
}
