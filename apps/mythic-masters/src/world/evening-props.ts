// What stands about in the evenings (src/world/evenings.ts), built from the road's parts kit (road-view.ts).
import * as THREE from "three";
import type { Prop } from "../road.ts";
import type { Kit } from "./road-view.ts";
import { mulberry32 } from "@rustybuns/util";

const WOOD = 0x7a5c3c, PALE = 0xc8a878, DARK = 0x3a3028, IRON = 0x4a4c50, GREEN = 0x4f7a3e;
/** The ones that give their own light. */
export const GLOWS = new Set<Prop>(["sky-plane", "sky-gold", "sky-eyes"]);

function bog(k: Kit, red: boolean) {
  const R = 9, rnd = mulberry32(red ? 5 : 9);
  // a low sand dyke all round, its skirt deep enough for sloping ground, and the bog level inside it
  k.tube(R + 0.7, R + 1.6, 2.6, 0xb8a078, [0, -0.7, 0], undefined, 40);
  k.tube(R, R, 0.1, red ? 0x4a1c1a : 0x5a4a30, [0, 0.6, 0], undefined, 40);
  for (let i = 0; i < (red ? 620 : 240); i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (R - 0.3), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (red && Math.abs(x + z * 0.25 - Math.sin(z * 0.6)) < 0.35 && z > -2) continue; // the line something left through it
    if (red) k.add(new THREE.IcosahedronGeometry(0.17 + rnd() * 0.07, 0), [0xb8202a, 0xd23038, 0x94161f][i % 3]!, [x, 0.68, z]);
    else k.add(new THREE.ConeGeometry(0.42, 0.45 + rnd() * 0.25, 5), i % 7 ? [0x4a6a34, 0x5c7a3a][i % 2]! : 0xa8323a, [x, 0.8, z], [rnd() * 0.5, rnd() * 3, 0]);
  }
}
function canoe(k: Kit) {
  // upside down, the way it rides: two sheer ends, ribs and a yoke
  const n = 14, hull = new THREE.PlaneGeometry(1, 1, 12, 28), at = hull.getAttribute("position");
  // one skin from rim to rim: across it a half round, along it narrow at both ends
  for (let i = 0; i < at.count; i++) { const a = (at.getX(i) + 0.5) * Math.PI, t = at.getY(i) * 2; at.setXYZ(i, Math.cos(a) * (Math.pow(Math.max(0, 1 - t * t), 0.6) * 0.44 + 0.03), Math.sin(a) * (0.34 + t * t * 0.12), t * 2.5); }
  k.add(hull, 0xac4c2e, [0, 0, 0]);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const w = (q: number) => Math.pow(Math.max(0, 1 - q * q), 0.6) * 0.44 + 0.03, a = i / n * 2 - 1, b = (i + 1) / n * 2 - 1; k.limb([s * w(a), 0, a * 2.5], [s * w(b), 0, b * 2.5], 0.028, PALE); }
  for (const z of [-1.3, 0, 1.3]) k.box(0.8, 0.05, 0.12, PALE, [0, 0.02, z]);
  for (const z of [-2.49, 2.49]) k.box(0.08, 0.46, 0.05, 0xac4c2e, [0, 0.23, z]); // the stems, closing each end
}
function hodag(k: Kit, done: boolean) {
  const skin = done ? GREEN : WOOD, y = 0.75;
  if (done) k.ball(1, skin, [0, y + 0.15, 0], [0.46, 0.46, 1]); else for (let i = 0; i < 5; i++) k.box(0.7 - Math.abs(i - 2) * 0.08, 0.07, 1.7, i % 2 ? WOOD : PALE, [0, y - 0.05 + i * 0.12, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { k.limb([x * 0.36, y, z * 0.55], [x * 0.5, 0.1, z * 0.62], 0.1, skin); k.ball(0.14, skin, [x * 0.5, 0.09, z * 0.68], [1, 0.6, 1.3]); }
  k.ball(0.42, skin, [0, y + 0.42, 1.02], [1, 0.82, 0.95]); k.box(0.5, 0.05, 0.12, 0x2a1c18, [0, y + 0.24, 1.36]);
  for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.035, 0.12, 6), 0xf0e8d0, [-0.18 + i * 0.09, y + 0.2, 1.4], [Math.PI, 0, 0]);
  for (const s of [-1, 1]) { k.ball(0.09, 0xf0e8d0, [s * 0.17, y + 0.54, 1.36]); k.ball(0.045, 0x141210, [s * 0.165, y + 0.54, 1.44]); }
  k.limb([0, y + 0.1, -0.9], [0, y + 0.5, -1.7], 0.11, skin);
  // two posts and a beam, and the wires from it
  for (const s of [-1, 1]) k.box(0.1, 2.9, 0.1, DARK, [s * 1.15, 1.45, 0]);
  k.box(2.5, 0.1, 0.1, DARK, [0, 2.9, 0]);
  if (!done) return;
  for (const z of [-0.6, 0, 0.7]) k.limb([0, y + 0.55, z], [0, 2.88, 0], 0.008, 0xb9b2a4);
  for (const s of [-1, 1]) { k.limb([s * 0.26, y + 0.72, 0.98], [s * 0.56, y + 0.92, 1.02], 0.06, 0xe8dcc0); k.limb([s * 0.56, y + 0.92, 1.02], [s * 0.58, y + 1.2, 1.1], 0.035, 0xe8dcc0); }
  for (let i = 0; i < 12; i++) k.add(new THREE.ConeGeometry(0.06, 0.32, 6), i % 2 ? 0xf0e8d0 : 0xb8bcc0, [0, y + 0.42 + 0.3 * Math.sqrt(Math.max(0, 1 - Math.pow((i - 5.5) / 6.4, 2))), 0.72 - i * 0.14], [-0.35, 0, 0]);
  k.tube(0.12, 0.12, 0.03, 0x2f5a9a, [0.4, y + 0.3, 0.75], [Math.PI / 2, 0, 0.5]); for (const s of [-1, 1]) k.box(0.06, 0.24, 0.02, 0x2f5a9a, [0.4 + s * 0.05, y + 0.12, 0.77], [0, 0, s * 0.2]);
}

