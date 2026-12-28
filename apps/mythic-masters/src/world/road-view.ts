// The road's people and things (src/road.ts), drawn: the Second Opinion beside their vehicle of the day, and one prop a
// chance meeting. Each is built from a few lathe, tube and box parts the first time it comes near, kept in a cache by
// kind, and stood where the sheet says. A handful is ever in sight, so they are plain meshes, not instanced.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { esc } from "@rustybuns/util";
import type { Prop, Vehicle } from "../road.ts";
import { eveningProp, GLOWS } from "./evening-props.ts";

export interface RoadThing { id: string; x: number; z: number; yaw: number; name: string; sub: string; crew?: Vehicle; prop?: Prop; /** Metres off the ground. */ up?: number; /** Turns this fast, radians a second. */ spin?: number }
const SEE_R = 170, TAG_R = 40;

/** Collects parts in one colour-by-vertex geometry. */
export function kit() {
  const parts: THREE.BufferGeometry[] = [];
  function add(g: THREE.BufferGeometry, hex: number, at: [number, number, number], rot: [number, number, number] = [0, 0, 0], sc: [number, number, number] = [1, 1, 1]) {
    const b = g.index ? g.toNonIndexed() : g;
    b.deleteAttribute("uv");
    b.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...sc)));
    const c = new THREE.Color(hex), n = b.getAttribute("position").count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    b.setAttribute("color", new THREE.BufferAttribute(col, 3));
    parts.push(b);
  }
  return {
    add,
    box: (w: number, h: number, d: number, hex: number, at: [number, number, number], rot?: [number, number, number]) => add(new THREE.BoxGeometry(w, h, d), hex, at, rot),
    tube: (r0: number, r1: number, h: number, hex: number, at: [number, number, number], rot?: [number, number, number], sides = 14) => add(new THREE.CylinderGeometry(r0, r1, h, sides), hex, at, rot),
    ball: (r: number, hex: number, at: [number, number, number], sc?: [number, number, number]) => add(new THREE.SphereGeometry(r, 18, 14), hex, at, undefined, sc),
    ring: (r: number, t: number, hex: number, at: [number, number, number], rot?: [number, number, number]) => add(new THREE.TorusGeometry(r, t, 8, 22), hex, at, rot),
    turn: (pts: [number, number][], hex: number, at: [number, number, number], sc?: [number, number, number]) => add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 18), hex, at, undefined, sc),
    /** A limb from a to b. */
    limb(a: [number, number, number], b: [number, number, number], r: number, hex: number) {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), g = new THREE.CapsuleGeometry(r, d.length(), 4, 10);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      const m = va.add(vb).multiplyScalar(0.5);
      add(g, hex, [m.x, m.y, m.z]);
    },
    done: () => mergeGeometries(parts)!,
  };
}
export type Kit = ReturnType<typeof kit>;

interface Look { coat: number; legs: number; skin: number; hair: number; tall?: number; wide?: number; armL?: [number, number, number]; armR?: [number, number, number] }
/** A person about 1.75 m tall facing +z: boots, trousers, a coat with a hem and collar, arms with hands, a head with a face. */
function person(k: Kit, x: number, z: number, l: Look) {
  const t = l.tall ?? 1, w = l.wide ?? 1, p = (a: number, b: number, c: number): [number, number, number] => [x + a * w, b * t, z + c];
  for (const s of [-1, 1]) {
    k.limb(p(s * 0.1, 0.12, 0), p(s * 0.1, 0.8, 0), 0.075, l.legs);
    k.ball(0.1, 0x2a2320, p(s * 0.1, 0.06, 0.05), [0.8, 0.65, 1.5]);
  }
  k.turn([[0.25 * w, 0.62 * t], [0.215 * w, 0.95 * t], [0.24 * w, 1.25 * t], [0.2 * w, 1.42 * t], [0.07, 1.48 * t]], l.coat, [x, 0, z], [1, 1, 0.72]);
  k.ring(0.085, 0.03, l.coat, p(0, 1.48, 0), [Math.PI / 2, 0, 0]);
  for (const i of [0, 1, 2]) k.ball(0.014, 0xe8dcc0, p(0, 0.98 + i * 0.14, 0.17 - i * 0.004));
  const hand = (s: number, to?: [number, number, number]) => {
    const h = to ?? [s * 0.34, 0.78, 0.08], el: [number, number, number] = [s * 0.34, (1.36 + h[1]) / 2 - 0.05, h[2] * 0.35];
    k.limb(p(s * 0.23, 1.36, 0), p(...el), 0.06, l.coat); k.limb(p(...el), p(...h), 0.05, l.coat); k.ball(0.055, l.skin, p(h[0], h[1], h[2] + 0.03));
  };
  hand(-1, l.armL); hand(1, l.armR);
  k.limb(p(0, 1.46, 0), p(0, 1.54, 0), 0.055, l.skin);
  k.ball(0.13, l.skin, p(0, 1.66, 0.005), [0.88, 1.12, 0.98]);
  k.ball(0.135, l.hair, p(0, 1.71, -0.035), [0.95, 0.95, 0.95]);
  k.ball(0.022, l.skin, p(0, 1.645, 0.13));
  for (const s of [-1, 1]) { k.ball(0.021, 0xf4efe4, p(s * 0.045, 1.685, 0.108)); k.ball(0.011, 0x1c1614, p(s * 0.045, 1.685, 0.127)); k.ball(0.03, l.skin, p(s * 0.115, 1.66, 0)); }
  k.box(0.05, 0.01, 0.01, 0x7a3a30, p(0, 1.59, 0.122));
}

