// The cities (cities.ts) drawn, #8225. A city is built once as you walk in, out of plain shapes with a colour at each
// point, merged by how they are lit, so a whole city is about a dozen draws however many boards are in it: what the sun
// lights, the signs that are always on, the lamps, the windows lit after dark, the shutters that are open by day and
// closed by night. Its people are people.ts's. On the open ground each city is its gate, a wall and its landmark, one
// mesh and one for the lights on it. No words on any of it: a shop's sign is its pictogram (town-view.ts).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, lerp, mulberry32 } from "@rustybuns/util";
import { blocked, cityToWorld, CITIES, floorY, lifeOf, passers, peopleOf, RING, standY, type Building, type City, type Floor, type Ground, type LandmarkKind, type P3, type Plan, type Thing } from "./cities.ts";
import { hurrying } from "./city-life.ts";
import { dressStreets, livelyStreets } from "./city-life-view.ts";
import { volcanoes } from "../arena-sets.ts";
import { folkInto, folkSoon, type Folk } from "./people.ts";
import { inTheWay } from "./sight.ts";
import { sign } from "./town-view.ts";
import { desertEdge, desertThing, WEAR } from "./desert-props.ts";
import { desertLook } from "./desert-look.ts";

type RGB = readonly [number, number, number];
const TAU = Math.PI * 2;
/** Shapes on their way to being one mesh, each with its colour, placed by `at` (the frame they are drawn in). */
export class Bag {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private worn: number[] = [];
  private rnd: () => number;
  at = new THREE.Matrix4();
  /** What is being drawn is made of (WEAR in desert-props.ts): only the desert strip says, and only its shader reads it. */
  wear = 0;
  constructor(seed = 1) { this.rnd = mulberry32(seed); }
  get empty() { return this.pos.length === 0; }
  /** How many points are in it. */
  get size() { return this.pos.length / 3; }
  /** Moves every point added since it held `from` of them into `to`. */
  cut(from: number, to: Bag) {
    for (const k of ["pos", "nor", "col"] as const) for (const v of this[k].splice(from * 3)) to[k].push(v);
    for (const v of this.worn.splice(from)) to.worn.push(v);
  }
  roll() { return this.rnd(); }
  /** `vary`: how much its tone may wander, so a wall of boards is not one flat colour. */
  add(g: THREE.BufferGeometry, color: number, vary = 0.07) {
    const n = g.index ? g.toNonIndexed() : g, p = n.getAttribute("position"), q = n.getAttribute("normal"), c = new THREE.Color(color), k = 1 + (this.rnd() - 0.5) * 2 * vary;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(this.at);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(this.at); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(c.r * k, c.g * k, c.b * k); this.worn.push(this.wear);
    }
    if (n !== g) n.dispose(); g.dispose();
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, vary?: number, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); this.add(g.translate(x, y, z), color, vary); }
  /** An upright round: radius `a` at the top, `b` at the foot, its foot at `y`. */
  cyl(x: number, y: number, z: number, a: number, b: number, h: number, color: number, seg = 8, vary?: number) { this.add(new THREE.CylinderGeometry(a, b, h, seg).translate(x, y + h / 2, z), color, vary); }
  /** A round bar from p to q. */
  bar(p: RGB, q: RGB, r: number, color: number, seg = 5) {
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    this.add(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), color);
  }
  lump(x: number, y: number, z: number, r: number, color: number, sy = 1, detail = 0, vary?: number) { this.add(new THREE.IcosahedronGeometry(r, detail).scale(1, sy, 1).rotateY(this.rnd() * 6).translate(x, y, z), color, vary); }
  mesh(m: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of [["position", this.pos], ["normal", this.nor], ["color", this.col]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), 3));
    if (this.worn.some((w) => w > 0)) g.setAttribute("wear", new THREE.BufferAttribute(new Float32Array(this.worn), 1));
    this.pos = []; this.nor = []; this.col = []; this.worn = [];
    return new THREE.Mesh(g, m);
  }
}
/** What a city is sorted into. */
export interface Bags { solid: Bag; /** Lamps and neon: always lit, brighter after dark. */ lamp: Bag; /** Windows with someone in, after dark. */ lit: Bag; /** Only by day, only by night: shutters, goods. */ day: Bag; night: Bag; /** What shines: puddles, and what is wet only after dark. */ wet: Bag; nightWet: Bag; /** Too small, or too high, for its shadow to be worth drawing it twice. */ small: Bag; /** What you see through: the desert strip's cars. */ glass: Bag }
const bagsFor = (seed: number, lamp = new Bag(seed)): Bags => ({ solid: new Bag(seed), lamp, lit: new Bag(seed), day: new Bag(seed + 1), night: new Bag(seed + 1), wet: new Bag(seed), nightWet: new Bag(seed), small: new Bag(seed), glass: new Bag(seed) });
export const place = (bags: Bags, x: number, y: number, z: number, yaw: number, s = 1) => { const m = new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z); for (const b of Object.values(bags)) b.at = m; };
export const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
const bright = (c: number) => { const h = new THREE.Color(c); return 0.3 * h.r + 0.59 * h.g + 0.11 * h.b > 0.3; };

/** The shops' awnings, one mesh for them all, so the one between the camera and you can go undrawn (#8515). The order its
 *  points are drawn in puts those left out last: the drawing stops short of them, and the shadows don't, so the light on
 *  the shop front stays as it was. */
class Awnings {
  private bag = new Bag();
  private each: { from: number; to: number; self: THREE.Mesh; round: THREE.Mesh }[] = [];
  private away = new Set<number>();
  private mesh: THREE.Mesh | null = null;
  /** The last of what is in `s`, since it held `from` points, is an awning: `w` wide, on a shop whose front is at z = `front`. */
  take(s: Bag, from: number, w: number, front: number) {
    // a plain stand-in for it to look through (the cloth and its two arms), and a fatter one you have to be clear of before
    // it comes back, so it never flickers
    const stand = (pad: number) => {
      const bit = (x: number, y: number, z: number, wide: number, long: number, tilt: number) => new THREE.BoxGeometry(wide + pad, 0.07 + pad, long + pad).rotateX(tilt).translate(x, y, front + z);
      const bits = [bit(0, 2.72, 0.72, w, 1.5, 0.42), ...[-1, 1].map((k) => bit(k * (w / 2 - 0.1), 2.175, 0.675, 0.07, 1.46, -Math.atan2(0.55, 1.35)))];
      const m = new THREE.Mesh(mergeGeometries(bits), THROUGH); m.matrixWorld.copy(s.at); return m;
    };
    const start = this.bag.size; s.cut(from, this.bag);
    this.each.push({ from: start, to: this.bag.size, self: stand(0.04), round: stand(0.6) });
  }
  build(coat: THREE.Material): THREE.Mesh | null {
    if (!this.each.length) return null;
    const n = this.bag.size, m = this.mesh = this.bag.mesh(coat), g = m.geometry; m.name = "awnings";
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(n), 1)); this.order();
    m.castShadow = m.receiveShadow = true;
    let shown = 0;
    m.onBeforeShadow = () => { shown = g.drawRange.count; g.setDrawRange(0, n); };
    m.onAfterShadow = () => g.setDrawRange(0, shown);
    return m;
  }
  private order() {
    const index = this.mesh?.geometry.index;
    if (!index) return;
    let k = 0, shown = 0;
    for (const away of [false, true]) { this.each.forEach((a, i) => { if (this.away.has(i) === away) for (let j = a.from; j < a.to; j++) index.setX(k++, j); }); if (!away) shown = k; }
    index.needsUpdate = true; this.mesh?.geometry.setDrawRange(0, shown);
  }
  clearSight(from: P3, you: P3) {
    const out = inTheWay(this.each.map((a, i) => this.away.has(i) ? a.round : a.self), HERE, from, you);
    const away = new Set(this.each.flatMap((a, i) => out.has(a.self) || out.has(a.round) ? [i] : []));
    if (away.size === this.away.size && [...away].every((i) => this.away.has(i))) return;
    this.away = away; this.order();
  }
  dispose() { for (const a of this.each) { a.self.geometry.dispose(); a.round.geometry.dispose(); } }
}
const THROUGH = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), HERE = new THREE.Matrix4();

// --- buildings ----------------------------------------------------------------------------------------------------------
const GLASS = 0x2c3e4c, PANE = 0xffc870, STONE = 0x8a8478, IRON = 0x2e2c2a, WOOD = 0x6e4c30;
const TURN = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 } as const;

/** A window on a wall that faces +z at `z`: its glass, frame, bars and sill, lit or not after dark. `shut`: how it is
 *  shuttered: a home's leaves stay open and its lamp shows; a shop's close at dusk. */
function pane(g: Bags, x: number, y: number, z: number, w: number, h: number, trim: number, leaf: number, on: boolean, shop: boolean) {
  const s = g.solid, t = 0.11;
  s.box(x, y, z + 0.02, w, h, 0.04, GLASS, 0.1);
  for (const k of [-1, 1]) { s.box(x + k * (w / 2 + t / 2), y, z + 0.05, t, h + t * 2, 0.1, trim); s.box(x, y + k * (h / 2 + t / 2), z + 0.05, w, t, 0.1, trim); }
  s.box(x, y, z + 0.05, 0.05, h, 0.05, trim); s.box(x, y + h * 0.12, z + 0.05, w, 0.05, 0.05, trim);
  s.box(x, y - h / 2 - t - 0.04, z + 0.1, w + 0.4, 0.08, 0.24, trim);
  if (on) { g.lit.box(x - w / 4, y, z + 0.045, w / 2 - 0.06, h, 0.01, PANE, 0.18); g.lit.box(x + w / 4, y, z + 0.045, w / 2 - 0.06, h, 0.01, PANE, 0.18); }
  const slats = (b: Bag, cx: number, cz: number, lw: number) => { b.box(cx, y, cz, lw, h + 0.08, 0.05, leaf); for (let i = 0; i < 5; i++) b.box(cx, y - h / 2 + (i + 0.5) * (h / 5), cz + 0.03, lw * 0.76, 0.05, 0.03, shade(leaf, 0.7)); };
  if (shop) for (const k of [-1, 1]) { slats(g.day, x + k * (w / 2 + w / 4 + t), z + 0.06, w / 2); slats(g.night, x + k * (w / 4), z + 0.12, w / 2 - 0.02); }
  else for (const k of [-1, 1]) slats(s, x + k * (w / 2 + 0.3), z + 0.06, 0.44);
}

