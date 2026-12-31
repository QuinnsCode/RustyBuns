// What fills the cities' streets (city-life.ts), drawn (#8279). All that stays still goes into the city's own bags
// (city-view.ts), so it costs no draw of its own; what moves is one small mesh each: the birds, whatever darts off, the
// shutter, the radio's dial, and the thing that is wrong after dark.
import * as THREE from "three";
import { clamp, lerp, mulberry32 } from "@rustybuns/util";
import { earthAt, place, shade, type Bag, type Bags } from "./city-view.ts";
import { standY, type City, type P3, type Plan } from "./cities.ts";
import { pickup } from "./desert-props.ts";
import { TRACKS, trackOf, type Life, type Put, type Span } from "./city-life.ts";

const TAU = Math.PI * 2, IRON = 0x2e2c2a, WOOD = 0x7a5636, PALE = 0xb08a58, ROPE = 0xb89a6a, TIN = 0x9aa0a4, CLOTH = [0xe8dcc4, 0xb8523e, 0x3f6a88, 0xd8a040, 0x6a8a5a, 0x8a5a7a];
const V = (x: number, y: number, z: number) => [x, y, z] as const;
type V3 = ReturnType<typeof V>;
/** A round lump squashed to (sx, sy, sz). */
const lump = (b: Bag, [x, y, z]: V3, [sx, sy, sz]: V3, color: number, ry = 0, detail = 1) => b.add(new THREE.IcosahedronGeometry(1, detail).scale(sx, sy, sz).rotateY(ry).translate(x, y, z), color, 0.05);
const ring = (b: Bag, [x, y, z]: V3, R: number, r: number, color: number, flat = false, seg = 14) => { const g = new THREE.TorusGeometry(R, r, 5, seg); if (flat) g.rotateX(Math.PI / 2); b.add(g.translate(x, y, z), color); };
const disc = (b: Bag, x: number, y: number, z: number, rx: number, rz: number, color: number, ry = 0, seg = 11, vary = 0.04) => b.add(new THREE.CylinderGeometry(1, 1, 0.012, seg).scale(rx, 1, rz).rotateY(ry).translate(x, y, z), color, vary);

// --- animals -------------------------------------------------------------------------------------------------------------
const FURS = [0x8a5a36, 0x3a302c, 0xc8a878, 0x9a948c, 0xb8683a];
/** A dog, asleep in a curl, or sat up with its nose toward +z. */
function dog(b: Bag, sat: boolean, fur: number) {
  const dark = shade(fur, 0.7);
  if (!sat) {
    lump(b, V(0, 0.15, 0), V(0.34, 0.16, 0.25), fur); lump(b, V(-0.24, 0.16, 0.08), V(0.17, 0.15, 0.17), fur); lump(b, V(0.26, 0.13, 0.16), V(0.14, 0.11, 0.13), fur);
    lump(b, V(0.17, 0.09, 0.25), V(0.1, 0.06, 0.07), dark); for (const k of [-1, 1]) lump(b, V(0.31 + k * 0.05, 0.19, 0.11 + k * 0.08), V(0.045, 0.09, 0.05), dark);
    b.bar(V(-0.3, 0.08, 0.2), V(0.02, 0.06, 0.33), 0.035, fur); return;
  }
  lump(b, V(0, 0.2, -0.12), V(0.19, 0.2, 0.22), fur); lump(b, V(0, 0.4, 0.04), V(0.15, 0.26, 0.15), fur); lump(b, V(0, 0.68, 0.12), V(0.13, 0.13, 0.14), fur); lump(b, V(0, 0.64, 0.26), V(0.06, 0.055, 0.1), dark);
  for (const k of [-1, 1]) { b.bar(V(k * 0.08, 0.38, 0.12), V(k * 0.08, 0, 0.16), 0.04, fur); lump(b, V(k * 0.11, 0.74, 0.08), V(0.035, 0.09, 0.05), dark); }
  b.bar(V(0, 0.08, -0.3), V(0.16, 0.05, -0.5), 0.035, fur);
}
function cat(b: Bag, fur: number) {
  lump(b, V(0, 0.13, -0.05), V(0.12, 0.13, 0.16), fur); lump(b, V(0, 0.27, 0.04), V(0.085, 0.13, 0.085), fur); lump(b, V(0, 0.42, 0.08), V(0.085, 0.08, 0.08), fur);
  for (const k of [-1, 1]) b.add(new THREE.ConeGeometry(0.03, 0.07, 4).translate(k * 0.05, 0.51, 0.08), fur);
  b.bar(V(0.02, 0.03, -0.2), V(0.18, 0.03, -0.02), 0.025, fur);
}
function hen(b: Bag, i: number) {
  const c = [0xb8683a, 0xe8dcc4, 0x4a3a34][i % 3]!;
  lump(b, V(0, 0.24, 0), V(0.12, 0.12, 0.17), c); lump(b, V(0, 0.38, 0.14), V(0.055, 0.08, 0.055), c); b.add(new THREE.ConeGeometry(0.09, 0.2, 5).rotateX(-0.9).translate(0, 0.36, -0.19), shade(c, 0.75));
  b.box(0, 0.47, 0.14, 0.02, 0.06, 0.07, 0xc83a2e); b.box(0, 0.37, 0.22, 0.025, 0.025, 0.06, 0xe0a030); for (const k of [-1, 1]) b.bar(V(k * 0.04, 0.14, 0), V(k * 0.04, 0, 0.02), 0.01, 0xe0a030, 3);
}
function goat(b: Bag, i: number) {
  const c = [0xe0d4bc, 0x6a5040, 0xb8906a][i % 3]!;
  lump(b, V(0, 0.52, 0), V(0.17, 0.19, 0.34), c); lump(b, V(0, 0.78, 0.36), V(0.08, 0.1, 0.15), c, 0); b.bar(V(0, 0.55, 0.26), V(0, 0.76, 0.34), 0.08, c);
  for (const x of [-0.09, 0.09]) { for (const z of [-0.2, 0.2]) b.bar(V(x, 0.42, z), V(x, 0, z), 0.032, shade(c, 0.8), 4); b.bar(V(x * 0.5, 0.86, 0.32), V(x * 0.9, 1.02, 0.2), 0.02, 0x4a4238, 4); b.box(x * 1.25, 0.8, 0.3, 0.1, 0.03, 0.05, shade(c, 0.8)); }
}

