// Draws an entrance (src/entrances.ts) on the fight's own scene: the foe's puppet put where the entrance says, the pool it
// comes up through, its shadow before it lands, and what comes off it. Everything is placed from the entrance's second, so a
// held frame is always the same picture. Built on the first entrance, then kept: a fight costs nothing for it.
import * as THREE from "three";
import { lerp, mulberry32 } from "@rustybuns/util";
import type { Puppet } from "./beasts.ts";
import type { Air, Entering } from "./entrances.ts";
import { type Fighter, frames } from "./sim.ts";

/** One kind of puff: its colours, where on the body it starts, how it goes and how long it lasts. */
interface Kind { colors: readonly number[]; from: "mouth" | "feet" | "body" | "round"; n: number; life: number; size: number; grow: number; up: number; out: number; fall: number; alpha: number; glow?: boolean }
const K = (colors: readonly number[], from: Kind["from"], n: number, life: number, size: number, grow: number, up: number, out: number, fall: number, alpha: number, glow = false): Kind => ({ colors, from, n, life, size, grow, up, out, fall, alpha, glow });
const KINDS: Record<Air, Kind> = {
  steam: K([0xf4f7f8, 0xdfe8ea], "mouth", 26, 1, 0.22, 1.1, 1.5, 0.5, 0, 0.5), smoke: K([0x2b2930, 0x45414a], "body", 26, 1.2, 0.5, 1, 0.8, 0.7, 0, 0.5),
  fire: K([0xff7a1e, 0xffc04a, 0xff4a12], "mouth", 34, 0.6, 0.3, 0.7, 1.6, 0.9, 0, 0.9, true), sparks: K([0xffd77a, 0xffa53a], "mouth", 34, 0.6, 0.07, 0, 2.4, 2, 7, 1, true),
  bolts: K([0xbfe2ff, 0x7fb4ff], "round", 30, 0.28, 0.16, 0.6, 2.4, 2.2, 0, 1, true), spray: K([0xa9c9d6, 0x7fa9ba], "body", 40, 0.7, 0.05, 0, 2.6, 1.5, 9, 0.7),
  tears: K([0x9fcbe6], "mouth", 26, 0.8, 0.05, 0, 0.9, 0.7, 6, 0.95), dust: K([0x9c8a70, 0xb7a588], "feet", 28, 0.9, 0.35, 1.2, 0.7, 1.3, 0.4, 0.42),
  sand: K([0xd9b579, 0xc79c5c], "feet", 36, 0.9, 0.22, 0.7, 2.3, 1.2, 5, 0.6), snow: K([0xffffff, 0xe3eefb], "round", 36, 1.3, 0.13, 0.2, 1.1, 1.2, 1.6, 0.85),
  leaves: K([0x5d7a34, 0x86682c, 0x8f4a22], "feet", 28, 1.1, 0.13, 0, 2.1, 1.6, 3.2, 0.95), splinters: K([0xc9a06a, 0x8c6238], "round", 34, 0.7, 0.1, 0, 2.7, 2.8, 8, 1),
  mist: K([0xc9d2da, 0xaeb9c4], "feet", 18, 1.6, 0.9, 1, 0.2, 0.9, 0, 0.26), stink: K([0x9aa83c, 0x71842e], "body", 24, 1.4, 0.4, 0.9, 0.7, 0.7, 0, 0.42),
  lights: K([0xfff2c0, 0xffb0a0], "round", 18, 1.3, 0.13, 0.05, 0.5, 0.7, 0, 0.95, true), gold: K([0xffcf4a, 0xfff0a8], "feet", 34, 0.9, 0.1, 0, 2.9, 1.5, 7, 1, true),
  feathers: K([0xe8e2d4, 0x8a8078, 0x4b4550], "body", 24, 1.4, 0.15, 0, 0.9, 1.3, 1.2, 0.95), petals: K([0xffd3e0, 0xfff1c9], "feet", 26, 1.4, 0.12, 0, 1, 1, 0.8, 0.95),
};
const MAX = 120;

