// A creature walking the open world in its own beast (src/beasts.ts), the same rig the arena poses: you, and the
// wild ones roaming their dens. The capsule stands in until the beast's files load. The puppet is driven by a
// stand-in fighter whose position, speed and heading follow the walker, so its feet step and its head bobs the
// way they do in a fight. Where it is told to stand is a goal, not a place: the body eases after it (#8226), so a step, a
// square corner or a dead stop in what drives it comes out as a stride, a curve and a slowing down. Far off it draws a lower-detail copy of its beast (`far`, baked.ts).
import * as THREE from "three";
import { type Footing, loadBeast, Puppet } from "../beasts.ts";
import { bakedLoader, detailAt, type Detail } from "../baked.ts";
import { creatureModel } from "../model.ts";
import type { Creature } from "../roster.ts";
import { newMatch, type Fighter } from "../sim.ts";
import { Eased, wrap } from "./ease.ts";

const FPS = 60;      // the puppet's idle sways count sim ticks
const JUMP = 6;      // a move further than this in one frame is a teleport: the feet are put down again, not dragged
const LAG = 8;       // and so is a body left further behind than this

/** How fast (rad/s) the body closes on its goal, its heading and the ground's height and slope: each a critically damped
 *  spring, so none overshoots, and none depends on the frame rate. `first` smooths the goal itself, so a dead stop eases in too. */
const EASE = { body: 7, first: 14, turn: 7, ground: 9 } as const;
/** The fastest a body a metre tall turns (rad/s); a taller one is slower by the square root of its height. */
const TURN = { rate: 4.2, least: 1.5 } as const;
/** Moving faster than `full` (m/s) it faces the way it goes; below `none`, the way it is told. */
const FACES = { none: 0.15, full: 0.5 } as const;
/** How far it leans into a turn: a share of the lean that would balance it, and the most (radians). */
const BANK = { share: 0.5, most: 0.16 } as const;
/** The steepest ground (rise over run) the body tilts to. */
const STEEPEST = 0.8;

/** Compiles an object's shaders off the frame (main.ts sets it to the renderer's compileAsync). A beast's materials are its
 * own, so the first of a kind to walk in would otherwise stop a frame while they compile. */
let warm: (o: THREE.Object3D) => Promise<unknown> = async () => {};
export const warmWith = (f: typeof warm) => { warm = f; };

/** Merged puppets are built one a frame: each waits its turn on this lane. */
let mergeLane: Promise<void> = Promise.resolve();
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** A spot on the path someone walked, newest first in a list of them. */
export interface Crumb { x: number; z: number; yaw: number }
/** Metres between one place in a line-up and the next. */
const PLACE = 2.4;
/** Where place `place` (1 is next behind) of the line-up following someone at (x, z) walks: that far back along their
 *  crumbs, measured along the path, so it moves as smoothly as they do. Past the last crumb it stands in line behind it. */
export function alongTrail(crumbs: readonly Crumb[], x: number, z: number, yaw: number, place: number): Crumb {
  let left = place * PLACE, ax = x, az = z, ay = yaw;
  for (const c of crumbs) {
    const d = Math.hypot(c.x - ax, c.z - az);
    if (d >= left) { const t = left / d; return { x: ax + (c.x - ax) * t, z: az + (c.z - az) * t, yaw: ay }; }
    left -= d; ax = c.x; az = c.z; ay = c.yaw;
  }
  return { x: ax - Math.cos(ay) * left, z: az - Math.sin(ay) * left, yaw: ay };
}

/** Hands each walker its own turn to pose, so they share the frames out evenly. */
let dealt = 0;

export class Walker3d {
  readonly capsule: THREE.Group;
  private puppet: Puppet | null = null;
  private readonly f: Fighter;
  private tick = Math.random() * 1000;   // out of step with each other, so a herd doesn't sway as one
  private placed = false;
  private gone = false;
  // the level of detail (`lod`): pose every `every`th frame with `iterations` of IK, carrying the body between
  private every = 1;
  private iterations = 6;
  private merge = false;
  private frame = 0;
  private owed = 0;
  // where the body is on its way to its goal: the goal smoothed, the body, its heading, the ground under it and its slope
  private readonly goal = [new Eased(), new Eased()] as const;
  private readonly body = [new Eased(), new Eased()] as const;
  private readonly turn = new Eased();
  private readonly lift = new Eased();
  private readonly slope = [new Eased(), new Eased()] as const;
  private told = { x: 0, z: 0 };
  private readonly land: Footing = { at: () => 0, pitch: 0, roll: 0, bank: 0 };
  // the beast's copy: the one asked for by distance, and a count so a slow load that lost the race is dropped
  private detail: Detail = 0;
  private asked = 0;

