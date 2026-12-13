// A creature walking the open world in its own beast (src/beasts.ts), the same rig the arena poses: you, and the
// wild ones roaming their dens. The capsule stands in until the beast's files load. The puppet is driven by a
// stand-in fighter whose position, speed and heading follow the walker, so its feet step and its head bobs the
// way they do in a fight. Far off it draws a lower-detail copy of its beast (`far`, baked.ts).
import * as THREE from "three";
import { loadBeast, Puppet } from "../beasts.ts";
import { bakedLoader, detailAt, type Detail } from "../baked.ts";
import { creatureModel } from "../model.ts";
import type { Creature } from "../roster.ts";
import { newMatch, type Fighter } from "../sim.ts";

const FPS = 60;      // the puppet's idle sways count sim ticks
const JUMP = 6;      // a move further than this in one frame is a teleport: the feet are put down again, not dragged

/** Compiles an object's shaders off the frame (main.ts sets it to the renderer's compileAsync). A beast's materials are its
 * own, so the first of a kind to walk in would otherwise stop a frame while they compile. */
let warm: (o: THREE.Object3D) => Promise<unknown> = async () => {};
export const warmWith = (f: typeof warm) => { warm = f; };

/** Merged puppets are built one a frame: each waits its turn on this lane. */
let mergeLane: Promise<void> = Promise.resolve();
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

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
  private frame = 0;
  private owed = 0;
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
    // a friend's line-up (lod every > 1) is a crowd: its beasts draw merged, one mesh each (#3796). Merging costs a few
    // ms a beast and a party's arrive together, so they take turns, one a frame.
    const merged = this.every > 1;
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

  /** A walker in a crowd (a friend's line-up) poses its limbs every `every`th frame, staggered so a crowd's poses fall on
   * different frames, with `iterations` of IK (the solver starts from the last pose); its body moves every frame. */
  lod(every: number, iterations = 6) {
    this.every = Math.max(1, Math.round(every));
    this.iterations = iterations;
    this.frame = Math.floor(Math.random() * this.every);
    if (this.puppet) this.puppet.ikIterations = iterations;
  }

  set visible(v: boolean) { this.capsule.visible = v; if (this.puppet) this.puppet.group.visible = v; }

  /** Stand at (x, ground, z) facing `yaw` (0 is +x); the speed comes from how far it moved since last frame. */
  update(x: number, ground: number, z: number, yaw: number, dt: number) {
    const f = this.f, y = ground + (this.fly ? 2 : 0);
    const jumped = !this.placed || Math.hypot(x - f.pos.x, z - f.pos.z) > JUMP;
    f.vel = jumped || dt <= 0 ? { x: 0, y: 0, z: 0 } : { x: (x - f.pos.x) / dt, y: 0, z: (z - f.pos.z) / dt };
    f.pos = { x, y, z };
    f.yaw = yaw;
    this.placed = true;
    this.tick += dt * FPS;
    const p = this.puppet;
    if (!p) { this.capsule.position.set(x, y, z); this.capsule.rotation.y = -yaw; return; }
    if (!p.group.visible) return;
    this.owed += dt;
    if (!jumped && this.every > 1 && ++this.frame % this.every !== 0) { p.follow(f); return; }
    dt = this.owed; this.owed = 0;
    p.ground = ground;
    // a frame off the ground puts every foot back under the body, where the next step starts from
    if (jumped && !this.fly) { f.onGround = false; p.update(f, dt, this.tick); f.onGround = true; }
    p.update(f, dt, this.tick);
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