/** Their vehicle, along x behind them. Each is a step down from the last. */
function vehicle(k: Kit, v: Vehicle) {
  const z = -2.6;
  const car = (len: number, h: number, hex: number, roof: number) => {
    k.box(len, h * 0.5, 1.9, hex, [0, 0.45 + h * 0.25, z]); k.box(len * roof, h * 0.5, 1.75, hex, [-len * (1 - roof) * 0.4, 0.45 + h * 0.75, z]);
    k.box(len * roof * 0.92, h * 0.3, 1.8, 0x2a3440, [-len * (1 - roof) * 0.4, 0.45 + h * 0.76, z]);
    k.box(len + 0.2, 0.12, 2, 0xb9b2a4, [0, 0.42, z]);
    for (const x of [-1, 1]) for (const s of [-1, 1]) { k.tube(0.42, 0.42, 0.24, 0x1d1c1b, [x * len * 0.32, 0.42, z + s * 0.95], [Math.PI / 2, 0, 0]); k.tube(0.2, 0.2, 0.26, 0xb9b2a4, [x * len * 0.32, 0.42, z + s * 0.95], [Math.PI / 2, 0, 0]); }
    for (const s of [-1, 1]) k.ball(0.13, 0xfff0c0, [len / 2, 0.85, z + s * 0.6]);
  };
  if (v === "bus") { car(7, 2.6, 0xc8402e, 0.96); for (let i = 0; i < 6; i++) k.box(0.12, 0.8, 1.86, 0xc8402e, [-3 + i * 1.15, 2.4, z]); k.box(6.8, 0.36, 0.06, 0xf4e6b8, [0, 1.35, z + 0.98]); k.tube(0.02, 0.02, 1, 0x3a3632, [2.6, 3.5, z]); k.ball(0.42, 0x4f9a78, [2.6, 4.2, z], [1, 0.12, 1]); k.ball(0.3, 0x3a6ca8, [-2.4, 3.4, z]); }
  else if (v === "van") { car(4.2, 2, 0xe0d2a8, 0.8); k.tube(0.03, 0.03, 1.4, 0x4a4540, [-1, 3.1, z]); k.add(new THREE.ConeGeometry(0.5, 0.5, 16, 1, true), 0xb8a890, [-1, 3.8, z], [Math.PI, 0, 0]); }
  else if (v === "hearse") { car(5.4, 1.7, 0x1f1d24, 0.75); k.tube(0.65, 0.12, 1.8, 0xc49a4a, [-1, 2.7, z], [0, 0, Math.PI / 2 - 0.25]); for (const x of [-2, 0.4]) k.ball(0.09, 0xc9b27a, [x, 2.25, z + 0.8]); }
  else if (v === "sidecar") { for (const x of [-0.7, 0.7]) k.tube(0.36, 0.36, 0.14, 0x1d1c1b, [x, 0.36, z], [Math.PI / 2, 0, 0]); k.ball(0.35, 0x3a5a7a, [0, 0.8, z], [1.6, 0.6, 0.6]); k.limb([0.7, 0.36, z], [0.45, 1.15, z], 0.04, 0xb9b2a4); k.tube(0.025, 0.025, 0.8, 0xb9b2a4, [0.42, 1.18, z], [Math.PI / 2, 0, 0]); k.ball(0.5, 0x3a5a7a, [0, 0.6, z + 1], [1.7, 0.7, 0.8]); k.box(0.8, 0.06, 0.5, 0x6a3a2a, [-0.1, 0.92, z + 1]); k.tube(0.3, 0.3, 0.1, 0x1d1c1b, [0, 0.3, z + 1.5], [Math.PI / 2, 0, 0]); }
  else if (v === "tandem") { for (const x of [-1.1, 1.1]) { k.ring(0.38, 0.035, 0x22201e, [x, 0.38, z]); } k.limb([-1.1, 0.38, z], [-0.7, 0.95, z], 0.025, 0x4a8a5a); k.limb([-0.7, 0.95, z], [0.9, 0.95, z], 0.025, 0x4a8a5a); k.limb([1.1, 0.38, z], [0.85, 1.15, z], 0.025, 0x4a8a5a); k.limb([-0.6, 0.4, z], [0.5, 0.4, z], 0.025, 0x4a8a5a); for (const x of [-0.7, 0.2]) { k.limb([x, 0.4, z], [x, 1, z], 0.025, 0x4a8a5a); k.ball(0.12, 0x3a2a22, [x, 1.04, z], [1.3, 0.4, 0.8]); } k.tube(0.02, 0.02, 0.6, 0xb9b2a4, [0.85, 1.16, z], [Math.PI / 2, 0, 0]); k.box(0.4, 0.3, 0.35, 0xb08850, [1.2, 1, z]); }
  else if (v === "trolley") { for (let i = 0; i < 6; i++) { k.box(1.1, 0.02, 0.02, 0xaab0b4, [0, 0.55 + i * 0.1, z + 0.32]); k.box(1.1, 0.02, 0.02, 0xaab0b4, [0, 0.55 + i * 0.1, z - 0.32]); k.box(0.02, 0.55, 0.02, 0xaab0b4, [-0.55 + i * 0.22, 0.8, z + 0.32]); } k.box(1.1, 0.03, 0.66, 0x8a9094, [0, 0.52, z]); for (const x of [-0.45, 0.45]) for (const s of [-1, 1]) { k.box(0.03, 0.4, 0.03, 0xaab0b4, [x, 0.32, z + s * 0.28]); k.tube(0.08, 0.08, 0.05, 0x22201e, [x, 0.08, z + s * 0.28], [Math.PI / 2, 0, 0]); } k.tube(0.025, 0.025, 0.7, 0xc8402e, [-0.65, 1.12, z], [Math.PI / 2, 0, 0]); k.ball(0.3, 0xc8ccd2, [0.1, 1, z], [1.3, 0.9, 0.9]); }
  else if (v === "punt") {
    // a painted flat boat on four pram wheels, an arch of paper flowers over the front, and an awning
    k.box(5.4, 0.34, 1.5, 0xd8443a, [0, 0.72, z]); k.box(5.5, 0.1, 1.62, 0xf0c040, [0, 0.92, z]);
    for (const s of [-1, 1]) k.box(1, 0.3, 1.4, 0xd8443a, [s * 2.95, 0.86, z], [0, 0, s * 0.35]);
    for (const x of [-1.8, 1.8]) for (const s of [-1, 1]) { k.ring(0.3, 0.04, 0x22201e, [x, 0.34, z + s * 0.82]); for (const a of [0, Math.PI / 2]) k.tube(0.015, 0.015, 0.58, 0xb9b2a4, [x, 0.34, z + s * 0.82], [0, 0, a]); }
    for (const x of [-2, 0, 2]) for (const s of [-1, 1]) k.limb([x, 0.95, z + s * 0.68], [x, 2.35, z + s * 0.68], 0.035, 0x2f8a8a);
    for (let i = 0; i < 7; i++) k.box(0.68, 0.06, 1.7, i % 2 ? 0xf4ead0 : 0x2f8a8a, [-2.05 + i * 0.68, 2.4, z]);
    for (let i = 0; i < 13; i++) { const a = (i / 12) * Math.PI; k.ball(0.17, [0xf06a9a, 0xf0c040, 0xf4ead0, 0xe8743a][i % 4]!, [2.45, 2.2 + Math.sin(a) * 0.75, z + Math.cos(a) * 0.8], [0.7, 1, 1]); }
    k.box(1.9, 0.42, 0.05, 0xf4ead0, [-0.6, 1.5, z + 0.76]); for (let i = 0; i < 6; i++) k.box(0.2, 0.18, 0.02, 0x3a3028, [-1.35 + i * 0.3, 1.5, z + 0.79]);
  }
  else if (v === "barrow") { k.add(new THREE.CylinderGeometry(0.62, 0.36, 0.4, 4), 0x4f6a4a, [0, 0.66, z], [0, Math.PI / 4, 0], [1.3, 1, 0.9]); k.tube(0.24, 0.24, 0.1, 0x22201e, [0.85, 0.24, z], [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) { k.limb([0.85, 0.24, z + s * 0.08], [-1.2, 0.8, z + s * 0.32], 0.03, 0x8a6a44); k.limb([-0.4, 0.55, z + s * 0.28], [-0.45, 0.04, z + s * 0.3], 0.025, 0x8a6a44); } k.box(0.5, 0.5, 0.4, 0x6a6258, [0, 1, z], [0, 0.4, 0]); k.tube(0.2, 0.04, 0.4, 0xc49a4a, [0.2, 1.35, z], [0, 0, -0.7]); }
}

function crew(k: Kit, v: Vehicle) {
  const foil = v === "trolley", admiral = v === "sidecar", tree = v === "tandem", shirt = v === "hearse", plain = v === "feet" || v === "barrow";
  const coat = (own: number) => (foil ? 0xc8ccd2 : admiral ? 0x24365a : tree ? 0x5a4a34 : shirt ? 0xa8342a : own);
  // the Professor of the hollow Earth: short, wide, white hair straight up, round glasses, a microphone
  person(k, -1.15, 0, { coat: coat(0xd9d2c0), legs: 0x4a4440, skin: 0xe0b090, hair: 0xe8e6e0, tall: 0.92, wide: 1.2, armR: [0.36, 1.12, 0.36] });
  for (const s of [-1, 1]) k.ring(0.042, 0.008, 0x3a3028, [-1.15 + s * 0.055, 1.55, 0.13]);
  for (let i = 0; i < 7; i++) k.add(new THREE.ConeGeometry(0.05, 0.24, 6), 0xe8e6e0, [-1.27 + i * 0.04, 1.72, -0.04], [0, 0, (3 - i) * 0.24]);
  k.tube(0.016, 0.016, 0.24, 0x2a2624, [-0.72, 1.12, 0.42], [0.6, 0, 0]); k.ball(0.05, 0x8a8e92, [-0.72, 1.23, 0.49]);
  // the Captain of the flat one: very tall, thin, a moustache you could hang coats on, a spirit level, always pointing
  person(k, 0, 0.35, { coat: coat(0x2f5a6a), legs: 0xd8ceb8, skin: 0xb07a58, hair: 0x3a2a20, tall: 1.17, wide: 0.92, armR: [0.62, 1.5, 0.3], armL: [-0.3, 1.0, 0.3] });
  for (const s of [-1, 1]) k.limb([0, 1.89, 0.48], [s * 0.15, 1.93, 0.45], 0.022, 0x3a2a20);
  k.tube(0.17, 0.17, 0.05, 0x23303a, [0, 2.09, 0.35]); k.tube(0.12, 0.14, 0.09, 0xe8e2d2, [0, 2.13, 0.35]); k.box(0.2, 0.02, 0.12, 0x23303a, [0, 2.07, 0.5]);
  k.box(0.6, 0.08, 0.05, 0xd8b23a, [-0.28, 1.17, 0.7]); k.tube(0.02, 0.02, 0.1, 0x8ad08a, [-0.28, 1.17, 0.73], [0, 0, Math.PI / 2]);
  // Miss Nil: grey on grey, a veil of a fringe, hands folded, a sign with nothing on it
  person(k, 1.1, 0, { coat: coat(0x6e6c74), legs: 0x55535a, skin: 0xd8c8c0, hair: 0x28262c, tall: 0.98, wide: 0.86, armL: [-0.1, 1.0, 0.26], armR: [0.1, 1.0, 0.26] });
  k.ball(0.14, 0x28262c, [1.1, 1.62, -0.07], [0.95, 1.5, 0.7]); k.box(0.2, 0.05, 0.03, 0x28262c, [1.1, 1.71, 0.115]);
  if (!plain) { k.tube(0.018, 0.018, 1.5, 0x8a6a44, [1.1, 1.3, 0.34]); k.box(0.6, 0.4, 0.03, 0xf2ead8, [1.1, 2.15, 0.34]); }
  if (admiral) for (const [x, y, z] of [[-1.15, 1.75, 0], [1.1, 1.87, 0]] as const) k.box(0.42, 0.1, 0.12, 0x24365a, [x, y, z]);
  if (tree) for (const [x, y, z, n] of [[-1.15, 1.9, 0, 9], [0, 2.3, 0.35, 11], [1.1, 0.95, 0, 16]] as const) for (let i = 0; i < n; i++) { const a = i * 2.4; k.ball(0.17, i % 3 ? 0x4c7a3a : 0x628f42, [x + Math.cos(a) * 0.3, y + ((i % 4) - 1) * 0.13, z - 0.1 + Math.sin(a) * 0.22]); }
  if (foil) for (const [x, y, z] of [[-1.15, 1.95, 0], [0, 2.3, 0.35], [1.1, 1.95, 0]] as const) { k.add(new THREE.ConeGeometry(0.14, 0.34, 8), 0xd8dce2, [x, y, z]); k.ball(0.04, 0x9ae070, [x, y + 0.2, z]); }
  if (shirt) k.box(2.2, 0.5, 0.06, 0xa8342a, [0, 1.1, -0.14]);
  vehicle(k, v);
}

const four = (k: Kit, hex: number, leg: number, body: [number, number, number], head: [number, number, number], legR: number) => {
  k.ball(1, hex, [0, leg + body[1] * 0.6, 0], body);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.limb([x * body[0] * 0.55, 0.05, z * body[2] * 0.62], [x * body[0] * 0.55, leg + 0.05, z * body[2] * 0.6], legR, hex);
  k.limb([0, leg + body[1], body[2] * 0.7], head, body[0] * 0.5, hex);
};
function prop(k: Kit, p: Prop, id: string) {
  const wood = 0x7a5c3c, dark = 0x3a3028;
  const someone = (seed: number, more: Partial<Look> = {}) => person(k, 0, 0, { coat: [0x6a7a4a, 0x8a4a3a, 0x3f5a78, 0xb08a4a][seed % 4]!, legs: [0x4a4238, 0x3a3f4a][seed % 2]!, skin: [0xc89068, 0x7a5038, 0xe2b896][seed % 3]!, hair: [0x3a2a1e, 0x8a8480, 0x1e1a18, 0xa86a34][(seed >> 1) % 4]!, tall: 0.94 + (seed % 5) * 0.03, ...more });
  let seed = 7; for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  switch (p) {
    case "person": someone(seed, { armR: [0.32, 1.2, 0.34] }); k.tube(0.02, 0.02, 1.5, wood, [0.32, 0.76, 0.4]); k.ball(0.2, 0x7a6a48, [0, 1.2, -0.26], [1.1, 1.4, 0.7]); k.tube(0.23, 0.23, 0.02, 0x8a6a3e, [0, 1.76, 0]); k.tube(0.12, 0.14, 0.12, 0x8a6a3e, [0, 1.82, 0]); break;
    case "cart": someone(seed); k.box(1.9, 0.08, 1.1, wood, [1.9, 0.8, 0]); for (const s of [-1, 1]) { k.box(1.9, 0.35, 0.06, wood, [1.9, 1, s * 0.55]); k.limb([1, 0.8, s * 0.4], [0.35, 0.85, s * 0.3], 0.035, wood); k.ring(0.5, 0.05, dark, [2.1, 0.5, s * 0.66]); for (let i = 0; i < 4; i++) k.box(0.04, 0.96, 0.03, wood, [2.1, 0.5, s * 0.66], [0, 0, (i * Math.PI) / 4]); } for (let i = 0; i < 9; i++) k.ball(0.2, [0xb8a468, 0x5a7a48, 0x8a4a3a][i % 3]!, [1.25 + (i % 5) * 0.33, 1.05, (i % 2) * 0.5 - 0.25], [1, 0.9, 1]); break;
    case "light": k.tube(0.12, 0.14, 0.3, 0xffc868, [0, 1.15, 0]); k.ring(0.12, 0.015, dark, [0, 1.42, 0]); k.add(new THREE.ConeGeometry(0.17, 0.12, 12), dark, [0, 1.35, 0]); k.tube(0.15, 0.15, 0.04, dark, [0, 0.98, 0]); break;
    case "pie": k.turn([[0, 0], [0.2, 0], [0.27, 0.1], [0.24, 0.12], [0, 0.17]], 0xc89048, [0, 0.02, 0.1]); for (const s of [-1, 1]) { k.ball(0.2, 0x6e6a66, [s * 0.55, 0.26, 0], [1.3, 1, 0.9]); k.ball(0.13, 0x8a8680, [s * 0.33, 0.42, 0.05]); k.ball(0.05, 0x2a2624, [s * 0.24, 0.43, 0.1], [0.8, 0.6, 1.5]); k.ball(0.025, 0x141210, [s * 0.2, 0.39, 0.05]); for (const z of [-0.07, 0.12]) k.add(new THREE.ConeGeometry(0.045, 0.09, 6), 0x4a4642, [s * 0.36, 0.56, z]); for (let i = 0; i < 5; i++) k.ball(0.075, i % 2 ? 0x2a2624 : 0x8a8680, [s * (0.82 + i * 0.09), 0.28 + i * 0.05, 0]); k.limb([s * 0.4, 0.2, 0.1], [s * 0.22, 0.1, 0.12], 0.03, 0x2a2624); } break;
    case "phone": k.box(0.95, 0.12, 0.95, 0x8a2a22, [0, 0.06, 0]); k.box(0.95, 0.22, 0.95, 0xa8342a, [0, 2.3, 0]); k.box(0.7, 0.13, 0.04, 0xfff0c0, [0, 2.3, 0.48]); k.ball(0.48, 0xa8342a, [0, 2.4, 0], [1, 0.25, 1]); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.08, 2.2, 0.08, 0xa8342a, [x * 0.43, 1.2, z * 0.43]); for (let i = 1; i < 5; i++) for (const z of [-0.43, 0.43]) k.box(0.8, 0.03, 0.03, 0xa8342a, [0, i * 0.45, z]); k.box(0.3, 0.45, 0.14, 0x23211f, [0, 1.4, -0.34]); k.limb([-0.1, 1.55, -0.22], [0.1, 1.55, -0.22], 0.035, 0x141210); break;
    case "prints": for (let i = 0; i < 9; i++) k.ball(0.13, 0x4a4030, [(i % 2) * 0.28 - 0.14, 0.02, i * 0.42 - 1.6], [0.7, 0.14, 1.35]); break;
    case "bird": k.tube(0.05, 0.06, 1.1, wood, [0, 0.55, 0]); k.box(1.6, 0.07, 0.05, wood, [0, 0.95, 0]); for (const x of id === "crow-2" ? [-0.65, -0.35, 0, 0.35, 0.65] : [0]) { k.ball(0.12, 0x1a1a22, [x, 1.16, -0.02], [0.8, 0.9, 1.4]); k.ball(0.075, 0x1a1a22, [x, 1.3, 0.12]); k.add(new THREE.ConeGeometry(0.025, 0.11, 6), 0x3a3834, [x, 1.29, 0.22], [Math.PI / 2, 0, 0]); k.box(0.09, 0.02, 0.2, 0x14141a, [x, 1.13, -0.22], [-0.3, 0, 0]); for (const s of [-1, 1]) k.ball(0.012, 0xf0e8d0, [x + s * 0.05, 1.32, 0.17]); } break;
    case "piano": k.box(1.5, 1.2, 0.5, 0x4a2c1e, [0, 0.62, -0.2]); k.box(1.5, 0.1, 0.35, 0x4a2c1e, [0, 0.72, 0.2]); k.box(1.36, 0.04, 0.2, 0xf2ead8, [0, 0.79, 0.24]); for (let i = 0; i < 17; i++) if (i % 7 !== 2 && i % 7 !== 6) k.box(0.035, 0.04, 0.11, 0x141210, [-0.62 + i * 0.078, 0.82, 0.2]); k.box(0.5, 0.35, 0.02, 0xf2ead8, [0, 1.05, 0.08], [-0.2, 0, 0]); for (const s of [-1, 1]) k.box(0.08, 0.7, 0.08, 0x4a2c1e, [s * 0.68, 0.35, 0.32]); if (id === "band") person(k, 0, 0.95, { coat: 0x5a2a4a, legs: 0x2a2830, skin: 0x7a5038, hair: 0x1e1a18 }); break;
    case "chair": k.box(0.48, 0.05, 0.48, wood, [0, 0.46, 0]); for (const x of [-1, 1]) { for (const z of [-1, 1]) k.tube(0.022, 0.018, 0.46, wood, [x * 0.2, 0.23, z * 0.2]); k.tube(0.022, 0.022, 0.6, wood, [x * 0.2, 0.76, -0.21], [-0.1, 0, 0]); } for (let i = 0; i < 3; i++) k.box(0.4, 0.07, 0.02, wood, [0, 0.66 + i * 0.15, -0.21 - i * 0.012]); break;
    case "radio": k.limb([0, 0, 0], [0.1, 2.4, 0], 0.13, 0x5a4632); k.limb([0.06, 1.3, 0], [0.8, 1.55, 0.1], 0.06, 0x5a4632); k.box(0.42, 0.3, 0.18, 0x9a5a34, [0.55, 1.74, 0.1]); k.box(0.2, 0.16, 0.02, 0xd8c8a0, [0.47, 1.75, 0.2]); k.tube(0.035, 0.035, 0.03, 0xf0e4c0, [0.67, 1.78, 0.2], [Math.PI / 2, 0, 0]); k.tube(0.006, 0.006, 0.5, 0xb9b2a4, [0.72, 2.1, 0.1], [0, 0, -0.3]); break;
    case "sign": k.tube(0.06, 0.07, 2.4, wood, [0, 1.2, 0]); for (const i of [0, 1]) { k.box(1.1, 0.24, 0.05, 0xe2d4b0, [0.42, 2.05 - i * 0.38, 0.07], [0, 0, i ? -0.09 : 0.06]); k.box(0.7, 0.05, 0.01, dark, [0.4, 2.05 - i * 0.38, 0.1], [0, 0, i ? -0.09 : 0.06]); } k.box(0.8, 0.3, 0.04, 0xc8b88a, [0, 1.2, 0.09], [0, 0, 0.05]); break;
    case "dog": four(k, 0x2e2a28, 0.34, [0.15, 0.17, 0.36], [0, 0.66, 0.42], 0.038); k.ball(0.1, 0x2e2a28, [0, 0.7, 0.44]); k.ball(0.055, 0xf0e8dc, [0, 0.66, 0.54], [0.8, 0.7, 1.3]); k.ball(0.022, 0x141210, [0, 0.68, 0.61]); k.ball(0.13, 0xf0e8dc, [0, 0.48, 0.28], [0.9, 1, 0.7]); for (const s of [-1, 1]) { k.add(new THREE.ConeGeometry(0.04, 0.1, 6), 0x2e2a28, [s * 0.06, 0.81, 0.41], [0, 0, s * -0.4]); k.ball(0.013, 0xd8b060, [s * 0.04, 0.73, 0.53]); } k.limb([0, 0.52, -0.36], [0, 0.68, -0.62], 0.035, 0x2e2a28); break;
    case "goat": four(k, 0xe4dccb, 0.46, [0.2, 0.23, 0.42], [0, 0.98, 0.52], 0.042); k.ball(0.11, 0xe4dccb, [0, 1.02, 0.58], [0.8, 0.9, 1.5]); k.add(new THREE.ConeGeometry(0.045, 0.2, 7), 0xc8bca4, [0, 0.86, 0.68], [Math.PI, 0, 0]); for (const s of [-1, 1]) { k.limb([s * 0.05, 1.12, 0.52], [s * 0.11, 1.32, 0.36], 0.024, 0x6a5c48); k.ball(0.04, 0xe4dccb, [s * 0.14, 1.04, 0.5], [1.6, 0.6, 0.8]); k.ball(0.018, 0xc8a030, [s * 0.078, 1.05, 0.65]); } k.box(0.42, 0.26, 0.03, 0xc8b88a, [0, 0.66, 0.6], [0.2, 0, 0]); k.box(0.26, 0.06, 0.01, dark, [0, 0.67, 0.62], [0.2, 0, 0]); break;
    case "door": for (const s of [-1, 1]) k.box(0.12, 2.2, 0.16, 0xe8e0d0, [s * 0.52, 1.1, 0]); k.box(1.16, 0.14, 0.18, 0xe8e0d0, [0, 2.24, 0]); k.box(0.92, 2.12, 0.07, 0x2f5a4a, [0, 1.09, 0]); for (const x of [-0.2, 0.2]) for (const y of [0.55, 1.5]) k.box(0.28, 0.65, 0.02, 0x3c6e5b, [x, y, 0.045]); k.ball(0.04, 0xd8b04a, [0.36, 1.05, 0.08]); k.box(0.24, 0.05, 0.02, 0xd8b04a, [0, 1.06, 0.05]); k.box(0.9, 0.03, 0.5, 0x8a6a44, [0, 0.02, 0.5]); break;
    case "scarecrow": k.tube(0.04, 0.05, 1.9, wood, [0, 0.95, 0]); k.tube(0.03, 0.03, 1.7, wood, [0, 1.35, 0], [0, 0, Math.PI / 2]); if (id === "cactus") { k.turn([[0.2, 0], [0.24, 0.8], [0.22, 1.7], [0.1, 1.95], [0, 2]], 0x4f7a4a, [0, 0, 0]); for (const s of [-1, 1]) { k.limb([s * 0.2, 1, 0], [s * 0.6, 1.1, 0], 0.09, 0x4f7a4a); k.limb([s * 0.6, 1.1, 0], [s * 0.6, 1.6 + s * 0.1, 0], 0.09, 0x4f7a4a); } k.turn([[0.27, 0.6], [0.28, 1.25], [0.2, 1.32]], 0x7a2e3a, [0, 0, 0]); } else { k.turn([[0.3, 0.75], [0.24, 1], [0.27, 1.35], [0.1, 1.45]], 0x7a4a34, [0, 0, 0], [1, 1, 0.7]); for (const s of [-1, 1]) { k.limb([s * 0.25, 1.36, 0], [s * 0.72, 1.33, 0], 0.075, 0x7a4a34); for (let i = 0; i < 4; i++) k.limb([s * 0.74, 1.33, 0], [s * 0.92, 1.24 + i * 0.05, (i - 1.5) * 0.05], 0.01, 0xd8b868); } k.ball(0.16, 0xd8c090, [0, 1.62, 0], [0.9, 1.1, 0.9]); for (const s of [-1, 1]) k.box(0.05, 0.05, 0.01, dark, [s * 0.055, 1.66, 0.145], [0, 0, Math.PI / 4]); } { const y = id === "cactus" ? 2 : 1.77; k.tube(0.27, 0.27, 0.02, 0x5a4430, [0, y, 0]); k.add(new THREE.ConeGeometry(0.15, 0.28, 12), 0x5a4430, [0.02, y + 0.14, 0], [0, 0, -0.15]); } break;
    case "table": k.tube(0.65, 0.65, 0.05, 0xf0e8d8, [0, 0.72, 0], undefined, 28); k.turn([[0.3, 0], [0.06, 0.1], [0.05, 0.6], [0.2, 0.7]], wood, [0, 0, 0]); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, x = Math.sin(a), z = Math.cos(a); k.turn([[0.02, 0], [0.05, 0.02], [0.06, 0.08]], 0x7aa0b8, [x * 0.42, 0.75, z * 0.42]); k.tube(0.09, 0.09, 0.01, 0x7aa0b8, [x * 0.42, 0.75, z * 0.42]); k.tube(0.18, 0.18, 0.05, wood, [x * 1.05, 0.45, z * 1.05]); k.tube(0.03, 0.05, 0.45, wood, [x * 1.05, 0.22, z * 1.05]); } k.ball(0.12, 0x7aa0b8, [0, 0.85, 0], [1.1, 0.9, 1.1]); k.limb([0.1, 0.83, 0], [0.22, 0.95, 0], 0.02, 0x7aa0b8); break;
    case "box": k.box(0.09, 1.1, 0.09, wood, [0, 0.55, 0]); k.box(0.26, 0.2, 0.46, 0x4a6a8a, [0, 1.2, 0]); k.tube(0.13, 0.13, 0.46, 0x4a6a8a, [0, 1.3, 0], [Math.PI / 2, 0, 0]); k.box(0.02, 0.22, 0.03, 0xc8402e, [0.15, id === "mailbox-2" ? 1.22 : 1.42, 0.05], [id === "mailbox-2" ? Math.PI / 2 : 0, 0, 0]); break;
    case "well": k.turn([[0.6, 0], [0.62, 0.75], [0.7, 0.78], [0.7, 0.88], [0.5, 0.88], [0.48, 0.3], [0, 0.3]], 0x8a8478, [0, 0, 0]); for (const s of [-1, 1]) k.box(0.09, 1.7, 0.09, wood, [s * 0.6, 1.4, 0]); k.tube(0.05, 0.05, 1.25, wood, [0, 1.75, 0], [0, 0, Math.PI / 2]); for (const s of [-1, 1]) k.box(1.6, 0.05, 0.75, 0x6a3a2a, [0, 2.4, s * 0.3], [s * 0.6, 0, 0]); k.tube(0.012, 0.012, 0.7, 0xb8a478, [0, 1.4, 0]); k.tube(0.13, 0.1, 0.2, wood, [0, 1, 0]); break;
    case "scope": someone(seed, { armR: [0.24, 1.2, 0.36] }); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.limb([0.5, 1.15, 0.35], [0.5 + Math.cos(a) * 0.4, 0.02, 0.35 + Math.sin(a) * 0.4], 0.022, wood); } k.limb([0.36, 1.05, 0.2], [0.75, 1.6, 0.75], 0.065, 0xb08a4a); break;
    default: eveningProp(k, p);
  }
}

