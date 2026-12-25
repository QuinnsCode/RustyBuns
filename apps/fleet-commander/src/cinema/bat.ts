// The Duskwing's craft as the films draw them: a creased paper dart with a bat's wings. Each wing has two joints, the
// root and the knuckle, so a craft hangs in its launch tube wrapped in its own wings and lets them out once it has
// fallen clear. The fold is worked out twice from the same numbers: here, for what has to fit a tube, and in the shader
// that moves hundreds of them. Battle units throughout (a craft is about 8 long), nose +x, canopy +y.
import * as THREE from "three";
import type { Role } from "../names.ts";
import { V, loft, merge, rod, type Station } from "../view/piece.ts";
import type { Vec } from "./fx.ts";

type Plan = readonly (readonly [x: number, z: number])[];
type Shape = {
  body: readonly Station[]; canopy: readonly Station[]; canopyUp: number;
  /** Its crease: how deep the keel hangs under the nose and the tail. */
  keel: readonly [fore: number, aft: number];
  /** How far out the root, the knuckle and the tip are, and the leading and trailing x of each. */
  root: number; knuckle: number; tip: number;
  chord: { root: readonly [number, number]; knuckle: readonly [number, number]; tip: number };
  drives: readonly (readonly [x: number, y: number, z: number, r: number])[];
  /** What it carries: long rods under the root. */
  carries: readonly (readonly [z: number, y: number, r: number, from: number, to: number])[];
};
const DART: Shape = {
  body: [[-3.6, 0.42, 0.36, 0.3], [-2.4, 0.66, 0.52, 0.42], [0.4, 0.58, 0.5, 0.36], [2.4, 0.3, 0.26, 0.2], [4.7, 0.02, 0.02, 0.02]], canopy: [[-0.4, 0.3, 0.05, 0], [0.6, 0.32, 0.42, 0], [2.1, 0.08, 0.02, 0]], canopyUp: 0.4,
  keel: [0.1, 0.8], root: 0.5, knuckle: 2.7, tip: 6.1, chord: { root: [2.6, -3], knuckle: [0.7, -2.5], tip: -3.3 },
  drives: [[-3.7, 0.02, 0.27, 0.24], [-3.7, 0.02, -0.27, 0.24]], carries: [[0.95, -0.2, 0.09, -0.6, 2.3]],
};
const SHAPES: { readonly [R in Role]: Shape } = {
  interceptor: DART,
  // Blunter and deeper, two missiles under each root.
  bomber: { ...DART, body: [[-3.9, 0.8, 0.5, 0.5], [-2, 1.02, 0.74, 0.62], [1.4, 0.9, 0.66, 0.54], [3.4, 0.5, 0.34, 0.32], [4.5, 0.1, 0.06, 0.08]], canopy: [[1, 0.4, 0.05, 0], [1.9, 0.42, 0.42, 0], [3.3, 0.12, 0.02, 0]], canopyUp: 0.52, keel: [0.3, 1], root: 0.86, knuckle: 3, tip: 6.5, chord: { root: [2.2, -3.5], knuckle: [0.6, -3], tip: -3.7 }, drives: [[-4, 0.05, 0.48, 0.34], [-4, 0.05, -0.48, 0.34]], carries: [[1.05, -0.62, 0.2, -2.2, 2], [0.42, -0.92, 0.2, -2.4, 1.8]] },
  escort: { ...DART, root: 0.55, knuckle: 2.4, tip: 5.4, chord: { root: [2, -2.8], knuckle: [1.1, -2.2], tip: -2.4 }, carries: [[0.95, -0.15, 0.14, -0.8, 3.4], [0.95, 0.12, 0.07, -0.4, 2.9]] },
  scout: { ...DART, knuckle: 2.9, tip: 6.6, carries: [[0, 0.02, 0.05, 4, 6.2]] },
};
/** The hinges stand here over the craft's middle. */
const HINGE_Y = 0.12;

/** How far each joint is shut for `open` (0 wrapped, 1 out; a little past 1 as they snap): the root's angle and the knuckle's. */
const shut = (open: number): [root: number, knuckle: number] => {
  const s = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); }, past = Math.max(0, open - 1);
  return [1.42 * (1 - s(open / 0.62)) - past * 1.1, 2.86 * (1 - s((open - 0.24) / 0.76)) - past * 1.6];
};
const FOLD = /* glsl */ `
  attribute vec2 aJoint; attribute float aOpen;
  vec3 folded(vec3 p){ if (aJoint.y < .5) return p; float side = aJoint.x, past = max(0., aOpen - 1.); p.z *= side;
    float a = 1.42 * (1. - smoothstep(0., .62, aOpen)) - past * 1.1, b = 2.86 * (1. - smoothstep(.24, 1., aOpen)) - past * 1.6;
    if (aJoint.y > 1.5) { vec2 q = p.zy - vec2(uHinge.y, ${HINGE_Y}); p.zy = vec2(uHinge.y, ${HINGE_Y}) + vec2(q.x * cos(b) - q.y * sin(b), q.x * sin(b) + q.y * cos(b)); }
    vec2 r = p.zy - vec2(uHinge.x, ${HINGE_Y}); p.zy = vec2(uHinge.x, ${HINGE_Y}) + vec2(r.x * cos(a) + r.y * sin(a), -r.x * sin(a) + r.y * cos(a)); p.z *= side; return p; }`;