  /** `fly`: a flyer roams on the wing, a couple of metres up. `shroud`: an unknown, a dark smoky shape with no colours to tell it by. */
  constructor(readonly c: Creature, private readonly parent: THREE.Object3D, private readonly fly = false, private readonly shroud = false) {
    this.capsule = creatureModel(c);
    if (shroud) this.capsule.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) { o.material = o.material.clone(); darken(o.material); } });
    parent.add(this.capsule);
    this.f = newMatch(c, c).f[0];
    this.f.flying = fly;
    this.f.onGround = !fly;
    void this.show(0);
  }

  /** Load the beast's copy at `detail` and swap it in for whatever stands now (the capsule, or another copy). */
  private async show(detail: Detail) {
    const ask = ++this.asked, c = this.c;
    const beast = await loadBeast(c.id, "", detail);
    if (!beast || this.gone || ask !== this.asked) return;
    // a friend's line-up is a crowd: its beasts draw merged, one mesh each (#3796). Merging costs a few
    // ms a beast and a party's arrive together, so they take turns, one a frame.
    const merged = this.merge;
    if (merged) { await (mergeLane = mergeLane.then(nextFrame)); if (this.gone || ask !== this.asked) return; }
    const puppet = new Puppet(beast, this.f.b, c.archetype, [], 1, { merged });
    if (this.shroud) puppet.materials.forEach(darken);
    // the capsule (or the copy before) stands in a little longer, until the beast's shaders are ready
    await warm(puppet.group).catch(() => {});
    if (this.gone || ask !== this.asked) { puppet.dispose(); return; }
    puppet.ikIterations = this.iterations;
    const old = this.puppet;
    this.puppet = puppet;
    puppet.group.visible = this.capsule.visible;
    // a new copy's feet start at its rest pose: the next update puts them down under the body, as after a teleport
    if (old) { this.placed = false; puppet.follow(this.f); old.dispose(); } else this.capsule.removeFromParent();
    this.parent.add(puppet.group);
  }

  /** How far (m) the walker is from the eye: past 30 m and 70 m it draws the beast's lower-detail copies (baked.ts
   *  `detailAt`). Nothing changes until its beast has loaded, or on a page that can't read baked copies. */
  far(d: number) {
    if (!this.puppet || !bakedLoader()) return;
    const next = detailAt(d, this.detail);
    if (next === this.detail) return;
    this.detail = next;
    void this.show(next);
  }

  get loaded(): boolean { return this.puppet !== null; }
  /** The furthest (m) a foot that bears weight is drawn off the ground. */
  off(floor: (x: number, z: number) => number) { return this.puppet?.offGround(floor) ?? 0; }
  /** Where the body is now (it eases after where it is told to walk), its heading, and how fast it goes (m/s). */
  get at() { const { pos, vel, yaw } = this.f; return { ...pos, yaw, speed: Math.hypot(vel.x, vel.z) }; }

  /** A walker poses its limbs every `every`th frame, staggered so a crowd's poses fall on
   * different frames, with `iterations` of IK (the solver starts from the last pose) and drawn blending from pose to pose; its body moves every frame. `merge`: a crowd's
   * beast, drawn as one mesh from its next load. */
  lod(every: number, iterations = 6, merge = false) {
    if (every === this.every && iterations === this.iterations && merge === this.merge) return;
    this.merge = merge;
    this.every = Math.max(1, Math.round(every));
    this.iterations = iterations;
    this.frame = dealt++ % this.every;
    if (this.puppet) this.puppet.ikIterations = iterations;
  }

  set visible(v: boolean) { this.capsule.visible = v; if (this.puppet) this.puppet.group.visible = v; }

  /** Walk toward (x, z) facing `yaw` (0 is +x). `floor` is the ground: its height everywhere, so each foot finds its own,
   *  or one height for a flat floor. */
  update(x: number, floor: number | ((x: number, z: number) => number), z: number, yaw: number, dt: number) {
    const f = this.f, at = typeof floor === "number" ? () => floor : floor;
    const [gx, gz] = this.goal, [bx, bz] = this.body, [sx, sz] = this.slope;
    const jumped = !this.placed || Math.hypot(x - this.told.x, z - this.told.z) > JUMP || Math.hypot(x - bx.x, z - bz.x) > LAG;
    this.told = { x, z };
    if (jumped) { gx.put(x); gz.put(z); bx.put(x); bz.put(z); this.turn.put(yaw); }
    else if (dt > 0) {
      bx.to(gx.to(x, EASE.first, dt), EASE.body, dt); bz.to(gz.to(z, EASE.first, dt), EASE.body, dt);
      const speed = Math.hypot(bx.v, bz.v), k = Math.min(1, Math.max(0, (speed - FACES.none) / (FACES.full - FACES.none)));
      const face = yaw + wrap(Math.atan2(bz.v, bx.v) - yaw) * k, most = Math.max(TURN.least, TURN.rate / Math.sqrt(Math.max(1, f.b.height)));
      // the spring's own pull, held to what the body can turn: a square corner becomes an arc
      const was = this.turn.x;
      this.turn.to(was + wrap(face - was), EASE.turn, dt);
      if (Math.abs(this.turn.x - was) > most * dt) { this.turn.x = was + Math.sign(this.turn.x - was) * most * dt; this.turn.v = Math.sign(this.turn.v) * Math.min(Math.abs(this.turn.v), most); }
    }
    this.placed = true;
    // the ground under the hips is a plane laid over the four points round the body, eased; the feet find their own
    // (read as far ahead as the easing lags behind, or a body climbing a hill would ride low, its legs folded)
    const px = bx.x, pz = bz.x, hx = px + (bx.v * 2) / EASE.ground, hz = pz + (bz.v * 2) / EASE.ground, c = Math.cos(this.turn.x), s = Math.sin(this.turn.x), r = Math.max(0.3, f.b.radius);
    let ground = at(hx, hz), along = 0, across = 0;
    if (typeof floor !== "number") {
      const a = floor(hx + c * r, hz + s * r), b = floor(hx - c * r, hz - s * r), q = floor(hx - s * r, hz + c * r), w = floor(hx + s * r, hz - c * r);
      const hold = (v: number) => Math.max(-STEEPEST, Math.min(STEEPEST, v));
      ground = (a + b + q + w) / 4; along = hold((a - b) / (2 * r)); across = hold((q - w) / (2 * r));
    }
    if (jumped) { this.lift.put(ground); sx.put(along); sz.put(across); }
    else { this.lift.to(ground, EASE.ground, dt); sx.to(along, EASE.ground, dt); sz.to(across, EASE.ground, dt); }
    const y = this.lift.x + (this.fly ? 2 : 0);
    f.vel = jumped ? { x: 0, y: 0, z: 0 } : { x: bx.v, y: 0, z: bz.v };
    f.pos = { x: px, y, z: pz };
    f.yaw = this.turn.x;
    this.tick += dt * FPS;
    const p = this.puppet;
    if (!p) { this.capsule.position.set(px, y, pz); this.capsule.rotation.y = -f.yaw; return; }
    if (!p.group.visible) return;
    const land = this.land;
    land.at = at; land.pitch = Math.atan(sx.x); land.roll = -Math.atan(sz.x);
    land.bank = Math.max(-BANK.most, Math.min(BANK.most, (Math.hypot(bx.v, bz.v) * this.turn.v / 9.8) * BANK.share));
    this.owed += dt;
    if (!jumped && this.every > 1 && ++this.frame % this.every !== 0) { p.follow(f); p.between((this.frame % this.every + 1) / this.every); return; }
    dt = this.owed; this.owed = 0;
    p.ground = this.lift.x;
    p.footing = land;
    // a frame off the ground puts every foot back under the body, where the next step starts from
    if (jumped && !this.fly) { f.onGround = false; p.update(f, dt, this.tick); f.onGround = true; }
    p.update(f, dt, this.tick);
    if (this.every > 1) { p.keepPose(jumped); p.between(1 / this.every); }
  }

  dispose() {
    this.gone = true;
    this.capsule.removeFromParent();
    this.puppet?.dispose();
  }
}

/** An unknown's look, here and in the arena: a dark smoky shape with no colours to tell it by. */
export function darken(m: THREE.MeshStandardMaterial) {
  m.color.setHex(0x16131d); m.emissive.setHex(0x3a3158); m.emissiveIntensity = 0.35; m.map = null;
  m.transparent = true; m.opacity = 0.8; m.toneMapped = true; m.needsUpdate = true;
}