function building(g: Bags, b: Building, i: number, n: number, awnings?: Awnings) {
  const s = g.solid, { w, d, h } = b, r = mulberry32(n * 100 + i * 7 + 3), front = d / 2, trim = bright(b.wall) ? shade(b.top, 1.15) : 0xe8dfcc, leaf = [0x3f6a5a, 0x7a3a34, 0x46607a, 0x8a6a34][Math.floor(r() * 4)]!;
  place(g, b.x, b.y, b.z, TURN[b.face]);
  const foot = b.legs ? 0.25 : 1.2;
  if (n === 6 && b.clad === "plaster") s.wear = WEAR.plaster;
  s.box(0, (h - foot) / 2, 0, w, h + foot, d, b.wall, 0.02);
  if (b.legs) { for (const x of [-w / 2 + 0.4, 0, w / 2 - 0.4]) for (const z of [-d / 2 + 0.4, d / 2 - 0.4]) s.cyl(x, -b.legs - 0.4, z, 0.16, 0.2, b.legs + 0.4, 0x5a4836, 7); s.box(0, -0.2, 0, w + 0.5, 0.3, d + 0.5, 0x6a543c); }
  else s.box(0, 0.12, 0, w + 0.24, 0.5, d + 0.24, b.clad === "log" || b.clad === "boards" ? 0x7c766a : shade(b.wall, 0.62), 0.05);
  // what it is clad in
  if (b.clad === "boards" || b.clad === "shingle") {
    const lap = b.clad === "boards" ? 0.34 : 0.27;
    for (let y = 0.5; y < h - 0.1; y += lap) { s.box(0, y, 0, w + 0.05, lap * 0.86, d + 0.05, b.wall, b.clad === "boards" ? 0.06 : 0.11); s.box(0, y - lap * 0.46, 0, w + 0.03, 0.045, d + 0.03, shade(b.wall, 0.62)); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box((x * w) / 2, h / 2 + 0.2, (z * d) / 2, 0.24, h - 0.4, 0.24, trim);
  } else if (b.clad === "log") {
    for (let y = 0.58; y < h; y += 0.42) for (const [len, off, along] of [[w + 0.7, d / 2, 0], [d + 0.7, w / 2, 1]] as const) for (const k of [-1, 1]) {
      const c = new THREE.CylinderGeometry(0.22, 0.22, len, 6).rotateZ(Math.PI / 2); if (along) c.rotateY(Math.PI / 2);
      s.add(c.translate(along ? k * off : 0, y + (along ? 0.21 : 0), along ? 0 : k * off), b.wall, 0.13);
    }
  } else if (b.clad !== "plaster") {
    const bw = b.clad === "brick" ? 0.46 : 0.8, bh = b.clad === "brick" ? 0.16 : 0.42;
    for (const [len, off, along] of [[w, d / 2, 0], [d, w / 2, 1]] as const) for (const k of [-1, 1]) for (let j = 0; j < (len * h) / (b.clad === "brick" ? 1.1 : 0.9); j++) {
      const u = (r() - 0.5) * (len - bw), y = 0.5 + Math.floor((r() * (h - 0.8)) / bh) * bh, c = shade(b.wall, 0.78 + r() * 0.42);
      s.box(along ? k * off : u, y, along ? u : k * off, along ? 0.05 : bw * 0.94, bh * 0.9, along ? bw * 0.94 : 0.05, c, 0.05);
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (let y = 0.6; y < h - 0.2; y += 0.6) s.box((x * w) / 2, y, (z * d) / 2, 0.5, 0.34, 0.5, shade(b.wall, 1.18));
  } else { s.box(0, h * 0.52, 0, w + 0.06, 0.12, d + 0.06, trim); for (let j = 0; j < 5; j++) s.box((r() - 0.5) * w * 0.8, 0.7 + r() * (h - 1.4), front, 0.5 + r() * 0.6, 0.3 + r() * 0.3, 0.03, shade(b.wall, 0.86)); }
  // the roof
  if (b.roof === "gable") {
    const rise = Math.min(d * 0.42, 3), a = Math.atan2(rise, d / 2), len = Math.hypot(rise, d / 2) + 0.6;
    const end = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
    s.add(new THREE.ExtrudeGeometry(end, { depth: w - 0.02, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-w / 2 + 0.01, h - 0.02, 0), b.wall, 0.03);
    for (const k of [-1, 1]) for (let j = 0; j < 6; j++) {
      const u = (j + 0.5) / 6, c = new THREE.BoxGeometry(w + 0.9, 0.13, len / 6 + 0.1).rotateX(k * (a + 0.05));
      s.add(c.translate(0, h + rise * (1 - u) + 0.14 - (0.6 * u * rise) / len, k * u * (len * Math.cos(a))), b.top, 0.12);
    }
    s.box(0, h + rise + 0.2, 0, w + 1, 0.2, 0.36, shade(b.top, 0.7));
    for (const x of [-1, 1]) { if (r() < 0.7) { place(g, b.x, b.y, b.z, TURN[b.face] + (x * Math.PI) / 2); s.box(0, h + rise * 0.4, w / 2 + 0.03, 0.6, 0.6, 0.06, GLASS); s.box(0, h + rise * 0.4 - 0.36, w / 2 + 0.06, 0.8, 0.09, 0.12, trim); if (r() < 0.6) g.lit.box(0, h + rise * 0.4, w / 2 + 0.07, 0.56, 0.56, 0.01, PANE); place(g, b.x, b.y, b.z, TURN[b.face]); } }
  } else if (b.roof === "hip") {
    const rise = 2.2, eave = 0.6;
    for (let j = 0; j < 5; j++) { const k0 = 1 - j / 5, k1 = 1 - (j + 1) / 5, q = new THREE.CylinderGeometry(Math.max(0.02, k1) * Math.SQRT1_2, (k0 + 0.03) * Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(w + eave * 2, rise / 5 + 0.05, d + eave * 2); s.add(q.translate(0, h + (j + 0.5) * (rise / 5), 0), b.top, 0.1); }
    s.lump(0, h + rise + 0.1, 0, 0.18, trim);
  } else {
    s.box(0, h + 0.1, 0, w + 0.4, 0.25, d + 0.4, b.top);
    for (const [x, z, ww, dd] of [[0, -d / 2, w + 0.4, 0.25], [0, d / 2, w + 0.4, 0.25], [-w / 2, 0, 0.25, d], [w / 2, 0, 0.25, d]] as const) s.box(x, h + 0.4, z, ww, 0.6, dd, b.wall);
    s.box(0, h + 0.74, front, w + 0.6, 0.14, 0.45, trim);
    if (b.roof === "front") { s.box(0, h + 0.9, front + 0.05, w + 0.1, 1.9, 0.24, b.wall, 0.03); s.box(0, h + 1.9, front + 0.08, w + 0.5, 0.2, 0.5, trim); s.box(0, h + 2.15, front + 0.06, w * 0.4, 0.5, 0.26, b.wall); s.box(0, h + 2.45, front + 0.08, w * 0.44, 0.14, 0.42, trim); }
    else if (r() < 0.6) { s.box(w * 0.25, h + 0.8, -d * 0.2, 1.3, 1, 1, 0x8a8e90); s.cyl(-w * 0.3, h + 0.2, -d * 0.2, 0.14, 0.14, 1.3, 0x6a6e70, 7); }
  }
  if (b.roof !== "flat" && b.roof !== "front" && r() < 0.75) { const x = (r() < 0.5 ? -1 : 1) * w * 0.28; s.box(x, h + 1.7, -d * 0.12, 0.7, 2.6, 0.7, b.clad === "brick" ? shade(b.wall, 0.8) : 0x8a5a4a); s.box(x, h + 3, -d * 0.12, 0.9, 0.2, 0.9, 0x5a4a42); }
  s.wear = 0;
  // the door, a step, a lamp by it
  const shop = !!b.sign, dx = shop ? 0 : -w * 0.22, z = front + 0.04;
  s.box(dx, 1.08, z, 1.15, 2.15, 0.1, leaf); s.box(dx, 1.55, z + 0.06, 0.7, 0.7, 0.03, GLASS); s.box(dx, 0.6, z + 0.06, 0.75, 0.6, 0.03, shade(leaf, 0.75)); s.lump(dx + 0.42, 1.05, z + 0.1, 0.05, 0xd8b050);
  for (const k of [-1, 1]) s.box(dx + k * 0.66, 1.12, z + 0.03, 0.16, 2.35, 0.14, trim); s.box(dx, 2.32, z + 0.04, 1.6, 0.2, 0.2, trim); s.box(dx, 0.06, front + 0.32, 1.6, 0.14, 0.6, STONE);
  s.box(dx + 0.98, 2.05, z + 0.12, 0.06, 0.06, 0.24, IRON); g.lamp.box(dx + 0.98, 1.9, z + 0.24, 0.17, 0.24, 0.17, 0xffd890);
  // windows: the front, then up, then the sides
  const homes = r() < 0.8;
  if (shop) for (const k of [-1, 1]) pane(g, k * (w * 0.29 + 0.15), 1.55, front, Math.min(1.5, w * 0.2), 1.3, trim, leaf, true, true);
  else { pane(g, w * 0.2, 1.6, front, 1.15, 1.15, trim, leaf, homes, false); if (w > 8.5) pane(g, w * 0.38, 1.6, front, 0.7, 1.15, trim, leaf, homes, false); }
  if (h > 5) for (let k = -1; k <= 1; k++) if (!(shop && k === 0)) pane(g, k * w * 0.29, h - 1.45, front, 0.95, 1.2, trim, leaf, r() < 0.55, false);
  for (const side of [-1, 1]) {
    place(g, b.x, b.y, b.z, TURN[b.face] + (side * Math.PI) / 2);
    for (const k of d > 6 ? [-0.24, 0.24] : [0]) { pane(g, k * d, 1.7, w / 2, 0.9, 1.1, trim, leaf, r() < 0.5, false); if (h > 5) pane(g, k * d, h - 1.45, w / 2, 0.85, 1.1, trim, leaf, r() < 0.4, false); }
  }
  place(g, b.x, b.y, b.z, TURN[b.face]);
  if (!b.sign) return;
  // a shop: an awning in two colours over its windows, goods out by day, and its sign held out on an iron arm
  const stripes = Math.round(w / 0.55), aw = w - 0.6, bare = s.size;
  for (let j = 0; j < stripes; j++) s.add(new THREE.BoxGeometry(aw / stripes, 0.06, 1.5).rotateX(0.42).translate(-aw / 2 + (j + 0.5) * (aw / stripes), 2.72, front + 0.72), j % 2 ? 0xd8ccb0 : leaf, 0.03);
  for (const k of [-1, 1]) s.bar([k * (aw / 2 - 0.1), 2.45, front + 1.35], [k * (aw / 2 - 0.1), 1.9, front], 0.03, IRON);
  awnings?.take(s, bare, aw, front);
  for (const k of [-1, 1]) { g.day.box(k * w * 0.33, 0.4, front + 0.6, 1.1, 0.12, 0.6, WOOD); g.day.box(k * w * 0.33, 0.2, front + 0.6, 1, 0.3, 0.5, shade(WOOD, 0.7)); for (let j = 0; j < 7; j++) g.day.lump(k * w * 0.33 - 0.42 + (j % 4) * 0.28, 0.54, front + 0.48 + Math.floor(j / 4) * 0.24, 0.12, [0xd84a34, 0xe0a030, 0x7a9a3a, 0xe8dcc0][(i + (k > 0 ? 1 : 0)) % 4]!); }
  const hang = new THREE.Matrix4().makeTranslation(w / 2 - 0.2, Math.min(h - 0.2, 4.9), front + 0.95).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)), was = s.at.clone();
  for (const flip of [0, Math.PI]) {
    const at = was.clone().multiply(hang).multiply(new THREE.Matrix4().makeRotationY(flip)), g2 = sign(b.sign, 1.35, 0);
    s.at = at; if (!flip) s.add(g2.board, 0x1c1a18, 0); else g2.board.dispose();
    g.lamp.at = at; g.lamp.add(g2.lit, [0xff8a5a, 0x7ae0d0, 0xffd070, 0xff7aa0][i % 4]!, 0);
  }
  s.at = was; g.lamp.at = was;
  s.bar([w / 2 - 0.2, Math.min(h - 0.2, 4.9) + 0.06, front], [w / 2 - 0.2, Math.min(h - 0.2, 4.9) + 0.06, front + 1.75], 0.045, IRON);
}

// --- the ground -----------------------------------------------------------------------------------------------------------
const EARTH: Record<Ground, number> = { sand: 0xc4b084, boards: 0x9a7a56, cobble: 0x8c867a, dirt: 0x7c664a, asphalt: 0x4a4a4e, logs: 0x7a5636, stone: 0x9a9488, grass: 0x5e7240 };
/** The desert strip's ground: redder than a beach, and what each floor of it wears as. */
const DESERT: Partial<Record<Ground, readonly [color: number, wear: number]>> = { sand: [0xc89e72, WEAR.sand], cobble: [0xa8967c, WEAR.stone], asphalt: [0x565452, WEAR.asphalt] };
/** A flat patch on the ground, its face up and no wall round it: a wall, however low, is a black line after dark. */
const flatRound = (r: number, seg: number, long: number, deep: number) => new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2).scale(long, 1, deep);
/** A set stone, its edge worn round: the light goes over it and does not stop at its side. */
function setStone(rad: number, turn: number) {
  const q = new THREE.CylinderGeometry(rad, rad * 1.1, 0.05, 6).rotateY(turn).scale(1.2, 1, 0.85), n = q.getAttribute("normal"), v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i); v.set(v.x * 0.5, 1, v.z * 0.5).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return q;
}
/** What colour the ground is at (x, z) by height `y`. */
export function earthAt(p: Plan, x: number, z: number, y: number): number {
  const f = [...p.floors, ...p.land].find((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && Math.abs(floorY(q, x, z) - y) < 0.3);
  return EARTH[f?.mat ?? "dirt"];
}
/** Where set stones stop and soft ground begins: a few stones strayed out, the soft blown in, so no ruled line shows. */
function seams(g: Bags, p: Plan, r: () => number) {
  const soft = [...p.floors, ...p.land].filter((q) => q.to === undefined && (q.mat === "sand" || q.mat === "dirt" || q.mat === "grass"));
  for (const f of p.floors) {
    if (f.to !== undefined || (f.mat !== "cobble" && f.mat !== "stone")) continue;
    for (const [ax, az, bx, bz, nx, nz] of [[f.x0, f.z0, f.x1, f.z0, 0, -1], [f.x0, f.z1, f.x1, f.z1, 0, 1], [f.x0, f.z0, f.x0, f.z1, -1, 0], [f.x1, f.z0, f.x1, f.z1, 1, 0]] as const) {
      const n = Math.round((Math.abs(bx - ax) + Math.abs(bz - az)) / 0.5);
      for (let i = 0; i < n; i++) {
        const u = (i + r()) / n, x = ax + (bx - ax) * u, z = az + (bz - az) * u, ox = x + nx * 0.4, oz = z + nz * 0.4;
        const by = soft.find((q) => ox > q.x0 && ox < q.x1 && oz > q.z0 && oz < q.z1 && Math.abs(q.y - f.y) < 0.12);
        if (!by || p.floors.some((q) => q !== f && q !== by && q.mat === f.mat && ox > q.x0 && ox < q.x1 && oz > q.z0 && oz < q.z1)) continue;
        const out = r() * 0.45, back = r() * 0.4, rad = 0.2 + r() * 0.24;
        g.small.add(setStone(rad, r() * 3).translate(x + nx * out, by.y + 0.012, z + nz * out), EARTH[f.mat], 0.13);
        // small and close together at the line, fewer and smaller further in
        for (let k = 0; k < 3; k++) { const far = back * (k + 0.4); g.small.add(flatRound(0.24 - k * 0.06 + r() * 0.08, 7, 1.3, 0.9).rotateY(r() * 3).translate(x - nx * far + nz * r() * 0.5, f.y + 0.034 + ((i + k) % 7) * 0.002, z - nz * far + nx * r() * 0.5), EARTH[by.mat], 0.04); }
      }
    }
  }
}
/** Every floor, topped with what it is made of: planks across the way you walk, set stones, ruts, painted lines, logs. */
function floor(g: Bags, f: Floor, base: number, r: () => number, n: number, roads: readonly Floor[]) {
  const s = g.solid, w = f.x1 - f.x0, d = f.z1 - f.z0, cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2, own = n === 6 ? DESERT[f.mat] : undefined, c = own?.[0] ?? EARTH[f.mat], long = w > d;
  s.wear = own?.[1] ?? 0;
  if (f.to !== undefined) {
    // a flight of steps, each a tread on its riser
    const n = Math.max(3, Math.round(Math.abs(f.to - f.y) / 0.2)), alongX = f.along === "x", run = alongX ? w : d;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, y = f.y + (f.to - f.y) * u, at = (alongX ? f.x0 : f.z0) + run * u, deep = f.posts ? 0.16 : y - base + 0.3;
      s.box(alongX ? at : cx, y - deep / 2, alongX ? cz : at, alongX ? run / n + 0.03 : w, deep, alongX ? d : run / n + 0.03, c, 0.09);
    }
    if (f.posts) for (const k of [-1, 1]) s.bar(alongX ? [f.x0, f.y - 0.25, cz + k * (d / 2 - 0.1)] : [cx + k * (w / 2 - 0.1), f.y - 0.25, f.z0], alongX ? [f.x1, f.to - 0.25, cz + k * (d / 2 - 0.1)] : [cx + k * (w / 2 - 0.1), f.to - 0.25, f.z1], 0.14, shade(c, 0.7));
    return;
  }
  if (f.mat === "boards") {
    const len = long ? w : d, n = Math.round(len / 0.42);
    for (let i = 0; i < n; i++) { const u = (long ? f.x0 : f.z0) + ((i + 0.5) * len) / n; s.box(long ? u : cx, f.y - 0.06, long ? cz : u, long ? len / n - 0.035 : w + 0.1, 0.12, long ? d + 0.1 : len / n - 0.035, c, 0.13); }
    s.box(cx, f.y - 0.2, cz, w - 0.3, 0.16, d - 0.3, shade(c, 0.45));
  } else if (f.mat === "logs") {
    const n = Math.max(2, Math.round((long ? d : w) / 0.72)), span = long ? w : d, k = Math.max(1, Math.round(span / 7));
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
      const rad = (long ? d : w) / n / 2, off = (long ? f.z0 : f.x0) + rad * (2 * i + 1), at = (long ? f.x0 : f.z0) + ((j + 0.5) * span) / k;
      const q = new THREE.CylinderGeometry(rad * 1.03, rad * 1.03, span / k - 0.12, 7); if (long) q.rotateZ(Math.PI / 2); else q.rotateX(Math.PI / 2);
      s.add(q.translate(long ? at : off, f.y - rad + 0.04, long ? off : at), c, 0.16);
    }
  } else {
    const deep = Math.max(0.4, Math.min(2, f.y - base + 0.4));
    s.box(cx, f.y - deep / 2, cz, w, deep, d, c, 0.02);
    const area = w * d;
    if (f.mat === "cobble" || f.mat === "stone") for (let i = 0; i < Math.min(700, area * 0.55); i++) {
      const rad = 0.24 + r() * 0.24, turn = r() * 3, q = own ? new THREE.CylinderGeometry(rad, rad * 1.1, 0.05, 6).rotateY(turn).scale(1.2, 1, 0.85) : setStone(rad, turn);
      s.add(q.translate(f.x0 + rad + r() * (w - rad * 2), f.y + 0.005, f.z0 + rad + r() * (d - rad * 2)), c, 0.13);
    } else if (f.mat === "asphalt") {
      for (let z = f.z0 + 1.5; z < f.z1; z += 4.4) s.box(cx, f.y + 0.005, z, 0.22, 0.02, 2.4, 0xe0b040);
      for (const k of [-1, 1]) { s.box(cx + k * (w / 2 - 0.5), f.y + 0.005, cz, 0.14, 0.02, d, 0xd8d4c8); s.box(cx + k * (w / 2 - 0.05), f.y + 0.05, cz, 0.3, 0.18, d, 0xa8a294); }
      // where it has been dug up and filled again, square to the kerb
      for (let i = 0; i < 12; i++) s.box(f.x0 + 1.6 + r() * (w - 3.2), f.y + 0.003, f.z0 + 3 + r() * (d - 6), 0.9 + r() * 1.4, 0.015, 1.2 + r() * 3, 0x46444a, 0.08);
    } else if (!own) for (let i = 0; i < Math.min(160, area * 0.12); i++) {
      const rad = 0.3 + r() * 0.8;
      s.add(flatRound(rad, 9, 1.5, 0.8).rotateY(r() * 3).translate(f.x0 + 1 + r() * Math.max(0.1, w - 2), f.y + 0.022 + (i % 9) * 0.004, f.z0 + r() * d), shade(c, 0.87 + r() * 0.15), 0.02);
    }
  }
  if (f.posts) {
    // over a road it is carried from kerb to kerb: no leg stands in a lane
    for (const q of roads) if (q.x0 > f.x0 && q.x1 < f.x1 && q.z0 < f.z0 && q.z1 > f.z1) for (const z of [f.z0 + 0.12, f.z1 - 0.12]) {
      const n = 8, a = q.x0 - 0.2, step = (q.x1 - q.x0 + 0.4) / n, hi = f.y - 0.3, lo = f.y - 0.95;
      for (const y of [hi, lo]) s.box((q.x0 + q.x1) / 2, y, z, q.x1 - q.x0 + 0.5, 0.14, 0.16, 0x5a4836);
      for (let i = 0; i < n; i++) s.bar([a + i * step, i % 2 ? hi : lo, z], [a + (i + 1) * step, i % 2 ? lo : hi, z], 0.055, 0x6a543c);
    }
    const nx = Math.max(1, Math.round(w / 5)), nz = Math.max(1, Math.round(d / 5));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if ((i === 0 || j === 0 || i === nx || j === nz) && !roads.some((q) => { const x = f.x0 + (w * i) / nx, z = f.z0 + (d * j) / nz; return x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1; })) s.cyl(f.x0 + (w * i) / nx, base - 0.6, f.z0 + (d * j) / nz, 0.15, 0.19, f.y - base + 0.45, 0x5a4836, 6, 0.12);
  }
}
/** A rail along every edge you would fall from: a floor's edge with no floor past it and a drop (or the water) below. */
function rails(g: Bags, p: Plan, base: number) {
  const s = g.solid;
  const drop = (x: number, z: number, y: number) => standY(p, x, z, y) === null && !blocked(p, x, y, z, 0.05) && (y - base > 0.75) && !p.land.some((l) => x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1 && y - l.y < 0.7);
  for (const f of p.floors) {
    if (f.mat === "logs") continue;
    const edges: [number, number, number, number, number, number][] = [[f.x0, f.z0, f.x1, f.z0, 0, -1], [f.x0, f.z1, f.x1, f.z1, 0, 1], [f.x0, f.z0, f.x0, f.z1, -1, 0], [f.x1, f.z0, f.x1, f.z1, 1, 0]];
    for (const [ax, az, bx, bz, nx, nz] of edges) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 1.8));
      for (let i = 0; i < n; i++) {
        const at = (u: number) => { const x = ax + ((bx - ax) * u) / n, z = az + ((bz - az) * u) / n; return [x, floorY(f, x, z), z] as const; }, m = at(i + 0.5);
        if (![0.15, 0.5, 0.85].every((u) => { const q = at(i + u); return drop(q[0] + nx * 0.5, q[2] + nz * 0.5, q[1]); })) continue;
        const a = at(i), b = at(i + 1), wood = f.mat === "boards" ? 0x8a6a48 : 0x5a5650;
        if (!m) continue;
        for (const q of [a, b]) s.box(q[0], q[1] + 0.5, q[2], 0.11, 1, 0.11, wood);
        s.bar([a[0], a[1] + 1, a[2]], [b[0], b[1] + 1, b[2]], 0.055, wood); s.bar([a[0], a[1] + 0.55, a[2]], [b[0], b[1] + 0.55, b[2]], 0.035, wood);
      }
    }
  }
}