/** Where a point of a craft is with its wings at `open`: the shader's sum. */
export function folded(role: Role, p: Vec, side: number, joint: number, open: number): Vec {
  if (!joint) return p;
  const { root, knuckle } = SHAPES[role], [a, b] = shut(open);
  let y = p[1], z = p[2] * side;
  if (joint > 1) { const q = z - knuckle, h = y - HINGE_Y; z = knuckle + q * Math.cos(b) - h * Math.sin(b); y = HINGE_Y + q * Math.sin(b) + h * Math.cos(b); }
  const r = z - root, h = y - HINGE_Y;
  return [p[0], HINGE_Y - r * Math.sin(a) + h * Math.cos(a), (root + r * Math.cos(a) + h * Math.sin(a)) * side];
}

const INK = { hull: 0xc4ccd8, rib: 0x98a4b4, skin: 0x27303f, dark: 0x161b24, glass: 0x0a1420, glow: 0xbfe8ff } as const;
type Paint = keyof typeof INK;
type Part = { geo: THREE.BufferGeometry; paint: Paint; side: number; joint: number };

function partsOf(s: Shape): Part[] {
  const out: Part[] = [], put = (geo: THREE.BufferGeometry, paint: Paint, side = 0, joint = 0) => out.push({ geo: geo.index ? geo.toNonIndexed() : geo, paint, side, joint });
  const nose = s.body.at(-1)![0], tail = s.body[0]![0];
  put(loft(s.body, 8), "hull"); put(loft(s.canopy, 6).translate(0, s.canopyUp, 0), "glass");
  // The crease: a folded dart's keel, thin as the sheet it is folded from.
  const crease = new THREE.Shape([new THREE.Vector2(nose - 0.3, 0), new THREE.Vector2(1.4, -0.3 - s.keel[0]), new THREE.Vector2(tail - 0.2, -0.36 - s.keel[1]), new THREE.Vector2(tail + 0.7, 0)]);
  put(new THREE.ExtrudeGeometry(crease, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035), "rib");
  for (const [x, y, z, r] of s.drives) { put(new THREE.CylinderGeometry(r, r * 0.72, 0.6, 12, 1, true).rotateZ(-Math.PI / 2).translate(x + 0.2, y, z), "dark"); put(new THREE.CircleGeometry(r * 0.8, 12).rotateY(-Math.PI / 2).translate(x + 0.05, y, z), "glow"); }
  const { root: R, knuckle: K, tip: T, chord: c } = s;
  // Out along the wing the skin hangs in scallops between the fingers.
  const fingers: Plan = [[c.tip, T], [c.tip - 0.35, T * 0.8 + K * 0.2], [c.knuckle[1] - 0.95, K + (T - K) * 0.4]];
  for (const side of [1, -1]) {
    const sheet = (plan: Plan, thick: number) => new THREE.ExtrudeGeometry(new THREE.Shape(plan.map(([x, z]) => new THREE.Vector2(x, z * side))), { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, HINGE_Y + thick / 2, 0);
    const spar = (a: readonly [number, number], b: readonly [number, number], r: number, joint: number, paint: Paint = "rib") => put(rod(V(a[0], HINGE_Y, a[1] * side), V(b[0], HINGE_Y, b[1] * side), r, 6), paint, side, joint);
    put(sheet([[c.root[0], R], [c.knuckle[0], K], [c.knuckle[1], K], [c.root[1], R]], 0.09), "skin", side, 1);
    // A pale plate along the arm: what the sun finds first.
    put(sheet([[c.root[0], R], [c.knuckle[0], K], [c.knuckle[0] - 0.55, K], [c.root[0] - 1.3, R]], 0.15), "hull", side, 1);
    spar([c.root[0], R], [c.knuckle[0], K], 0.1, 1, "hull"); spar([c.root[0] - 2.2, R], [c.knuckle[1] + 0.2, K], 0.05, 1); spar([c.root[1], R], [c.knuckle[1], K], 0.045, 1);
    const knuckle = [c.knuckle[0], K] as const, edge: [number, number][] = [[c.knuckle[0], K], [c.tip, T]];
    let last: readonly [number, number] = fingers[0]!;
    for (const f of [...fingers.slice(1), [c.knuckle[1], K] as const]) { edge.push([(last[0] + f[0]) / 2 + 0.5, (last[1] + f[1]) / 2], [f[0], f[1]]); last = f; }
    put(sheet(edge, 0.06), "skin", side, 2);
    put(sheet([knuckle, [c.tip, T], [c.tip + 0.1, T - 0.35], [c.knuckle[0] - 0.7, K]], 0.12), "hull", side, 2);
    for (const [n, f] of fingers.entries()) spar(knuckle, f, n ? 0.045 : 0.075, 2, n ? "rib" : "hull");
    put(new THREE.SphereGeometry(0.17, 10, 8).translate(c.knuckle[0] - 0.1, HINGE_Y, K * side), "dark", side, 1);
    for (const [z, y, r, from, to] of s.carries) { put(rod(V(from, y, z * side), V(to, y, z * side), r, 8), r > 0.15 ? "hull" : "dark"); if (r > 0.15) put(new THREE.ConeGeometry(r, r * 3, 8).rotateZ(-Math.PI / 2).translate(to + r * 1.5, y, z * side), "dark"); }
  }
  return out;
}

const made = new Map<Role, THREE.BufferGeometry>();
/** One geometry, painted by vertex, with each vertex's joint: 0 the body, 1 the arm, 2 the hand, and which side it is on. */
/** Its points unbent, each with the wing it is on: what the fold is tried on. */
export const batPoints = (role: Role): { at: Vec; side: number; joint: number }[] => partsOf(SHAPES[role]).flatMap((p) => { const g = p.geo.getAttribute("position"); return Array.from({ length: g.count }, (_, i) => { const at: Vec = [g.getX(i), g.getY(i), g.getZ(i)]; return { at, side: p.side, joint: p.joint }; }); });
export function batGeometry(role: Role): THREE.BufferGeometry {
  let g = made.get(role);
  if (g) return g;
  const parts = partsOf(SHAPES[role]);
  g = merge(parts.map((p) => p.geo));
  const n = g.getAttribute("position").count, colour = new Float32Array(n * 3), joint = new Float32Array(n * 2), c = new THREE.Color();
  let at = 0;
  for (const p of parts) { c.setHex(INK[p.paint]); if (p.paint === "glow") c.multiplyScalar(4); for (let i = 0; i < p.geo.getAttribute("position").count; i++, at++) { c.toArray(colour, at * 3); joint[at * 2] = p.side; joint[at * 2 + 1] = p.joint; } }
  g.setAttribute("color", new THREE.BufferAttribute(colour, 3)); g.setAttribute("aJoint", new THREE.BufferAttribute(joint, 2));
  made.set(role, g);
  return g;
}

const bend = (sh: THREE.WebGLProgramParametersWithUniforms, role: Role) => {
  sh.uniforms["uHinge"] = { value: new THREE.Vector2(SHAPES[role].root, SHAPES[role].knuckle) };
  sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\nuniform vec2 uHinge; varying vec3 vCraft;${FOLD}`).replace("#include <begin_vertex>", "vec3 transformed = folded(position); vCraft = position;");
};
/** A film's worth of one kind of craft: how far open each one's wings are goes beside its matrix. */
export class Bats {
  readonly mesh: THREE.InstancedMesh;
  private readonly open: THREE.InstancedBufferAttribute;
  constructor(role: Role, most: number) {
    const geo = batGeometry(role).clone(), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.5, flatShading: true, side: THREE.DoubleSide }), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    geo.setAttribute("aOpen", this.open = new THREE.InstancedBufferAttribute(new Float32Array(most).fill(1), 1));
    m.onBeforeCompile = (sh) => {
      bend(sh, role);
      // Plates and their seams up close, and nozzles that glow.
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vCraft;\nfloat h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }")
        .replace("#include <color_fragment>", `#include <color_fragment>
          float hot = step(1.2, vColor.r); vec2 g = vec2(vCraft.x * 1.7, (abs(vCraft.z) + vCraft.y) * 2.6); g.x += floor(g.y) * .43; vec2 cell = floor(g), f = fract(g), e = min(f, 1. - f), w = fwidth(g) + .02;
          float near = clamp(1.5 - fwidth(g.x) * 3., 0., 1.), seam = 1. - min(smoothstep(0., w.x + .03, e.x), smoothstep(0., w.y + .03, e.y));
          diffuseColor.rgb *= mix(1., (.8 + .32 * h21(cell)) * (1. - seam * .5), near * (1. - hot));`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (h21(cell + 7.) - .5) * .3 * near, .2, 1.);")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vColor * hot * 2.5;");
    };
    m.customProgramCacheKey = () => "war-bat";
    depth.onBeforeCompile = (sh) => bend(sh, role); depth.customProgramCacheKey = () => "war-bat-shade";
    this.mesh = new THREE.InstancedMesh(geo, m, most);
    this.mesh.customDepthMaterial = depth; this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  put(i: number, m: THREE.Matrix4, open: number) { this.mesh.setMatrixAt(i, m); this.open.setX(i, open); }
  send(count: number) { this.mesh.count = count; this.mesh.instanceMatrix.needsUpdate = true; this.open.needsUpdate = true; }
}