// --- at your feet ------------------------------------------------------------------------------------------------------------
/** Water lying in a dip, and the ground damp just round it. */
function puddle(g: Bags, w: number, earth: number, r: () => number) {
  const a = r() * TAU, b = r() * TAU, long = 1.35 + r() * 0.35;
  const pool = (k: number, y: number) => {
    const q = new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2), p = q.getAttribute("position");
    for (let i = 1; i < p.count; i++) { const t = Math.atan2(p.getZ(i), p.getX(i)), d = w * k * (1 + 0.2 * Math.sin(t * 2 + a) + 0.12 * Math.sin(t * 3 + b)); p.setXYZ(i, Math.cos(t) * d, 0, Math.sin(t) * d * long); }
    return q.translate(0, y, 0);
  };
  g.solid.add(pool(1.13, 0.046), shade(earth, 0.74), 0.03); g.wet.add(pool(1, 0.05), 0x8a959c, 0.03);
}
/** What the wind leaves along each city's ground. */
const DRIFT: Record<number, readonly [number, number] | undefined> = { 1: [0x8a6a44, 0x9a7a4c], 2: [0x2e2a2a, 0x3c3836], 3: [0xd8b078, 0xc89a60], 6: [0xe0c08a, 0xd0a870], 8: [0xb07a3a, 0x9a8a4a], 9: [0xd86a9a, 0xe8903a] };
function foot(g: Bags, t: Put, n: number, i: number, plan: Plan) {
  const s = g.solid, r = mulberry32(i * 57 + n * 1009), cc = CLOTH[i % CLOTH.length]!;
  place(g, t.x, t.y, t.z, t.yaw);
  switch (t.kind) {
    case "puddle": puddle(g, 0.4 + r() * 0.24, earthAt(plan, t.x, t.z, t.y), r); break;
    case "rut": for (const k of [-0.42, 0.42]) for (let j = 0; j < 4; j++) s.box(k + Math.sin(j * 1.3) * 0.03, 0.045, (j - 1.5) * 0.7, 0.1, 0.012, 0.72, n === 6 || n === 1 ? 0xb09a6c : 0x66523a, 0.02); break;
    case "drift": { const [a, b] = DRIFT[n] ?? [0x7a6a4a, 0x8a7a54]; for (let j = 0; j < 26; j++) { const q = r() * TAU, d = Math.sqrt(r()) * 0.85; s.box(Math.cos(q) * d, 0.05 + r() * 0.02, Math.sin(q) * d * 1.4, 0.05 + r() * 0.05, 0.012, 0.1 + r() * 0.1, j % 2 ? a : b, 0.12, r() * 6); } break; }
    case "chalk": for (let j = 0; j < 6; j++) for (const x of j % 3 === 1 ? [-0.24, 0.24] : [0]) { const z = (j - 2.5) * 0.42; for (const k of [-1, 1]) { s.box(x + k * 0.2, 0.05, z, 0.025, 0.01, 0.4, 0xf0ece0, 0); s.box(x, 0.05, z + k * 0.2, 0.4, 0.01, 0.025, 0xf0ece0, 0); } } break;
    case "loose-board": s.add(new THREE.BoxGeometry(0.34, 0.05, 1.5).rotateX(-0.09).translate(0, 0.09, 0), 0xb08a5c); s.box(0, 0.05, 0.72, 0.1, 0.03, 0.03, IRON); break;
    case "bucket": s.cyl(0, 0, 0, 0.18, 0.13, 0.3, TIN, 10); s.cyl(0, 0.24, 0, 0.16, 0.16, 0.02, 0x3a5464, 10); s.add(new THREE.TorusGeometry(0.18, 0.012, 4, 10, Math.PI).translate(0, 0.3, 0), IRON); s.box(0.32, 0.05, 0.1, 0.24, 0.05, 0.14, cc, 0.05, 0.6); break;
    case "rope": for (let j = 0; j < 4; j++) ring(s, V(0, 0.05 + j * 0.06, 0), 0.27 - j * 0.025, 0.035, ROPE, true); s.bar(V(0.27, 0.05, 0), V(0.62, 0.04, 0.3), 0.032, ROPE); break;
    case "basket": s.cyl(0, 0, 0, 0.32, 0.24, 0.3, 0xa87c4a, 11); s.cyl(0, 0.28, 0, 0.345, 0.345, 0.05, 0x8a6236, 11); for (let j = 0; j < 8; j++) g.day.lump(Math.cos(j * 0.9) * 0.18, 0.34 + (j % 3) * 0.03, Math.sin(j * 0.9) * 0.18, 0.09, n === 5 || n === 7 ? [0x8a9aa4, 0xc8603a][j % 2]! : [0xd84a34, 0xe0b040, 0x7a9a3a][(j + i) % 3]!); break;
    case "pots": for (const [x, z, k] of [[0, 0, 1], [0.3, 0.14, 0.7], [-0.08, 0.32, 0.6]] as const) { s.cyl(x, 0, z, 0.17 * k, 0.12 * k, 0.26 * k, 0xb8623e, 9); for (let j = 0; j < 4; j++) lump(s, V(x + Math.cos(j * 1.6) * 0.09 * k, 0.36 * k, z + Math.sin(j * 1.6) * 0.09 * k), V(0.1 * k, 0.13 * k, 0.1 * k), 0x5a8a4a, 0, 0); s.lump(x, 0.5 * k, z, 0.06, [0xe0507a, 0xf0c040, 0xe8e0f0][i % 3]!); } break;
    case "bottles": for (let j = 0; j < 4; j++) { const x = (j - 1.5) * 0.13, z = (j % 2) * 0.12, c = [0x3a6a4a, 0x7a4a2a, 0x4a7a8a][j % 3]!; s.cyl(x, 0, z, 0.045, 0.045, 0.19, c, 7); s.cyl(x, 0.19, z, 0.018, 0.03, 0.09, c, 6); } break;
    case "papers": for (let j = 0; j < 4; j++) s.add(new THREE.BoxGeometry(0.26, 0.012, 0.36).rotateY(r() * 6).translate((r() - 0.5) * 0.7, 0.05 + j * 0.013, (r() - 0.5) * 0.7), 0xe8e0cc, 0.05); s.box(0.1, 0.12, -0.1, 0.32, 0.14, 0.24, 0xdcd2ba); s.box(0.1, 0.13, -0.1, 0.33, 0.02, 0.03, 0x8a5a3a); break;
    case "trap": s.box(0, 0.03, 0, 0.62, 0.06, 0.4, WOOD); for (let j = 0; j < 4; j++) s.add(new THREE.TorusGeometry(0.19, 0.018, 4, 8, Math.PI).rotateY(Math.PI / 2).translate(-0.27 + j * 0.18, 0.06, 0), PALE); for (const [y, z] of [[0.25, 0], [0.18, 0.14], [0.18, -0.14]] as const) s.box(0, y, z, 0.6, 0.02, 0.025, PALE); break;
    case "floats": for (let j = 0; j < 5; j++) lump(s, V(Math.cos(j * 1.3) * 0.2, 0.11 + (j === 4 ? 0.14 : 0), Math.sin(j * 1.3) * 0.2), V(0.12, 0.11, 0.12), [0xe06a2a, 0xe8dcc4, 0x3a7a9a][j % 3]!); break;
    case "axe": s.cyl(0, 0, 0, 0.27, 0.3, 0.42, 0x7a5636, 10); s.cyl(0, 0.41, 0, 0.255, 0.255, 0.02, 0xd8b078, 10); s.bar(V(0, 0.52, 0), V(0.34, 1, 0.1), 0.022, 0xc89a60); s.box(-0.02, 0.5, 0, 0.18, 0.12, 0.04, 0xb8bec4, 0, 0.3); for (let j = 0; j < 8; j++) s.box((r() - 0.5) * 1.1, 0.05, (r() - 0.5) * 1.1, 0.1, 0.02, 0.06, 0xe0bc88, 0.1, r() * 6); break;
    case "stump": s.cyl(0, 0, 0, 0.22, 0.28, 0.34, 0x6a4a30, 9); s.cyl(0, 0.33, 0, 0.2, 0.2, 0.02, 0xd8b078, 9); s.cyl(0.05, 0.35, 0, 0.055, 0.05, 0.1, TIN, 8); break;
    case "fern": for (let j = 0; j < 9; j++) { const a = (j / 9) * TAU; s.add(new THREE.ConeGeometry(0.06, 0.46, 3).rotateZ(-0.95).translate(0.2, 0.17, 0).rotateY(a), shade(0x4a7a3e, 0.85 + r() * 0.35), 0.1); } break;
    case "mushrooms": for (let j = 0; j < 5; j++) { const x = Math.cos(j * 1.4) * 0.16, z = Math.sin(j * 1.4) * 0.16, h = 0.08 + r() * 0.1; s.cyl(x, 0, z, 0.02, 0.028, h, 0xe8dcc4, 6); lump(s, V(x, h, z), V(0.075, 0.045, 0.075), [0xb8502e, 0xc89a50][j % 2]!); } break;
    case "coal": for (let j = 0; j < 12; j++) { const a = r() * TAU, d = r() * 0.36; s.lump(Math.cos(a) * d, 0.05 + (0.36 - d) * 0.3, Math.sin(a) * d, 0.06 + r() * 0.06, 0x221f20, 0.8); } break;
    case "lamp-row": for (let j = 0; j < 3; j++) { const x = (j - 1) * 0.28; s.cyl(x, 0, 0, 0.075, 0.09, 0.08, 0x8a6a2a, 8); g.lamp.cyl(x, 0.08, 0, 0.055, 0.055, 0.12, j === i % 3 ? 0xffc060 : 0x6a5a3a, 7, 0); s.cyl(x, 0.2, 0, 0.03, 0.08, 0.05, 0x8a6a2a, 8); ring(s, V(x, 0.29, 0), 0.05, 0.008, IRON); } break;
    case "boots": for (const k of [-1, 1]) { s.cyl(k * 0.09, 0.05, -0.05, 0.065, 0.06, 0.25, 0x4a3224, 8); lump(s, V(k * 0.09, 0.05, 0.04), V(0.06, 0.055, 0.13), 0x4a3224); } break;
    case "can": s.cyl(0, 0, 0, 0.055, 0.055, 0.14, 0xb84a3a, 8); s.add(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 8).rotateX(Math.PI / 2).translate(0.2, 0.055, 0.1), TIN); s.cyl(-0.18, 0, 0.12, 0.06, 0.06, 0.1, 0xd8a040, 8); break;
    case "tyre": for (let j = 0; j < 2; j++) ring(s, V(j * 0.06, 0.11 + j * 0.2, 0), 0.25, 0.1, 0x242426, true, 14); break;
    case "lizard-box": s.box(0, 0.16, 0, 0.5, 0.32, 0.36, 0xc89a60); for (let j = 0; j < 4; j++) s.box(-0.18 + j * 0.12, 0.17, 0.185, 0.03, 0.2, 0.01, 0x3a2e24, 0); lump(s, V(0.05, 0.35, 0), V(0.05, 0.03, 0.14), 0x5a9a6a, 0.7); s.bar(V(0, 0.34, -0.1), V(-0.12, 0.33, -0.24), 0.015, 0x5a9a6a, 4); break;
    case "stones": for (let j = 0; j < 5; j++) lump(s, V(Math.cos(j * 1.5) * 0.18, 0.08, Math.sin(j * 1.5) * 0.18), V(0.12 + r() * 0.05, 0.09, 0.11), n === 6 ? 0xb0683e : 0x8a8478, r() * 6, 0); break;
    case "geodes": s.box(0, 0.12, 0, 0.6, 0.24, 0.4, 0x8a6440); for (let j = 0; j < 6; j++) { const x = -0.2 + (j % 3) * 0.2, z = j < 3 ? -0.09 : 0.1; lump(s, V(x, 0.27, z), V(0.085, 0.06, 0.08), 0x9a9084); g.wet.lump(x, 0.305, z, 0.05, [0x9a6ad0, 0x5ab0c8, 0xe0a0c0][j % 3]!, 0.5); } break;
    case "marigolds": s.cyl(0, 0, 0, 0.24, 0.2, 0.3, TIN, 10); for (let j = 0; j < 12; j++) { const a = j * 2.4, d = 0.04 + (j / 12) * 0.24; lump(s, V(Math.cos(a) * d, 0.48 - d * 0.5, Math.sin(a) * d), V(0.08, 0.065, 0.08), j % 3 ? 0xf09a28 : 0xe86a20, 0, 0); } for (let j = 0; j < 5; j++) s.box((r() - 0.5) * 0.9, 0.05, (r() - 0.5) * 0.9, 0.05, 0.012, 0.05, 0xf0a030, 0.1, r() * 6); break;
    case "candle": for (const [x, z, h] of [[0, 0, 0.2], [0.14, 0.05, 0.13], [-0.1, 0.12, 0.16]] as const) { s.cyl(x, 0, z, 0.04, 0.045, h, 0xe8dcc0, 7); g.lamp.add(new THREE.ConeGeometry(0.018, 0.07, 5).translate(x, h + 0.04, z), 0xffb050, 0); } break;
    case "jug": lump(s, V(0, 0.16, 0), V(0.14, 0.17, 0.14), 0xa87a50); s.cyl(0, 0.28, 0, 0.045, 0.06, 0.1, 0x7a4a30, 8); s.add(new THREE.TorusGeometry(0.055, 0.015, 4, 8).translate(0.09, 0.3, 0), 0x7a4a30); break;
    case "oar": for (const k of [0, 0.16]) { s.bar(V(-0.95, 0.06 + k * 0.2, k), V(0.75, 0.06 + k * 0.2, k * 2.2), 0.025, PALE); s.box(0.92, 0.06 + k * 0.2, k * 2.3, 0.44, 0.03, 0.16, cc); } break;
    case "shells": for (let j = 0; j < 7; j++) { const x = (r() - 0.5) * 0.7, z = (r() - 0.5) * 0.7; lump(s, V(x, 0.05, z), V(0.055, 0.03, 0.07), [0xf0e4d8, 0xe0b0a0, 0x5a6a8a][j % 3]!, r() * 6, 0); } break;
    case "dog": dog(s, false, FURS[i % FURS.length]!); break;
    case "cat": cat(s, [0x3a3432, 0xd08a48, 0xb8b0a8][i % 3]!); break;
    case "hen": hen(s, i); s.at = s.at.clone().multiply(new THREE.Matrix4().makeRotationY(2.2).setPosition(0.5, 0, 0.24)); hen(s, i + 1); break;
  }
}