// --- the things standing about ----------------------------------------------------------------------------------------------
/** The colours of a roadside sign's tubes, and of the light it throws. */
const TUBES = [0xff4a8a, 0x3ae0e0, 0xffc040, 0x8aff7a];
const LEAF = [0x3f6a3a, 0x4a7440, 0x557a3c, 0x38603c];
/** The one lamp in Black Damp that has gone out: the moths are all round it (city-life-view.ts). */
const goneOut = (c: City, t: Thing) => c.n === 2 && t.x === 4.4 && t.z === -8.2;
function thing(g: Bags, t: Thing, c: City, i: number) {
  const s = g.solid, r = mulberry32(i * 91 + c.n * 13);
  place(g, t.x, t.y, t.z, t.yaw, t.s);
  if (c.n === 6 && desertThing(g, t, i, r)) return;
  switch (t.kind) {
    case "lamp": {
      const tall = 3.1; s.cyl(0, 0, 0, 0.1, 0.17, 0.5, IRON, 8); s.cyl(0, 0.4, 0, 0.055, 0.07, tall - 0.4, IRON, 7); s.box(0, tall + 0.05, 0, 0.36, 0.07, 0.36, IRON); s.add(new THREE.ConeGeometry(0.32, 0.24, 6).translate(0, tall + 0.66, 0), IRON); s.lump(0, tall + 0.82, 0, 0.06, IRON);
      (goneOut(c, t) ? g.night : g.lamp).cyl(0, tall + 0.1, 0, 0.2, 0.14, 0.44, goneOut(c, t) ? 0x3a3630 : 0xffd690, 6, 0); if (goneOut(c, t)) g.day.cyl(0, tall + 0.1, 0, 0.2, 0.14, 0.44, 0xffd690, 6, 0); break;
    }
    case "barrel": s.cyl(0, 0, 0, 0.36, 0.33, 0.45, 0x8a5e38, 10); s.cyl(0, 0.45, 0, 0.32, 0.36, 0.45, 0x8a5e38, 10); for (const y of [0.14, 0.44, 0.74]) s.cyl(0, y, 0, 0.375, 0.375, 0.06, IRON, 10); break;
    case "crates": for (const [x, y, z, k] of [[-0.35, 0.32, 0, 0.64], [0.4, 0.28, 0.1, 0.56], [-0.1, 0.88, 0.02, 0.5]] as const) { s.box(x, y, z, k, k, k, 0xb08a58, 0.1, y); for (const e of [-1, 1]) s.box(x, y + (e * k) / 2.4, z, k * 1.04, 0.07, k * 1.04, 0x86643c, 0.05, y); } break;
    case "bench": s.box(0, 0.48, 0, 1.7, 0.08, 0.46, 0x9a6e44); s.box(0, 0.85, -0.24, 1.7, 0.34, 0.07, 0x9a6e44); for (const k of [-1, 1]) { s.box(k * 0.7, 0.24, 0, 0.1, 0.48, 0.42, IRON); s.box(k * 0.7, 0.75, -0.26, 0.07, 0.6, 0.06, IRON); } break;
    case "stall": {
      const cc = [0xc84a3a, 0x3a7a8a, 0xd89a34][i % 3]!;
      s.box(0, 0.45, 0, 2.2, 0.9, 1, 0x8a6440); s.box(0, 0.93, 0.05, 2.4, 0.08, 1.2, 0xa87c50);
      for (const x of [-1.1, 1.1]) for (const z of [-0.6, 0.6]) s.box(x, 1.2, z, 0.08, 2.4, 0.08, 0x6a4a30);
      for (let j = 0; j < 8; j++) s.add(new THREE.BoxGeometry(0.33, 0.05, 1.7).rotateX(0.22).translate(-1.16 + j * 0.332, 2.45, 0), j % 2 ? 0xd8ccb0 : cc, 0.03);
      for (let j = 0; j < 12; j++) g.day.lump(-0.95 + (j % 6) * 0.38, 1.06, -0.15 + Math.floor(j / 6) * 0.42, 0.14, [0xd84a34, 0xe8b040, 0x7aa040, 0xd87a34][(j + i) % 4]!);
      g.night.box(0, 1.15, 0.05, 2.3, 0.42, 1.1, 0x6a6654); g.lamp.box(0, 2.15, 0.6, 0.16, 0.22, 0.16, 0xffd690); break;
    }
    case "boat": {
      const cc = [0xc84a3a, 0x3a6a8a, 0xe8dcc0, 0x4a7a5a][i % 4]!, hull = new THREE.CylinderGeometry(0.95, 0.55, 0.9, 10, 1).scale(1, 1, 2.5);
      s.add(hull.translate(0, 0.25, 0), cc); s.add(new THREE.CylinderGeometry(0.99, 0.95, 0.12, 10).scale(1, 1, 2.5).translate(0, 0.72, 0), 0xe8dcc4); s.add(new THREE.CylinderGeometry(0.78, 0.78, 0.04, 10).scale(1, 1, 2.45).translate(0, 0.79, 0), 0x5a4230); for (const z of [-0.8, 0.5]) s.box(0, 0.86, z, 1.5, 0.08, 0.32, 0xa07a4e); if (i % 2) { s.cyl(0, 0.8, -0.2, 0.05, 0.07, 3.4, 0x7a5a3a, 6); s.box(0, 1.6, -1.2, 1.1, 1.1, 1, 0xe8e0d0); s.box(0, 2.2, -1.2, 1.3, 0.12, 1.2, cc); }
      if (c.n === 9) { s.bar([0, 0.8, 2], [0, 2, 2.2], 0.04, IRON); g.lamp.lump(0, 1.8, 2.3, 0.2, 0xffc870, 1, 1); } // every boat carries a light
      break;
    }
    case "tree": {
      // the region's own: a round-headed pitch pine by the shore, a spire in the north, a broadleaf elsewhere
      const tall = 5 + r() * 3, cc = LEAF[i % 4]!;
      s.cyl(0, -0.4, 0, 0.16, 0.34, tall * 0.7, 0x6a4c36, 7);
      if (c.n === 3 || c.n === 4) for (let j = 0; j < 5; j++) s.add(new THREE.ConeGeometry(2.1 - j * 0.36, 2, 9).rotateY(j).translate(0, 1.9 + j * tall * 0.17, 0), shade(0x37583e, 0.85 + j * 0.09), 0.08);
      else if (c.n === 1) for (let j = 0; j < 5; j++) s.lump((r() - 0.5) * 2.2, tall * (0.62 + r() * 0.36), (r() - 0.5) * 2.2, 0.95 + r() * 0.4, shade(0x4a6238, 0.85 + r() * 0.3), 0.6, 1);
      else for (let j = 0; j < 6; j++) s.lump((r() - 0.5) * 2, tall * (0.66 + r() * 0.3), (r() - 0.5) * 2, 1.1 + r() * 0.6, shade(cc, 0.85 + r() * 0.3), 0.9, 1);
      break;
    }
    case "bigtree": {
      const tall = 34 + r() * 10;
      s.cyl(0, -1, 0, 0.9, 2.3, tall, 0x7a4a34, 12, 0.05);
      for (let j = 0; j < 12; j++) { const a = (j / 12) * TAU; s.bar([Math.cos(a) * 2.5, -0.6, Math.sin(a) * 2.5], [Math.cos(a) * 1.25, tall * 0.8, Math.sin(a) * 1.25], 0.24, j % 2 ? 0x8a5a40 : 0x64402e, 5); }
      for (let j = 0; j < 6; j++) { const a = r() * 6; s.add(new THREE.ConeGeometry(1.1, 2.6, 6).translate(0, 0.6, 0).rotateZ(0.5).rotateY(a).translate(Math.cos(a) * 2, -0.6, Math.sin(-a) * 2), 0x6a4430); }
      for (let j = 0; j < 7; j++) s.add(new THREE.ConeGeometry(5.6 - j * 0.6, 4.2, 9).rotateY(j).translate(0, tall * 0.62 + j * 2.5, 0), shade(0x33543a, 0.8 + j * 0.07), 0.08);
      break;
    }
    case "cactus": { const cc = 0x5a7a48; s.cyl(0, -0.2, 0, 0.3, 0.34, 3.2, cc, 9); s.lump(0, 3, 0, 0.3, cc, 1, 1); for (const k of [-1, 1]) { const y = 1.2 + r(); s.bar([0, y, 0], [k * 0.8, y + 0.1, 0], 0.2, cc, 8); s.cyl(k * 0.85, y, 0, 0.19, 0.2, 1.2, cc, 8); s.lump(k * 0.85, y + 1.2, 0, 0.19, cc, 1, 1); } s.lump(0, 3.3, 0, 0.12, 0xe87a8a); break; }
    case "cypress": {
      const tall = 9 + r() * 5; s.cyl(0, -1, 0, 0.35, 0.6, tall, 0x7a6a58, 9); s.add(new THREE.ConeGeometry(1.5, 3, 9).translate(0, 0.5, 0), 0x6e5e4c);
      for (let j = 0; j < 6; j++) { const a = j * 1.05 + r(), q = 1.6 + r() * 1.4, y = tall * (0.62 + r() * 0.3); s.bar([0, y - 1, 0], [Math.cos(a) * q, y, Math.sin(a) * q], 0.13, 0x7a6a58); s.lump(Math.cos(a) * q, y + 0.3, Math.sin(a) * q, 1.5, shade(0x5a7044, 0.85 + r() * 0.3), 0.45, 1); for (let m = 0; m < 3; m++) s.add(new THREE.ConeGeometry(0.16, 1.8 + r() * 1.6, 5).rotateX(Math.PI).translate(Math.cos(a) * q + (r() - 0.5) * 1.6, y - 1, Math.sin(a) * q + (r() - 0.5) * 1.6), 0x98a088); } break;
    }
    case "rock": s.wear = c.n === 6 ? WEAR.stone : 0; for (let j = 0; j < 4; j++) s.lump((r() - 0.5) * 1.6, 0.3 + r() * 0.5, (r() - 0.5) * 1.6, 0.8 + r() * 0.6, c.n === 6 ? 0xb8714a : 0x86807a, 0.8, 0, 0.12); s.wear = 0; break;
    case "logpile": for (let j = 0; j < 9; j++) { const row = j < 4 ? 0 : j < 7 ? 1 : 2, u = [-1.05, -0.35, 0.35, 1.05, -0.7, 0, 0.7, -0.35, 0.35][j]!; s.add(new THREE.CylinderGeometry(0.34, 0.34, 3.4, 9).rotateX(Math.PI / 2).translate(u, 0.34 + row * 0.6, 0), 0x7a5636, 0.12); for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(0.29, 0.29, 0.02, 9).rotateX(Math.PI / 2).translate(u, 0.34 + row * 0.6, k * 1.71), 0xd8b078, 0.08); } break;
    case "well": for (let j = 0; j < 12; j++) for (let k = 0; k < 2; k++) { const a = ((j + k / 2) / 12) * TAU; s.box(Math.cos(a) * 0.95, 0.22 + k * 0.42, Math.sin(a) * 0.95, 0.34, 0.4, 0.5, STONE, 0.14, -a); } s.cyl(0, 0.3, 0, 0.8, 0.8, 0.04, 0x1a2a34, 12); for (const x of [-1, 1]) s.box(x, 1.3, 0, 0.14, 2.6, 0.14, WOOD); for (const k of [-1, 1]) s.add(new THREE.BoxGeometry(2.7, 0.09, 1.1).rotateX(k * 0.6).translate(0, 2.75, k * 0.42), 0x6a3a30); s.bar([-1, 2, 0], [1, 2, 0], 0.09, WOOD); break;
    case "cart":
      { s.box(0, 0.85, 0, 1.3, 0.5, 2, c.n === 2 ? 0x4a4644 : 0x8a6440); for (const x of [-0.75, 0.75]) for (const z of c.n === 2 ? [-0.6, 0.6] : [0]) { s.add(new THREE.TorusGeometry(c.n === 2 ? 0.26 : 0.55, 0.07, 6, 14).rotateY(Math.PI / 2).translate(x, c.n === 2 ? 0.3 : 0.55, z), IRON); s.bar([x, 0.3, z], [x, 0.8, z], 0.04, WOOD); } for (let j = 0; j < 9; j++) s.lump((r() - 0.5) * 0.9, 1.14, (r() - 0.5) * 1.6, 0.26, c.n === 2 ? 0x1e1c1c : [0xd8b050, 0x8a9a4a][j % 2]!); } break;
    case "statue": {
      s.cyl(0, 0, 0, 1.25, 1.35, 0.3, STONE, 12); s.cyl(0, 0.3, 0, 0.72, 0.85, 1.1, shade(STONE, 1.12), 8); s.cyl(0, 1.4, 0, 0.88, 0.88, 0.14, STONE, 8);
      // the town's own, in old bronze: whatever it is proud of
      const bz = 0x5f8a74;
      if (c.n === 5 || c.n === 1) { s.add(new THREE.TorusGeometry(0.55, 0.1, 7, 18).translate(0, 3.35, 0), bz); s.cyl(0, 1.5, 0, 0.09, 0.09, 1.9, bz); s.add(new THREE.TorusGeometry(0.75, 0.11, 7, 14, Math.PI).rotateZ(Math.PI).translate(0, 2.35, 0), bz); s.bar([-0.5, 2.85, 0], [0.5, 2.85, 0], 0.08, bz); }
      else if (c.n === 2) { s.cyl(0, 1.5, 0, 0.2, 0.36, 1.2, bz); s.lump(0, 3, 0, 0.28, bz, 1, 1); s.cyl(0, 3.1, 0, 0.18, 0.34, 0.24, bz, 10); s.bar([0.3, 2.5, 0], [0.75, 3.6, 0], 0.06, bz); s.bar([0.35, 3.55, 0], [1.15, 3.45, 0], 0.07, bz); }
      else { s.lump(0, 2.05, 0, 0.62, bz, 0.8, 1); s.lump(0, 2.7, 0.4, 0.36, bz, 1, 1); for (const k of [-1, 1]) s.bar([k * 0.16, 2.9, 0.4], [k * 0.45, 3.7, 0.2], 0.06, bz); }
      break;
    }
    case "neon": {
      // a roadside sign: a pole, a bent arrow of bulbs, and a shape in tubes
      const cc = TUBES[i % 4]!, c2 = [0x3ae0e0, 0xffc040, 0xff4a8a, 0xff7a3a][i % 4]!;
      s.wear = WEAR.sign; s.cyl(0, 0, 0, 0.13, 0.18, 6.4, 0x8a8e94, 8); s.box(0, 5.2, 0, 2.5, 1.9, 0.3, 0x24202c, 0, 0); s.box(0, 6.18, 0, 2.66, 0.1, 0.4, 0xb8563c); s.box(0, 4.22, 0, 2.66, 0.1, 0.4, 0xb8563c); s.wear = 0;
      for (const k of [-1, 1]) { for (const [x0, y0, x1, y1] of [[-1.15, 4.35, 1.15, 4.35], [1.15, 4.35, 1.15, 6.05], [1.15, 6.05, -1.15, 6.05], [-1.15, 6.05, -1.15, 4.35]] as const) g.lamp.bar([x0, y0, k * 0.2], [x1, y1, k * 0.2], 0.045, cc);
        if (i % 3 === 0) g.lamp.add(new THREE.TorusGeometry(0.5, 0.05, 6, 20).translate(0, 5.2, k * 0.22), c2, 0); else if (i % 3 === 1) for (let j = 0; j < 5; j++) { const a = Math.PI / 2 + (j * 4 * Math.PI) / 5, b = a + (4 * Math.PI) / 5; g.lamp.bar([Math.cos(a) * 0.65, 5.2 + Math.sin(a) * 0.65, k * 0.22], [Math.cos(b) * 0.65, 5.2 + Math.sin(b) * 0.65, k * 0.22], 0.045, c2); } else { g.lamp.bar([0, 4.6, k * 0.22], [0, 5.8, k * 0.22], 0.05, c2); for (const m of [-1, 1]) { g.lamp.bar([0, 5.1, k * 0.22], [m * 0.5, 5.1, k * 0.22], 0.05, c2); g.lamp.bar([m * 0.5, 5.1, k * 0.22], [m * 0.5, 5.5, k * 0.22], 0.05, c2); } } }
      for (let j = 0; j < 9; j++) g.lamp.lump(1.7 - Math.sin(j / 3) * 0.5, 6.7 - j * 0.42, 0, 0.09, 0xffe0a0); break;
    }
    case "rail": s.box(0, 0.5, 0, 0.1, 1, 0.1, WOOD); break;
  }
}

