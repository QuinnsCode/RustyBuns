// The Thunder Marines' ships for a close lens: the dropship on the battle model's own joints, the cruiser and the fighter
// at the battle's sizes. The cruiser keeps the outline it has in the game, a stepped wedge with a bridge on a tower, laid
// down here in plates, trenches full of machinery, turrets, and rows of lit ports to say how big it is.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ball, cloneOf, cyl, dropship as battle, rbox, ring } from "../battle/models.ts";
import { Bench } from "./kit.ts";
import { BOLT, bolts, cut, hose, slab, tube, turned, type P3 } from "./shapes.ts";
import { lamp, surface } from "./surface.ts";

const seeded = (s: number) => () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
const paint = surface({ color: 0x1c1f25, rough: 0.48, metal: 0.35, size: 0.22, wear: 0.55, dirt: 0.4, seams: 0.62, grain: 0.05, clear: 0.15 });
const white = surface({ color: 0xcfd1d2, rough: 0.55, metal: 0, size: 0.2, wear: 0.7, under: 0x2e3136, dirt: 0.45, grain: 0.05 });
const steel = surface({ color: 0x43474d, rough: 0.38, metal: 0.9, size: 0.12, wear: 0.4, dirt: 0.35, grain: 0.06 });
const black = surface({ color: 0x0b0c0e, rough: 0.6, metal: 0.2, size: 0.12, wear: 0.4, dirt: 0.35, grain: 0.08 });
const orange = surface({ color: 0xd8560e, rough: 0.5, metal: 0, size: 0.16, wear: 0.6, under: 0x33241c, dirt: 0.4 });
const pane = new THREE.MeshPhysicalMaterial({ color: 0x0a1c26, roughness: 0.05, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0x06202c, envMapIntensity: 2.2 });
const red = lamp(0xff2a1c, 6), green = lamp(0x3dff62, 5), warm = lamp(0xffd9a0, 3), cold = lamp(0xbfe6ff, 5), hot = lamp(0xffa040, 9);
const disc = () => new THREE.MeshBasicMaterial({ color: 0x9fb4c0, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide });

type Rib = readonly [z: number, half: number, top: number, bottom: number, square: number];
/** A hull skinned over ribs: each a rounded box in section, squarer as `square` goes from 2 (an oval) up. */
function loft(ribs: readonly Rib[], round = 40, between = 5) {
  const all: Rib[] = [];
  for (let i = 0; i < ribs.length - 1; i++) for (let k = 0; k < between; k++) { const t = k / between, a = ribs[i]!, b = ribs[i + 1]!, on = (j: 0 | 1 | 2 | 3 | 4) => a[j] + (b[j] - a[j]) * t; all.push([on(0), on(1), on(2), on(3), on(4)]); }
  all.push(ribs.at(-1)!);
  const pos: number[] = [], idx: number[] = [];
  for (const [z, w, top, bot, sq] of all) for (let j = 0; j < round; j++) { const a = (j / round) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / sq; pos.push(Math.sign(c) * Math.abs(c) ** e * w, (top + bot) / 2 + Math.sign(s) * Math.abs(s) ** e * (top - bot) / 2, z); }
  for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < round; j++) { const a = i * round + j, b = i * round + (j + 1) % round, c = a + round, d = b + round; idx.push(a, b, c, b, d, c); }
  for (const [end, flip] of [[0, false], [all.length - 1, true]] as const) { const [z, , top, bot] = all[end]!, m = pos.length / 3; pos.push(0, (top + bot) / 2, z); for (let j = 0; j < round; j++) { const a = end * round + j, b = end * round + (j + 1) % round; idx.push(m, ...(flip ? [a, b] : [b, a])); } }
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx), g.computeVertexNormals();
  return g;
}