// --- in the middle distance -----------------------------------------------------------------------------------------------------
const wheel = (b: Bag, x: number, y: number, z: number, R: number, color = 0x5a4230) => { b.add(new THREE.TorusGeometry(R, 0.04, 5, 16).rotateY(Math.PI / 2).translate(x, y, z), color); for (let j = 0; j < 4; j++) { const a = (j / 4) * Math.PI; b.bar(V(x, y - Math.cos(a) * R, z - Math.sin(a) * R), V(x, y + Math.cos(a) * R, z + Math.sin(a) * R), 0.022, color, 4); } };
const legs = (b: Bag, w: number, d: number, h: number, color = WOOD) => { for (const x of [-w, w]) for (const z of [-d, d]) b.box(x, h / 2, z, 0.07, h, 0.07, color); };
function mid(g: Bags, t: Put, n: number, i: number) {
  const s = g.solid, r = mulberry32(i * 83 + n * 499), cc = CLOTH[(i * 5 + n) % CLOTH.length]!, wares = [[0xd84a34, 0xe0b040], [0x7a9a3a, 0xe8903a], [0xc8a060, 0x8a5a7a]][i % 3]!;
  place(g, t.x, t.y, t.z, t.yaw);
  switch (t.kind) {
    case "handcart": s.box(0, 0.68, 0, 0.95, 0.08, 1.4, PALE); for (const x of [-0.46, 0.46]) { s.box(x, 0.84, 0, 0.05, 0.26, 1.4, cc); wheel(s, x * 1.18, 0.42, -0.1, 0.42); s.bar(V(x, 0.68, 0.7), V(x * 0.8, 0.86, 1.25), 0.03, WOOD); } s.box(0, 0.84, -0.7, 0.95, 0.26, 0.05, cc); s.bar(V(-0.4, 0.86, 1.25), V(0.4, 0.86, 1.25), 0.03, WOOD); s.box(0, 0.32, 0.6, 0.06, 0.64, 0.06, WOOD); for (let j = 0; j < 12; j++) g.day.lump(-0.3 + (j % 4) * 0.2, 0.84 + (j % 3) * 0.05, -0.5 + Math.floor(j / 4) * 0.42, 0.14, wares[j % 2]!); g.night.box(0, 0.92, 0, 0.96, 0.2, 1.42, 0x5e5c4e); break;
    case "barrow": s.box(0, 0.5, 0, 0.62, 0.08, 0.8, n === 2 ? 0x4a4644 : cc); for (const k of [-1, 1]) { s.add(new THREE.BoxGeometry(0.05, 0.28, 0.85).rotateZ(-k * 0.3).translate(k * 0.35, 0.62, 0), cc); s.bar(V(k * 0.24, 0.48, -0.55), V(k * 0.3, 0.6, 1.05), 0.028, WOOD); s.bar(V(k * 0.24, 0.45, 0.3), V(k * 0.28, 0, 0.42), 0.028, WOOD); } wheel(s, 0, 0.24, -0.58, 0.24); for (let j = 0; j < 7; j++) s.lump((r() - 0.5) * 0.4, 0.62, (r() - 0.5) * 0.6, 0.15, n === 2 ? 0x242122 : n === 8 ? 0x9a9284 : 0xc8a060); break;
    case "sawhorse": case "sawbuck": {
      const log = t.kind === "sawbuck";
      for (const x of [-0.55, 0.55]) for (const k of [-1, 1]) s.bar(V(x, 0, k * 0.34), V(x, log ? 1 : 0.7, log ? -k * 0.24 : k * 0.05), 0.04, WOOD);
      if (log) { s.add(new THREE.CylinderGeometry(0.2, 0.2, 1.9, 10).rotateZ(Math.PI / 2).translate(0, 0.86, 0), 0x7a5636); for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 10).rotateZ(Math.PI / 2).translate(k * 0.955, 0.86, 0), 0xd8b078); for (let j = 0; j < 5; j++) s.add(new THREE.CylinderGeometry(0.17, 0.17, 0.36, 8).rotateX(Math.PI / 2 + (j % 2) * 0.2).translate(-1 - (j % 3) * 0.2, 0.17 + (j > 2 ? 0.3 : 0), -0.4 + (j % 2) * 0.3), 0x8a6440); }
      else { s.box(0, 0.74, 0, 1.7, 0.06, 0.32, 0xd0a870); s.box(-0.1, 0.8, 0.02, 1.5, 0.05, 0.22, 0xc89a60); }
      disc(s, 0.2, 0.05, 0.3, 0.55, 0.4, 0xe0bc88); s.add(new THREE.BoxGeometry(0.03, 0.14, 0.62).rotateX(-0.25).translate(0.3, log ? 1.1 : 0.9, 0.2), 0xb8bec4); break;
    }
    case "ladder": { // a ladder on two poles, and the thing it is there for: a broken lamp, half painted
      s.cyl(0, 0, -0.32, 0.07, 0.09, 3.4, 0x5a5650, 7); s.box(0.22, 3.2, -0.32, 0.5, 0.06, 0.06, IRON); s.box(0.42, 3, -0.32, 0.2, 0.28, 0.2, 0x4a4a4e); g.lamp.box(0.42, 3, -0.2, 0.12, 0.18, 0.02, 0x8a6a3a, 0);
      for (const k of [-1, 1]) s.bar(V(k * 0.24, 0, 0.42), V(k * 0.2, 2.9, -0.2), 0.03, PALE); for (let j = 1; j < 8; j++) s.box(0, j * 0.36, 0.42 - j * 0.077, 0.46, 0.04, 0.04, PALE);
      s.cyl(0.62, 0, 0.1, 0.13, 0.11, 0.24, TIN, 9); s.cyl(0.62, 0.22, 0.1, 0.115, 0.115, 0.02, cc, 9); s.box(-0.6, 0.12, 0, 0.44, 0.24, 0.24, 0xa83a2e); break;
    }
    case "net-rack": for (const x of [-0.95, 0.95]) { s.box(x, 0.85, 0, 0.08, 1.7, 0.08, WOOD); s.bar(V(x, 0.05, -0.4), V(x, 0.9, 0), 0.03, WOOD); } s.bar(V(-1.05, 1.66, 0), V(1.05, 1.66, 0), 0.04, WOOD); for (let j = 0; j < 11; j++) s.bar(V(-0.9 + j * 0.18, 1.64, 0.03), V(-0.85 + j * 0.17, 0.28 + Math.sin(j) * 0.1, 0.14), 0.011, 0x4a7a78, 3); for (let j = 0; j < 6; j++) s.bar(V(-0.92, 1.5 - j * 0.21, 0.05), V(0.9, 1.44 - j * 0.21, 0.08), 0.011, 0x4a7a78, 3); for (let j = 0; j < 5; j++) lump(s, V(-0.8 + j * 0.4, 1.68, 0.06), V(0.08, 0.06, 0.06), 0xe06a2a, 0, 0); break;
    case "traps": for (let j = 0; j < 6; j++) { const y = j < 3 ? 0.02 : j < 5 ? 0.36 : 0.7, x = [-0.52, 0, 0.52, -0.26, 0.26, 0][j]!; s.box(x, y + 0.03, 0, 0.48, 0.05, 0.72, WOOD); for (const z of [-0.33, 0, 0.33]) s.add(new THREE.TorusGeometry(0.22, 0.02, 4, 8, Math.PI).translate(x, y + 0.05, z), PALE); for (const k of [-0.15, 0, 0.15]) s.box(x + k, y + (k ? 0.22 : 0.28), 0, 0.025, 0.02, 0.7, PALE); } s.bar(V(0.6, 0.05, 0.4), V(0.85, 0.05, 0.1), 0.03, ROPE); lump(s, V(0.72, 0.12, 0.42), V(0.11, 0.11, 0.15), 0xe0602a); break;
    case "trestle": case "tins": {
      if (t.kind === "tins") { for (let j = 0; j < 9; j++) { const y = j < 4 ? 0 : j < 7 ? 0.42 : 0.84, x = [-0.45, -0.15, 0.15, 0.45, -0.3, 0, 0.3, -0.15, 0.15][j]!; s.cyl(x, y, (j % 2) * 0.06, 0.145, 0.145, 0.4, [cc, 0xd8c8a0, TIN][j % 3]!, 9); } s.box(0, 0.02, 0, 1.3, 0.05, 0.6, WOOD); break; }
      legs(s, 0.75, 0.3, 0.78); s.box(0, 0.8, 0, 1.8, 0.06, 0.8, PALE); s.box(0, 0.68, 0.4, 1.8, 0.24, 0.02, cc); for (let j = 0; j < 9; j++) { const x = -0.7 + (j % 5) * 0.35, z = j < 5 ? -0.16 : 0.16; if (n === 9) lump(g.day, V(x, 0.93, z), V(0.12, 0.1, 0.12), [0xe8d0b0, 0xc88a50, 0xe8a0b0][j % 3]!); else if (n === 7) { g.day.box(x, 0.86, z, 0.28, 0.05, 0.12, 0xb8c0c0); g.day.lump(x + 0.12, 0.88, z, 0.06, 0xc8502e); } else g.day.box(x, 0.91, z, 0.2, 0.16, 0.16, wares[j % 2]!, 0.1, j); } g.night.box(0, 0.87, 0, 1.84, 0.1, 0.84, 0x5e5c4e); break;
    }
    case "brazier": for (let j = 0; j < 3; j++) { const a = (j / 3) * TAU; s.bar(V(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32), V(Math.cos(a) * 0.16, 0.6, Math.sin(a) * 0.16), 0.025, IRON); } s.cyl(0, 0.52, 0, 0.36, 0.24, 0.26, 0x3a3634, 10); for (let j = 0; j < 7; j++) g.lamp.lump(Math.cos(j) * 0.18, 0.8, Math.sin(j) * 0.18, 0.09, [0xff7a28, 0xffb040, 0xd84a1a][j % 3]!); s.add(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 10).translate(0, 0.9, 0), 0x4a4644); for (let j = 0; j < 4; j++) s.box(-0.14 + j * 0.09, 0.94, 0, 0.06, 0.05, 0.26, 0xb87a40); break;
    case "coal-heap": for (let j = 0; j < 34; j++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.95; s.lump(Math.cos(a) * d, (0.95 - d) * 0.75, Math.sin(a) * d, 0.16 + r() * 0.12, 0x232021, 0.85, 0, 0.2); } s.bar(V(0.5, 0.4, 0.5), V(0.75, 1.35, 0.75), 0.022, PALE); s.box(0.45, 0.32, 0.42, 0.24, 0.3, 0.03, 0x6a6e72, 0, 0.7); break;
    case "grindstone": for (const x of [-0.18, 0.18]) for (const k of [-1, 1]) s.bar(V(x, 0, k * 0.36), V(x, 0.8, 0), 0.035, WOOD); s.add(new THREE.CylinderGeometry(0.36, 0.36, 0.13, 18).rotateZ(Math.PI / 2).translate(0, 0.8, 0), 0xa8a49a); s.bar(V(-0.18, 0.8, 0), V(0.34, 0.8, 0), 0.022, IRON); s.bar(V(0.34, 0.8, 0), V(0.34, 0.6, 0.1), 0.018, IRON); s.box(0, 0.3, 0, 0.24, 0.14, 0.6, 0x4a3a2c); break;
    case "upturned": { for (const z of [-0.8, 0.8]) { for (const k of [-1, 1]) s.bar(V(k * 0.6, 0, z), V(k * 0.4, 0.6, z), 0.045, WOOD); s.box(0, 0.6, z, 1.1, 0.08, 0.1, WOOD); } for (const [w, h, y] of [[0.64, 0.3, 0.6], [0.55, 0.42, 0.68], [0.42, 0.5, 0.76], [0.24, 0.52, 0.82]] as const) s.add(new THREE.SphereGeometry(1, 10, 4, 0, TAU, 0, Math.PI / 2).scale(w * 0.86, h, 1.35 + w * 0.6).translate(0, y, 0), w === 0.64 ? 0xe8dcc4 : shade(cc, w === 0.55 ? 0.8 : w === 0.42 ? 0.62 : 0.72)); s.bar(V(0, 1.33, -0.95), V(0, 1.33, 0.95), 0.045, 0xe8dcc4); for (let j = 0; j < 3; j++) s.box(0.42, 0.95 - j * 0.1, -0.3 + j * 0.4, 0.04, 0.12, 0.7, 0x4a3a30, 0.1); s.cyl(0.95, 0, 0.7, 0.13, 0.12, 0.26, 0x1e1c1c, 9); break; }
    case "anchor": s.add(new THREE.BoxGeometry(0.12, 1.7, 0.1).rotateZ(1.05).translate(0, 0.52, 0), 0x3a4448); s.add(new THREE.TorusGeometry(0.55, 0.08, 6, 12, Math.PI).rotateZ(1.05 + Math.PI).translate(0.45, 0.28, 0), 0x3a4448); ring(s, V(-0.8, 0.98, 0), 0.14, 0.03, 0x3a4448); s.box(-0.5, 0.8, 0, 0.1, 0.1, 0.9, 0x5a4230); for (let j = 0; j < 8; j++) ring(s, V(-0.86 + j * 0.11, 0.06, 0.24 + Math.sin(j) * 0.13), 0.07, 0.02, 0x5a4a44, j % 2 === 0, 8); break;
    case "winch": for (const x of [-0.45, 0.45]) { s.box(x, 0.42, 0, 0.08, 0.84, 0.5, WOOD); wheel(s, x * 1.24, 0.62, 0, 0.3, IRON); } s.add(new THREE.CylinderGeometry(0.2, 0.2, 0.86, 10).rotateZ(Math.PI / 2).translate(0, 0.62, 0), ROPE); for (let j = 0; j < 7; j++) s.add(new THREE.TorusGeometry(0.21, 0.02, 4, 10).rotateY(Math.PI / 2).translate(-0.33 + j * 0.11, 0.62, 0), shade(ROPE, 0.8)); s.bar(V(0.1, 0.45, 0.16), V(0.3, 0.05, 0.85), 0.03, ROPE); break;
    case "spool": s.add(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 14).rotateZ(Math.PI / 2).translate(-0.34, 0.62, 0), PALE); s.add(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 14).rotateZ(Math.PI / 2).translate(0.34, 0.62, 0), PALE); s.add(new THREE.CylinderGeometry(0.4, 0.4, 0.62, 12).rotateZ(Math.PI / 2).translate(0, 0.62, 0), n === 2 ? 0x4a4c50 : ROPE); for (const k of [-1, 1]) s.box(k * 0.39, 0.62, 0, 0.02, 0.9, 0.12, WOOD); s.box(0, 0.06, 0.5, 0.5, 0.12, 0.14, WOOD); break;
    case "jalopy": disc(s, 0.4, 0.05, 1.9, 0.5, 0.3, 0x2e2a28); place(g, t.x, t.y, t.z, t.yaw + Math.PI); pickup(g, 0x6a9aa0, true); break; // its bonnet toward whoever is mending it
    case "cooler": s.box(0, 0.46, 0, 1, 0.76, 0.6, 0xc83a30, 0.02); s.box(0, 0.88, 0, 1.05, 0.08, 0.65, 0xe8e0d0); s.box(0, 0.5, 0.31, 0.7, 0.22, 0.02, 0xe8e0d0); legs(s, 0.42, 0.22, 0.12, IRON); for (let j = 0; j < 4; j++) s.cyl(-0.3 + j * 0.2, 0.92, 0.05 * (j % 2), 0.04, 0.045, 0.2, [0x3a8a5a, 0x8a4a2a][j % 2]!, 7); break;
    case "goat-pen": { const R = 1.75; for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU + 0.2, b = ((j + 1) / 8) * TAU + 0.2, p = V(Math.cos(a) * R, 0, Math.sin(a) * R), q = V(Math.cos(b) * R, 0, Math.sin(b) * R); s.box(p[0], 0.5, p[2], 0.1, 1, 0.1, 0x8a7050); for (const y of [0.4, 0.8]) s.bar(V(p[0], y, p[2]), V(q[0], y, q[2]), 0.035, 0x9a8060); } s.box(-0.7, 0.14, -0.8, 0.8, 0.28, 0.3, 0x6a7074);
      // by day they stand about; after dark all four are pressed into one side, looking the same way, and one collar lies by itself
      const stand = (b: Bag, l: readonly V3[]) => { const was = b.at; l.forEach(([x, z, a], j) => { b.at = was.clone().multiply(new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, z)); goat(b, j + i); }); b.at = was; };
      stand(g.day, [V(-0.7, -0.4, 2.8), V(0.5, 0.6, 0.6), V(0.7, -0.6, -1), V(-0.4, 0.8, 4.4)]); stand(g.night, [V(-0.95, -0.42, 1.5), V(-1, 0.02, 1.62), V(-0.95, 0.46, 1.5), V(-0.5, 0.22, 1.58)]);
      const night = g.night; ring(night, V(0.7, 0.07, -0.3), 0.12, 0.022, 0xa83a2e, true); lump(night, V(0.83, 0.07, -0.26), V(0.05, 0.06, 0.05), 0xd8b050); night.bar(V(0.6, 0.06, -0.36), V(0.1, 0.05, -0.9), 0.015, ROPE); break; }
    case "gumbo": for (let j = 0; j < 7; j++) { const a = (j / 7) * TAU; lump(s, V(Math.cos(a) * 0.45, 0.1, Math.sin(a) * 0.45), V(0.14, 0.11, 0.13), 0x7a7468, a, 0); } for (let j = 0; j < 5; j++) g.lamp.add(new THREE.ConeGeometry(0.09, 0.32, 5).translate(Math.cos(j * 1.3) * 0.2, 0.2, Math.sin(j * 1.3) * 0.2), [0xff7a28, 0xffb040][j % 2]!, 0); lump(s, V(0, 0.62, 0), V(0.42, 0.34, 0.42), 0x2a2828); s.add(new THREE.CylinderGeometry(0.37, 0.37, 0.03, 14).translate(0, 0.88, 0), 0x8a4a24); ring(s, V(0, 0.89, 0), 0.38, 0.035, 0x343230, true); for (let j = 0; j < 5; j++) lump(s, V(Math.cos(j * 2) * 0.2, 0.9, Math.sin(j * 2) * 0.2), V(0.06, 0.03, 0.05), [0xd8502e, 0x6a8a3a][j % 2]!, 0, 0); s.bar(V(0.1, 0.8, 0.1), V(0.2, 1.35, 0.5), 0.02, PALE); break;
    case "quilt-frame": case "loom": { const w = t.kind === "loom" ? 0.62 : 0.95; for (const x of [-w, w]) { s.box(x, 0.6, 0, 0.07, 1.2, 0.07, WOOD); s.box(x, 0.03, 0, 0.07, 0.06, 0.7, WOOD); } const rows = t.kind === "loom" ? 9 : 4, cols = t.kind === "loom" ? 1 : 7; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) s.box(((x + 0.5) / cols - 0.5) * w * 1.86, 0.42 + ((y + 0.5) / rows) * 0.85, 0, (w * 1.84) / cols, 0.84 / rows, 0.035, CLOTH[(x * 2 + y * 3 + (x * y) % 2) % CLOTH.length]!, 0.05); for (const y of [0.4, 1.3]) s.bar(V(-w - 0.08, y, 0), V(w + 0.08, y, 0), 0.035, PALE); s.box(0.3, 0.12, 0.4, 0.34, 0.2, 0.26, 0xa87c4a); break; }
    case "oven": s.cyl(0, 0, 0, 0.82, 0.88, 0.5, 0xb89a78, 12); s.add(new THREE.SphereGeometry(0.76, 13, 7, 0, TAU, 0, Math.PI / 2).translate(0, 0.5, 0), 0xc87a4e); s.add(new THREE.CylinderGeometry(0.27, 0.27, 0.12, 12, 1, false, 0, TAU).rotateX(Math.PI / 2).translate(0, 0.76, 0.7), 0x2a1a14); g.lamp.add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12).rotateX(Math.PI / 2).translate(0, 0.73, 0.77), 0xff8a30, 0); s.cyl(0, 1.2, -0.3, 0.1, 0.13, 0.5, 0xa86440, 8); for (let j = 0; j < 4; j++) lump(s, V(-0.4 + j * 0.27, 0.55, 0.82), V(0.1, 0.06, 0.08), 0xd8a060, 0, 0); break;
    case "flower-cart": s.box(0, 0.6, 0, 1.5, 0.1, 0.85, 0x3a7a8a); for (const x of [-0.8, 0.8]) wheel(s, x, 0.4, 0, 0.4, 0xc84a5a); for (let j = 0; j < 21; j++) { const x = -0.62 + (j % 7) * 0.205, z = -0.26 + Math.floor(j / 7) * 0.27, h = 0.9 + (2 - Math.floor(j / 7)) * 0.13; s.cyl(x, 0.65, z, 0.05, 0.04, h - 0.75, TIN, 6); lump(s, V(x, h, z), V(0.115, 0.1, 0.115), [0xf09a28, 0xe8508a, 0xf0e4d0, 0xd83a3a][(j * 3 + i) % 4]!, 0, 0); } for (const x of [-0.7, 0.7]) s.box(x, 1.2, -0.4, 0.05, 1.3, 0.05, 0x3a7a8a); s.add(new THREE.BoxGeometry(1.7, 0.05, 1).rotateX(0.2).translate(0, 1.88, -0.1), 0xf0d060); break;
    case "telescope": s.cyl(0, 0, 0, 0.09, 0.17, 1.1, 0x5a7a7e, 9); s.box(0, 1.14, 0, 0.2, 0.2, 0.14, 0x8aa4a8); s.add(new THREE.CylinderGeometry(0.1, 0.13, 0.66, 10).rotateX(1.35).translate(0, 1.36, -0.06), 0x8aa4a8); s.box(0, 0.1, 0.34, 0.4, 0.2, 0.26, STEP); break;
    case "notice": for (const x of [-0.55, 0.55]) s.box(x, 0.85, 0, 0.09, 1.7, 0.09, WOOD); s.box(0, 1.2, 0, 1.2, 0.85, 0.06, PALE); s.add(new THREE.BoxGeometry(1.4, 0.05, 0.36).rotateX(0.25).translate(0, 1.7, 0), 0x5a4a40); for (let j = 0; j < 6; j++) for (const k of [-1, 1]) s.box(-0.4 + (j % 3) * 0.38 + (r() - 0.5) * 0.08, 1.38 - Math.floor(j / 3) * 0.36, k * 0.036, 0.24, 0.29, 0.012, j === i % 6 ? 0xd8a040 : 0xece4d0, 0.04); break;
    case "bike": for (const z of [-0.52, 0.52]) { ring(s, V(0, 0.34, z), 0.001, 0.001, IRON, false, 3); s.add(new THREE.TorusGeometry(0.33, 0.025, 5, 18).rotateY(Math.PI / 2).translate(0, 0.34, z), 0x242426); } for (const [a, b] of [[V(0, 0.34, -0.52), V(0, 0.78, -0.2)], [V(0, 0.78, -0.2), V(0, 0.8, 0.38)], [V(0, 0.8, 0.38), V(0, 0.34, 0.52)], [V(0, 0.34, -0.52), V(0, 0.32, 0)], [V(0, 0.32, 0), V(0, 0.8, 0.38)], [V(0, 0.32, 0), V(0, 0.88, -0.24)]] as const) s.bar(a, b, 0.022, cc); s.bar(V(-0.24, 1, 0.32), V(0.24, 1, 0.32), 0.018, IRON); s.bar(V(0, 0.8, 0.38), V(0, 1, 0.32), 0.018, IRON); s.box(0, 0.92, -0.24, 0.13, 0.06, 0.24, 0x3a2a22); s.box(0, 0.88, 0.62, 0.34, 0.24, 0.24, 0xa87c4a); s.bar(V(0, 0.32, 0), V(0.3, 0, 0), 0.015, IRON); break;
    case "drum": s.cyl(0, 0, 0, 0.3, 0.3, 0.86, cc, 12); for (const y of [0.02, 0.28, 0.56, 0.83]) s.cyl(0, y, 0, 0.312, 0.312, 0.03, shade(cc, 0.6), 12); s.cyl(0.08, 0.88, 0, 0.09, 0.09, 0.11, TIN, 8); s.box(-0.1, 0.89, 0.08, 0.2, 0.05, 0.14, 0xe8e0cc, 0.05, 0.5); break;
  }
}
const STEP = 0x8a6440;
function afloat(g: Bags, t: Put, i: number) {
  const s = g.solid, cc = CLOTH[(i + 1) % CLOTH.length]!; place(g, t.x, t.y, t.z, t.yaw);
  if (t.kind === "raft") { for (let j = 0; j < 5; j++) s.add(new THREE.CylinderGeometry(0.26, 0.26, 3.2 - (j % 2) * 0.4, 8).rotateX(Math.PI / 2).translate(-1 + j * 0.5, 0.06, (j % 3) * 0.12), 0x7a5636, 0.14); for (const z of [-1, 1]) s.box(0, 0.33, z, 2.4, 0.06, 0.14, PALE); s.bar(V(0.6, 0.35, -0.8), V(0.9, 0.35, 1.3), 0.03, 0xc89a60); }
  else if (t.kind === "buoy") { s.cyl(0, -0.2, 0, 0.55, 0.42, 0.55, 0xc84a3a, 12); s.cyl(0, 0.35, 0, 0.1, 0.42, 1, 0xe8dcc4, 8); g.lamp.lump(0, 1.45, 0, 0.13, 0xffb050, 1, 1); }
  else { s.add(new THREE.CylinderGeometry(0.62, 0.38, 0.5, 10).scale(1, 1, 2.4).translate(0, 0.14, 0), cc); s.add(new THREE.CylinderGeometry(0.52, 0.52, 0.03, 10).scale(1, 1, 2.3).translate(0, 0.39, 0), 0x4a3626); for (const z of [-0.6, 0.4]) s.box(0, 0.44, z, 1, 0.06, 0.24, PALE); s.bar(V(-0.4, 0.5, -0.9), V(0.3, 0.52, 1.1), 0.025, PALE); }
}