// --- the landmarks ------------------------------------------------------------------------------------------------------------
/** Region n's landmark at the origin of its own frame, its foot at y = 0; `moving` is the part that turns or runs. */
function landmark(g: Bags, kind: LandmarkKind, moving: Bags) {
  const s = g.solid;
  switch (kind) {
    case "wheel": {
      const R = 10.5, H = 12.4;
      for (const z of [-1.5, 1.5]) for (const k of [-1, 1]) s.bar([k * 5, 0, z * 1.7], [0, H, z], 0.26, 0xe8e0d0, 8);
      for (const k of [-1, 1]) s.bar([k * 2.6, H * 0.48, -2], [k * 2.6, H * 0.48, 2], 0.14, 0xe8e0d0);
      s.box(0, 0.5, 4, 3, 1, 1.6, 0xc84a3a);
      const m = moving.solid; m.add(new THREE.CylinderGeometry(0.6, 0.6, 3.4, 12).rotateX(Math.PI / 2), 0xc84a3a);
      for (const z of [-1, 1]) { m.add(new THREE.TorusGeometry(R, 0.13, 6, 48).translate(0, 0, z), 0xe8e0d0); m.add(new THREE.TorusGeometry(R * 0.55, 0.08, 5, 36).translate(0, 0, z), 0x3a7a8a); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, x = Math.cos(a), y = Math.sin(a); for (const z of [-1, 1]) { m.bar([0, 0, z], [x * R, y * R, z], 0.07, 0xd8d0c0); for (let j = 3; j < 10; j++) moving.lamp.lump((x * R * j) / 9, (y * R * j) / 9, z * 1.12, 0.1, [0xffd070, 0xff6a5a, 0x7ae0e0][i % 3]!, 1, 0, 0); } m.bar([x * R, y * R, -1], [x * R, y * R, 1], 0.09, 0xe8e0d0); m.cyl(x * (R + 0.1), y * (R + 0.1) - 0.8, 0, 0.85, 0.65, 1.1, [0xc84a3a, 0xe0a030, 0x3a7a8a][i % 3]!, 10); }
      break;
    }
    case "tipple": {
      // the coal tipple: a tall timber house on legs, its chute, the winding wheel over the shaft, and the incline's track down the hill
      for (const x of [-3.6, 0, 3.6]) for (const z of [-3, 3]) { s.bar([x * 1.2, -0.5, z * 1.2], [x, 8.5, z], 0.28, 0x4e3e30, 6); }
      for (const z of [-3.2, 3.2]) { s.bar([-4, 1, z], [4, 7.6, z], 0.13, 0x4e3e30); s.bar([4, 1, z], [-4, 7.6, z], 0.13, 0x4e3e30); }
      s.box(0, 11.2, 0, 9, 5.6, 7.4, 0x6a4a38, 0.03); for (let y = 8.6; y < 14; y += 0.4) s.box(0, y, 0, 9.06, 0.34, 7.46, 0x74523e, 0.12);
      for (const k of [-1, 1]) s.add(new THREE.BoxGeometry(9.8, 0.2, 4.6).rotateX(k * 0.5).translate(0, 15, k * 1.95), 0x7a6e66, 0.1);
      for (let i = -1; i <= 1; i++) { s.box(i * 2.7, 11.6, 3.76, 1.2, 1.3, 0.06, GLASS); g.lit.box(i * 2.7, 11.6, 3.81, 1.1, 1.2, 0.02, PANE); }
      s.add(new THREE.BoxGeometry(2, 0.4, 11).rotateX(0.62).translate(0, 5.4, 7.6), 0x4a4644);
      for (const x of [-1.4, 1.4]) { s.bar([-9 + x, 0, 2.4], [-9 + x * 0.6, 17, 0], 0.22, 0x5a5a5e, 6); s.bar([-9 + x, 0, -4], [-9 + x * 0.6, 17, 0], 0.22, 0x5a5a5e, 6); } for (let y = 3; y < 16; y += 3.2) s.box(-9, y, 0, 2.6 - y * 0.06, 0.16, 0.16, 0x5a5a5e);
      moving.solid.add(new THREE.TorusGeometry(1.7, 0.13, 6, 28), 0x8a3a2e); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; moving.solid.bar([0, 0, 0], [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0], 0.06, 0x8a3a2e); }
      g.lamp.lump(-9, 18.9, 0, 0.3, 0xff5a3a, 1, 1);
      break;
    }
    case "burner": {
      // the mill's burner: a tall iron cone with a mesh cap that glows all night
      for (let i = 0; i < 9; i++) { const y0 = i * 1.7, q = (y: number) => 5 - (y / 15.3) * 2.6; s.cyl(0, y0, 0, q(y0 + 1.7), q(y0), 1.7, i % 2 ? 0x7a4a38 : 0x6a4236, 18, 0.08); s.add(new THREE.TorusGeometry(q(y0) + 0.05, 0.09, 5, 20).rotateX(Math.PI / 2).translate(0, y0 + 0.1, 0), 0x3e2e28); }
      s.box(0, 1.3, 4.7, 2, 2.6, 0.8, 0x2a2220); g.lamp.box(0, 1.1, 5.12, 1.5, 1.8, 0.02, 0xff7a2a);
      g.lamp.add(new THREE.SphereGeometry(2.3, 14, 7, 0, TAU, 0, Math.PI / 2).translate(0, 15.3, 0), 0xff8a34, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; for (let j = 0; j < 4; j++) { const p = (j / 4) * (Math.PI / 2), p2 = ((j + 1) / 4) * (Math.PI / 2); s.bar([Math.cos(a) * 2.45 * Math.cos(p), 15.3 + 2.45 * Math.sin(p), Math.sin(a) * 2.45 * Math.cos(p)], [Math.cos(a) * 2.45 * Math.cos(p2), 15.3 + 2.45 * Math.sin(p2), Math.sin(a) * 2.45 * Math.cos(p2)], 0.07, 0x2a2422); } }
      s.add(new THREE.BoxGeometry(1.4, 0.3, 13).rotateX(-0.75).translate(0, 8, -6.6), 0x7a5a3a);
      break;
    }
    case "elder": {
      // the oldest tree, a stair of lanterns wound round it and a lookout in its crown
      const tall = 46; s.cyl(0, -1, 0, 1.7, 3, tall, 0x84503a, 16, 0.04);
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; s.bar([Math.cos(a) * 3.2, -0.5, Math.sin(a) * 3.2], [Math.cos(a) * 1.9, tall * 0.85, Math.sin(a) * 1.9], 0.3, i % 2 ? 0x94604a : 0x6a4230, 5); }
      for (let i = 0; i < 40; i++) { const a = i * 0.42, y = 6 + i * 0.5, q = 3.1 - y * 0.024; s.box(Math.cos(a) * (q + 0.5), y, Math.sin(a) * (q + 0.5), 1.4, 0.12, 0.5, 0xa07a50, 0.1, -a); if (i % 3 === 0) { g.lamp.lump(Math.cos(a) * (q + 1), y + 0.9, Math.sin(a) * (q + 1), 0.17, 0xffd080, 1, 1); s.bar([Math.cos(a) * (q + 1), y, Math.sin(a) * (q + 1)], [Math.cos(a) * (q + 1), y + 0.8, Math.sin(a) * (q + 1)], 0.03, IRON); } }
      s.cyl(0, 26, 0, 5, 4.4, 0.4, 0x9a7a56, 14); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, b = ((i + 1) / 14) * TAU; s.box(Math.cos(a) * 4.8, 27, Math.sin(a) * 4.8, 0.12, 1.2, 0.12, 0x7a5a3a); s.bar([Math.cos(a) * 4.8, 27.6, Math.sin(a) * 4.8], [Math.cos(b) * 4.8, 27.6, Math.sin(b) * 4.8], 0.06, 0x7a5a3a); if (i % 2) g.lamp.lump(Math.cos(a) * 4.8, 27.9, Math.sin(a) * 4.8, 0.22, 0xffd080, 1, 1); }
      s.add(new THREE.ConeGeometry(5.4, 2.6, 12).translate(0, 31.2, 0), 0x5a6a3e);
      for (let j = 0; j < 7; j++) s.add(new THREE.ConeGeometry(8.4 - j * 0.95, 5, 11).rotateY(j).translate(0, 34 + j * 3, 0), shade(0x38603c, 0.8 + j * 0.07), 0.07);
      break;
    }
    case "lighthouse": {
      for (let i = 0; i < 8; i++) { const q = (y: number) => 3 - y * 0.068; s.cyl(0, i * 2.6, 0, q((i + 1) * 2.6), q(i * 2.6), 2.6, i % 2 ? 0xc84a3a : 0xf0ebe0, 20, 0.02); }
      s.cyl(0, 20.8, 0, 2.5, 1.9, 0.5, 0x2e3438, 16); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = ((i + 1) / 12) * TAU; s.box(Math.cos(a) * 2.35, 21.8, Math.sin(a) * 2.35, 0.07, 1.1, 0.07, 0x2e3438); s.bar([Math.cos(a) * 2.35, 22.3, Math.sin(a) * 2.35], [Math.cos(b) * 2.35, 22.3, Math.sin(b) * 2.35], 0.05, 0x2e3438); }
      g.lamp.cyl(0, 21.4, 0, 1.1, 1.1, 2.2, 0xfff0b0, 12, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.box(Math.cos(a) * 1.25, 22.5, Math.sin(a) * 1.25, 0.09, 2.4, 0.09, 0x2e3438); }
      s.add(new THREE.ConeGeometry(1.7, 1.6, 14).translate(0, 24.5, 0), 0xc84a3a); s.lump(0, 25.5, 0, 0.25, 0x2e3438, 1, 1);
      for (const [y, a] of [[4, 0.4], [9, 1.6], [14, 0.8]] as const) { s.box(Math.sin(a) * (2.95 - y * 0.068), y, Math.cos(a) * (2.95 - y * 0.068), 0.7, 1.1, 0.3, 0x2e3e48, 0, a); g.lit.box(Math.sin(a) * (3.12 - y * 0.068), y, Math.cos(a) * (3.12 - y * 0.068), 0.5, 0.9, 0.04, PANE, 0, a); }
      s.box(0, 1.2, 2.8, 1.2, 2.4, 0.5, 0x3a5a4a);
      break;
    }
    case "star": {
      s.bar([-1.4, 0, 0], [-0.4, 19, 0], 0.32, 0xd8dce0, 8); s.bar([1.4, 0, 0], [0.4, 19, 0], 0.32, 0xd8dce0, 8); for (let y = 2; y < 18; y += 2.4) s.bar([-1.4 + y * 0.052, y, 0], [1.4 - (y + 2) * 0.052, y + 2, 0], 0.09, 0xd8dce0);
      const pts = (R: number, q: number) => Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? q : R; return [Math.cos(a) * k, 21 + Math.sin(a) * k] as const; });
      s.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts(5.2, 2.2).map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.6, bevelEnabled: false }).translate(0, 0, -0.3), 0x8a2a4a, 0);
      for (const [R, q, c] of [[5.2, 2.2, 0xffc84a], [3.9, 1.6, 0xff4a8a], [2.5, 1.05, 0x4ae8e0]] as const) { const p = pts(R, q); for (const z of [-0.42, 0.42]) p.forEach((a, i) => { const b = p[(i + 1) % 10]!; g.lamp.bar([a[0], a[1], z], [b[0], b[1], z], 0.1, c, 6); }); }
      for (let i = 0; i < 10; i++) { const u = i / 9; g.lamp.lump(-6 + u * 4.6, 12.5 - Math.sin(u * 2.6) * 2.4, 0, 0.2, 0xffe0a0, 1, 0); }
      break;
    }
    case "steamer": {
      // a paddle steamer moored across the end of the landing, lit up like a cake
      s.add(new THREE.CylinderGeometry(1, 0.8, 2, 24).scale(17, 1, 4.6).translate(0, 0.6, 0), 0xe8e2d2); s.add(new THREE.CylinderGeometry(1.02, 1.02, 0.3, 24).scale(17, 1, 4.6).translate(0, 1.7, 0), 0xb83a30);
      for (let k = 0; k < 3; k++) { const y = 1.9 + k * 3, w = 24 - k * 4.6, d = 6.4 - k * 0.9; s.box(0, y + 1.4, 0, w - 2, 2.8, d - 2, 0xf4efe2, 0.02); s.box(0, y + 2.9, 0, w, 0.2, d, 0xe8e2d2); for (let i = 0; i <= 12; i++) for (const z of [-1, 1]) { const x = -w / 2 + 0.3 + ((w - 0.6) * i) / 12; s.box(x, y + 1.4, (z * d) / 2 - z * 0.2, 0.12, 2.9, 0.12, 0xf4efe2); if (i < 12) { const cx = x + (w - 0.6) / 24; s.box(cx, y + 0.9, (z * d) / 2 - z * 0.2, (w - 0.6) / 12, 0.08, 0.06, 0xb83a30); s.box(cx, y + 1.5, z * (d / 2 - 0.99), 0.8, 1.2, 0.04, GLASS); g.lit.box(cx, y + 1.5, z * (d / 2 - 0.96), 0.7, 1.1, 0.02, PANE); g.lamp.lump(x, y + 2.68, (z * d) / 2, 0.12, 0xffe0a0, 1, 0); } } }
      s.box(0, 12.2, 0, 4, 2.4, 3, 0xf4efe2); s.add(new THREE.ConeGeometry(3, 1.3, 8).translate(0, 14, 0), 0xb83a30);
      for (const x of [-6.4, -4.2]) { s.cyl(x, 10, 0, 0.55, 0.6, 9, 0x2c2a2c, 12); s.cyl(x, 18.6, 0, 1, 0.6, 0.9, 0xb8903a, 12); }
      const m = moving.solid; for (const x of [-2, 2]) m.add(new THREE.TorusGeometry(3, 0.16, 6, 22).rotateY(Math.PI / 2).translate(x, 0, 0), 0xb83a30); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; m.add(new THREE.BoxGeometry(4.2, 0.9, 0.12).translate(0, 2.7, 0).rotateX(a), 0xc84a3a); for (const x of [-2, 2]) m.bar([x, 0, 0], [x, Math.cos(a) * 3, Math.sin(a) * 3], 0.07, 0xb83a30); }
      break;
    }
    case "cavemouth": {
      // the lookout tower on the bluff; the cave under it is `cave`
      for (const x of [-1, 1]) for (const z of [-1, 1]) s.bar([x * 2, -0.3, z * 2], [x * 1.3, 13, z * 1.3], 0.2, 0x7a5636, 6);
      for (let y = 1.5; y < 12; y += 3) for (const k of [-1, 1]) { const q = 2 - y * 0.054, q2 = 2 - (y + 3) * 0.054; s.bar([-q, y, k * q], [q2, y + 3, k * q2], 0.09, 0x7a5636); s.bar([k * q, y, q], [k * q2, y + 3, -q2], 0.09, 0x7a5636); }
      s.box(0, 13.1, 0, 4.2, 0.3, 4.2, 0x8a6440); s.box(0, 14.4, 0, 3, 2.4, 3, 0xc8b48a); for (const k of [-1, 1]) { s.box(0, 14.6, k * 1.52, 2, 1.1, 0.05, GLASS); g.lit.box(0, 14.6, k * 1.56, 1.9, 1, 0.02, PANE); s.box(k * 1.52, 14.6, 0, 0.05, 1.1, 2, GLASS); g.lit.box(k * 1.56, 14.6, 0, 0.02, 1, 1.9, PANE); }
      s.add(new THREE.ConeGeometry(3.2, 1.8, 4).rotateY(Math.PI / 4).translate(0, 16.5, 0), 0x7a3a30); g.lamp.lump(0, 17.6, 0, 0.3, 0xff7a4a, 1, 1);
      break;
    }
    case "aqueduct": {
      // two tiers of stone arches with the water along the top, a lantern in every arch, and the leak it is known for
      const tier = (n: number, span: number, y0: number, h: number, thick: number, hue: number) => {
        const w = n * span, q = span / 2 - 0.75, spring = h - q - 0.7;
        for (let i = 0; i <= n; i++) { const x = -w / 2 + i * span; for (let y = 0; y < h; y += 1.1) s.box(x, y0 + y + 0.5, 0, 1.5, 1.06, thick, shade(hue, 0.86 + ((i * 7 + Math.round(y * 5)) % 5) * 0.05), 0.04); }
        for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * span; for (let j = 0; j < 9; j++) { const a = ((j + 0.5) / 9) * Math.PI; s.add(new THREE.BoxGeometry(0.7, (Math.PI * (q + 0.3)) / 9 + 0.06, thick + 0.16).rotateZ(a).translate(x + Math.cos(a) * (q + 0.3), y0 + spring + Math.sin(a) * (q + 0.3), 0), shade(hue, 0.95 + (j % 2) * 0.1), 0.04); } g.lamp.lump(x, y0 + spring + q - 0.7, 0, 0.24, 0xffc870, 1, 0); s.bar([x, y0 + spring + q - 0.5, 0], [x, y0 + spring + q, 0], 0.03, IRON); }
        s.box(0, y0 + h - 0.2, 0, w + 1.5, 0.9, thick + 0.3, hue, 0.03);
      };
      tier(6, 7, 0, 9.4, 2.6, 0xb08a68); tier(12, 3.5, 9.6, 5.6, 1.9, 0xbc9672);
      s.box(0, 15.5, 1, 43.4, 0.7, 0.3, 0xa88260); s.box(0, 15.5, -1, 43.4, 0.7, 0.3, 0xa88260); s.box(0, 15.45, 0, 43, 0.2, 1.8, 0x3a9a98, 0);
      s.box(8.75, 12.4, 1.35, 0.5, 6.4, 0.08, 0x9adcd8, 0); s.lump(8.75, 9.4, 1.5, 0.7, 0xc8f0ec, 0.4, 1);
      break;
    }
  }
}
/** The show cave in Echo Bluff's cliff: a mouth of rock with lights strung into the dark. */
function cave(g: Bags, r: () => number) {
  place(g, -12, 0, -34, 0);
  const s = g.solid;
  s.box(0, 7.4, -4, 10.4, 1.4, 8, 0x8a8070); s.box(0, 3.3, -7.9, 10, 7, 0.2, 0x0c0a0a, 0);
  for (let i = 0; i < 26; i++) { const a = (i / 25) * Math.PI, x = Math.cos(a) * 5.1, y = Math.sin(a) * 6.6; s.lump(x, y, 0.2 + r() * 0.8, 0.8 + r() * 0.6, shade(0x9a8e78, 0.8 + r() * 0.35), 0.9); s.lump(x * 0.94, y * 0.94, -3 - r() * 3, 0.9 + r() * 0.5, shade(0x6a6256, 0.8 + r() * 0.3), 0.9); }
  for (let i = 0; i < 16; i++) s.add(new THREE.ConeGeometry(0.24 + r() * 0.2, 0.9 + r() * 1.4, 6).rotateX(Math.PI).translate((r() - 0.5) * 7.4, 6 - r() * 0.7, -1 - r() * 6), 0xa89a80);
  for (const k of [-1, 1]) for (let i = 0; i < 8; i++) g.lamp.lump(k * 3.9, 3.3 - Math.sin((i % 4) * 0.8) * 0.35, 0.8 - i, 0.13, [0xffd070, 0xff8a5a, 0x8ae0c0][i % 3]!, 1, 0);
}