/** A nest as wide as a cart, of branches and railway bits; with the egg in it, and a barn star on a post over it. */
function nest(k: Kit, egg: boolean) {
  const rnd = mulberry32(64);
  for (let i = 0; i < 130; i++) { const a = rnd() * Math.PI * 2, r = 1.25 + rnd() * 0.55, y = 0.08 + rnd() * 0.55, t = a + 1.2 + rnd() * 0.7, l = 0.5 + rnd() * 0.6; k.limb([Math.cos(a) * r - Math.cos(t) * l, y, Math.sin(a) * r - Math.sin(t) * l], [Math.cos(a) * r + Math.cos(t) * l, y + (rnd() - 0.3) * 0.3, Math.sin(a) * r + Math.sin(t) * l], 0.03 + rnd() * 0.035, [WOOD, PALE, DARK, 0x6e5a40][i % 4]!); }
  k.tube(1.3, 1.1, 0.16, 0x8a7a4c, [0, 0.12, 0], undefined, 24);
  if (!egg) return;
  k.add(new THREE.SphereGeometry(0.42, 26, 20), 0xc8d0b0, [0, 0.62, 0], [0.12, 0, 0.1], [1, 1.32, 1]);
  for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, v = rnd() * 1.6 - 0.6; k.ball(0.03 + rnd() * 0.035, 0x5c6a4a, [Math.cos(a) * Math.cos(v) * 0.415, 0.62 + Math.sin(v) * 0.55, Math.sin(a) * Math.cos(v) * 0.415], [1, 1, 1]); }
  k.box(0.14, 2.7, 0.14, WOOD, [1.9, 1.35, -0.9]); k.tube(0.56, 0.56, 0.05, 0xf0e4c8, [1.9, 2.5, -0.8], [Math.PI / 2, 0, 0], 30); k.ring(0.56, 0.035, 0x2f5a9a, [1.9, 2.5, -0.78]);
  const s = new THREE.Shape(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.2 : 0.48; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
  k.add(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), 0xb83a30, [1.9, 2.5, -0.77]);
}