// --- overhead -------------------------------------------------------------------------------------------------------------------------
const FLAG = [[0xc84a3a, 0xe8dcc4, 0x3a6a88], [0xd8a040, 0x4a8a7a, 0xc84a3a]] as const, PAPEL = [0xe8508a, 0x3aa0a8, 0xf0a030, 0x8a5ab0, 0x7ab04a];
function overhead(g: Bags, t: Span, n: number, i: number) {
  const s = g.solid, r = mulberry32(i * 71 + n * 311), len = Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z), wood = n !== 6 && n !== 5;
  // the frame: x along the line, from its first end at x = 0
  place(g, t.a.x, 0, t.a.z, Math.atan2(-(t.b.z - t.a.z), t.b.x - t.a.x));
  const y = (u: number) => lerp(t.a.y, t.b.y, u) - t.sag * 4 * u * (1 - u), at = (u: number) => V(u * len, y(u), 0), line = (r2: number, c: number, off = 0) => { const k = Math.max(4, Math.round(len / 1.1)); for (let j = 0; j < k; j++) { const p = at(j / k), q = at((j + 1) / k); s.bar(V(p[0], p[1] + off, 0), V(q[0], q[1] + off, 0), r2, c, 4); } };
  for (const e of [0, 1] as const) if (t.posts[e]) { const x = e * len, top = e ? t.b.y : t.a.y; if (top - t.feet[e] > 6.5) { s.cyl(x, t.feet[e] - 0.1, 0, 0.09, 0.14, top - t.feet[e] + 0.6, 0x5e4a3a, 8); for (const y of [0, -0.55]) { s.box(x, top + y, 0, 0.1, 0.11, 1.5, 0x6a5442); for (const k of [-0.62, -0.38, 0, 0.38, 0.62]) s.cyl(x, top + y + 0.05, k, 0.025, 0.035, 0.1, 0x9ac0b4, 6); } continue; } s.cyl(x, t.feet[e] - 0.1, 0, 0.055, 0.085, top - t.feet[e] + 0.35, wood ? WOOD : 0x6a6e72, 7); if (t.kind === "wire") { s.box(x, top, 0, 0.08, 0.09, 1, WOOD); } else s.lump(x, top + 0.3, 0, 0.085, wood ? PALE : TIN); }
  const each = (gap: number, f: (u: number, j: number) => void) => { const k = Math.max(1, Math.floor((len - 0.8) / gap)); for (let j = 0; j < k; j++) f((0.4 + ((j + 0.5) * (len - 0.8)) / k) / len, j); };
  switch (t.kind) {
    case "wash": case "black-wash": case "quilts": {
      line(0.014, 0xd8ccb0); const b = g.day;
      each(t.kind === "quilts" ? 1.9 : 0.85, (u, j) => {
        const [x, h] = at(u);
        s.box(x - 0.16, h + 0.02, 0, 0.025, 0.09, 0.05, PALE); s.box(x + 0.16, h + 0.02, 0, 0.025, 0.09, 0.05, PALE); // the pegs stay out all night
        if (t.kind === "quilts") { for (let a = 0; a < 5; a++) for (let c = 0; c < 4; c++) b.box(x - 0.62 + a * 0.31, h - 0.17 - c * 0.31, Math.sin(a + j) * 0.03, 0.31, 0.31, 0.025, (a + c) % 2 ? 0xe8dcc4 : CLOTH[(a * c + j + i) % CLOTH.length]!, 0.05); return; }
        const c = t.kind === "black-wash" ? [0x5a5654, 0x8a8480, 0x44403e, 0xa09890][Math.floor(r() * 4)]! : n === 3 ? [0xb83a30, 0xb83a30, 0xd8c8a8][j % 3]! : CLOTH[Math.floor(r() * CLOTH.length)]!, kind = Math.floor(r() * 4), sway = (r() - 0.5) * 0.16;
        if (kind === 0) { b.add(new THREE.BoxGeometry(0.5, 0.56, 0.03).rotateX(sway).translate(x, h - 0.3, 0), c); for (const k of [-1, 1]) b.add(new THREE.BoxGeometry(0.17, 0.4, 0.03).rotateZ(k * 0.45).rotateX(sway).translate(x + k * 0.3, h - 0.24, 0), c); }
        else if (kind === 1) for (const k of [-1, 1]) b.add(new THREE.BoxGeometry(0.17, 0.8, 0.03).rotateX(sway).translate(x + k * 0.1, h - 0.41, 0), c);
        else if (kind === 2) b.add(new THREE.BoxGeometry(0.66, 0.85, 0.025).rotateX(sway).translate(x, h - 0.43, 0), t.kind === "wash" ? 0xe8e4d8 : 0x9a948c);
        else for (const k of [-1, 0, 1]) { b.box(x + k * 0.17, h - 0.17, 0, 0.09, 0.3, 0.025, shade(c, 1 + k * 0.1)); b.box(x + k * 0.17 + 0.035, h - 0.32, 0, 0.15, 0.08, 0.025, shade(c, 1 + k * 0.1)); }
      }); break;
    }
    case "flags": line(0.012, 0xe0d4b8); each(0.44, (u, j) => { const [x, h] = at(u); s.add(new THREE.ConeGeometry(0.17, 0.36, 3).scale(1, 1, 0.08).rotateX(Math.PI).translate(x, h - 0.17, 0), FLAG[i % 2]![j % 3]!, 0.03); }); break;
    case "signal": line(0.014, 0xe0d4b8); each(0.66, (u, j) => { const [x, h] = at(u), a = [0xd8b030, 0xc83a30, 0x2a4a8a, 0xf0ece0][(j + i) % 4]!, b = [0x2a4a8a, 0xf0ece0, 0xc83a30, 0x222226][(j * 3 + i) % 4]!; if (j % 3 === 0) for (const k of [0, 1]) s.box(x - 0.12 + k * 0.24, h - 0.22, 0, 0.24, 0.4, 0.02, k ? a : b); else if (j % 3 === 1) { s.box(x, h - 0.22, 0, 0.48, 0.4, 0.02, a); s.box(x, h - 0.22, 0, 0.2, 0.17, 0.03, b); } else for (const k of [0, 1, 2]) s.box(x, h - 0.09 - k * 0.133, 0, 0.48, 0.133, 0.02, k === 1 ? a : b); }); break;
    case "papel": line(0.01, 0xe8dcc4); each(0.6, (u, j) => { const [x, h] = at(u), c = PAPEL[(j + i * 2) % 5]!; s.box(x, h - 0.06, 0, 0.54, 0.09, 0.012, c); for (const k of [-0.22, 0, 0.22]) s.box(x + k, h - 0.24, 0, 0.08, 0.3, 0.012, c); for (const k of [-0.11, 0.11]) s.box(x + k, h - 0.22 - (k > 0 ? 0.08 : 0), 0, 0.16, 0.07, 0.012, c); s.box(x, h - 0.38, 0, 0.54, 0.06, 0.012, c); for (let a = 0; a < 5; a++) s.add(new THREE.ConeGeometry(0.055, 0.1, 3).scale(1, 1, 0.1).rotateX(Math.PI).translate(x - 0.216 + a * 0.108, h - 0.45, 0), c); }); break;
    case "bulbs": line(0.014, 0x2a2826); each(0.72, (u, j) => { const [x, h] = at(u); s.cyl(x, h - 0.09, 0, 0.03, 0.03, 0.08, IRON, 5); g.lamp.lump(x, h - 0.15, 0, 0.075, n === 6 ? [0xff8a5a, 0x7ae0d0, 0xffe0a0][j % 3]! : 0xffd890, 1.2, 0, 0); }); break;
    case "lanterns": line(0.014, ROPE); each(1.7, (u, j) => { const [x, h] = at(u); s.bar(V(x, h, 0), V(x, h - 0.2, 0), 0.01, IRON, 3); if (n === 9) { g.lamp.add(new THREE.SphereGeometry(0.2, 9, 6).scale(1, 1.15, 1).translate(x, h - 0.42, 0), [0xff9a4a, 0xffd070, 0xff7a7a][j % 3]!, 0); s.cyl(x, h - 0.22, 0, 0.09, 0.09, 0.03, IRON, 7); } else { g.lamp.box(x, h - 0.38, 0, 0.17, 0.24, 0.17, 0xffc870, 0); s.box(x, h - 0.24, 0, 0.24, 0.05, 0.24, IRON); s.box(x, h - 0.52, 0, 0.22, 0.04, 0.22, IRON); for (const k of [-1, 1]) for (const m of [-1, 1]) s.box(x + k * 0.09, h - 0.38, m * 0.09, 0.025, 0.26, 0.025, IRON); } }); break;
    case "wire": for (const k of [-0.38, 0, 0.38]) { const was = s.at; s.at = was.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, k)); line(0.011, 0x222224, 0.09); s.at = was; } if (i % 2 === 0) each(3.4, (u, j) => { const [x, h] = at(u); lump(g.day, V(x, h + 0.2, j % 2 ? 0.38 : -0.38), V(0.06, 0.08, 0.1), 0x2a2a30); lump(g.day, V(x, h + 0.29, (j % 2 ? 0.38 : -0.38) + 0.05), V(0.045, 0.045, 0.05), 0x2a2a30, 0, 0); }); break;
    case "nets": line(0.02, ROPE); { const k = Math.max(4, Math.round(len / 0.34)); for (let j = 0; j < k; j++) { const p = at(j / k), q = at((j + 1) / k), d = 0.34 + 0.3 * Math.sin((j / k) * Math.PI * 3) ** 2, d2 = 0.34 + 0.3 * Math.sin(((j + 1) / k) * Math.PI * 3) ** 2; s.bar(p, V(q[0], q[1] - d2, 0), 0.01, 0x4a7a78, 3); s.bar(V(p[0], p[1] - d, 0), q, 0.01, 0x4a7a78, 3); s.bar(V(p[0], p[1] - d, 0), V(q[0], q[1] - d2, 0), 0.012, 0x4a7a78, 3); } } each(1.3, (u, j) => { const [x, h] = at(u); lump(s, V(x, h - 0.02, 0), V(0.11, 0.09, 0.09), [0xe06a2a, 0xe8dcc4][j % 2]!, 0, 0); }); break;
    case "fish": line(0.014, ROPE); each(0.42, (u, j) => { const [x, h] = at(u); lump(s, V(x, h - 0.26, 0), V(0.05, 0.2, 0.09), [0xa8b0b0, 0xb89a78][j % 2]!, r() * 2, 0); s.add(new THREE.ConeGeometry(0.08, 0.13, 3).scale(1, 1, 0.3).translate(x, h - 0.06, 0), 0x8a9294); }); break;
    case "ropes": line(0.03, ROPE); if (n === 4) each(1.2, (u) => { const [x, h] = at(u), d = 0.3 + r() * 0.5; for (let a = 0; a < 4; a++) s.add(new THREE.ConeGeometry(0.05, d, 3).rotateX(Math.PI).translate(x + (a - 1.5) * 0.09, h - d / 2, 0), 0x6a8a4a, 0.14); }); else { const [x, h] = at(0.5); s.box(x, h - 0.26, 0, 0.2, 0.36, 0.16, 0x8a5a36); s.add(new THREE.TorusGeometry(0.11, 0.03, 5, 10).translate(x, h - 0.26, 0.1), IRON); s.bar(V(x, h - 0.44, 0), V(x, h - 0.85, 0), 0.022, ROPE); s.add(new THREE.TorusGeometry(0.1, 0.026, 5, 9, 4.4).translate(x, h - 0.95, 0), IRON); for (const u of [0.22, 0.78]) { const [a, b] = at(u); s.add(new THREE.TorusGeometry(0.12, 0.028, 5, 10).translate(a, b - 0.12, 0), ROPE); } } break;
    case "herbs": line(0.014, ROPE); each(0.6, (u, j) => { const [x, h] = at(u), c = n === 7 ? [0xc8402e, 0x8a9a4a, 0xd8a040][j % 3]! : n === 8 ? [0xd8a040, 0x8a5a2a, 0xb8482e][j % 3]! : [0x5a7a44, 0x8a6aa0, 0x7a8a4a][j % 3]!; for (let a = 0; a < 5; a++) s.add(new THREE.ConeGeometry(0.045, 0.36, 4).rotateX(Math.PI).rotateZ((a - 2) * 0.16).translate(x + (a - 2) * 0.035, h - 0.24, 0), c, 0.14); s.cyl(x, h - 0.1, 0, 0.03, 0.05, 0.07, ROPE, 5); }); break;
  }
}