// --- the edge of the world ------------------------------------------------------------------------------------------------------
/** What stands on the skyline all round, and the ground out to it. */
function skyline(g: Bags, p: Plan, r: () => number) {
  const s = g.solid; place(g, 0, 0, 0, 0);
  if (p.far.sky === "mesas") { desertEdge(g, p); return; }
  const y = p.water === undefined ? -0.12 : -1.4;
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * TAU + r() * 0.04, far = 120 + r() * 90, x = Math.cos(a) * far, z = -45 + Math.sin(a) * far, k = p.far.sky;
    if (k === "water" && Math.sin(a) < 0.1) continue; // open lake that way
    if (k === "hills" || k === "bluffs" || k === "water" || k === "volcanoes") { if (i % 3 === 0) s.lump(x * 1.25, y - 4, z * 1.25, 26 + r() * 22, k === "hills" ? shade(0x4e5a3c, 0.8 + r() * 0.35) : shade(0x64704a, 0.8 + r() * 0.35), k === "hills" ? 1.1 : 0.55, 1); if (k === "water" || k === "volcanoes") continue; }
    const h = k === "firs" ? 20 + r() * 22 : 7 + r() * 7;
    if (k === "cypress" || k === "bluffs" || k === "hills") { s.cyl(x, y, z, 0.3, 0.7, h, 0x6a5a48, 5); s.lump(x, y + h, z, 3 + r() * 2, shade(0x54683e, 0.75 + r() * 0.4), 0.7); }
    else { s.cyl(x, y, z, 0.3, 0.6, h * 0.5, 0x5a4232, 5); for (let j = 0; j < 3; j++) s.add(new THREE.ConeGeometry((h * 0.24) * (1 - j * 0.22), h * 0.42, 6).translate(x, y + h * (0.4 + j * 0.24), z), shade(k === "firs" ? 0x31503a : 0x4a5e38, 0.8 + r() * 0.35)); }
  }
}