/** Builds prop p when it is one of the evenings'. */
export function eveningProp(k: Kit, p: Prop) {
  switch (p) {
    case "gate": // a sluice: a plank door in a frame over a ditch, and an iron wheel to lift it
      for (const s of [-1, 1]) k.box(0.2, 2.1, 0.24, WOOD, [s * 0.95, 1.05, 0]);
      k.box(2.4, 0.2, 0.3, WOOD, [0, 2.1, 0]); for (let i = 0; i < 4; i++) k.box(0.42, 1, 0.08, i % 2 ? WOOD : PALE, [-0.65 + i * 0.43, 0.85, 0]);
      k.tube(0.04, 0.04, 1.3, IRON, [0, 1.9, 0.02]); k.ring(0.4, 0.04, 0xa83a2a, [0, 1.75, 0.3]); for (const a of [0, 1, 2]) k.box(0.76, 0.04, 0.04, 0xa83a2a, [0, 1.75, 0.3], [0, 0, a * Math.PI / 3]);
      k.box(1.3, 0.04, 2.6, 0x3a5a62, [0, 0.05, -1.4]); for (const s of [-1, 1]) k.box(0.25, 0.3, 2.8, 0xb8a078, [s * 0.8, 0.08, -1.4]);
      k.box(1.1, 0.34, 0.05, 0xf0e4c0, [0, 2.42, 0.1], [0, 0, 0.05]); k.box(0.8, 0.06, 0.01, DARK, [0, 2.42, 0.13], [0, 0, 0.05]); break;
    case "nest": nest(k, false); break;
    case "nest-egg": nest(k, true); break;
    case "bog-dry": bog(k, false); break;
    case "bog-red": bog(k, true); break;
    case "canoe": canoe(k); break;
    case "hodag-bare": hodag(k, false); break;
    case "hodag-done": hodag(k, true); break;
    case "spruce": { // snapped high up, the split wood pointing out all round, its top lying beside it
      k.tube(0.34, 0.5, 5, 0x5a4632, [0, 2.5, 0]);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 0.3, o = 0.75 + (i % 3) * 0.22; k.limb([Math.cos(a) * r, 4.8, Math.sin(a) * r], [Math.cos(a) * o, 5.4 + (i % 4) * 0.16, Math.sin(a) * o], 0.045, 0xe0b878); }
      k.limb([1.6, 0.4, -0.8], [6.4, 0.5, -3], 0.27, 0x5a4632); for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(1.5 - i * 0.24, 1.5, 9), 0x2f4f38, [3 + i * 0.95, 0.7, -1.45 - i * 0.43], [0, 0.42, -Math.PI / 2]);
      for (let i = 0; i < 12; i++) k.box(0.5, 0.05, 0.1, 0xe0b878, [Math.cos(i * 2.4) * (0.9 + i * 0.14), 0.05, Math.sin(i * 2.4) * (0.9 + i * 0.14)], [0, i, 0]); break; }
    case "horns": for (const [x, r] of [[-0.3, 0.3], [0.25, -0.5], [0, 1.4]] as const) { k.limb([x, 0.12, 0], [x + Math.cos(r) * 0.4, 0.2, Math.sin(r) * 0.4], 0.07, 0xe8dcc0); k.limb([x + Math.cos(r) * 0.4, 0.2, Math.sin(r) * 0.4], [x + Math.cos(r) * 0.55, 0.5, Math.sin(r) * 0.55], 0.04, 0xb8a888); } k.box(1.2, 0.1, 0.9, WOOD, [0, 0.03, 0]); break;
    case "hide": for (const s of [-1, 1]) k.box(0.1, 1.3, 0.1, WOOD, [s * 1, 0.65, 0]); k.limb([-1.15, 1.3, 0], [1.15, 1.3, 0], 0.05, WOOD); k.box(1.5, 0.95, 0.06, GREEN, [0, 0.85, 0.1], [0.08, 0, 0]); k.box(1.4, 0.7, 0.06, GREEN, [0, 0.98, -0.1], [-0.08, 0, 0]); for (let i = 0; i < 12; i++) k.add(new THREE.ConeGeometry(0.045, 0.24, 6), i % 2 ? 0xf0e8d0 : 0xb8bcc0, [-0.66 + i * 0.12, 1.46, 0]); break;
    case "coil": for (let i = 0; i < 5; i++) k.ring(0.36 - (i % 2) * 0.03, 0.025, 0xb87a48, [0, 0.62 + i * 0.05, 0], [Math.PI / 2, 0, 0]); k.tube(0.42, 0.42, 0.55, WOOD, [0, 0.3, 0]); k.box(0.24, 0.3, 0.01, 0xf0e4c0, [0.1, 0.35, 0.43]); break;
    case "tent": for (let i = 0; i < 10; i++) k.add(new THREE.CylinderGeometry(3, 3, 2.2, 3, 1, true, i / 10 * Math.PI * 2 + 0.32, Math.PI / 5), i % 2 ? 0xf0e4c8 : 0xb83a30, [0, 1.1, 0]); for (let i = 0; i < 10; i++) k.add(new THREE.ConeGeometry(3.4, 1.9, 3, 1, true, i / 10 * Math.PI * 2 + 0.32, Math.PI / 5), i % 2 ? 0xb83a30 : 0xf0e4c8, [0, 3.1, 0]); k.tube(0.04, 0.04, 1, WOOD, [0, 4.4, 0]); k.box(0.7, 0.35, 0.02, 0x2f5a9a, [0.36, 4.7, 0]); k.box(1.1, 1.7, 0.1, 0x2a1c18, [0, 0.85, 2.96]); break;
    // high over the pines; the thing's spin carries them round
    case "sky-plane": k.ball(0.9, 0xff3020, [70, 62, 0]); k.ball(0.9, 0x20ff50, [70, 62, 5]); k.ball(0.6, 0xffffff, [71, 62, 2.5]); break;
    case "sky-gold": k.ball(1, 0xffc040, [34, 30, 0]); break;
    case "sky-eyes": for (const s of [-1, 1]) k.ball(0.6, 0xff2010, [26, 21, s * 1.1], [0.7, 0.6, 1]); break;
  }
}