/** Everything of the street's that stays still, into the city's bags. */
export function dressStreets(g: Bags, c: City, life: Life) {
  const light: Bags = { ...g, solid: g.small };
  life.feet.forEach((t, i) => foot(light, t, c.n, i, c.plan)); life.mids.forEach((t, i) => mid(g, t, c.n, i)); life.afloat.forEach((t, i) => afloat(g, t, i)); life.spans.forEach((t, i) => overhead(light, t, c.n, i));
  for (const t of life.reacts) if (t.kind === "radio") { place(g, t.x, t.y, t.z, t.yaw + Math.PI); const s = g.solid; s.box(0, 0.24, 0, 0.62, 0.48, 0.46, 0xb08a58); for (const y of [0.1, 0.26, 0.42]) s.box(0, y, 0.24, 0.62, 0.025, 0.02, 0x86643c); s.box(0, 0.66, 0, 0.48, 0.34, 0.22, 0x8a4a2c); s.add(new THREE.CylinderGeometry(0.17, 0.17, 0.48, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.8, 0).scale(1, 1, 0.65), 0x8a4a2c); s.add(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12).rotateX(Math.PI / 2).translate(-0.1, 0.7, 0.115), 0xd8c090); for (const x of [0.08, 0.18]) s.add(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 7).rotateX(Math.PI / 2).translate(x, 0.58, 0.12), 0xe8dcc4); }
  wrongPrints(g, c, life);
}