// --- a city, walked ---------------------------------------------------------------------------------------------------------------
let mats: { solid: THREE.MeshStandardMaterial; wet: THREE.MeshStandardMaterial; /** Standing water, and what else shines by day. */ water: THREE.MeshStandardMaterial; pool: THREE.ShaderMaterial; blob: THREE.ShaderMaterial } | null = null;
/** A soft round patch: a lamp's light on the ground (added), or someone's shadow (under them). */
const patch = (color: number, add: boolean) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: 0 } },
  vertexShader: "#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vP; varying vec3 vC; void main() { vP = uv * 2.0 - 1.0; vC = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\nvC = instanceColor;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}",
  fragmentShader: "#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 uColor; uniform float uPower; varying vec2 vP; varying vec3 vC; void main() {\n#include <logdepthbuf_fragment>\nfloat a = max(0.0, 1.0 - length(vP)); gl_FragColor = vec4(uColor * vC, a * a * uPower); }",
});
const SKY_DAY = new THREE.Color(0xa6bccb), SKY_DARK = new THREE.Color(0x2c3d58);
/** Water that shows the sky's own colour, more of it the lower you look across it: the scene has no sky to mirror. */
function skyWater() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x6a6a6a, roughness: 0.16, emissive: SKY_DAY, emissiveIntensity: 5 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "float low = 1.0 - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance *= vColor * mix(0.12, 1.0, low * low * low);"); };
  return m;
}
const shared = () => mats ??= { solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), wet: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.35 }), water: skyWater(), pool: patch(0xffffff, true), blob: patch(0x000000, false) };