/** A white spot, soft to its rim. */
function spot() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d")!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 1], [0.35, 0.8], [0.7, 0.25], [1, 0]] as const) g.addColorStop(at, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class EntranceView {
  private readonly root = new THREE.Group();
  /** The puppet hangs in here while it comes in, so a lean or a roll turns the whole body and its own pose never knows. */
  private readonly lean = new THREE.Group();
  private readonly pool: THREE.Mesh<THREE.CircleGeometry, THREE.MeshLambertMaterial>;
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[];
  private readonly shade: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly motes: THREE.Sprite[];
  private readonly rnd: Float32Array;
  private worn: Puppet | null = null;
  private last: { x: number; y: number; z: number; t: number } | null = null;

  constructor(private readonly scene: THREE.Scene) {
    const map = spot(), flat = <M extends THREE.Material>(m: M, r = 1) => { const o = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), m); o.renderOrder = 2; this.root.add(o); return o; };
    this.pool = flat(new THREE.MeshLambertMaterial({ color: 0x0f3a45, transparent: true, opacity: 0.94, depthWrite: false }));
    this.shade = flat(new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, depthWrite: false }), 1.3);
    this.rings = [0, 1, 2].map(() => { const o = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfdfe6, transparent: true, depthWrite: false })); o.renderOrder = 3; this.root.add(o); return o; });
    this.motes = Array.from({ length: MAX }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); this.root.add(s); return s; });
    const r = mulberry32(11); this.rnd = Float32Array.from({ length: MAX * 4 }, () => r());
    this.root.visible = false; scene.add(this.root, this.lean);
  }

  /** Puts the foe `f` where `e` has it for this frame. Its fighter in the match is left alone. */
  pose(e: Entering, f: Fighter, p: Puppet, look: { x: number; y: number; z: number }, floor: number) {
    if (this.worn !== p) { this.off(); this.worn = p; this.lean.add(p.group); }
    // the entrance's own clock, not the page's: a frame that is held stands still
    const dt = Math.max(0, Math.min(0.1, e.t - (this.last?.t ?? e.t))), y = e.at.y + (Math.hypot(e.at.x, e.at.z) > 16 ? floor : 0), was = this.last, moved = was ? Math.hypot(e.at.x - was.x, e.at.z - was.z) : 99, jumped = !was || moved > 1.2 + dt * 30;
    this.last = { ...e.at, y, t: e.t };
    const go = !jumped && dt > 0 && e.walks, move = f.moves.ultimate, n = frames(move);
    const body: Fighter = { ...f, pos: { x: e.at.x, y, z: e.at.z }, yaw: e.yaw, vel: go && was ? { x: (e.at.x - was.x) / dt, y: 0, z: (e.at.z - was.z) / dt } : { x: 0, y: 0, z: 0 },
      flying: e.fly, onGround: !e.fly, invuln: 0, stun: 0, state: e.blow === null ? "free" : "attack", act: e.blow === null ? null : { move, hit: false, dive: false }, t: e.blow === null ? 0 : e.blow * (n.startup + n.active + n.recovery) };
    const { lean } = this;
    lean.position.set(0, 0, 0); lean.quaternion.identity(); lean.updateMatrixWorld(true);
    lean.visible = e.shown;
    p.ground = e.fly || e.spin || e.at.y < -0.05 || !e.walks ? -99 : y; // no shadow of its own under a pool, a roll or a fall
    p.square = 0;
    if (jumped && !e.fly) { p.update({ ...body, onGround: false }, 1 / 60, e.t * 60, look); } // every foot back under it after a cut
    p.update(body, dt, e.t * 60, look);
    if (e.pitch || e.roll || e.spin) {
      const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -e.yaw, 0)), by = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.roll, 0, e.pitch + e.spin));
      lean.quaternion.copy(face).multiply(by).multiply(face.clone().invert());
      const about = new THREE.Vector3(e.at.x, y + (e.spin ? f.b.height * 0.5 : Math.abs(e.roll) > 0.6 ? f.b.height * 0.3 : 0), e.at.z);
      lean.position.copy(about).sub(about.clone().applyQuaternion(lean.quaternion));
    }
    lean.updateMatrixWorld(true);
    this.around(e, f);
  }

  /** The pool, the shadow and the puffs of this second. */
  private around(e: Entering, f: Fighter) {
    const { pool, shade, rings, motes, rnd } = this, H = f.b.height, R = f.b.radius;
    this.root.visible = true;
    pool.visible = e.pool > 0.01; pool.position.set(e.mark.x, 0.035, e.mark.z); pool.scale.setScalar(Math.max(0.01, e.pool));
    rings.forEach((r, i) => { const u = (e.t * 0.7 + i / 3) % 1; r.visible = pool.visible; r.position.set(e.mark.x, 0.045 + i * 0.002, e.mark.z); r.scale.setScalar(Math.max(0.01, e.pool * lerp(0.25, 1, u))); r.material.opacity = 0.5 * (1 - u) * Math.min(1, u * 5); });
    shade.visible = e.shadow > 0.01; shade.position.set(e.mark.x, 0.04, e.mark.z); shade.scale.setScalar((R + H * 0.4) * lerp(2.4, 1, e.shadow)); shade.material.opacity = 0.75 * e.shadow;
    const k = KINDS[e.row.air], per = Math.min(k.n, Math.floor(MAX / Math.max(1, e.puffs.length))), size = Math.max(0.55, Math.min(1.7, H * 0.8));
    motes.forEach((s, i) => {
      const w = e.puffs[Math.floor(i / per)], j = i % per, born = w ? lerp(w[0], w[1], j / per) : 0, age = w ? (e.t - born) / k.life : -1;
      s.visible = e.shown && age > 0 && age < 1;
      if (!s.visible) return;
      const a = rnd[i * 4]! * Math.PI * 2, b = rnd[i * 4 + 1]!, c = rnd[i * 4 + 2]!, sec = age * k.life, ahead = k.from === "mouth" ? H * 0.5 + R * 0.3 : 0, ring = k.from === "round" ? R + H * 0.45 : k.from === "mouth" ? 0.05 : R * 0.8;
      const high = k.from === "mouth" ? H * 0.72 : k.from === "body" ? H * (0.25 + 0.5 * c) : k.from === "round" ? H * (0.1 + c) : 0.06;
      // it comes off the body where the body is now: near enough to where it was, and it never trails off on its own after a cut
      s.position.set(e.at.x + Math.cos(e.yaw) * ahead + Math.cos(a) * (ring * b + k.out * size * sec * (0.4 + b)), Math.max(0.05, Math.max(0, e.at.y) + high + (k.up * (0.5 + 0.7 * c) * sec - 0.5 * k.fall * sec * sec) * size), e.at.z + Math.sin(e.yaw) * ahead + Math.sin(a) * (ring * b + k.out * size * sec * (0.4 + b)));
      const z = (k.size * (0.7 + 0.6 * b) + k.grow * sec * 0.6) * size;
      const drop = e.row.air === "spray" || e.row.air === "tears"; // water falls in drops, stood on end; a leaf turns over
      s.scale.set(z, z * (drop ? 2.2 : k.fall && !k.glow && k.grow === 0 ? 0.45 : 1), 1); s.material.rotation = drop ? 0 : a + sec * 4 * (c - 0.5);
      s.material.color.setHex(k.colors[i % k.colors.length]!); s.material.blending = k.glow ? THREE.AdditiveBlending : THREE.NormalBlending; s.material.toneMapped = !k.glow;
      s.material.opacity = k.alpha * Math.min(1, age * 6) * (1 - age) ** 0.7;
    });
  }

  /** The entrance is over: the puppet goes back to the fight, on its feet where its fighter stands. */
  off(f?: Fighter) {
    const p = this.worn;
    this.root.visible = false; this.last = null; this.worn = null;
    if (!p) return;
    this.lean.position.set(0, 0, 0); this.lean.quaternion.identity(); this.lean.visible = true;
    p.ground = null;
    if (p.group.parent === this.lean) this.scene.add(p.group); // still in the ring; one a new match put away stays away
    if (f) p.update({ ...f, onGround: false }, 1 / 60, 0);
  }
  get on() { return this.worn !== null; }
}