// --- what is wrong after dark --------------------------------------------------------------------------------------------------------------
/** Marks left on the ground, only there after dark. */
function wrongPrints(g: Bags, c: City, life: Life) {
  const b = g.night;
  if (life.wrong === "dogs") { // every dog in Echo Bluff, sat in a row, looking at the cave
    trackOf("dogs").forEach(({ x, z }, i) => { place(g, x, 0, z, Math.atan2(-12 - x, -34 - z)); dog(b, true, FURS[i]!); }); return;
  }
  if (life.wrong === "pennies") { // thirteen pennies and a candle: it cannot count past them
    const [x0, z0, y0 = 0] = TRACKS.pennies!.way[0]!; place(g, x0, y0, z0, 0.3); for (let j = 0; j < 13; j++) b.cyl(-0.96 + j * 0.16, 0.02, 0.02 * Math.sin(j * 2), 0.055, 0.055, 0.015, 0xd88a4a, 9); for (const x of [-1.2, 1.2]) { b.cyl(x, 0, 0, 0.045, 0.05, 0.2, 0xe8dcc0, 7); g.lit.add(new THREE.ConeGeometry(0.03, 0.11, 5).translate(x, 0.27, 0), 0xffb050, 0); } return;
  }
  trackOf(life.wrong).forEach(({ x, y, z, yaw }, j) => {
    const k = j % 2 ? 1 : -1;
    place(g, x, y + 0.055, z, yaw);
    if (life.wrong === "hoofprints") hoof(b);
    if (life.wrong === "ox-prints") { for (const m of [-1, 1]) { g.nightWet.add(new THREE.CylinderGeometry(1, 1, 0.012, 16).scale(0.68, 1, 1.35).translate(m * 0.76, 0.01, 0), 0x2a3640, 0); for (let a = 0; a < 16; a++) { const q = (a / 16) * TAU; b.lump(m * 0.76 + Math.cos(q) * 0.76, 0, Math.sin(q) * 1.45, 0.15, 0x5a4632, 0.6); } } }
    if (life.wrong === "bare-prints") { const f = k * 0.34; g.nightWet.add(new THREE.CylinderGeometry(1, 1, 0.012, 12).scale(0.13, 1, 0.24).translate(f, 0, -0.14), 0x2a2018, 0); g.nightWet.add(new THREE.CylinderGeometry(1, 1, 0.012, 12).scale(0.17, 1, 0.17).translate(f + k * 0.01, 0, 0.14), 0x2a2018, 0); for (let a = 0; a < 5; a++) g.nightWet.add(new THREE.CylinderGeometry(1, 1, 0.012, 7).scale(0.045 - a * 0.004, 1, 0.055 - a * 0.004).translate(f - k * (0.13 - a * 0.068), 0, 0.36 - a * a * 0.008), 0x2a2018, 0); }
    if (life.wrong === "hand-prints") { const f = k * 0.1; g.nightWet.add(new THREE.CylinderGeometry(1, 1, 0.012, 10).scale(0.07, 1, 0.075).translate(f, 0, 0), 0x2a2420, 0); for (let a = 0; a < 5; a++) { const q = (a - 2) * 0.42; g.nightWet.add(new THREE.CylinderGeometry(1, 1, 0.012, 6).scale(0.016, 1, 0.055).rotateY(q).translate(f + Math.sin(q) * 0.12, 0, Math.cos(q) * 0.12), 0x2a2420, 0); } }
  });
  if (life.wrong === "hoofprints") for (let h = 0; h < 8; h++) { place(g, -5.93, 0.35 + h * 0.6, -25.5, 0); const m = new THREE.Matrix4().makeRotationZ(-Math.PI / 2).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)); b.at = b.at.clone().multiply(m); hoof(b); } // and on up it
}
/** A cloven print, as deep as if whatever made it were heavy. */
const hoof = (b: Bag) => { for (const k of [-1, 1]) b.add(new THREE.CylinderGeometry(1, 1, 0.014, 9).scale(0.05, 1, 0.12).rotateY(k * 0.16).translate(k * 0.062, 0, 0), 0x2e2218, 0); };