/** What else throws light down the desert strip: the big star, and the dinosaur where the road ends. */
const stripLights = (p: Plan) => [
  { x: p.landmark.x, y: 0, z: p.landmark.z, up: 21, tint: new THREE.Color(0xff6a7a), neon: true },
  ...p.things.flatMap((t) => t.kind === "dino" ? [{ x: t.x, y: 0, z: t.z, up: 5.2, tint: new THREE.Color(0x3ae0e0), neon: true }, { x: t.x - 5, y: 0, z: t.z + 3, up: 10.8, tint: new THREE.Color(0xff4a8a), neon: true }] : t.kind === "pump" ? [{ x: t.x, y: 0, z: t.z, up: 2, tint: new THREE.Color(0xffd8a0), neon: false }] : []),
];
const LIGHTS = 5, LIT_R = 26; // the lamps nearest you that light what is round them, and how far off one fades out
const sprite = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/** City c built: its group in its own metres, and a frame of it. `night` is 0 by day, 1 in the dark. */
export function buildCity(c: City) {
  const p = c.plan, group = new THREE.Group(), g = bagsFor(c.n * 7 + 1), moving = bagsFor(c.n), r = mulberry32(c.n * 331 + 5), base = p.water ?? 0, M = shared(), life = lifeOf(p), awnings = new Awnings();
  place(g, 0, 0, 0, 0); place(moving, 0, 0, 0, 0);
  for (const l of p.land) {
    const w = l.x1 - l.x0, d = l.z1 - l.z0, cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2, own = c.n === 6 ? DESERT[l.mat] : undefined, col = c.n === 8 && l.y > 1 ? 0x76804e : c.n === 2 ? 0x605a40 : own?.[0] ?? EARTH[l.mat];
    g.solid.wear = own?.[1] ?? 0;
    if (l.y > 1) {
      g.solid.box(cx, l.y / 2 - 1, cz, w, l.y + 1.6, d, c.n === 8 ? 0x9a8c74 : 0x6c655a, 0.02); g.solid.box(cx, l.y - 0.15, cz, w + 0.2, 0.3, d + 0.2, col);
      // the face toward the gate: courses of rough stone
      for (let i = 0; i < Math.min(260, w * l.y * 0.5); i++) { const u = l.x0 + r() * w, v = l.y * r(); if (v < l.y - 5.4) continue; const k = 0.5 + r() * 0.7; g.solid.box(u, v - 0.2, l.z1, k * 1.6, k * 0.7, 0.24 + r() * 0.5, shade(c.n === 8 ? 0xa89a80 : 0x787064, 0.75 + r() * 0.45), 0.05); }
    } else { g.solid.box(cx, l.y - 0.9, cz, w, 1.8, d, col, 0.02); for (let i = 0; i < 90; i++) { const k = 0.8 + r() * 2.2; if (!own) g.solid.add(flatRound(k, 8, 1.5, 1).translate(l.x0 + r() * w, l.y + 0.012 + (i % 9) * 0.003, l.z0 + r() * d), shade(col, 0.86 + r() * 0.16), 0.02); if (i % 2) for (let j = 0; j < 3; j++) { const tx = l.x0 + r() * w, tz = l.z0 + r() * d; if (!p.floors.some((f) => tx > f.x0 && tx < f.x1 && tz > f.z0 && tz < f.z1)) g.solid.add(new THREE.ConeGeometry(0.07, 0.45, 3).translate(tx, l.y + 0.2, tz), c.n === 6 ? 0xb8a468 : 0x66783e, 0.15); } } }
  }
  for (const f of p.floors) floor(g, f, base, r, c.n, p.floors.filter((q) => q.mat === "asphalt"));
  g.solid.wear = 0;
  if (c.n !== 6) seams(g, p, mulberry32(c.n * 77 + 9)); // the desert strip wears its own
  rails(g, p, base);
  p.buildings.forEach((b, i) => building(g, b, i, c.n, awnings));
  p.things.forEach((t, i) => thing(g, t, c, i));
  place(g, p.landmark.x, p.landmark.y, p.landmark.z, 0); landmark(g, p.landmark.kind, moving);
  if (c.n === 8) cave(g, r);
  if (c.n === 2) { // the incline's track, up the side of the hill
    place(g, 0, 0, 0, 0);
    for (const x of [27.8, 30.2]) g.solid.bar([x, 0.3, -8], [x, 16, -78], 0.1, 0x5a5a5e); for (let i = 0; i < 64; i++) { const u = i / 63; g.solid.box(29, 0.1 + u * 15.7, -8 - u * 70, 3.2, 0.2, 0.34, WOOD); if (i % 5 === 0) for (const x of [27.8, 30.2]) g.solid.box(x, u * 7.8 - 0.6, -8 - u * 70, 0.3, u * 15.7 + 0.8, 0.3, 0x4e3e30); }
    g.solid.box(29, 1.4, -5.4, 4.6, 3.4, 3.4, 0x8a4030); g.solid.box(29, 3.3, -5.4, 5.2, 0.3, 4, 0x3a2e2a);
  }
  skyline(g, p, r); gateway(g, c); dressStreets(g, c, life);
  // lamps: a pool of light under each, and a few real lights that go to the lamps nearest you
  const posts = p.things.flatMap((t, i) => t.kind === "lamp" ? goneOut(c, t) ? [] : [{ ...t, up: 3.1, tint: new THREE.Color(0xffb468) }] : t.kind === "neon" ? [{ ...t, up: 4.6, tint: new THREE.Color(TUBES[i % 4]!) }] : []);
  // the desert strip's surfaces, its signs' light and what blows through it are its own (desert-look.ts)
  const desert = c.n === 6 ? desertLook([...posts.map((t) => ({ ...t, neon: t.kind === "neon" })), ...stripLights(p)], (seed) => new Bag(seed)) : null, coat = desert?.solid ?? M.solid;
  if (desert) { group.add(desert.group); if (!g.glass.empty) group.add(g.glass.mesh(desert.glass)); }
  const solid = g.solid.mesh(coat); solid.castShadow = solid.receiveShadow = true;
  const cloths = awnings.build(coat); if (cloths) group.add(cloths);
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true }), litMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const lamp = g.lamp.mesh(lampMat), lit = g.lit.mesh(litMat), day = g.day.mesh(coat), dusk = g.night.mesh(coat);
  day.receiveShadow = dusk.receiveShadow = true;
  const small = g.small.mesh(coat), wet = g.wet.mesh(M.water), damp = g.nightWet.mesh(M.wet);
  wet.visible = wet.geometry.getAttribute("position").count > 0; small.receiveShadow = wet.receiveShadow = true;
  group.add(solid, small, lamp, lit, day, dusk, wet, damp);
  // the part that moves: the wheel turns, the car climbs, the paddles roll
  const mover = new THREE.Group(), L = p.landmark;
  // the valley's two volcanoes, south-east as they are from the trail (view.ts)
  let smoke: ((t: number) => void) | null = null;
  if (p.far.sky === "volcanoes") { const peaks = new THREE.Group(); smoke = volcanoes(peaks, 18); peaks.scale.set(9, 7, 9); peaks.rotation.y = -Math.PI / 4 - c.yaw; group.add(peaks); }
  if (!moving.solid.empty) { const m = moving.solid.mesh(M.solid); m.castShadow = true; mover.add(m); }
  if (!moving.lamp.empty) mover.add(moving.lamp.mesh(lampMat));
  const car = new THREE.Group();
  if (L.kind === "wheel") mover.position.set(L.x, L.y + 12.4, L.z);
  else if (L.kind === "tipple") {
    mover.position.set(L.x - 9, L.y + 17.4, L.z);
    const b = new Bag(3); b.box(0, 1.3, 0, 2.4, 1.7, 3.6, 0xc8a03a); b.box(0, 2.3, 0, 2.7, 0.2, 4, 0x6a3a2a); for (const z of [-1.1, 0, 1.1]) for (const x of [-1.22, 1.22]) b.box(x, 1.55, z, 0.04, 0.8, 0.8, GLASS); b.box(0, 0.35, 0, 2.2, 0.3, 3.2, IRON);
    const m = b.mesh(M.solid); m.castShadow = true; car.add(m); group.add(car);
  } else if (L.kind === "steamer") mover.position.set(L.x + 14.6, L.y + 2, L.z);
  group.add(mover);
  // the lighthouse's beam sweeps: twelve seconds round
  const beam = L.kind === "lighthouse" ? new THREE.Mesh(new THREE.ConeGeometry(5, 70, 16, 1, true).translate(0, -35, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })) : null;
  if (beam) { beam.position.set(L.x, L.y + 22.5, L.z); group.add(beam); }
  // the ground out to the skyline, or the water
  const outer = new THREE.Mesh(new THREE.CircleGeometry(700, 40).rotateX(-Math.PI / 2), p.water === undefined ? new THREE.MeshStandardMaterial({ color: p.far.ground, roughness: 1 }) : new THREE.MeshStandardMaterial({ color: c.n === 7 ? 0x3a4a38 : c.n === 3 ? 0x2e4a50 : 0x2c5a72, roughness: 0.22, metalness: 0.1 }));
  outer.position.set(0, p.water ?? -0.15, -45); outer.receiveShadow = p.water === undefined; group.add(outer);
  const pools = new THREE.InstancedMesh(sprite(), M.pool, posts.length), m4 = new THREE.Matrix4(), size = new THREE.Vector3(), flat = new THREE.Quaternion(), v = new THREE.Vector3();
  posts.forEach((t, i) => { const w = t.kind === "neon" ? 15 : 9; pools.setMatrixAt(i, m4.compose(v.set(t.x, t.y + 0.07, t.z), flat, size.set(w, 1, w))); pools.setColorAt(i, t.tint); });
  pools.frustumCulled = false; if (!desert) group.add(pools);
  const lights = Array.from({ length: LIGHTS }, () => { const l = new THREE.PointLight(0xffb468, 0, 21, 1.4); group.add(l); return l; });
  // the people
  const six = peopleOf(c.n).map((x, i) => ({ x, f: folkInto(group, x.id, c.n * 40 + i) })), crowd = new Map<number, Folk>();
  const blobs = new THREE.InstancedMesh(sprite(), M.blob, 48); blobs.frustumCulled = false; group.add(blobs);
  // whom you have not talked to yet has a small light over their head
  const markMat = new THREE.MeshBasicMaterial({ color: 0xffd27a }), marks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11), markMat, 6); marks.frustumCulled = false; group.add(marks);
  let wasDark: boolean | null = null, made = 0, b = 0;
  const shadow = (q: P3, s = 1) => { if (b < 48) blobs.setMatrixAt(b++, m4.compose(v.set(q.x, q.y + 0.055, q.z), flat, size.set(1.15 * s, 1, 1.15 * s))); };
  // the street's own (city-life.ts): who is at work by day, who hurries home after dark, and what moves
  const street = livelyStreets(c, life, (seed) => new Bag(seed), M.solid, shadow), working = new Map<number, Folk>(), homing = new Map<number, Folk>();
  group.add(street.group);
  /** Someone of the street's, made the first time they are out, one a frame. */
  const one = (from: Map<number, Folk>, id: number, seed: number, lantern: boolean) => { let f = from.get(id); if (!f) { if (made || !(f = folkSoon("", seed, { lantern }))) return null; made++; from.set(id, f); group.add(f.root); } return f; };
  return {
    group,
    /** Leaves out a shop's awning while a camera at `cam` would see it in front of you (both in the city's metres). */
    clearSight: (cam: P3, you: P3) => awnings.clearSight(cam, you),
    /** One frame at `clock` seconds: `you` in the city's metres, `cam` the camera's place in them; `met` whom you have talked to at this hour. */
    update(clock: number, dt: number, night: number, dark: boolean, you: P3, cam: P3, met: ReadonlySet<string>) {
      if (wasDark !== dark) { wasDark = dark; day.visible = !dark; dusk.visible = lit.visible = damp.visible = dark; for (const f of (dark ? working : homing).values()) f.root.visible = false; }
      lampMat.color.setScalar(lerp(0.75, 1.6, night)); litMat.color.setScalar(lerp(0.5, 1.15, night));
      M.water.emissive.lerpColors(SKY_DAY, SKY_DARK, night);
      M.pool.uniforms.uPower!.value = 0.5 * night; M.blob.uniforms.uPower!.value = lerp(0.6, 0.35, night); pools.visible = night > 0.02;
      smoke?.(clock);
      if (L.kind === "wheel") mover.rotation.z = clock * 0.09; else if (L.kind === "tipple") mover.rotation.z = clock * 0.7; else if (L.kind === "steamer") mover.rotation.x = clock * 0.25;
      if (L.kind === "tipple") { const u = 0.5 - 0.5 * Math.cos(clock * 0.09); car.position.set(29, 0.4 + u * 15.7, -9 - u * 68); car.rotation.x = 0.21; }
      if (beam) { beam.rotation.y = -(clock * TAU) / 12; (beam.material as THREE.MeshBasicMaterial).opacity = 0.16 * night; beam.visible = night > 0.05; }
      // the real lights
      const near = posts.map((t) => ({ t, d: Math.hypot(t.x - you.x, t.z - you.z) + Math.abs(t.y - you.y) * 2 })).sort((a, b) => a.d - b.d);
      lights.forEach((l, i) => { const n = near[i]; if (!n) { l.intensity = 0; return; } l.position.set(n.t.x, n.t.y + n.t.up, n.t.z); l.color.copy(n.t.tint); l.intensity = 34 * night * clamp((LIT_R - n.d) / 8, 0, 1); });
      desert?.update(clock, night, you, cam, lights.slice(-2)); // two of them stand behind you there
      // the six, each turned to you when you stand by them
      b = 0; let k = 0;
      six.forEach(({ x, f }, i) => {
        const q = x.at[dark ? "night" : "day"], by = Math.hypot(you.x - q.x, you.z - q.z);
        f.update(dt, { ...q, yaw: by < 6 ? Math.atan2(you.x - q.x, you.z - q.z) : (i * 1.9 + (dark ? 2 : 0)) % TAU, speed: 0 }, Math.hypot(cam.x - q.x, cam.z - q.z));
        shadow(q, x.id === "kid" ? 0.7 : 1);
        if (!met.has(x.id)) marks.setMatrixAt(k++, m4.compose(v.set(q.x, q.y + (x.id === "kid" ? 1.75 : 2.45) + Math.sin(clock * 2 + i) * 0.05, q.z), flat, size.set(1, 1.5, 1)));
      });
      marks.count = k; marks.instanceMatrix.needsUpdate = true;
      // the passers-by: one new face a frame, so walking in is never a hitch
      const out = passers(c, clock, dark), seen = new Set<number>(); made = 0;
      for (const q of out) {
        // by day and by night the same person keeps the same id, except the pairs
        const id = q.id + (dark && q.talking ? 40 : 0); seen.add(id);
        let f = crowd.get(id);
        if (!f) { if (made || !(f = folkSoon("", c.n * 131 + (id % 11), { lantern: dark && !q.talking && id % 4 === 0 }))) continue; made++; crowd.set(id, f); group.add(f.root); }
        const by = Math.hypot(you.x - q.x, you.z - q.z);
        f.update(dt, by < 1.1 && !q.talking ? { ...q, yaw: Math.atan2(you.x - q.x, you.z - q.z), speed: 0 } : q, Math.hypot(cam.x - q.x, cam.z - q.z));
        shadow(q);
      }
      for (const [id, f] of crowd) if (!seen.has(id)) { f.dispose(); crowd.delete(id); }
      if (dark) for (const q of hurrying(c, clock)) { const f = one(homing, q.id, c.n * 211 + q.id, true); if (f) { f.update(dt, q, Math.hypot(cam.x - q.x, cam.z - q.z)); shadow(q); } }
      else life.workers.forEach((q, i) => { const f = one(working, i, q.seed, false); if (f) { f.update(dt, { ...q, speed: 0 }, Math.hypot(cam.x - q.x, cam.z - q.z)); shadow(q); } });
      const heard = street.update(clock, dt, night, dark, you);
      blobs.count = b; blobs.instanceMatrix.needsUpdate = true;
      return heard;
    },
    people: () => six.length + crowd.size,
    /** What fills the street (city-life.ts), and what in it reacts to you. */
    street: () => ({ wrong: life.wrong, working: working.size, homing: homing.size, reacts: street.reacts() }),
    dispose() {
      for (const f of [...six.map((s) => s.f), ...crowd.values(), ...working.values(), ...homing.values()]) f.dispose();
      street.dispose(); desert?.dispose(); awnings.dispose();
      group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      for (const m of [lampMat, litMat, markMat, outer.material, beam?.material]) if (m instanceof THREE.Material) m.dispose();
      for (const l of lights) l.dispose();
    },
  };
}
export type CityRoom = ReturnType<typeof buildCity>;

