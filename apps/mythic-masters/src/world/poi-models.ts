// The places along a trail as models (poi-view.ts lays them): a campfire, a log cabin, a cave's mouth, a landmark's mast and
// a tape on its stump. Each is one merged geometry on its foot, its colours in its vertices, so all of a kind near you
// are one draw call.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import { CABIN } from "./poi.ts";
import { crag } from "./stony.ts";

type G = THREE.BufferGeometry;
const c = new THREE.Color();
/** `g` in one colour, `mix` (0 to 1) of it lighter or darker by the face, ready to merge. */
function paint(g: G, color: number, mix = 0, rnd: () => number = Math.random): G {
  const out = g.index ? g.toNonIndexed() : g, n = out.getAttribute("position").count, col = new Float32Array(n * 3);
  c.setHex(color);
  for (let i = 0; i < n; i += 3) { const k = 1 + (rnd() - 0.5) * mix; for (let j = i; j < i + 3; j++) col.set([c.r * k, c.g * k, c.b * k], j * 3); }
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  out.deleteAttribute("uv");
  out.computeVertexNormals();
  return out;
}
const join = (gs: G[]): G => mergeGeometries(gs) ?? gs[0]!;
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** A round pole from a to b. */
function pole(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, sides = 7): G {
  const l = a.distanceTo(b), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return new THREE.CylinderGeometry(r1, r0, l, sides).applyQuaternion(q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A ring of stones, a bed of ash and logs leaning together, their ends burnt. */
export function campfire(): G {
  const rnd = mulberry32(5), out: G[] = [paint(new THREE.CylinderGeometry(0.8, 0.9, 0.12, 12).translate(0, 0.03, 0), 0x2a2522, 0.4, rnd)];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + rnd() * 0.2, s = 0.2 + rnd() * 0.09; out.push(paint(crag(20 + i, 1).scale(s * 1.2, s, s).rotateY(-a).translate(Math.cos(a) * 0.95, 0.08, Math.sin(a) * 0.95), 0x77706a, 0.35, rnd)); }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4, foot = V(Math.cos(a) * 0.62, 0.08, Math.sin(a) * 0.62), top = V(Math.cos(a + 0.5) * 0.08, 0.72 + rnd() * 0.12, Math.sin(a + 0.5) * 0.08), mid = foot.clone().lerp(top, 0.45);
    out.push(paint(pole(foot, mid, 0.09, 0.08), 0x6a4a30, 0.3, rnd), paint(pole(mid, top, 0.08, 0.055), 0x1c1613, 0.3, rnd));
  }
  return join(out);
}
/** Tongues of flame 1 m tall, white-gold at the heart and red at the tips; over 1 on purpose, so they glow. */
export function flame(): G {
  const rnd = mulberry32(9), out: G[] = [], hot = new THREE.Color(3.2, 2.1, 0.7), tip = new THREE.Color(1.5, 0.22, 0.03);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = i ? 0.1 + 0.14 * rnd() : 0, h = i ? 0.45 + rnd() * 0.4 : 1, w = i ? 0.11 + rnd() * 0.07 : 0.24;
    const g = new THREE.LatheGeometry([[0.02, 0], [0.8, 0.14], [1, 0.3], [0.72, 0.52], [0.36, 0.76], [0, 1]].map(([x, y]) => new THREE.Vector2(x! * w, y! * h)), 7).toNonIndexed(), p = g.getAttribute("position"), col = new Float32Array(p.count * 3);
    for (let j = 0; j < p.count; j++) { const y = p.getY(j), k = y / h; p.setX(j, p.getX(j) + Math.sin(k * 3 + i) * 0.05 * k); c.copy(hot).lerp(tip, Math.min(1, k * 1.25)); col.set([c.r, c.g, c.b], j * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.deleteAttribute("uv");
    out.push(g.translate(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  return join(out);
}

/** How far a cabin's door and window stand out from its middle along +z: proud of the logs. */
export const CABIN_FACE = CABIN.d / 2 + 0.24;
/** A cabin of round logs, notched at the corners, under a shake roof with deep eaves, with a stone chimney and a step. */
export function cabin(): G {
  const { w, d, h } = CABIN, rnd = mulberry32(31), out: G[] = [], R = 0.17, rows = Math.round(h / (R * 1.86)), LOG = 0xb98457;
  out.push(paint(box(w - 0.1, h, d - 0.1, 0, h / 2, 0), 0x4a3423), paint(box(w + 0.5, 0.4, d + 0.5, 0, -0.06, 0), 0x6e675f, 0.3, rnd));
  for (let i = 0; i < rows; i++) {
    const y = 0.3 + i * R * 1.86, over = 0.32 + rnd() * 0.12;
    for (const s of [-1, 1]) {
      out.push(paint(pole(V(-w / 2 - over, y, (s * d) / 2), V(w / 2 + over, y, (s * d) / 2), R, R * 0.94), LOG, 0.28, rnd));
      if (i < rows - 1) out.push(paint(pole(V((s * w) / 2, y + R * 0.93, -d / 2 - over), V((s * w) / 2, y + R * 0.93, d / 2 + over), R, R * 0.94), LOG, 0.28, rnd));
    }
  }
  // the roof: its ridge along x, courses of shakes laid from the eaves up, and logs closing the gables
  const top = h + 0.15, ridge = 1.75, eave = d / 2 + 0.75, slope = Math.atan2(ridge, d / 2), len = eave / Math.cos(slope);
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) {
    const u = (k + 0.5) / 7, z = eave * (1 - u), y = top + ridge * (1 - z / (d / 2)) + 0.12;
    for (let i = 0; i < 12; i++) { const wide = (w + 1.3) / 12; out.push(paint(new THREE.BoxGeometry(wide * 0.97, 0.07, len / 7 + 0.2).rotateX(s * (slope - 0.07)).translate(-(w + 1.3) / 2 + (i + 0.5) * wide, y + rnd() * 0.035, s * z), 0x8a7563, 0.5, rnd)); }
  }
  out.push(paint(pole(V(-w / 2 - 0.68, top + ridge + 0.16, 0), V(w / 2 + 0.68, top + ridge + 0.16, 0), 0.13), 0x4a3828, 0.3, rnd));
  for (let i = 0; i < 5; i++) { const y = top + i * 0.33, half = (d / 2) * (1 - (y - top + 0.1) / ridge); for (const s of [-1, 1]) out.push(paint(pole(V((s * w) / 2, y, -half), V((s * w) / 2, y, half), R), LOG, 0.28, rnd)); }
  // the chimney, stone on stone, up the end wall
  for (let i = 0; i < 24; i++) { const y = 0.2 + Math.floor(i / 2) * 0.42, k = y < 2 ? 1 : 0.72; out.push(paint(crag(60 + i, 1).scale(0.42 * k, 0.29, 0.44 * k).rotateY(rnd() * 3).translate(-w / 2 - 0.55, y, (i % 2 ? 0.3 : -0.3) * k), 0x7d766e, 0.35, rnd)); }
  // the step, and the frames round the door and the window
  out.push(paint(box(1.5, 0.22, 0.7, 0.9, 0.02, CABIN_FACE + 0.35), 0x7d766e, 0.3, rnd));
  const frame = (x: number, y: number, fw: number, fh: number) => { for (const s of [-1, 1]) { out.push(paint(box(0.12, fh + 0.24, 0.14, x + s * (fw / 2 + 0.06), y, CABIN_FACE), 0xa58a63, 0.2, rnd), paint(box(fw + 0.24, 0.12, 0.14, x, y + s * (fh / 2 + 0.06), CABIN_FACE), 0xa58a63, 0.2, rnd)); } };
  frame(0.9, 1.0, 0.95, 1.95); frame(-1.2, 1.45, 0.9, 0.7);
  out.push(paint(box(0.05, 0.7, 0.05, -1.2, 1.45, CABIN_FACE + 0.04), 0xa58a63), paint(box(0.9, 0.05, 0.05, -1.2, 1.45, CABIN_FACE + 0.04), 0xa58a63));
  return join(out);
}

/** A hump of broken rock with a way in on its +z side: two leaning jambs, a lintel, and blocks heaped back from them.
 * Plain geometry with no colours: it wears the stone's own material. */
export function caveMouth(): G {
  const rnd = mulberry32(12), out: G[] = [], lay = (seed: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, turn = 0, tilt = 0) => out.push(crag(seed, 2).scale(sx, sy, sz).rotateZ(tilt).rotateY(turn).translate(x, y, z));
  lay(1, 1.35, 2.9, 1.7, -2.65, 1.5, 2.1, 0.3, -0.14); lay(2, 1.3, 2.7, 1.6, 2.7, 1.4, 2.2, -0.4, 0.16);
  lay(3, 3.3, 1.05, 1.7, 0.1, 4.0, 1.9, 0.08, 0.05);
  lay(4, 4.6, 3.6, 3.2, 0, 1.2, -2.6, 0.5); lay(5, 2.4, 2.4, 3, -3.6, 0.8, -0.6, 0.2); lay(6, 2.3, 2.2, 2.8, 3.7, 0.7, -0.5, 1); lay(7, 2.6, 1.5, 2.2, 0.6, 4.2, -0.6, 0.9);
  for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1, r = 0.35 + rnd() * 0.6; lay(20 + i, r * 1.3, r, r, s * (3 + rnd() * 2.2), r * 0.3, 2.6 + rnd() * 2.4, rnd() * 3); }
  for (const g of out) g.deleteAttribute("uv");
  return join(out);
}

/** An old lookout mast, 28 m: three poles leaning in to a red-roofed lamp house, laced with crossed braces. `far`: its poles, a few
 * braces and its roof, for the skyline. */
export function mast(far = false): G {
  const rnd = mulberry32(44), out: G[] = [], TOP = 24.5, WOOD = 0x9a8468, r = (y: number) => 2.3 + (0.62 - 2.3) * (y / TOP), at = (i: number, y: number) => V(Math.cos((i * Math.PI * 2) / 3) * r(y), y, Math.sin((i * Math.PI * 2) / 3) * r(y));
  for (let i = 0; i < 3; i++) {
    out.push(paint(pole(at(i, -0.6), at(i, TOP), 0.24, 0.15, 7), WOOD, 0.3, rnd), paint(crag(80 + i, 1).scale(0.7, 0.45, 0.7).translate(at(i, 0).x, 0.05, at(i, 0).z), 0x77706a, 0.3, rnd));
    for (let k = 0; k < 6; k++) {
      if (far && k % 2) continue;
      const y0 = 1.2 + k * 3.8, y1 = y0 + 3.8;
      out.push(paint(pole(at(i, y0), at((i + 1) % 3, y0), 0.08, 0.08, 5), WOOD, 0.3, rnd));
      if (!far) out.push(paint(pole(at(i, y0), at((i + 1) % 3, y1), 0.055, 0.055, 4), 0x7c6a54, 0.3, rnd), paint(pole(at((i + 1) % 3, y0), at(i, y1), 0.055, 0.055, 4), 0x7c6a54, 0.3, rnd));
    }
  }
  // the ladder up one side, the deck and its rail
  for (let y = 0.5; y < TOP && !far; y += 0.55) { const a = at(0, y), b = at(1, y), m = a.clone().lerp(b, 0.5); out.push(paint(box(0.5, 0.05, 0.05, 0, 0, 0).rotateY(-Math.PI / 6 + Math.PI / 2).translate(m.x, m.y, m.z), 0x7c6a54)); }
  out.push(paint(new THREE.CylinderGeometry(1.7, 1.5, 0.2, 9).translate(0, TOP, 0), 0x7c6a54, 0.4, rnd));
  if (!far) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, b = ((i + 1) / 9) * Math.PI * 2, p = V(Math.cos(a) * 1.6, TOP + 1, Math.sin(a) * 1.6); out.push(paint(pole(V(p.x, TOP, p.z), p, 0.05, 0.05, 4), WOOD), paint(pole(p, V(Math.cos(b) * 1.6, TOP + 1, Math.sin(b) * 1.6), 0.045, 0.045, 4), WOOD)); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; out.push(paint(pole(V(Math.cos(a) * 1.05, TOP, Math.sin(a) * 1.05), V(Math.cos(a) * 1.05, TOP + 2.3, Math.sin(a) * 1.05), 0.07, 0.07, 5), WOOD)); }
  out.push(paint(new THREE.ConeGeometry(1.95, 1.5, 9).translate(0, TOP + 3, 0), 0xd0442e, 0.25, rnd), paint(new THREE.SphereGeometry(0.16, 8, 6).translate(0, TOP + 3.85, 0), 0xd0442e));
  return join(out);
}
/** Where the mast's lamp burns, metres up. */
export const MAST_LAMP = 25.6;

/** A video tape stood on its edge, about its middle: a dark case, its label, and the two reels through the window. */
export function tape(): G {
  const out: G[] = [paint(box(1, 0.58, 0.15, 0, 0, 0), 0x26242a)];
  for (const s of [-1, 1]) {
    out.push(paint(box(0.86, 0.2, 0.02, 0, 0.13, s * 0.08), 0xf2e27a), paint(box(0.62, 0.18, 0.02, 0, -0.12, s * 0.08), 0x4a4852));
    for (const x of [-0.17, 0.17]) out.push(paint(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 10).rotateX(Math.PI / 2).translate(x, -0.12, s * 0.095), 0xf4f0e6));
  }
  return join(out);
}