// --- what moves -----------------------------------------------------------------------------------------------------------------------------
const BIRD: Record<string, readonly [number, number, number] | undefined> = { gull: [0xf0ece4, 0x9aa4ac, 1.25], crow: [0x24222a, 0x1c1a20, 1.15], jay: [0x4a78b0, 0x2e4a7a, 0.85], dove: [0xc8b4a0, 0xa8947e, 0.85], egret: [0xf6f4ee, 0xf6f4ee, 1.5], pigeon: [0x7a8494, 0x5a6474, 0.95] };
/** Whatever darts off: its nose toward +z. */
function darter(b: Bag, what: string) {
  if (what === "cat") { lump(b, V(0, 0.2, 0), V(0.09, 0.1, 0.22), 0xc87a3a); lump(b, V(0, 0.3, 0.25), V(0.08, 0.075, 0.08), 0xc87a3a); for (const k of [-1, 1]) { b.add(new THREE.ConeGeometry(0.03, 0.07, 4).translate(k * 0.045, 0.39, 0.24), 0xc87a3a); for (const z of [-0.14, 0.14]) b.bar(V(k * 0.05, 0.16, z), V(k * 0.05, 0, z), 0.022, 0xe8d8c0, 4); } b.bar(V(0, 0.24, -0.2), V(0, 0.42, -0.42), 0.022, 0xc87a3a); }
  else if (what === "squirrel") { lump(b, V(0, 0.09, 0), V(0.05, 0.06, 0.1), 0x9a5a32); lump(b, V(0, 0.15, 0.11), V(0.04, 0.04, 0.05), 0x9a5a32); lump(b, V(0, 0.2, -0.14), V(0.05, 0.14, 0.06), 0xb87a48); }
  else if (what === "lizard") { lump(b, V(0, 0.05, 0), V(0.045, 0.03, 0.12), 0x5a9a7a); lump(b, V(0, 0.06, 0.15), V(0.035, 0.028, 0.05), 0x5a9a7a); b.bar(V(0, 0.04, -0.1), V(0.06, 0.02, -0.34), 0.016, 0x4a8a6a, 4); for (const k of [-1, 1]) for (const z of [-0.07, 0.07]) b.bar(V(0, 0.04, z), V(k * 0.11, 0, z + 0.03), 0.012, 0x5a9a7a, 3); }
  else { lump(b, V(0, 0.07, 0), V(0.08, 0.06, 0.1), 0x5a9a3a); for (const k of [-1, 1]) { lump(b, V(k * 0.045, 0.14, 0.05), V(0.026, 0.026, 0.026), 0xe8d050, 0, 0); lump(b, V(k * 0.09, 0.04, -0.05), V(0.035, 0.03, 0.07), 0x4a8a30, 0, 0); } }
}
const NEAR = 5.2, BACK = 13; // metres: they notice you, and settle again once you are this far off
/** What the city's sounds are, for the soundscape (ambience.ts): wings this frame, a shutter this frame, and how near a playing radio is (0 to 1). */
export interface Heard { flap: boolean; clack: boolean; radio: number }

