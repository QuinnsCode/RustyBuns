// Explosions, drawn from the sim's own events (`boom`, `torphit`, `bigboom` in `w.fx`): a fighter popping, a torpedo
// hit and its shockwave ring, a hull breaking up in staged blasts with tumbling debris and a fading glow, and a capital
// ship's death as a set piece (a core flash, light on the hulls round it, a short camera shake that reduced motion
// skips). The sim is never touched: the scatter here comes from the view's own generator, seeded by the event's number,
// so the same battle blows up the same way every time.
//
// Every piece lives in a fixed pool of typed arrays (a ring: a full pool reuses its oldest slot) and draws as one
// instanced mesh (or one line buffer) per kind, so a big battle costs the same few draw calls and no garbage a frame.
// A piece can be born in the future: a hull's staged blasts are all laid down at once, each with its own fuse.
import * as THREE from "three";
import type { Side } from "../names.ts";

/** One kind of piece: `cap` slots of `stride` floats, handed out round and round. */
class Pool {
  readonly f: Float32Array;
  private next = 0;
  constructor(readonly cap: number, readonly stride: number) { this.f = new Float32Array(cap * stride); }
  /** The offset of a fresh slot (the oldest one, when the pool is full). */
  take() { const o = this.next * this.stride; this.next = (this.next + 1) % this.cap; return o; }
  clear() { this.f.fill(0); this.next = 0; }
}

// Fields, as offsets into a slot. Every piece has a birth time and a life; a life of 0 is an empty slot.
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, BORN = 6, LIFE = 7, R = 8, G = 9, B = 10;
/** Glows: billboard dots that grow from S0 to S1 and fade, never under MINPX pixels across while fresh (so a pop reads
 *  at RTS zoom), drifting at (VX, VZ). */
const S0 = 11, S1 = 12, MINPX = 13, GLOW = 14;
/** Sparks: a short line along the velocity, slowing as it goes. */
const SPARK = 11;
/** Rings: a flat shockwave from radius S0 to S1. */
const RING = 14;
/** Debris: a shard of scale (SX, SY, SZ) tumbling from (RX, RY, RZ) at (WX, WY, WZ) radians a second, grey level SHADE. */
const SX = 11, SY = 12, SZ = 13, RX = 14, RY = 15, RZ = 16, WX = 17, WY = 18, WZ = 19, DEBRIS = 20;

/** Flares: a patch of a ship's shield, facing `TURN`, on a shell of radius S0. */
const TURN = 12, FLARE = 13;

/** `wrecks` is the debris that stays: its own ring, so a fighter's splinters never push a capital ship's wreck out. */
export const CAP = { glows: 1536, sparks: 2048, rings: 96, debris: 640, wrecks: 192, flares: 64 } as const;
/** Seconds a wreck drifts where its ship went down. */
const STAYS = 90;
const SHAKES = 8;
/** Ships whose death is a set piece: light on the hulls round it and a shake. */
export const CAPITAL = new Set(["destroyer", "cruiser", "carrier", "station", "bulwark", "dreadnought"]);

/** What a side's scraps are made of, `shade` picking one: ours pale plate and grey works, theirs rust, girder, tan and olive. */
const SCRAP: Record<Side, readonly (readonly [number, number, number])[]> = {
  navy: [[0.75, 0.8, 0.88], [1, 1.02, 1.05], [0.5, 0.53, 0.58], [0.95, 0.98, 1.02], [0.24, 0.36, 0.72]],
  rim: [[0.72, 0.4, 0.24], [0.44, 0.33, 0.25], [0.95, 0.76, 0.5], [0.62, 0.38, 0.24], [0.5, 0.56, 0.38]],
};
const HOT = 0xfff2dc, FIRE = 0xff8a30, EMBER = 0x8a3a12, CORE = 0xffffff, SHOCK = 0xffe2b8, SHELL = 0x7fc4ff;