function buildDropship() {
  const rig = battle(), k = new Bench(), old: THREE.Object3D[] = [];
  rig.traverse((o) => { if (o instanceof THREE.Mesh) old.push(o); });
  for (const o of old) o.removeFromParent();
  k.root.add(...rig.children);
  const at = (n: string) => { const o = k.root.getObjectByName(n); if (!o) throw new Error(`no joint ${n} on the dropship`); return o; }, hull = at("hull"), r = seeded(4);
  const ribs: Rib[] = [[-4.75, 0.35, 0.1, -0.5, 2.4], [-4.45, 0.95, 0.62, -0.9, 2.8], [-3.7, 1.32, 1.18, -1.15, 3.6], [-2.4, 1.5, 1.66, -1.25, 5], [0, 1.54, 1.72, -1.27, 6], [3.1, 1.52, 1.72, -1.25, 6], [3.9, 1.44, 1.6, -0.62, 5], [4.75, 1.24, 1.32, 0.12, 4], [5.05, 1.05, 1.16, 0.34, 3]];
  k.add(hull, loft(ribs), paint);
  // Frames over the skin, like a crate that has been banded, and rivets down each.
  for (const z of [-2.3, -1.15, 0, 1.15, 2.3, 3.1]) {
    const w = 1.55, h = [1.74, -1.28] as const;
    for (const s of [-1, 1]) k.add(hull, slab(0.05, 2.5, 0.13, 0.02), steel, { x: s * (w + 0.005), y: 0.22, z }), k.add(hull, bolts(Array.from({ length: 11 }, (_, i): P3 => [s * (w + 0.035), -0.9 + i * 0.22, z]), [s, 0, 0], 0.02), steel);
    for (const y of h) k.add(hull, slab(2.6, 0.05, 0.13, 0.02), steel, { y, z });
  }
  // The nose: panes in a frame, a white band, a probe, lamps.
  for (const s of [-1, 1]) {
    k.add(hull, slab(0.78, 0.6, 0.06, 0.05, (p, u) => { p.z += s * u * 0.12 + u * u * 0.05; }), pane, { x: s * 0.46, y: 0.68, z: -4.03, rx: 0.72, ry: s * 0.12 });
    k.add(hull, slab(0.06, 0.62, 0.85, 0.04), pane, { x: s * 1.2, y: 0.62, z: -3.3, rz: s * 0.16, ry: -s * 0.18 });
    k.add(hull, slab(0.55, 0.42, 0.06, 0.05), pane, { x: s * 0.5, y: -0.35, z: -4.5, rx: -0.25, ry: s * 0.4 });
    k.add(hull, slab(0.1, 0.07, 1.0, 0.02), white, { x: s * 1.24, y: 1.02, z: -3.3, ry: -s * 0.18 });
    for (const y of [-0.62, -0.78]) k.add(hull, cyl(0.075, 0.09, 0.08, 18).rotateX(Math.PI / 2), steel, { x: s * 0.72, y, z: -4.42 }), k.add(hull, cyl(0.06, 0.06, 0.02, 16).rotateX(Math.PI / 2), cold, { x: s * 0.72, y, z: -4.47 });
  }
  k.add(hull, slab(2.0, 0.09, 0.09, 0.02, (p, u) => { p.z += u * u * 0.35; }), white, { y: 0.36, z: -4.62 });
  k.add(hull, slab(0.07, 0.66, 0.07, 0.02), steel, { y: 0.68, z: -4.06, rx: 0.72 });
  k.add(hull, tube([[0.5, -0.2, -4.4], [0.62, -0.15, -5.2], [0.62, -0.13, -5.9]], 0.035, 14), steel), k.add(hull, cyl(0.02, 0.05, 0.25, 10).rotateX(-Math.PI / 2), orange, { x: 0.62, y: -0.13, z: -5.98 });
  for (const s of [-1, 1]) {
    // A sliding door on rails, its window, a step, a rescue mark, and the bolt.
    k.add(hull, slab(0.07, 1.75, 1.75, 0.09), paint, { x: s * 1.57, y: 0.05, z: 0.58 }), k.add(hull, slab(0.05, 0.5, 0.62, 0.09), pane, { x: s * 1.6, y: 0.5, z: 0.35 });
    for (const y of [0.98, -0.88]) k.add(hull, slab(0.07, 0.06, 3.3, 0.02), steel, { x: s * 1.61, y, z: 1.1 });
    k.add(hull, slab(0.04, 0.05, 0.28, 0.02), white, { x: s * 1.63, y: 0.0, z: 1.2 });
    k.add(hull, cut(BOLT, 0.02), orange, { x: s * 1.625, y: 0.12, z: 2.72, ry: Math.PI / 2, s: [6.2, 5.4, 1] });
    k.add(hull, slab(0.03, 0.16, 5.4, 0.01), white, { x: s * 1.575, y: 1.22, z: 0.4 });
    k.add(hull, slab(0.34, 0.08, 1.5, 0.03), steel, { x: s * 1.66, y: -1.15, z: 0.58 });
    // An engine on each flank of the spine: intake, drum, a hot pipe.
    const e = [s * 1.02, 1.98, 1.1] as const;
    k.add(hull, turned([[0.1, -1.25], [0.3, -1.3], [0.4, -1.22], [0.42, -0.9], [0.44, 0.2], [0.4, 0.8], [0.27, 1.25], [0.24, 1.25], [0.2, 0.9]], 34).rotateX(Math.PI / 2), paint, { x: e[0], y: e[1], z: e[2] });
    for (let i = 0; i < 9; i++) k.add(hull, slab(0.02, 0.32, 0.06, 0.008), steel, { x: e[0], y: e[1], z: e[2] - 1.22, rz: i * Math.PI / 9 });
    for (const z of [-0.9, -0.2, 0.5]) k.add(hull, ring(0.44, 0.025, 34), steel, { x: e[0], y: e[1], z: e[2] + z });
    k.add(hull, cyl(0.2, 0.2, 0.04, 20).rotateX(Math.PI / 2), hot, { x: e[0], y: e[1], z: e[2] + 1.12 });
    k.add(hull, hose([[s * 0.7, 1.75, -1.2], [s * 0.95, 1.95, -0.9], [s * 1.0, 1.95, -0.3]], 0.07, 12), black);
    // Skids: a tube that has bent once already, braced, with a boot plate.
    k.add(hull, tube([[s * 1.35, -1.82, -3.1], [s * 1.35, -1.98, -2.6], [s * 1.36, -1.99, 0.5], [s * 1.34, -1.98, 2.8]], 0.075, 30, 12), steel);
    for (const z of [-1.8, 1.7]) k.add(hull, tube([[s * 1.36, -1.98, z], [s * 1.28, -1.6, z * 0.96], [s * 1.0, -1.2, z * 0.92]], 0.06, 12), steel), k.add(hull, cyl(0.09, 0.09, 0.42, 14), black, { x: s * 1.24, y: -1.55, z: z * 0.95, rz: s * 0.5 });
    k.add(hull, slab(0.24, 0.03, 1.7, 0.01), black, { x: s * 1.35, y: -1.9, z: 0.2 });
    // A gun pod, slung under a stub.
    k.add(hull, slab(0.7, 0.12, 0.6, 0.05), steel, { x: s * 1.75, y: -0.55, z: -1.8 }), k.add(hull, turned([[0, -0.75], [0.13, -0.72], [0.17, -0.5], [0.17, 0.5], [0.1, 0.72], [0, 0.72]], 22).rotateX(-Math.PI / 2), paint, { x: s * 2.05, y: -0.62, z: -1.85 });
    for (let i = 0; i < 6; i++) k.add(hull, cyl(0.02, 0.02, 0.7, 8).rotateX(Math.PI / 2), steel, { x: s * 2.05 + Math.cos(i * 1.047) * 0.075, y: -0.62 + Math.sin(i * 1.047) * 0.075, z: -2.8 });
    k.add(hull, ball(0.1, 14, 10), red, { x: s * 1.12, y: 0.98, z: 5.0 }), k.add(hull, ball(0.075, 14, 10), s < 0 ? red : green, { x: s * 1.3, y: 0.3, z: -3.95 });
    for (let i = 0; i < 3; i++) k.add(hull, slab(0.04, 0.24, 0.32, 0.05), warm, { x: s * 1.565, y: 0.55, z: -0.75 - i * 0.55 });
    // The jaws of the tail, either side of the hold.
    k.add(hull, slab(0.12, 0.2, 2.25, 0.04), white, { x: s * 1.22, y: -0.5, z: 4.25, rx: -0.72 });
    k.add(hull, cyl(0.05, 0.05, 1.25, 12), steel, { x: s * 1.14, y: -1.05, z: 4.5, rx: 0.35 });
  }
  // A thick lip round the open tail.
  for (const s of [-1, 1]) {
    k.add(hull, slab(2.56, 0.16, 0.22, 0.04), steel, { y: -0.84 + s * 1.1 * 0.752, z: 4.62 + s * 1.1 * 0.659, rx: 0.72 }), k.add(hull, slab(0.16, 2.3, 0.22, 0.04), steel, { x: s * 1.2, y: -0.84, z: 4.62, rx: 0.72 });
    for (let i = 0; i < 9; i++) k.add(hull, slab(0.12, 0.17, 0.225, 0.02), i % 2 ? black : orange, { x: s * 1.2, y: -0.84 + (i - 4) * 0.2 * 0.752, z: 4.62 + (i - 4) * 0.2 * 0.659 + 0.01, rx: 0.72 });
  }
  // Odds and ends along the spine: hatches, a beacon, whips, cable.
  for (let i = 0; i < 16; i++) k.add(hull, slab(0.18 + r() * 0.4, 0.06 + r() * 0.1, 0.18 + r() * 0.5, 0.02), r() < 0.5 ? steel : paint, { x: (r() - 0.5) * 1.1, y: 1.75, z: -2.2 + r() * 5 });
  k.add(hull, tube([[0.2, 1.8, -2], [0.1, 1.84, -0.4], [0.24, 1.8, 0.9], [0.05, 1.82, 2.5]], 0.03, 40), black);
  k.add(hull, ball(0.09, 14, 10), red, { y: 1.86, z: 3.6 }), k.add(hull, cyl(0.12, 0.14, 0.05, 16), steel, { y: 1.77, z: 3.6 });
  for (const x of [-0.5, 0.35]) k.add(hull, tube([[x, 1.6, 4.1], [x, 2.6, 4.4], [x * 1.1, 3.4, 5.0]], 0.012, 12, 6), black);
  // The ramp: ribbed deck, side rails, lamps under its lip.
  const ramp = at("ramp");
  k.add(ramp, slab(2.36, 0.13, 2.6, 0.03), steel, { z: 1.3 });
  for (let i = 0; i < 15; i++) k.add(ramp, slab(2.0, 0.03, 0.05, 0.01), black, { y: 0.075, z: 0.14 + i * 0.17 });
  for (const s of [-1, 1]) k.add(ramp, slab(0.1, 0.2, 2.55, 0.03), white, { x: s * 1.17, y: 0.03, z: 1.3 }), k.add(ramp, slab(0.05, 0.03, 2.2, 0.01), cold, { x: s * 1.08, y: 0.09, z: 1.25 });
  for (const s of [-1, 1]) {
    const z = s < 0 ? -1.4 : 2.6, rotor = at(s < 0 ? "rotorF" : "rotorB");
    k.add(hull, loft([[z - 0.75, 0.14, 1.95, 1.6, 3], [z - 0.35, 0.3, 2.5, 1.6, 3], [z + 0.35, 0.32, 2.55, 1.6, 3], [z + 1.0, 0.1, 1.9, 1.6, 3]], 24), paint);
    k.add(hull, cyl(0.12, 0.17, 0.35, 18), steel, { y: 2.6, z });
    k.add(rotor, turned([[0, 0.3], [0.1, 0.29], [0.2, 0.2], [0.34, 0.12], [0.36, -0.04], [0.3, -0.1], [0, -0.1]], 26), black);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, on = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
      const blade = slab(3.3, 0.045, 0.34, 0.02, (p, u, _v, t) => { p.y += t * 0.05 - (u + 1) ** 2 * 0.05; p.z += u > 0.8 ? (u - 0.8) * 0.2 : 0; }, 11);
      k.add(rotor, blade, black, { x: on.x * 2.08, y: 0.1, z: on.z * 2.08, ry: a }), k.add(rotor, slab(0.3, 0.05, 0.35, 0.02), orange, { x: on.x * 3.5, y: -0.045, z: on.z * 3.5, ry: a });
      k.add(rotor, cyl(0.05, 0.05, 0.55, 10).rotateZ(Math.PI / 2), steel, { x: on.x * 0.45, y: 0.1, z: on.z * 0.45, ry: a });
    }
    const blur = new THREE.Mesh(new THREE.CircleGeometry(3.7, 48).rotateX(-Math.PI / 2), disc());
    blur.position.y = 0.04, rotor.add(blur);
  }
  k.add(at("chin"), turned([[0, -0.42], [0.2, -0.38], [0.36, -0.22], [0.42, 0], [0.42, 0.1]], 28), pane), k.add(at("chin"), ring(0.43, 0.03, 34).rotateX(Math.PI / 2), steel, { y: 0.04 });
  return k.bake("dropship");
}
export const dropship = () => cloneOf("film.dropship", buildDropship);