/** The street's moving parts: `update` them each frame. `bag` makes an empty bag; `mats` are the city's own. */
export function livelyStreets(c: City, life: Life, bag: (seed: number) => Bag, solid: THREE.Material, blob: (q: P3, s: number) => void) {
  const group = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ vertexColors: true }), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, "YXZ"), pos = new THREE.Vector3();
  const heard: Heard = { flap: false, clack: false, radio: 0 };
  /** Which of the reacts have been set off, in `life.reacts` order. */
  const setOff = life.reacts.map(() => false);
  const steps: ((clock: number, dt: number, night: number, dark: boolean, you: P3) => void)[] = [];
  const off = (t: P3, you: P3) => Math.hypot(t.x - you.x, t.z - you.z) + Math.abs(t.y - you.y) * 0.5;
  const mesh = (b: Bag, m: THREE.Material = solid) => { const o = b.mesh(m); group.add(o); return o; };

  // the birds: every flock in the city is one draw for bodies and one for wings
  const flocks = life.reacts.filter((t) => t.kind === "birds"), N = 9;
  if (flocks.length) {
    const [body, wing, size] = BIRD[flocks[0]!.what] ?? BIRD.pigeon!, b = bag(3), w = bag(4), tall = flocks[0]!.what === "egret";
    lump(b, V(0, tall ? 0.3 : 0.13, 0), V(0.07, 0.075, 0.14), body); lump(b, V(0, tall ? 0.55 : 0.23, tall ? 0.16 : 0.11), V(0.042, 0.045, 0.05), flocks[0]!.what === "pigeon" ? 0x4a6a6a : body); b.add(new THREE.ConeGeometry(0.018, tall ? 0.14 : 0.06, 4).rotateX(Math.PI / 2).translate(0, tall ? 0.55 : 0.225, tall ? 0.27 : 0.18), 0xe0a030); b.box(0, tall ? 0.31 : 0.14, -0.17, 0.07, 0.02, 0.12, wing);
    if (tall) b.bar(V(0, 0.34, 0.1), V(0, 0.53, 0.14), 0.022, body); for (const k of [-1, 1]) b.bar(V(k * 0.03, tall ? 0.24 : 0.08, 0), V(k * 0.03, 0, 0.01), 0.009, 0xc87a3a, 3);
    w.add(new THREE.BoxGeometry(0.26, 0.014, 0.13).translate(0.13, 0, 0), wing); // one wing, its root at x = 0
    const bm = b.mesh(solid), wm = w.mesh(solid), bodies = new THREE.InstancedMesh(bm.geometry, solid, flocks.length * N), wings = new THREE.InstancedMesh(wm.geometry, solid, flocks.length * N * 2);
    bodies.frustumCulled = wings.frustumCulled = false; group.add(bodies, wings);
    const up = flocks.map(() => 0), away = flocks.map(() => false), r = mulberry32(c.n * 41), each = flocks.flatMap((f) => Array.from({ length: N }, () => { let x = f.x, z = f.z; for (let j = 0; j < 12; j++) { const a = r() * TAU, d = 0.3 + r() * 1.5, px = f.x + Math.cos(a) * d, pz = f.z + Math.sin(a) * d; if (standY(c.plan, px, pz, f.y) === f.y) { x = px; z = pz; break; } } return { x, z, a: r() * TAU, w: r(), out: r() * TAU }; }));
    const h0 = (tall ? 0.33 : 0.16) * size, s3 = new THREE.Vector3(size, size, size);
    steps.push((clock, dt, _n, dark, you) => {
      bodies.visible = wings.visible = !dark;
      if (dark) { up.fill(0); away.fill(false); for (const f of flocks) setOff[life.reacts.indexOf(f)] = false; return; }
      flocks.forEach((f, i) => {
        setOff[life.reacts.indexOf(f)] = away[i]!;
        const d = off(f, you);
        if (!away[i] && d < NEAR) { away[i] = true; heard.flap = true; } else if (away[i] && d > BACK && up[i]! >= 1) away[i] = false;
        up[i] = clamp(up[i]! + (away[i] ? dt / 2.6 : -dt / 4), 0, 1);
        for (let j = 0; j < N; j++) {
          const k = i * N + j, t = each[k]!, u = clamp(up[i]! * 1.25 - t.w * 0.25, 0, 1), fly = u > 0.001, e = u * u * (3 - 2 * u), far = e * 30, hop = Math.sin(clock * (1 + t.w) + t.a * 3), yaw = fly ? t.out + (away[i] ? 0 : Math.PI) : t.a + Math.floor(clock * 0.3 + t.w * 5) * 1.3;
          const x = t.x + Math.sin(t.out) * far, z = t.z + Math.cos(t.out) * far, y = f.y + e * (13 + t.w * 6), peck = fly ? -0.2 : Math.max(0, hop) ** 6 * 0.8, gone = u >= 1 ? 0.0001 : 1;
          q4.setFromEuler(e3.set(peck, yaw, 0)); bodies.setMatrixAt(k, m4.compose(pos.set(x, y, z), q4, s3.setScalar(size * gone)));
          const flap = fly ? Math.sin(clock * 24 + t.w * 9) * 0.95 + 0.2 : -1.25;
          for (const [m, side] of [[0, 1], [1, -1]] as const) {
            q4.setFromEuler(e3.set(peck, yaw + (side < 0 ? Math.PI : 0), fly ? flap : -1.35, "YXZ")); const ax = (fly ? 0.05 : 0.07) * size * side;
            wings.setMatrixAt(k * 2 + m, m4.compose(pos.set(x + Math.cos(yaw) * ax, y + h0, z - Math.sin(yaw) * ax), q4, s3.setScalar(size * gone * (fly ? 1 : 0.5))));
          }
        }
      });
      bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
    });
  }
  life.reacts.forEach((t, n) => {
    if (t.kind === "dart") {
      const b = bag(5); darter(b, t.what); const o = mesh(b), hops = t.what === "frog" || t.what === "squirrel"; let u = 0, gone = false;
      steps.push((clock, dt, _n, _d, you) => {
        const d = off(t, you);
        if (!gone && d < 3.6) gone = true; else if (gone && u >= 1 && d > BACK) { gone = false; u = 0; }
        setOff[n] = gone; if (gone) u = Math.min(1, u + dt / 1.7);
        const x = lerp(t.x, t.to.x, u), z = lerp(t.z, t.to.z, u), y = standY(c.plan, x, z, t.y);
        o.visible = u < 1 && y !== null;
        if (y === null) u = 1;
        o.position.set(x, (y ?? t.y) + (gone ? Math.abs(Math.sin(u * (hops ? 16 : 26))) * (hops ? 0.28 : 0.09) : 0), z); o.rotation.y = gone ? t.yaw : t.yaw + 2.2 + Math.sin(clock * 0.4) * 0.3;
        if (o.visible) blob(o.position, 0.35);
      });
    } else if (t.kind === "radio") {
      const b = bag(6); b.box(0.13, 0.72, 0.12, 0.18, 0.1, 0.012, 0xffc060, 0); const o = mesh(b, glow); o.position.set(t.x, t.y, t.z); o.rotation.y = t.yaw + Math.PI; let on = true;
      steps.push((_c, _t, _n, _d, you) => { const d = off(t, you); if (on && d < 3.6) { on = false; heard.clack = true; } else if (!on && d > BACK + 5) on = true; o.visible = on; setOff[n] = !on; if (on) heard.radio = Math.max(heard.radio, clamp(1 - (d - 2) / 17, 0, 1)); });
    } else if (t.kind === "shutter") {
      const frame = bag(7), lit = bag(8), W = 1.05, H = 1.25, hold = new THREE.Group(); hold.position.set(t.x, t.y, t.z); hold.rotation.y = t.yaw; group.add(hold);
      frame.box(0, 0, 0.03, W, H, 0.05, 0x2c3e4c, 0.05); for (const k of [-1, 1]) { frame.box(k * (W / 2 + 0.05), 0, 0.06, 0.11, H + 0.2, 0.12, 0xe8dfcc); frame.box(0, k * (H / 2 + 0.05), 0.06, W, 0.11, 0.12, 0xe8dfcc); }
      lit.box(0, 0, 0.062, W - 0.04, H - 0.04, 0.01, 0xffc870, 0); lit.box(0.16, -0.18, 0.07, 0.3, 0.6, 0.01, 0x4a2e1a, 0); lit.lump(0.16, 0.2, 0.07, 0.13, 0x4a2e1a, 1, 1); // someone is stood in it
      const f = frame.mesh(solid), l = lit.mesh(glow); hold.add(f, l);
      const leaves = [-1, 1].map((k) => { const b = bag(9); b.box((-k * W) / 4, 0, 0, W / 2, H, 0.045, 0x46607a); for (let j = 0; j < 6; j++) b.box((-k * W) / 4, -H / 2 + (j + 0.5) * (H / 6), 0.03, W / 2 - 0.12, 0.05, 0.025, 0x34485c); const o = b.mesh(solid); o.position.set((k * W) / 2, 0, 0.1); hold.add(o); return { o, k }; });
      let shut = 0, close = false;
      steps.push((_c, dt, _n, dark, you) => { const d = Math.hypot(t.x - you.x, t.z - you.z); if (dark && !close && d < 8.5) close = true; else if (close && (d > BACK + 4 || !dark)) close = false; setOff[n] = close; const was = shut; shut = clamp(shut + (close ? dt / 0.35 : -dt / 1.6), 0, 1); if (close && was < 1 && shut >= 1) heard.clack = true; l.visible = dark && shut < 1; for (const { o, k } of leaves) o.rotation.y = k * (1 - shut) * 2.75; });
    }
  });

  // the wrong thing, where it moves
  if (life.wrong === "moths") {
    // a street lamp that has gone out, and every moth in town is round it
    const b = bag(10), LAMP = { x: 4.4, y: 0, z: -8.2 }, M = 44; b.box(0, 0, 0, 0.15, 0.006, 0.1, 0xe8e0cc, 0); const g0 = b.mesh(solid).geometry, o = new THREE.InstancedMesh(g0, new THREE.MeshBasicMaterial({ color: 0xd8d0bc }), M), s3 = new THREE.Vector3(); o.frustumCulled = false; group.add(o);
    const r = mulberry32(77), fly = Array.from({ length: M }, () => ({ a: r() * TAU, d: 0.28 + r() * r() * 1.5, h: (r() - 0.5) * 1.3, v: (0.8 + r() * 1.6) * (r() < 0.5 ? -1 : 1), f: r() * 9 }));
    steps.push((clock, _t, _n, dark) => { o.visible = dark; if (!dark) return; fly.forEach((q, i) => { const a = q.a + clock * q.v, d = q.d * (1 + 0.3 * Math.sin(clock * 1.7 + q.f)); q4.setFromEuler(e3.set(0.3 * Math.sin(clock + q.f), -a, Math.sin(clock * 21 + q.f) * 0.9)); o.setMatrixAt(i, m4.compose(pos.set(LAMP.x + Math.cos(a) * d, 3.45 + q.h + Math.sin(clock * 2.3 + q.f) * 0.16, LAMP.z + Math.sin(a) * d), q4, s3.set(1, 1, 0.5 + 0.5 * Math.abs(Math.sin(clock * 21 + q.f))))); }); o.instanceMatrix.needsUpdate = true; });
  } else if (life.wrong === "wake") {
    // a wake crossing the harbour, with nothing at the front of it
    const b = bag(11); for (const k of [-1, 1]) for (let j = 0; j < 14; j++) b.add(new THREE.BoxGeometry(0.34 + j * 0.05, 0.2 - j * 0.011, 1.1).rotateY(-k * 0.42).translate(k * (0.25 + j * 0.44), 0, -j * 0.98), shade(0xd8e8ee, 1 - j * 0.05), 0.08); for (let j = 0; j < 8; j++) b.box((j % 2 ? 0.35 : -0.35) * (1 + j * 0.2), 0, -1.4 - j * 1.4, 0.9 + j * 0.16, 0.06, 0.2, 0x8aa8b8); lump(b, V(0, 0, 0.1), V(0.62, 0.26, 1.3), 0x24404e);
    const o = mesh(b, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 })), z0 = -52.5;
    steps.push((clock, _t, _n, dark) => { o.visible = dark; const u = (clock / 34) % 2, back = u > 1, x = back ? 24 - (u - 1) * 74 : -50 + u * 74; o.position.set(x, (c.plan.water ?? 0) + 0.05, z0 - 2.5 * Math.sin(u * Math.PI)); o.rotation.y = (back ? -1 : 1) * (Math.PI / 2); });
  } else if (life.wrong === "pennies") {
    // and beside them a chair, still rocking
    const b = bag(12); for (const x of [-0.27, 0.27]) { b.add(new THREE.TorusGeometry(0.9, 0.03, 5, 12, 1.1).rotateZ(-Math.PI / 2 - 0.55).rotateY(Math.PI / 2).translate(x, 0.93, 0), WOOD); for (const z of [-0.24, 0.24]) b.box(x, 0.28, z, 0.05, 0.5, 0.05, WOOD); b.box(x, 0.86, -0.27, 0.05, 0.86, 0.05, WOOD); b.box(x, 0.74, 0.02, 0.06, 0.04, 0.6, PALE); b.box(x, 0.62, 0.26, 0.04, 0.24, 0.04, WOOD); } b.box(0, 0.5, 0, 0.58, 0.05, 0.56, PALE); for (let j = 0; j < 5; j++) b.box(-0.2 + j * 0.1, 0.9, -0.28, 0.04, 0.72, 0.025, PALE); b.box(0, 1.28, -0.28, 0.6, 0.1, 0.05, WOOD); b.box(0.05, 0.56, 0.05, 0.4, 0.06, 0.36, 0x8a5a7a);
    const o = mesh(b); o.position.set(-6.4, 2, -20.9); steps.push((clock, _t, _n, dark) => { o.rotation.set(dark ? Math.sin(clock * 2.1) * 0.17 : 0, 0.55, 0); blob(o.position, 0.7); });
  } else if (life.wrong === "bare-prints") {
    // a rope swing of a lantern over the prints, higher than anyone could brush it, still moving
    const b = bag(13), l = bag(14); b.bar(V(0, 0, 0), V(0, -1.1, 0), 0.014, ROPE, 4); b.box(0, -1.12, 0, 0.3, 0.05, 0.3, IRON); b.box(0, -1.48, 0, 0.28, 0.05, 0.28, IRON); l.box(0, -1.3, 0, 0.2, 0.3, 0.2, 0xffc870, 0);
    const hold = new THREE.Group(); hold.add(b.mesh(solid), l.mesh(glow)); hold.position.set(0.4, 9.4, -34.4); group.add(hold); steps.push((clock, _t, _n, dark) => { hold.rotation.set(dark ? Math.sin(clock * 2.6) * 0.42 : 0, 0.4, dark ? Math.sin(clock * 2.6 + 0.8) * 0.16 : 0); });
  } else if (life.wrong === "hand-prints") {
    // a twelfth light on the canal: a lantern by itself, no boat under it
    const b = bag(15), l = bag(16); b.cyl(0, 0.02, 0, 0.16, 0.2, 0.07, WOOD, 9); b.cyl(0, 0.4, 0, 0.04, 0.14, 0.09, IRON, 8); l.cyl(0, 0.08, 0, 0.1, 0.1, 0.3, 0xffb050, 8, 0);
    const o = new THREE.Group(); o.add(b.mesh(solid), l.mesh(glow)); group.add(o); steps.push((clock, _t, _n, dark) => { o.visible = dark; o.position.set(-6.4 + Math.sin(clock * 0.11) * 1.3, (c.plan.water ?? 0) + Math.sin(clock * 1.3) * 0.04, -42.4 + Math.sin(clock * 0.07) * 0.8); o.rotation.z = Math.sin(clock * 1.1) * 0.08; });
  }

  return {
    group,
    /** What reacts to you, where, and whether you have set it off: for an agent. */
    reacts: () => life.reacts.map((t, i) => ({ kind: t.kind, what: t.what, x: +t.x.toFixed(1), y: +t.y.toFixed(1), z: +t.z.toFixed(1), off: setOff[i] })),
    update(clock: number, dt: number, night: number, dark: boolean, you: P3): Heard {
      heard.flap = heard.clack = false; heard.radio = 0; glow.color.setScalar(lerp(0.8, 1.25, night));
      for (const s of steps) s(clock, dt, night, dark, you);
      return heard;
    },
    dispose() { group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o.material !== solid && o.material instanceof THREE.Material) o.material.dispose(); } }); glow.dispose(); },
  };
}