// --- on the open ground ------------------------------------------------------------------------------------------------------------
/** The gate, the same inside and out: two posts and a beam with a lamp each side, in the city's own stuff. */
function gateway(g: Bags, c: City) {
  place(g, 0, 0, 2.2, 0);
  const s = g.solid, wood = c.n === 1 || c.n === 3 || c.n === 4 || c.n === 7, col = wood ? 0x7a5636 : c.n === 6 ? 0xd87a5a : 0x86807a;
  for (const k of [-1, 1]) { if (wood) { s.cyl(k * 3.4, -1, 0, 0.32, 0.42, 7, col, 9); s.cyl(k * 3.4, 6, 0, 0.1, 0.4, 0.5, shade(col, 0.7), 9); } else { s.box(k * 3.4, 2.2, 0, 1.2, 6, 1.2, col); for (let y = 0; y < 5; y += 0.7) s.box(k * 3.4, y, 0, 1.3, 0.32, 1.3, shade(col, 0.85)); s.box(k * 3.4, 5.3, 0, 1.6, 0.3, 1.6, shade(col, 0.7)); } g.lamp.lump(k * 3.4, wood ? 4.6 : 5.9, wood ? 0.55 : 0, 0.24, 0xffd690, 1.3, 1); }
  s.box(0, 5, 0, 7.6, 0.5, 0.5, wood ? shade(col, 0.85) : 0x4a4644); s.box(0, 4.5, 0, 6, 0.16, 0.2, wood ? col : 0x4a4644);
}

/** Every city as it stands beside its trail: the gate, a wall round its ring, roofs over the wall, and its landmark over
 *  them. Built the first time you come near one. */
export function cityGates(group: THREE.Group, groundY: (x: number, z: number) => number) {
  const built = new Map<number, { o: THREE.Group; close: boolean }>(), lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  function build(c: City) {
    const g = bagsFor(c.n * 7 + 1), moving = bagsFor(c.n), out = new THREE.Group(), y0 = groundY(c.door.x, c.door.z), r = mulberry32(c.n * 17), wood = [1, 3, 4, 7].includes(c.n);
    const y = (x: number, z: number) => { const w = cityToWorld(c, { x, z }); return Math.max(0, groundY(w.x, w.z)) - y0; };
    gateway(g, c); place(g, 0, 0, 0, 0);
    // the wall: piles or stone, following the ground, with a gap for the gate
    const n = 96;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, x = Math.sin(a) * RING.r, z = -RING.back + Math.cos(a) * RING.r;
      if (z > -4 && Math.abs(x) < 3.6) continue;
      const h = 2.7 + r() * 0.5;
      if (wood) for (const e of [-0.4, 0.4]) { const b = a + (e * TAU) / n, px = Math.sin(b) * RING.r, pz = -RING.back + Math.cos(b) * RING.r; g.solid.cyl(px, y(px, pz) - 1, pz, 0.36, 0.42, h + 1, 0x7a5a3c, 6, 0.14); }
      else g.solid.box(x, y(x, z) + h / 2 - 0.8, z, 1.75, h + 1.6, 0.8, c.n === 6 ? 0xd8a070 : c.n === 2 ? 0x6e5a50 : 0x8a857a, 0.1, a);
    }
    // the way from the gate's posts to the wall
    for (const k of [-1, 1]) g.solid.box(k * 3.7, y(k * 3.7, 0) + 1, 0, 0.7, 3.4, 5.4, wood ? 0x7a5a3c : 0x8a857a);
    // roofs over the wall: the first six buildings, drawn in round the ring
    c.plan.buildings.slice(0, 7).forEach((b, i) => { const a = 0.9 + i * 0.78, x = Math.sin(a) * 15, z = -RING.back + Math.cos(a) * 14; const low = Math.min(y(x, z), y(x + 3, z), y(x - 3, z)); building(g, { ...b, x, z, y: low, w: Math.min(b.w, 9), face: (["s", "e", "s", "n", "w", "s", "e"] as const)[i % 7]!, h: b.h + 0.6, legs: undefined }, i, c.n); });
    const lx = 0, lz = -RING.back, ly = Math.min(y(lx, lz), y(4, lz), y(-4, lz));
    place(g, lx, ly - 0.2, lz, 0); place(moving, lx, ly + 12.2, lz, 0); landmark(g, c.plan.landmark.kind, moving);
    const solid = g.solid.mesh(shared().solid); out.add(solid, g.lamp.mesh(lampMat), g.lit.mesh(lampMat));
    if (c.plan.landmark.kind === "wheel") out.add(moving.solid.mesh(shared().solid), moving.lamp.mesh(lampMat));
    out.position.set(c.door.x, y0, c.door.z); out.rotation.y = c.yaw; group.add(out);
    return out;
  }
  return {
    /** The cities near (x, z), drawn; the rest put away. */
    update(x: number, z: number, stands: (n: number) => boolean, night: number) {
      lampMat.color.setScalar(lerp(0.6, 1.5, night));
      for (const c of CITIES.values()) {
        const off = Math.hypot(c.door.x - x, c.door.z - z), near = off < 1400 && stands(c.n), close = off < 150;
        // from far off the ground under it is the coarse one, so it is built again, once, on the ground you will walk on
        const was = built.get(c.n);
        if (near && (!was || (close && !was.close))) { if (was) { was.o.removeFromParent(); was.o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); } built.set(c.n, { o: build(c), close }); }
        const it = built.get(c.n); if (it) it.o.visible = near;
      }
    },
  };
}