// --- In orbit, where a metre is a block of the battle's ships: everything bigger, and finer for it ---
const keel = surface({ color: 0x4a525e, rough: 0.5, metal: 0.4, size: 0.7, wear: 0.3, dirt: 0.35, mud: 0x14110e, seams: 1.15, grain: 0.02 });
const deck = surface({ color: 0x66707d, rough: 0.55, metal: 0.35, size: 0.6, wear: 0.35, dirt: 0.3, mud: 0x16130f, seams: 0.7, grain: 0.02 });
const edge = surface({ color: 0xc4c8cc, rough: 0.5, metal: 0, size: 0.8, wear: 0.5, under: 0x2c3036, dirt: 0.35, mud: 0x2a2620, seams: 1.6, grain: 0.02 });
const works = surface({ color: 0x4b4f55, rough: 0.42, metal: 0.8, size: 0.4, wear: 0.3, dirt: 0.45, mud: 0x14110e, grain: 0.03 });
const port = lamp(0xcfe9ff, 3.2), amber = lamp(0xffc27a, 3);
/** Exhaust: white at the bell, blue for a while, then gone. */
const plume = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main() { vL = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main() { float mid = pow(abs(dot(normalize(vN), normalize(vV))), 1.6), a = pow(1.0 - vL, 2.0) * mid; gl_FragColor = vec4(mix(vec3(0.15, 0.45, 1.0), vec3(1.0, 0.95, 0.85), pow(1.0 - vL, 5.0)) * a * 3.0, 1.0); }`,
});
const jet = (r: number, len: number) => { const g = new THREE.CylinderGeometry(r, r * 0.15, len, 28, 8, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); return g; };

function buildCruiser() {
  const k = new Bench(), g = k.root, r = seeded(5), NOSE = -36, TAIL = 27, half = (z: number) => 1.5 + ((z - NOSE) / (TAIL - NOSE)) * 13.5;
  /** One storey: a wedge from `from` to the stern, set in from the hull's edge, its sides leaning by `lean`. */
  const storey = (y0: number, y1: number, inset: number, from: number, lean: number, m: THREE.Material) => {
    const pos: number[] = [], a = Math.max(0.35, half(from) - inset), b = half(TAIL) - inset, ring_ = (y: number, i: number): P3[] => [[-a + i * 0.6, y, from + i], [a - i * 0.6, y, from + i], [b - i, y, TAIL - i * 0.3], [-b + i, y, TAIL - i * 0.3]];
    const lo = ring_(y0, lean < 0 ? -lean : 0), hi = ring_(y1, lean > 0 ? lean : 0), quad = (p: P3, q: P3, s: P3, t: P3) => pos.push(...p, ...q, ...s, ...p, ...s, ...t);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(lo[j]!, lo[i]!, hi[i]!, hi[j]!); }
    quad(hi[3]!, hi[2]!, hi[1]!, hi[0]!), quad(lo[0]!, lo[1]!, lo[2]!, lo[3]!);
    const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals(), k.add(g, geo, m as Parameters<Bench["add"]>[2]);
  };
  storey(-3.6, -2.1, 7.4, -17, -1.2, keel), storey(-2.1, -0.75, 2.6, -30, -1.0, keel);
  storey(-0.75, 0.75, 0.55, NOSE + 0.8, 0, works);                                // the trench, all the way round
  storey(0.72, 1.0, 0, NOSE, 0.1, edge), storey(-1.0, -0.72, 0, NOSE, -0.1, edge);     // white lips over and under it
  storey(1.0, 2.4, 1.3, -32, 0.7, keel), storey(2.4, 3.9, 3.9, -21, 0.7, keel), storey(3.9, 5.4, 6.8, -9, 0.8, keel);
  const boxes = new Map<THREE.Material, THREE.BufferGeometry[]>(), put = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) => { const b = new THREE.BoxGeometry(w, h, d); if (ry) b.rotateY(ry); b.translate(x, y, z), b.deleteAttribute("uv"), boxes.set(m, [...(boxes.get(m) ?? []), b.toNonIndexed()]); };
  const lean = Math.atan2(13.5, TAIL - NOSE);
  for (const s of [-1, 1]) {
    // Machinery in the trench and lit ports along every storey, thick and thin like a town at night.
    for (let i = 0; i < 520; i++) { const z = NOSE + 3 + r() * (TAIL - NOSE - 4), h = 0.15 + r() * 0.8; put(r() < 0.75 ? works : deck, 0.2 + r() * 0.55, h, 0.15 + r() * 1.1, s * (half(z) - 0.5), (r() - 0.5) * (1.3 - h), z, s * -lean); }
    for (const [y, inset, from, n, rows] of [[1.55, 1.42, -30, 260, 2], [2.95, 4.05, -19, 200, 3], [4.45, 6.95, -7, 150, 3], [-1.4, 3.0, -26, 160, 1]] as const) for (let i = 0; i < n; i++) {
      const z = from + r() * (TAIL - from - 1), row = Math.floor(r() * rows); if (Math.sin(z * 1.7 + row) + r() < 0.35) continue;
      put(r() < 0.8 ? port : amber, 0.05, 0.075, 0.1 + (r() < 0.12 ? 0.4 : 0), s * (half(z) - inset - (y > 0 ? 0.1 + row * 0.15 : 0.25)), y + row * 0.3, z, s * -lean);
    }
  }
  // Plates laid on each deck in rows, some proud of the rest, then hatches, pipes and vents among them.
  for (const [y, inset, from, stop, n] of [[2.42, 2.4, -30, -20, 90], [2.42, 2.2, -20, 26, 200], [3.92, 4.9, -19, 26, 260], [5.42, 7.8, -7, 26, 240], [1.0, 0.7, -34, 26, 200]] as const) for (let i = 0; i < n; i++) {
    const z = from + r() * (stop - from), w = half(z) - inset; if (w < 0.4) continue;
    const edgeOnly = y < 5, x = edgeOnly ? (r() < 0.5 ? -1 : 1) * (w - r() * (y < 2 ? 0.4 : 1.5)) : (r() * 2 - 1) * w, big = r() < 0.4;
    put(r() < 0.7 ? deck : works, big ? 0.8 + r() * 1.3 : 0.2 + r() * 0.5, big ? 0.05 + r() * 0.12 : 0.1 + r() * 0.4, big ? 0.8 + r() * 2 : 0.2 + r() * 0.7, x, y, z, edgeOnly ? Math.sign(x) * -lean : 0);
  }
  for (const [m, list] of boxes) k.add(g, mergeGeometries(list), m as Parameters<Bench["add"]>[2]);
  // Twin turrets down both sides, each with its ring, hood, sleeves and barrels.
  for (const z of [-17, -11.5, -6, -0.5, 5, 10.5, 16]) for (const s of [-1, 1]) {
    const x = s * (half(z) - 2.75), a = s * -lean * 1.2;
    k.add(g, turned([[0, 0.3], [0.85, 0.3], [0.95, 0.2], [1.0, 0]], 28), works, { x, y: 2.42, z });
    k.add(g, slab(1.25, 0.62, 1.5, 0.12, (p, _u, v, t) => { p.x *= 1 - Math.max(0, v) * 0.22, p.z *= 1 - Math.max(0, v) * 0.18; if (t < 0) p.y -= Math.max(0, v) * 0.1; }), edge, { x, y: 3.0, z, ry: a });
    for (const o of [-0.28, 0.28]) k.add(g, turned([[0.15, 0], [0.15, 0.5], [0.09, 0.55], [0.08, 1.9], [0.11, 1.92], [0.11, 2.2], [0.07, 2.2]], 16).rotateX(-Math.PI / 2), works, { x: x + o * Math.cos(a), y: 3.05, z: z - 0.62 - o * Math.sin(a) * -1, ry: a });
  }
  // The tower: a neck of decks, the bridge across the top of it, dishes and masts.
  const tower = (y0: number, y1: number, w: number, d: number, z: number, m: Parameters<Bench["add"]>[2], taper = 0.12) => k.add(g, slab(w, y1 - y0, d, 0.18, (p, _u, v, t) => { p.x *= 1 - v * taper, p.z *= 1 - v * taper; void t; }), m, { y: (y0 + y1) / 2, z });
  tower(5.3, 8.2, 8.4, 11.5, 19, keel), tower(8.1, 11.2, 5.6, 7.6, 19.6, keel), tower(11.0, 13.2, 4.2, 5, 19.8, works), tower(13.0, 15.0, 17.5, 4.6, 18.6, keel, 0.05), tower(14.9, 15.25, 18.4, 5.2, 18.6, edge, 0), tower(15.2, 16.4, 8, 3.2, 19, keel);
  for (let i = 0; i < 90; i++) { const x = -8.2 + i * 0.185; if (r() < 0.88) k.add(g, rbox(0.12, 0.32, 0.04, 0.01), port, { x, y: 14.2, z: 16.18 }); }
  for (let i = 0; i < 260; i++) { const s = r() < 0.5 ? -1 : 1, lvl = Math.floor(r() * 7), low = r() < 0.6; if (r() < 0.35) continue; k.add(g, rbox(0.05, 0.08, 0.12, 0.01), r() < 0.8 ? port : amber, low ? { x: s * (4.32 - lvl * 0.09), y: 5.9 + lvl * 0.3, z: 14.4 + r() * 9 } : { x: s * (2.9 - lvl * 0.07), y: 8.8 + lvl * 0.3, z: 16.8 + r() * 5.6 }); }
  for (const s of [-1, 1]) {
    k.add(g, turned([[0.1, 0], [0.7, 0.15], [1.15, 0.5], [1.35, 0.95], [1.28, 0.98], [0.65, 0.3], [0.05, 0.18]], 32), edge, { x: s * 6.4, y: 16.2, z: 18.8, rx: -0.7, ry: s * 0.4 }), k.add(g, cyl(0.12, 0.25, 1.1, 14), works, { x: s * 6.4, y: 15.7, z: 18.8 });
    k.add(g, tube([[s * 2.2, 16.2, 19.6], [s * 2.2, 18.6, 19.8], [s * 2.3, 21, 20]], 0.07, 8, 8), works), k.add(g, ball(0.14, 12, 8), red, { x: s * 2.3, y: 21, z: 20 });
    k.add(g, ball(0.32, 16, 12), s < 0 ? red : green, { x: s * (half(NOSE + 3) + 0.1), y: 0, z: NOSE + 3 });
  }
  k.add(g, cut(BOLT, 0.16), orange, { x: 0, y: 5.6, z: -1, rx: -Math.PI / 2, s: [32, 32, 1] });
  // Nine bells across the stern, three of them big.
  k.add(g, slab(26, 3.6, 1.6, 0.3), works, { y: 0.4, z: TAIL + 0.4 });
  const flame = k.joint("flame", g, 0, 0.75, TAIL + 2.2);
  for (const [x, R] of [[0, 1.55], [-5.2, 1.55], [5.2, 1.55], [-8.6, 0.95], [8.6, 0.95], [-2.6, 0.8], [2.6, 0.8], [-11, 0.8], [11, 0.8]] as const) {
    k.add(g, turned([[R * 0.55, 0], [R * 0.6, 0.4], [R * 0.85, 1.2], [R, 2.2], [R * 0.95, 2.22], [R * 0.75, 1.2], [R * 0.45, 0.35]], 30).rotateX(Math.PI / 2), works, { x, y: 0.6, z: TAIL + 0.9 });
    k.add(g, cyl(R * 0.72, R * 0.72, 0.1, 26).rotateX(Math.PI / 2), hot, { x, y: 0.6, z: TAIL + 2.0 });
    flame.add(Object.assign(new THREE.Mesh(jet(R * 0.9, R * 11), plume), { castShadow: false })), flame.children.at(-1)!.position.set(x, -0.15, 0.6);
  }
  return k.bake("cruiser");
}
export const cruiser = () => cloneOf("film.cruiser", buildCruiser);

function buildFighter() {
  const k = new Bench(), g = k.root;
  k.add(g, loft([[-3.5, 0.05, 0.02, -0.06, 2], [-3.0, 0.2, 0.14, -0.2, 2.4], [-1.6, 0.42, 0.36, -0.32, 3], [0.2, 0.58, 0.52, -0.36, 4], [1.8, 0.55, 0.45, -0.32, 4], [2.4, 0.42, 0.32, -0.24, 4]], 28), paint);
  k.add(g, loft([[-1.95, 0.08, 0.4, 0.2, 2], [-1.4, 0.27, 0.62, 0.2, 2.2], [-0.5, 0.29, 0.76, 0.2, 2.2], [0.3, 0.2, 0.62, 0.2, 2.2]], 20), pane);
  for (const z of [-1.4, -0.75]) k.add(g, new THREE.TorusGeometry(0.29, 0.02, 6, 20, Math.PI), steel, { y: 0.4, z });
  k.add(g, slab(0.2, 0.05, 1.2, 0.02), white, { y: 0.2, z: -2.7, rx: -0.12 });
  for (const s of [-1, 1]) {
    k.add(g, slab(1.9, 0.13, 1.7, 0.05, (p, u) => { const o = (u * s + 1) / 2; p.z += o * 0.55; p.y -= o * 0.14; p.z *= 1 - o * 0.25; }), paint, { x: s * 1.35, y: 0, z: 0.75 });
    k.add(g, slab(0.18, 0.75, 1.9, 0.06, (p, _u, v) => { p.z += v * 0.25; }), white, { x: s * 2.35, y: -0.05, z: 1.05 }), k.add(g, slab(0.2, 0.12, 1.92, 0.04), orange, { x: s * 2.35, y: 0.12, z: 1.1 });
    k.add(g, turned([[0.05, 0], [0.07, 0.1], [0.055, 1.0], [0.08, 1.05], [0.08, 1.35], [0.05, 1.35]], 12).rotateX(-Math.PI / 2), steel, { x: s * 2.35, y: -0.2, z: 0.2 });
    k.add(g, turned([[0.1, -1.1], [0.26, -1.05], [0.33, -0.7], [0.34, 0.5], [0.28, 1.0], [0.23, 1.0], [0.2, 0.7]], 24).rotateX(Math.PI / 2), paint, { x: s * 0.72, y: 0.12, z: 1.5 });
    for (const z of [0.95, 1.6]) k.add(g, ring(0.345, 0.02, 24), steel, { x: s * 0.72, y: 0.12, z });
    k.add(g, cyl(0.2, 0.2, 0.04, 18).rotateX(Math.PI / 2), hot, { x: s * 0.72, y: 0.12, z: 2.36 });
    k.add(g, slab(0.06, 0.85, 0.75, 0.03, (p, _u, v) => { p.z += v * 0.2; }), paint, { x: s * 0.78, y: 0.75, z: 1.75, rz: -s * 0.25 }), k.add(g, slab(0.065, 0.14, 0.7, 0.03), white, { x: s * 0.87, y: 1.13, z: 1.95, rz: -s * 0.25 });
  }
  const flame = k.joint("flame", g, 0, 0.12, 2.4);
  for (const s of [-1, 1]) { const j = new THREE.Mesh(jet(0.22, 3.4), plume); j.position.x = s * 0.72, flame.add(j); }
  return k.bake("fighter");
}
export const fighter = () => cloneOf("film.fighter", buildFighter);