/** `tags` is the element the name tags go in (the world's HUD). */
export function roadView(scene: THREE.Scene, groundY: (x: number, z: number) => number, camera: THREE.Camera, tags: HTMLElement) {
  const group = new THREE.Group(), at = new THREE.Vector3();
  group.name = "road";
  scene.add(group);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xffb050, emissiveIntensity: 0.9 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const shapes = new Map<string, THREE.BufferGeometry>(), up = new Map<string, { mesh: THREE.Mesh; tag: HTMLElement }>();
  function drop(id: string) { const u = up.get(id); if (!u) return; group.remove(u.mesh); u.tag.remove(); up.delete(id); }
  function raise(t: RoadThing) {
    const key = t.crew ? `crew:${t.crew}` : t.id;
    let g = shapes.get(key);
    if (!g) { const k = kit(); if (t.crew) crew(k, t.crew); else if (t.prop) prop(k, t.prop, t.id); g = k.done(); g.computeVertexNormals(); shapes.set(key, g); }
    const mesh = new THREE.Mesh(g, t.prop && GLOWS.has(t.prop) ? glow : t.prop === "light" ? lit : mat), tag = document.createElement("div");
    mesh.castShadow = mesh.receiveShadow = true;
    tag.className = "tag t-rival"; tag.hidden = true;
    tag.style.setProperty("--tier", t.crew ? "#e0b84a" : "#d8c8a0");
    tag.innerHTML = `<b>${esc(t.name)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ""}`;
    group.add(mesh); tags.append(tag);
    const u = { mesh, tag };
    up.set(t.id, u);
    return u;
  }
  return {
    update(things: readonly RoadThing[], clock: number, me: { x: number; z: number }) {
      group.visible = true;
      const near = things.filter((t) => Math.hypot(t.x - me.x, t.z - me.z) < SEE_R);
      for (const id of [...up.keys()]) if (!near.some((t) => t.id === id)) drop(id);
      for (const t of near) {
        const u = up.get(t.id) ?? raise(t), y = Math.max(0, groundY(t.x, t.z)), d = Math.hypot(t.x - me.x, t.z - me.z);
        // a lamp bobs where a hand would hold it; the living breathe
        const live = !!t.crew || t.prop === "person" || t.prop === "dog" || t.prop === "goat" || t.prop === "pie" || t.prop === "bird";
        u.mesh.position.set(t.x, y + (t.up ?? 0) + (t.prop === "light" ? Math.sin(clock * 1.7) * 0.06 : 0), t.z);
        u.mesh.rotation.y = t.yaw + (t.spin ?? 0) * clock;
        u.mesh.scale.set(1, live ? 1 + Math.sin(clock * 2.1 + t.x) * 0.006 : 1, 1);
        at.set(t.x, y + (t.crew ? 2.75 : 2.3), t.z).project(camera);
        const show = t.name !== "" && d < TAG_R && at.z < 1 && Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1;
        if (u.tag.hidden === show) u.tag.hidden = !show;
        if (show) { u.tag.style.left = `${((at.x + 1) / 2) * innerWidth}px`; u.tag.style.top = `${((1 - at.y) / 2) * innerHeight}px`; }
      }
    },
    /** Thing `id` as built, a pedlar and their cart or a pie: its middle on the ground, how tall it stands, how far it reaches. Undefined while it is not up. */
    size(id: string) {
      const mesh = up.get(id)?.mesh, g = mesh?.geometry;
      if (!g) return undefined;
      if (!g.boundingBox) g.computeBoundingBox();
      const { min, max } = g.boundingBox!, { x, z } = mesh.localToWorld(new THREE.Vector3((min.x + max.x) / 2, 0, (min.z + max.z) / 2));
      return { x, z, tall: max.y, reach: Math.max(max.x - min.x, max.z - min.z) / 2 };
    },
    hide() { group.visible = false; for (const u of up.values()) u.tag.hidden = true; },
  };
}