/** A shockwave's front: a soft bright edge, nothing inside it. */
function ringTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d")!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.78, "rgba(255,255,255,0)"); g.addColorStop(0.93, "rgba(255,255,255,0.5)");
  g.addColorStop(0.97, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** A patch of shell facing +x, bright in the middle and gone at its edge. */
function flareGeometry() {
  const wide = 0.95, g = new THREE.SphereGeometry(1, 18, 10, Math.PI - wide, wide * 2, Math.PI / 2 - wide, wide * 2);
  const at = g.getAttribute("position"), col = new Float32Array(at.count * 3), edge = Math.cos(wide);
  for (let i = 0; i < at.count; i++) col.fill(Math.max(0, (at.getX(i) - edge) / (1 - edge)) ** 1.5, i * 3, i * 3 + 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

export class Blasts {
  private glows = new Pool(CAP.glows, GLOW);
  private sparks = new Pool(CAP.sparks, SPARK);
  private rings = new Pool(CAP.rings, RING);
  private debris = new Pool(CAP.debris, DEBRIS);
  private wrecks = new Pool(CAP.wrecks, DEBRIS);
  private flares = new Pool(CAP.flares, FLARE);
  private glowMesh: THREE.InstancedMesh;
  private ringMesh: THREE.InstancedMesh;
  private debrisMesh: THREE.InstancedMesh;
  private flareMesh: THREE.InstancedMesh;
  private sparkGeo = new THREE.BufferGeometry();
  private sparkPos = new Float32Array(CAP.sparks * 6);
  private sparkCol = new Float32Array(CAP.sparks * 6);
  /** Two lights, always in the scene (dark when idle) so a death never changes the light count and recompiles. */
  private lights: THREE.PointLight[] = [];
  private lit = new Float32Array(2 * 5); // born, life, peak, x, z
  /** Shakes: born, life, strength. */
  private shakes = new Float32Array(SHAKES * 3);
  private shakeN = 0;
  private seed = 1;
  private dummy = new THREE.Object3D();
  private tmp = new THREE.Color();
  private hex = new THREE.Color();
  /** How many of each the battle has set off, and what is live on the last frame: for the harness and the tests. */
  readonly fired = { pop: 0, torp: 0, hull: 0, capital: 0, shakes: 0, shieldHit: 0, hullHit: 0, struck: 0, shield: 0, drive: 0, engine: 0 };
  private live = { glows: 0, sparks: 0, rings: 0, debris: 0, wrecks: 0, flares: 0, light: 0, shake: 0 };

  constructor(scene: THREE.Scene, dot: THREE.Texture) {
    const add = { map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
    this.glowMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(add), CAP.glows);
    this.ringMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...add, map: ringTexture(), side: THREE.DoubleSide }), CAP.rings);
    // A shard: a tetrahedron squashed per piece into plates and splinters.
    this.debrisMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.4, flatShading: true }), CAP.debris + CAP.wrecks);
    this.flareMesh = new THREE.InstancedMesh(flareGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), CAP.flares);
    for (const m of [this.glowMesh, this.ringMesh, this.debrisMesh, this.flareMesh]) {
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.count * 3), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.count = 0; scene.add(m);
    }
    // Drawn after the fog, as the other fire is: a blast in the dark still shows.
    this.glowMesh.renderOrder = 3; this.ringMesh.renderOrder = 3; this.flareMesh.renderOrder = 3;
    this.sparkGeo.setAttribute("position", new THREE.BufferAttribute(this.sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparkGeo.setAttribute("color", new THREE.BufferAttribute(this.sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparkGeo.setDrawRange(0, 0);
    const sparks = new THREE.LineSegments(this.sparkGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sparks.frustumCulled = false; sparks.renderOrder = 3; scene.add(sparks);
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffc890, 0, 1, 0); scene.add(l); this.lights.push(l); }
  }

  /** The tactical table draws shards as wireframe, as it does the hulls. */
  setLook(holo: boolean) { (this.debrisMesh.material as THREE.MeshStandardMaterial).wireframe = holo; }

  /** The view's own scatter (mulberry32), seeded per event so a replay looks the same. */
  private rand() {
    let t = (this.seed = (this.seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  private span(a: number, b: number) { return a + (b - a) * this.rand(); }
  /** Seed the scatter for one event. */
  for(n: number) { this.seed = Math.imul(n, 2654435761) | 0; return this; }

  private glow(x: number, y: number, z: number, born: number, life: number, s0: number, s1: number, hex: number, minPx = 0, vx = 0, vz = 0) {
    const f = this.glows.f, o = this.glows.take(); this.hex.setHex(hex);
    f[o + X] = x; f[o + Y] = y; f[o + Z] = z; f[o + VX] = vx; f[o + VZ] = vz; f[o + BORN] = born; f[o + LIFE] = life;
    f[o + S0] = s0; f[o + S1] = s1; f[o + MINPX] = minPx; f[o + R] = this.hex.r; f[o + G] = this.hex.g; f[o + B] = this.hex.b;
  }
  /** `toward`: thrown out that way in a fan, not all round. */
  private spark(x: number, y: number, z: number, born: number, life: number, speed: number, hex: number, toward?: number) {
    const f = this.sparks.f, o = this.sparks.take(), a = toward === undefined ? this.rand() * Math.PI * 2 : toward + this.span(-0.7, 0.7), up = this.span(-0.35, 0.5); this.hex.setHex(hex);
    const k = speed * this.span(0.5, 1);
    f[o + X] = x; f[o + Y] = y; f[o + Z] = z; f[o + VX] = Math.cos(a) * k; f[o + VY] = up * k; f[o + VZ] = Math.sin(a) * k;
    f[o + BORN] = born; f[o + LIFE] = life * this.span(0.6, 1.2); f[o + R] = this.hex.r; f[o + G] = this.hex.g; f[o + B] = this.hex.b;
  }
  private ring(x: number, y: number, z: number, born: number, life: number, r0: number, r1: number, hex: number, minPx = 0) {
    const f = this.rings.f, o = this.rings.take(); this.hex.setHex(hex);
    f[o + X] = x; f[o + Y] = y; f[o + Z] = z; f[o + BORN] = born; f[o + LIFE] = life; f[o + S0] = r0; f[o + S1] = r1; f[o + MINPX] = minPx;
    f[o + R] = this.hex.r; f[o + G] = this.hex.g; f[o + B] = this.hex.b;
  }
  /** A shard flung out at `speed`, `size` across, tumbling, for `life` seconds. Darker the further from the core. */
  private shard(x: number, y: number, z: number, born: number, life: number, speed: number, size: number, pool = this.debris, side?: Side) {
    const f = pool.f, o = pool.take(), a = this.rand() * Math.PI * 2, k = speed * this.span(0.3, 1);
    f[o + X] = x; f[o + Y] = y; f[o + Z] = z;
    f[o + VX] = Math.cos(a) * k; f[o + VY] = this.span(-0.3, 0.3) * k; f[o + VZ] = Math.sin(a) * k;
    f[o + BORN] = born; f[o + LIFE] = life * this.span(0.7, 1.2);
    f[o + SX] = size * this.span(0.6, 1.4); f[o + SY] = size * this.span(0.12, 0.4); f[o + SZ] = size * this.span(0.3, 0.9);
    f[o + RX] = this.rand() * 6; f[o + RY] = this.rand() * 6; f[o + RZ] = this.rand() * 6;
    const spin = 3 / (1 + size * 0.05);
    f[o + WX] = this.span(-spin, spin); f[o + WY] = this.span(-spin, spin); f[o + WZ] = this.span(-spin, spin);
    const shade = this.span(0.22, 0.5); const [cr, cg, cb] = side ? SCRAP[side][Math.floor((shade - 0.22) * 1000) % 5]! : [1, 0.96, 0.92];
    f[o + R] = shade * cr; f[o + G] = shade * cg; f[o + B] = shade * cb;
  }

  /** A fighter (or a torpedo, or a shuttle) popping: a small hot flash, a puff of fire, a spray of sparks and a couple
   *  of splinters. `k` is how much bigger the view draws craft now (they grow as the camera pulls out), so the pop
   *  keeps its size beside them. */
  pop(x: number, y: number, z: number, now: number, k: number) {
    this.fired.pop++;
    this.glow(x, y, z, now, 0.22, 10 * k, 26 * k, HOT, 9);
    this.glow(x, y, z, now, 0.6, 14 * k, 38 * k, FIRE, 6);
    for (let i = 0; i < 7; i++) this.spark(x, y, z, now, 0.45, 150 * k, i % 2 ? HOT : FIRE);
    for (let i = 0; i < 2; i++) this.shard(x, y, z, now, 2.4, 40 * k, 2.2 * k);
  }

  /** A torpedo striking a hull: a white core, a fireball, and a shockwave ring racing out across the table. */
  torpedo(x: number, z: number, now: number) {
    this.fired.torp++;
    const y = 10;
    this.glow(x, y, z, now, 0.35, 50, 150, CORE, 22);
    this.glow(x, y, z, now + 0.03, 1.2, 70, 170, FIRE, 14);
    this.glow(x, y, z, now + 0.1, 2.2, 90, 150, EMBER, 0);
    this.ring(x, 4, z, now, 0.65, 20, 200, SHOCK, 26);
    for (let i = 0; i < 14; i++) this.spark(x, y, z, now, 0.6, 340, i % 3 ? FIRE : HOT);
    for (let i = 0; i < 3; i++) this.shard(x, y, z, now, 4, 60, 5);
  }

  /** A hit the shield took: a flare on the shell on the side it came from (`toward`), nothing thrown off. */
  shieldHit(x: number, z: number, toward: number, r: number, share: number, now: number) {
    this.fired.shieldHit++;
    const f = this.flares.f, o = this.flares.take(), k = Math.min(1.6, 0.8 + share * 8), R0 = r * 1.18; this.hex.setHex(SHELL);
    f[o + X] = x; f[o + Z] = z; f[o + BORN] = now; f[o + LIFE] = 0.7; f[o + S0] = R0; f[o + TURN] = toward;
    f[o + R] = this.hex.r * k; f[o + G] = this.hex.g * k; f[o + B] = this.hex.b * k;
    this.glow(x + Math.cos(toward) * R0, 6, z + Math.sin(toward) * R0, now, 0.35, r * 0.2, r * 0.5, SHELL, 9);
  }

  /** A hit on the plating: hot sparks fanning back the way it came, a lick of fire, and splinters off a hard one. The
   *  hull lies along `a`, long and narrow; `from` is the hit's bearing off its bow. */
  hullHit(x: number, z: number, a: number, from: number, r: number, share: number, now: number) {
    this.fired.hullHit++;
    const u = Math.cos(from) * r * 0.7 + this.span(-0.2, 0.2) * r, v = Math.sin(from) * r * 0.32;
    const px = x + Math.cos(a) * u - Math.sin(a) * v, pz = z + Math.sin(a) * u + Math.cos(a) * v, hard = Math.min(1, share * 12);
    this.glow(px, 14, pz, now, 0.25, r * 0.12, r * 0.3, HOT, 8);
    this.glow(px, 14, pz, now + 0.03, 0.8, r * 0.14, r * (0.3 + hard * 0.3), FIRE, 5);
    for (let i = 0; i < 8 + hard * 14; i++) this.spark(px, 16, pz, now, 0.75, r * (1.6 + hard), i % 3 ? FIRE : HOT, a + from);
    for (let i = 0; i < hard * 3; i++) this.shard(px, 14, pz, now, 6, r * 0.3, r * 0.04);
  }

  /** One stage of a ship breaking. The shield goes in a cold ring; the drive blows at the stern; the engines go
   *  in a bigger blast that tears plating off. */
  broke(part: "shield" | "drive" | "engine", x: number, z: number, a: number, r: number, now: number) {
    this.fired[part]++;
    if (part === "shield") {
      this.ring(x, 6, z, now, 0.9, r * 1.1, r * 2.4, SHELL, 14);
      for (let i = 0; i < 20; i++) this.spark(x, 10, z, now, 0.8, r * 3, SHELL);
      return;
    }
    const big = part === "engine" ? 1.6 : 1, px = x - Math.cos(a) * r * 0.75, pz = z - Math.sin(a) * r * 0.75;
    this.glow(px, 12, pz, now, 0.45, r * 0.3 * big, r * 0.8 * big, HOT, 14);
    this.glow(px, 12, pz, now + 0.05, 1.6, r * 0.4 * big, r * big, FIRE, 10);
    this.ring(px, 6, pz, now, 0.8, r * 0.2, r * 1.3 * big, SHOCK, 12);
    for (let i = 0; i < 16 * big; i++) this.spark(px, 14, pz, now, 0.9, r * 2.6 * big, i % 3 ? FIRE : HOT);
    for (let i = 0; i < 3 * big; i++) this.shard(px, 12, pz, now, STAYS, r * 0.12, r * this.span(0.05, 0.1), this.wrecks);
  }

  /** A puff of fire from a broken ship: at the stern, and along the whole hull once its engines are gone. */
  burn(x: number, z: number, a: number, r: number, all: boolean, now: number) {
    for (let i = 0; i < (all ? 2 : 1); i++) {
      const u = (i ? this.span(-0.5, 0.5) : -0.7) * r, v = this.span(-0.18, 0.18) * r, s = this.span(4, 14), b = this.rand() * Math.PI * 2;
      this.glow(x + Math.cos(a) * u - Math.sin(a) * v, 14, z + Math.sin(a) * u + Math.cos(a) * v, now, this.span(0.9, 1.6), r * 0.1, r * 0.34, i ? EMBER : FIRE, 0, Math.cos(b) * s, Math.sin(b) * s);
    }
  }

  /** The flagship is hit: her view shakes. */
  struck(now: number, strength: number) { this.fired.struck++; this.shake(now, 0.4, strength); }

  /** A hull breaking up: blasts walking along it over `fuse` seconds, a last fireball, debris that drifts and tumbles
   *  and a glow that cools where it was. A capital ship's last blast is a set piece: a core flash, a wide shockwave,
   *  light on the hulls round it and (unless `calm`) a shake for `near` (0 far off, 1 under the camera).
   *  Returns when the hull is gone, so the view can keep its model up through the breakup. */
  hull(x: number, z: number, heading: number, r: number, capital: boolean, now: number, near: number, calm: boolean, side?: Side) {
    this.fired.hull++;
    const ax = Math.cos(heading), az = Math.sin(heading), bx = -az, bz = ax;
    const stages = 3 + Math.round(r / 30), fuse = 0.3 + r / 80;
    for (let i = 0; i < stages; i++) {
      const t = now + (fuse * i) / stages * this.span(0.85, 1.15), u = this.span(-0.85, 0.85) * r, v = this.span(-0.3, 0.3) * r;
      const px = x + ax * u + bx * v, pz = z + az * u + bz * v, py = this.span(4, 18);
      this.glow(px, py, pz, t, 0.4, r * 0.25, r * 0.7, HOT, 14);
      this.glow(px, py, pz, t + 0.04, 1.1, r * 0.35, r * 1.05, FIRE, 9);
      for (let j = 0; j < 7; j++) this.spark(px, py, pz, t, 0.7, r * 3, j % 2 ? HOT : FIRE);
      for (let j = 0; j < 2; j++) this.shard(px, py, pz, t, 10, r * 0.35, r * this.span(0.05, 0.12), this.debris, side);
    }
    const end = now + fuse;
    if (!capital) {
      this.glow(x, 12, z, end, 0.55, r * 0.8, r * 2, HOT, 24);
      this.glow(x, 12, z, end + 0.05, 1.5, r * 1.2, r * 2.8, FIRE, 16);
      this.glow(x, 6, z, end + 0.3, 4.5, r * 2, r * 2.4, EMBER, 0);
      this.ring(x, 4, z, end, 0.8, r, r * 4, SHOCK, 20);
      for (let j = 0; j < 16; j++) this.spark(x, 12, z, end, 0.9, r * 4, j % 2 ? HOT : FIRE);
      for (let j = 0; j < 6; j++) this.shard(x, 10, z, end, 10, r * 0.5, r * this.span(0.06, 0.12), this.debris, side);
      for (let j = 0; j < 4; j++) this.shard(x, 10, z, end, STAYS, r * 0.12, r * this.span(0.04, 0.09), this.wrecks, side);
      for (let j = 0; j < 4; j++) { const a = this.rand() * Math.PI * 2, s = this.span(4, 14); this.glow(x, 10, z, end + 0.2, this.span(2, 4), r * 0.2, r * 0.12, FIRE, 0, Math.cos(a) * s, Math.sin(a) * s); }
      return end + 0.15;
    }
    this.fired.capital++;
    // The core goes: a white flash the size of a fleet, a fireball, two shockwaves, light thrown on everything near.
    this.glow(x, 14, z, end, 0.6, r * 1.2, r * 7, CORE, 90);
    this.glow(x, 12, z, end + 0.06, 2, r * 2, r * 4.5, FIRE, 40);
    this.glow(x, 12, z, end + 0.04, 0.9, r * 1.5, r * 3, 0xcfe2ff, 30);
    this.glow(x, 6, z, end + 0.5, 7, r * 3.2, r * 3.8, EMBER, 0);
    this.ring(x, 4, z, end, 1.7, r, r * 10, SHOCK, 44);
    this.ring(x, 4, z, end + 0.15, 2.4, r * 0.8, r * 6, FIRE, 0);
    for (let j = 0; j < 40; j++) this.spark(x, 14, z, end, 1.3, r * 6, j % 3 ? FIRE : HOT);
    for (let j = 0; j < 22; j++) this.shard(x, 10, z, end, 14, r * 0.55, r * this.span(0.05, 0.14), this.debris, side);
    // Scraps that stay, among the great pieces of the hull itself (`wreck.ts`).
    for (let j = 0; j < 10; j++) this.shard(x, 10, z, end, STAYS, r * 0.14, r * this.span(0.04, 0.12), this.wrecks, side);
    for (let j = 0; j < 10; j++) { const a = this.rand() * Math.PI * 2, s = this.span(6, 24); this.glow(x, 10, z, end + 0.3, this.span(3, 6), r * 0.22, r * 0.12, FIRE, 0, Math.cos(a) * s, Math.sin(a) * s); }
    this.light(x, z, end, 2.2, 9, r * 18);
    if (!calm && near > 0) this.shake(end, 0.7, near);
    return end + 0.2;
  }

  private light(x: number, z: number, born: number, life: number, peak: number, reach: number) {
    // The one that goes dark sooner takes the new blast.
    const l = this.lit, i = l[0] + l[1] <= l[5] + l[6] ? 0 : 1;
    l[i * 5] = born; l[i * 5 + 1] = life; l[i * 5 + 2] = peak; l[i * 5 + 3] = x; l[i * 5 + 4] = z;
    this.lights[i].distance = reach;
  }
  private shake(born: number, life: number, strength: number) {
    const o = (this.shakeN++ % SHAKES) * 3; this.fired.shakes++;
    this.shakes[o] = born; this.shakes[o + 1] = life; this.shakes[o + 2] = strength;
  }

  /** How far to throw the camera this frame, in world units (`dist` out), into `out`. Zero when nothing shakes. */
  shakeAt(now: number, dist: number, out: THREE.Vector3) {
    let s = 0;
    for (let i = 0; i < SHAKES; i++) {
      const o = i * 3, k = (now - this.shakes[o]) / this.shakes[o + 1];
      if (this.shakes[o + 1] > 0 && k >= 0 && k < 1) s += this.shakes[o + 2] * (1 - k) * (1 - k);
    }
    s = Math.min(1, s) * dist * 0.012;
    this.live.shake = s;
    return out.set(Math.sin(now * 61) * s, Math.sin(now * 47 + 1.3) * s * 0.6, Math.sin(now * 53 + 2.1) * s);
  }

  /** Lay every live piece into its mesh. `upp` is world units a pixel at the view's centre, for the pixel floors. */
  draw(now: number, cam: THREE.Camera, upp: number) {
    const d = this.dummy, c = this.tmp;
    // Glows: billboards facing the camera.
    let n = 0;
    { const f = this.glows.f, m = this.glowMesh;
      for (let o = 0; o < f.length; o += GLOW) {
        const life = f[o + LIFE], t = now - f[o + BORN];
        if (life <= 0 || t < 0 || t >= life) continue;
        const k = t / life, ease = 1 - (1 - k) * (1 - k);
        const size = Math.max(f[o + S0] + (f[o + S1] - f[o + S0]) * ease, f[o + MINPX] * upp * (1 - k));
        d.position.set(f[o + X] + f[o + VX] * t, f[o + Y] + 6, f[o + Z] + f[o + VZ] * t); d.quaternion.copy(cam.quaternion); d.scale.set(size, size, size); d.updateMatrix();
        const fade = (1 - k) * (1 - k);
        m.setMatrixAt(n, d.matrix); m.setColorAt(n, c.setRGB(f[o + R] * fade, f[o + G] * fade, f[o + B] * fade)); n++;
      }
      m.count = n; this.live.glows = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    // Rings: flat on the table, thinning as they spread.
    n = 0;
    { const f = this.rings.f, m = this.ringMesh;
      for (let o = 0; o < f.length; o += RING) {
        const life = f[o + LIFE], t = now - f[o + BORN];
        if (life <= 0 || t < 0 || t >= life) continue;
        const k = t / life, ease = 1 - (1 - k) * (1 - k) * (1 - k);
        const rad = Math.max(f[o + S0] + (f[o + S1] - f[o + S0]) * ease, f[o + MINPX] * upp * (0.3 + ease));
        d.position.set(f[o + X], f[o + Y], f[o + Z]); d.rotation.set(0, 0, 0); d.scale.set(rad, 1, rad); d.updateMatrix();
        const fade = (1 - k) * 0.6;
        m.setMatrixAt(n, d.matrix); m.setColorAt(n, c.setRGB(f[o + R] * fade, f[o + G] * fade, f[o + B] * fade)); n++;
      }
      m.count = n; this.live.rings = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    // Flares: a patch of shell, swelling a little as it fades.
    n = 0;
    { const f = this.flares.f, m = this.flareMesh;
      for (let o = 0; o < f.length; o += FLARE) {
        const life = f[o + LIFE], t = now - f[o + BORN];
        if (life <= 0 || t < 0 || t >= life) continue;
        const k = t / life, rad = f[o + S0] * (1 + k * 0.08), fade = (1 - k) * (1 - k);
        d.position.set(f[o + X], 4, f[o + Z]); d.rotation.set(0, -f[o + TURN], 0); d.scale.set(rad, rad * 0.5, rad); d.updateMatrix();
        m.setMatrixAt(n, d.matrix); m.setColorAt(n, c.setRGB(f[o + R] * fade, f[o + G] * fade, f[o + B] * fade)); n++;
      }
      m.count = n; this.live.flares = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    // Debris: drifting (no drag in space, a touch of it so a battle's wreckage stays near where it fell), tumbling,
    // shrinking away at the end of its life.
    n = 0;
    for (const { f } of [this.debris, this.wrecks]) {
      const m = this.debrisMesh, from = n;
      for (let o = 0; o < f.length; o += DEBRIS) {
        const life = f[o + LIFE], t = now - f[o + BORN];
        if (life <= 0 || t < 0 || t >= life) continue;
        const go = t / (1 + t * 0.12), k = t / life, s = k > 0.8 ? (1 - k) / 0.2 : 1;
        d.position.set(f[o + X] + f[o + VX] * go, f[o + Y] + f[o + VY] * go, f[o + Z] + f[o + VZ] * go);
        d.rotation.set(f[o + RX] + f[o + WX] * t, f[o + RY] + f[o + WY] * t, f[o + RZ] + f[o + WZ] * t);
        d.scale.set(f[o + SX] * s, f[o + SY] * s, f[o + SZ] * s); d.updateMatrix();
        m.setMatrixAt(n, d.matrix); m.setColorAt(n, c.setRGB(f[o + R], f[o + G], f[o + B])); n++;
      }
      m.count = n; this.live[f === this.wrecks.f ? "wrecks" : "debris"] = n - from; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    // Sparks: a line from where it is to where it was a moment ago, slowing (1 - e^-3t) and fading.
    n = 0;
    { const f = this.sparks.f, p = this.sparkPos, col = this.sparkCol;
      for (let o = 0; o < f.length; o += SPARK) {
        const life = f[o + LIFE], t = now - f[o + BORN];
        if (life <= 0 || t < 0 || t >= life) continue;
        const a = (1 - Math.exp(-3 * t)) / 3, b = (1 - Math.exp(-3 * Math.max(0, t - 0.05))) / 3, fade = 1 - t / life, v = n * 6;
        p[v] = f[o + X] + f[o + VX] * a; p[v + 1] = f[o + Y] + f[o + VY] * a; p[v + 2] = f[o + Z] + f[o + VZ] * a;
        p[v + 3] = f[o + X] + f[o + VX] * b; p[v + 4] = f[o + Y] + f[o + VY] * b; p[v + 5] = f[o + Z] + f[o + VZ] * b;
        col[v] = f[o + R] * fade; col[v + 1] = f[o + G] * fade; col[v + 2] = f[o + B] * fade;
        col[v + 3] = col[v] * 0.15; col[v + 4] = col[v + 1] * 0.15; col[v + 5] = col[v + 2] * 0.15;
        n++;
      }
      this.sparkGeo.setDrawRange(0, n * 2); this.live.sparks = n;
      this.sparkGeo.getAttribute("position").needsUpdate = true; this.sparkGeo.getAttribute("color").needsUpdate = true; }
    // Lights: up at once, down over their life.
    let most = 0;
    for (let i = 0; i < 2; i++) {
      const l = this.lit, o = i * 5, t = now - l[o], light = this.lights[i];
      const on = l[o + 1] > 0 && t >= 0 && t < l[o + 1];
      const k = on ? t / l[o + 1] : 1;
      light.intensity = on ? l[o + 2] * (1 - k) * (1 - k) : 0;
      if (on) light.position.set(l[o + 3], 60, l[o + 4]);
      most = Math.max(most, light.intensity);
    }
    this.live.light = most;
  }

  /** What is live now and what the battle has set off: for the harness. */
  stats() { return { fired: { ...this.fired }, live: { ...this.live } }; }

  /** A new battle: every piece and every count gone. */
  reset() {
    for (const p of [this.glows, this.sparks, this.rings, this.debris, this.wrecks, this.flares]) p.clear();
    this.lit.fill(0); this.shakes.fill(0); this.shakeN = 0;
    for (const k of Object.keys(this.fired) as (keyof typeof this.fired)[]) this.fired[k] = 0;
  }
}
