// What the film stands its cast on and beside, for a close lens: Drop Two's hold, the crystals, the stump, the hearth.
// Each is the size, and faces the way, of the plain one in ../battle/film-sets.ts it takes the place of.
import * as THREE from "three";
import { ball, cloneOf, cyl, rbox, ring } from "../battle/models.ts";
import { Bench } from "./kit.ts";
import { blob } from "./fur.ts";
import { bolts, hose, slab, smooth, tube, turned, type P3 } from "./shapes.ts";
import { NOISE, lamp, surface } from "./surface.ts";

const seeded = (s: number) => () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
const wall = surface({ color: 0x3a4048, rough: 0.6, metal: 0.3, size: 0.16, wear: 0.5, dirt: 0.4, seams: 0.7, grain: 0.06 });
const frame = surface({ color: 0x20242a, rough: 0.45, metal: 0.4, size: 0.1, wear: 0.65, dirt: 0.35, grain: 0.08 });
const steel = surface({ color: 0x54585e, rough: 0.35, metal: 0.95, size: 0.07, wear: 0.4, dirt: 0.35, grain: 0.1 });
const tread = surface({ color: 0x2a2d31, rough: 0.5, metal: 0.6, size: 0.12, wear: 0.8, dirt: 0.55, grain: 0.1 });
const white = surface({ color: 0xc9cbcc, rough: 0.55, metal: 0, size: 0.09, wear: 0.7, under: 0x2e3136, dirt: 0.45, grain: 0.1 });
const orange = surface({ color: 0xd8560e, rough: 0.5, metal: 0, size: 0.09, wear: 0.65, under: 0x33241c, dirt: 0.4, grain: 0.1 });
const black = surface({ color: 0x0c0d0f, rough: 0.7, metal: 0, size: 0.06, wear: 0.3, under: 0x303236, dirt: 0.4, grain: 0.25 });
const webbing = surface({ color: 0x6b2a1c, rough: 0.95, metal: 0, size: 0.02, wear: 0.4, under: 0x8a5a48, dirt: 0.45, grain: 0.6, weave: true });
const seat = surface({ color: 0x33392f, rough: 0.95, metal: 0, size: 0.05, wear: 0.4, under: 0x5a6150, dirt: 0.45, grain: 0.5, weave: true });

function buildCabin() {
  const k = new Bench(), g = k.root, len = 8.4, mid = -2.4, r = seeded(8), bay = (i: number) => 1.3 - i * 1.4;
  k.add(g, slab(5, 0.12, len, 0.02), tread, { y: -0.06, z: mid });
  // A raised diamond tread, with a drain down the middle.
  for (let i = 0; i < 30; i++) for (let j = -5; j <= 5; j++) if (j) k.add(g, rbox(0.1, 0.012, 0.022, 0.004), steel, { x: j * 0.17, y: 0.004, z: 1.6 - i * 0.27, ry: (i + j) % 2 ? 0.75 : -0.75 });
  k.add(g, slab(0.1, 0.02, len, 0.006), black, { y: 0.004, z: mid });
  for (const s of [-1, 1]) {
    k.add(g, slab(0.12, 2.9, len, 0.03), wall, { x: s * 2.42, y: 1.4, z: mid });
    k.add(g, slab(5.2, 0.05, 0.1, 0.02), frame, { y: 0.02, z: s > 0 ? 1.75 : -6.4 });
    // The bench: canvas slung on a tube, seat by seat, with a harness for each that nobody has done up.
    k.add(g, tube([[s * 0.88, 0.44, 1.7], [s * 0.88, 0.44, -6.4]], 0.028, 4, 12), steel), k.add(g, tube([[s * 1.62, 0.44, 1.7], [s * 1.62, 0.44, -6.4]], 0.028, 4, 12), steel);
    k.add(g, slab(0.05, 0.07, len - 0.6, 0.02), white, { x: s * 0.855, y: 0.44, z: mid });
    for (let i = 0; i < 7; i++) {
      const z = 1.05 - i * 1.22;
      k.add(g, slab(0.72, 0.05, 1.08, 0.02, (p, u, _v, t) => { p.y -= (1 - u * u) * (1 - t * t) * 0.035; }), seat, { x: s * 1.25, y: 0.435, z });
      for (const o of [-0.32, 0.32]) k.add(g, slab(0.02, 1.25, 0.055, 0.006, (p, _u, v) => { p.x += s * -0.03 * (1 - v * v); }), webbing, { x: s * 2.25, y: 1.15, z: z + o, rz: s * 0.04 });
      k.add(g, slab(0.022, 0.09, 0.1, 0.01), steel, { x: s * 2.2, y: 1.2, z: z - 0.32 }), k.add(g, cyl(0.028, 0.034, 0.44, 12), steel, { x: s * 0.9, y: 0.22, z: z + 0.5 });
    }
    for (let i = 0; i < 6; i++) {
      const z = bay(i);
      // A rib up the wall and over, holed to save weight, bolted at every joint.
      const arch = tube([[s * 2.32, 0, z], [s * 2.32, 1.3, z], [s * 2.25, 2.1, z], [s * 1.9, 2.62, z], [s * 1.2, 2.84, z], [0, 2.88, z]], 0.085, 50, 4);
      k.add(g, arch, frame), k.add(g, bolts([0.4, 0.8, 1.2, 1.6, 2.0].map((y): P3 => [s * 2.22, y, z]), [-s, 0, 0], 0.018), steel);
      k.add(g, slab(0.08, 0.3, 0.09, 0.02), white, { x: s * 2.2, y: 1.95, z });
      k.add(g, tube([[s * 1.12, 2.86, z], [s * 1.11, 2.6, z + 0.03], [s * 1.1, 2.37, z + 0.05]], 0.016, 10, 6), webbing), k.add(g, ring(0.09, 0.016, 26), orange, { x: s * 1.1, y: 2.28, z: z + 0.05, ry: 0.5 });
      // Kit on the wall between ribs: a locker, a bottle, a fuse box, netting over the lot of it.
      const w = z - 0.7;
      if (i % 2) k.add(g, slab(0.16, 0.62, 0.72, 0.03), orange, { x: s * 2.3, y: 2.0, z: w }), k.add(g, slab(0.03, 0.05, 0.16, 0.01), steel, { x: s * 2.21, y: 2.0, z: w - 0.2 }), k.add(g, slab(0.02, 0.1, 0.4, 0.008), white, { x: s * 2.215, y: 2.18, z: w });
      else {
        k.add(g, turned([[0, -0.3], [0.07, -0.29], [0.08, -0.2], [0.08, 0.2], [0.05, 0.28], [0.025, 0.3], [0.025, 0.38], [0, 0.38]], 20), orange, { x: s * 2.24, y: 1.9, z: w + 0.2 }), k.add(g, slab(0.1, 0.36, 0.3, 0.02), frame, { x: s * 2.3, y: 1.95, z: w - 0.18 });
        for (let b = 0; b < 4; b++) k.add(g, ball(0.013, 8, 6), b % 2 ? lamp(0x5dff7a, 2.5) : lamp(0xffb040, 2.5), { x: s * 2.245, y: 1.84 + b * 0.07, z: w - 0.18 });
      }
      for (let c = 0; c < 5; c++) k.add(g, tube([[s * 2.24, 1.5, z - 0.1 - c * 0.26], [s * 2.2, 1.0, z - 0.2 - c * 0.26], [s * 2.24, 0.55, z - 0.05 - c * 0.26]], 0.007, 10, 5), webbing);
    }
    // Pipes and looms along the roof, sagging where a clip has gone.
    k.add(g, tube([[s * 0.55, 2.8, 1.7], [s * 0.55, 2.8, -6.4]], 0.05, 4, 14), steel), k.add(g, tube([[s * 0.72, 2.79, 1.7], [s * 0.72, 2.79, -6.4]], 0.032, 4, 12), orange);
    for (let c = 0; c < 3; c++) k.add(g, tube(Array.from({ length: 13 }, (_, i): P3 => [s * (0.86 + c * 0.05), 2.79 - (i % 2 ? 0.04 + r() * 0.1 : 0), 1.7 - i * 0.68]), 0.013, 70, 6), black);
    k.add(g, hose([[s * 2.1, 0.3, 1.2], [s * 2.05, 0.18, -1], [s * 2.1, 0.26, -3], [s * 2.05, 0.15, -6]], 0.05, 60), black);
  }
  k.add(g, slab(5, 0.12, len, 0.02), wall, { y: 2.98, z: mid });
  // The cockpit bulkhead: a door with a wheel, a port, stencil bars, and a warning lamp over it.
  k.add(g, slab(5, 3, 0.14, 0.02), wall, { y: 1.4, z: -6.55 });
  k.add(g, slab(1.6, 2.34, 0.1, 0.12), frame, { y: 1.12, z: -6.47 }), k.add(g, slab(1.3, 2.08, 0.12, 0.12), wall, { y: 1.06, z: -6.42 });
  k.add(g, bolts(Array.from({ length: 22 }, (_, i): P3 => { const a = i / 22 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s)); return [c / m * 0.73, 1.12 + s / m * 1.1, -6.41]; }), [0, 0, 1], 0.022), steel);
  k.add(g, slab(0.62, 0.32, 0.05, 0.06), lamp(0xaee0f4, 1.5), { y: 1.62, z: -6.36 }), k.add(g, slab(0.72, 0.42, 0.04, 0.08), steel, { y: 1.62, z: -6.375 });
  k.add(g, ring(0.17, 0.022, 34), steel, { y: 1.02, z: -6.28 }); for (let i = 0; i < 3; i++) k.add(g, rbox(0.32, 0.026, 0.022, 0.008), steel, { y: 1.02, z: -6.28, rz: i * 1.047 }); k.add(g, cyl(0.04, 0.05, 0.12, 16).rotateX(Math.PI / 2), steel, { y: 1.02, z: -6.33 });
  for (let i = 0; i < 9; i++) k.add(g, slab(0.09, 0.1, 0.02, 0.004, (p, _u, v) => { p.x += v * 0.05; }), i % 2 ? black : orange, { x: -0.52 + i * 0.13, y: 0.16, z: -6.35 });
  k.add(g, slab(1.44, 0.07, 0.1, 0.02), lamp(0xcfeaff, 3), { y: 2.42, z: -6.42 });
  for (let i = 0; i < 4; i++) k.add(g, slab(0.62, 0.05, 0.24, 0.02), frame, { y: 2.9, z: 0.6 - i * 2 }), k.add(g, slab(0.5, 0.05, 0.14, 0.02), lamp(0xff3020, 5), { y: 2.875, z: 0.6 - i * 2 });
  return k.bake("cabin");
}
export const cabin = () => cloneOf("film.cabin", buildCabin);

/** Crystal: dark at the skin, lit from somewhere inside, with veils and cracks you can see into. */
const crystal = new THREE.MeshPhysicalMaterial({ color: 0x0d5a52, roughness: 0.24, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 1.6, emissive: 0xffffff, flatShading: true });
crystal.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP; varying vec3 vIn; attribute float up; varying float vUp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position; vUp = up; vIn = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; varying vec3 vIn; varying float vUp; ${NOISE}`).replace("#include <emissivemap_fragment>", `
    vec3 way = normalize(vP - vIn); float veil = 0.0, k = 1.0;
    for (int i = 1; i < 7; i++) { vec3 q = vP + way * float(i) * 0.035; float n = fbm(q * vec3(9.0, 3.5, 9.0) + 2.0); veil += k * smoothstep(0.52, 0.72, n); veil += k * 1.4 * smoothstep(0.035, 0.0, abs(vn(q * vec3(5.0, 2.2, 5.0)) - 0.5)) ; k *= 0.74; }
    float face = max(dot(normalize(normal), normalize(vViewPosition)), 0.0), rim = pow(1.0 - face, 3.0);
    totalEmissiveRadiance = mix(vec3(0.0, 0.16, 0.15), vec3(0.10, 0.72, 0.62), clamp(veil * 0.34, 0.0, 1.0)) * mix(1.15, 0.32, smoothstep(0.0, 1.0, vUp)) * (0.35 + 0.65 * face) + vec3(0.25, 0.9, 0.85) * rim * 0.35 + vec3(0.45, 1.0, 0.9) * pow(max(0.0, 1.0 - vUp), 5.0) * 0.45;`);
};
const matrix = surface({ color: 0x2c302e, rough: 0.8, metal: 0, size: 0.12, wear: 0.4, under: 0x6d8f86, dirt: 0.4, grain: 0.4 });
function buildCrystals() {
  const k = new Bench(), g = k.root, r = seeded(12), shards: THREE.BufferGeometry[] = [];
  const shard = (x: number, z: number, h: number, rx: number, rz: number, w: number) => {
    const n = 6, twist = r() * 6, pts: number[] = [], up: number[] = [], rows: [number, number, number][] = [[w * 0.8, -0.1, 0], [w * (1 + r() * 0.08), h * 0.55, 0.55], [w * 0.92, h * 0.94, 0.94]];
    const flat = Array.from({ length: n }, () => 0.8 + r() * 0.35), at = ([R, y]: readonly [number, number, number], j: number) => { const a = twist + ((j % n) / n) * Math.PI * 2; return [Math.cos(a) * R * flat[j % n]!, y + (y > h * 0.9 ? Math.sin(j * 2.1 + twist) * w * 0.35 : 0), Math.sin(a) * R * flat[j % n]!]; };
    for (let i = 0; i < 2; i++) for (let j = 0; j < n; j++) { const a = rows[i]!, b = rows[i + 1]!; pts.push(...at(a, j), ...at(b, j), ...at(a, j + 1), ...at(a, j + 1), ...at(b, j), ...at(b, j + 1)), up.push(a[2], b[2], a[2], a[2], b[2], b[2]); }
    const tip = [w * 0.22 * (r() - 0.5), h * 1.24, w * 0.22 * (r() - 0.5)], top = rows[2]!;
    for (let j = 0; j < n; j++) pts.push(...at(top, j), ...tip, ...at(top, j + 1)), up.push(0.94, 1.15, 0.94);
    const s = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)).setAttribute("up", new THREE.Float32BufferAttribute(up, 1));
    s.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1))), shards.push(s);
  };
  for (const [x, z, h, rx, rz, w] of [[0, 0, 1.5, 0.05, 0.08, 0.2], [0.28, 0.1, 1.05, 0.15, -0.4, 0.15], [-0.3, 0.06, 0.95, 0.1, 0.45, 0.14], [0.08, 0.28, 0.7, 0.5, -0.1, 0.12], [-0.12, -0.26, 0.8, -0.4, 0.15, 0.13], [0.5, -0.06, 0.45, -0.1, -0.8, 0.09], [-0.16, 0.2, 1.15, 0.22, 0.2, 0.1], [0.16, -0.12, 1.25, -0.12, -0.18, 0.11]] as const) shard(x, z, h, rx, rz, w);
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 0.25 + r() * 0.5; shard(Math.cos(a) * d, Math.sin(a) * d, 0.12 + r() * 0.34, Math.sin(a) * (0.4 + r() * 0.6), -Math.cos(a) * (0.4 + r() * 0.6), 0.025 + r() * 0.05); }
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + r(), d = 0.35 + r() * 0.35; k.add(g, blob(0.13 + r() * 0.13, (v) => 1 + 0.16 * Math.sin(v.x * 7 + i) * Math.sin(v.y * 6 + i * 2) + 0.08 * Math.sin(v.z * 17), 7), matrix, { x: Math.cos(a) * d, y: 0.02, z: Math.sin(a) * d, s: [1.2, 0.7, 1] }); }
  k.bake("crystals");
  const pos: number[] = [], up: number[] = [];
  for (const s of shards) pos.push(...s.attributes.position!.array), up.push(...s.attributes.up!.array);
  const all = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("up", new THREE.Float32BufferAttribute(up, 1));
  all.computeVertexNormals(), g.add(new THREE.Mesh(all, crystal));
  return g;
}
export const crystals = () => cloneOf("film.crystals", buildCrystals);

const bark = surface({ color: 0x3b2415, rough: 0.95, metal: 0, size: 0.07, wear: 0.35, under: 0x7a5434, dirt: 0.55, mud: 0x2c3a14, grain: 0.7 });
const char = surface({ color: 0x120d0a, rough: 0.9, metal: 0, size: 0.05, wear: 0.5, under: 0x4a4440, dirt: 0.2, grain: 0.7 });
const stone = surface({ color: 0x4f4b45, rough: 0.85, metal: 0, size: 0.11, wear: 0.35, under: 0x7c766a, dirt: 0.5, mud: 0x1a1613, grain: 0.35 });
// Physical, so the kit leaves it whole: it folds plain materials together and their shaders with them.
const cut_ = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.8 });
cut_.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; ${NOISE}`).replace("#include <color_fragment>", `#include <color_fragment>
    float a = atan(vP.z, vP.x), d = length(vP.xz) * (1.0 + 0.10 * (fbm(vec3(cos(a), sin(a), 1.0) * 1.7) - 0.5)) + 0.004 * vn(vP * 40.0), ringy = 0.5 + 0.5 * sin(d * 150.0 + 6.0 * vn(vec3(d * 9.0)));
    float split = smoothstep(0.012, 0.0, abs(sin(a * 2.5 + 1.3 + 0.25 * fbm(vP * 9.0))) * d) * step(0.06, d), saw = vn(vec3(dot(vP.xz, vec2(0.8, 0.6)) * 90.0, 1.0, 1.0));
    diffuseColor.rgb = mix(vec3(0.20, 0.10, 0.042), vec3(0.46, 0.27, 0.125), ringy * 0.65 + 0.35 * fbm(vP * 14.0)) * (0.82 + 0.25 * saw) * mix(0.62, 1.0, smoothstep(0.0, 0.2, d)) * (1.0 - 0.8 * split);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.075, 0.02), 0.8 * smoothstep(0.72, 0.9, fbm(vP * 9.0) * 0.75 + 0.55 * smoothstep(0.42, 0.62, d)));`);
};
function buildStump() {
  const k = new Bench(), g = k.root, r = seeded(6), side = new THREE.CylinderGeometry(0.62, 0.8, 0.74, 140, 20, true), p = side.attributes.position as THREE.BufferAttribute;
  const furrow = (a: number, y: number) => 0.035 * Math.sin(a * 23 + Math.sin(y * 5) * 1.2) + 0.022 * Math.sin(a * 51 + y * 7) + 0.05 * Math.sin(a * 5 + 1) * (1 - y);
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i) / 0.74 + 0.5, foot = Math.max(0, 1 - y) ** 3 * (0.26 + 0.2 * Math.sin(a * 6 + 0.8)), R = Math.hypot(p.getX(i), p.getZ(i)) + furrow(a, y) + foot; p.setXYZ(i, Math.cos(a) * R, p.getY(i) + 0.37, Math.sin(a) * R); }
  k.add(g, smooth(side), bark), k.add(g, turned([[0.6, 0.72], [0.62, 0.745], [0.605, 0.752], [0, 0.752]], 90), cut_);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, x = Math.cos(a), z = Math.sin(a); k.add(g, tube([[x * 0.68, 0.2, z * 0.68], [x * 0.98, 0.07, z * 0.98 + r() * 0.1], [x * 1.3 + r() * 0.2, 0.0, z * 1.3], [x * 1.7, -0.08, z * 1.6 + r() * 0.3]], 0.075, 20, 12), bark); }
  // Shelf fungus round one side.
  const cap = surface({ color: 0xb98a52, rough: 0.7, metal: 0, size: 0.04, wear: 0.2, under: 0xe0c090, dirt: 0.25, grain: 0.3 });
  for (let i = 0; i < 6; i++) { const a = 1.9 + i * 0.16 + r() * 0.1; k.add(g, blob(0.07 + r() * 0.04, undefined, 7), cap, { x: Math.cos(a) * 0.74, y: 0.25 + (i % 3) * 0.13, z: Math.sin(a) * 0.74, s: [1.2, 0.3, 1.1] }); }
  return k.bake("stump");
}
export const stump = () => cloneOf("film.stump", buildStump);

/** The hearth: a ring of river stones, split logs burnt through in the middle, a bed of embers that breathes. */
const coal = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float t; varying vec3 vP; ${NOISE} void main() { float n = fbm(vP * 11.0), b = fbm(vP * 5.0 + vec3(0.0, t * 0.25, t * 0.13)); float hot = smoothstep(0.38, 0.62, n * 0.5 + b * 0.55) * smoothstep(0.62, 0.1, length(vP.xz)); gl_FragColor = vec4(mix(vec3(0.006, 0.004, 0.003), mix(vec3(1.6, 0.16, 0.01), vec3(5.0, 1.9, 0.35), hot), hot), 1.0); }` });
function buildHearth() {
  const k = new Bench(), g = k.root, r = seeded(3);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + (r() - 0.5) * 0.12; k.add(g, blob(0.2 + r() * 0.06, (d) => 1 + 0.14 * Math.sin(d.x * 4 + i) * Math.sin(d.y * 5 + i * 3) + 0.07 * Math.sin(d.z * 9 + i), 12), stone, { x: Math.sin(a) * 0.95, y: 0.1, z: Math.cos(a) * 0.95, ry: r() * 6, s: [1.15, 0.72, 0.95] }); }
  for (const [a, y, l] of [[0.3, 0.17, 1.35], [1.4, 0.24, 1.25], [2.5, 0.2, 1.3], [0.9, 0.34, 0.95]] as const) {
    const log = new THREE.CylinderGeometry(0.085, 0.11, l, 30, 24), p = log.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y_ = p.getY(i), q = Math.atan2(z, x), burnt = Math.exp(-((y_ / l * 3.2) ** 2)), m = 1 + 0.09 * Math.sin(q * 9 + y_ * 4) - burnt * (0.22 + 0.1 * Math.sin(y_ * 40 + q * 3)); p.setXYZ(i, x * m, y_, z * m); }
    k.add(g, smooth(log), a === 0.9 || a === 1.4 ? char : bark, { y, ry: a, rz: Math.PI / 2 - 0.2 });
  }
  k.bake("fire");
  const bed = new THREE.Mesh(blob(0.62, (d) => 1 + 0.1 * Math.sin(d.x * 13) * Math.sin(d.z * 11), 16), coal);
  bed.scale.set(1, 0.17, 1), bed.position.y = 0.02, g.add(bed);
  g.userData.glow = (t: number) => { coal.uniforms.t!.value = t; };
  return g;
}
export const hearth = () => { const h = cloneOf("film.hearth", buildHearth); h.userData.glow = (t: number) => { coal.uniforms.t!.value = t; }; return h; };

/** What shows through the open tail: a lit hold, ribs and benches running back to a bright door. */
export function holdMap() {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, N = 768;
  c.width = c.height = N;
  const at = (u: number, v: number, k: number): [number, number] => [N / 2 + (u - 0.5) * N * k, N * 0.52 + (v - 0.52) * N * k], glow = g.createRadialGradient(N / 2, N * 0.5, 0, N / 2, N * 0.5, N * 0.72);
  glow.addColorStop(0, "#ffffff"), glow.addColorStop(0.16, "#dff2ff"), glow.addColorStop(0.45, "#6f93a8"), glow.addColorStop(1, "#1b2a34");
  g.fillStyle = glow, g.fillRect(0, 0, N, N);
  const poly = (pts: [number, number][], fill: string) => { g.fillStyle = fill, g.beginPath(); for (const [x, y] of pts) g.lineTo(x, y); g.closePath(), g.fill(); };
  for (const s of [0, 1]) {
    const x = (u: number) => s ? 1 - u : u;
    poly([at(x(0), 0.86, 1), at(x(0.24), 0.86, 1), at(x(0.24), 0.86, 0.22), at(x(0), 0.86, 0.22)], "rgba(18,26,32,.75)"), poly([at(x(0.24), 0.86, 1), at(x(0.24), 0.98, 1), at(x(0.24), 0.98, 0.22), at(x(0.24), 0.86, 0.22)], "rgba(8,12,16,.8)");
    poly([at(x(0.3), 0, 1), at(x(0.34), 0, 1), at(x(0.34), 0, 0.2), at(x(0.3), 0, 0.2)], "rgba(255,255,255,.95)");
  }
  for (let i = 0; i < 8; i++) { const k = 1.02 * 0.8 ** i, [x0, y0] = at(0.02, 0.02, k), [x1, y1] = at(0.98, 0.99, k); g.strokeStyle = `rgba(14,20,26,${0.92 - i * 0.09})`, g.lineWidth = 34 * k, g.beginPath(), g.roundRect(x0, y0, x1 - x0, y1 - y0, 70 * k), g.stroke(); g.strokeStyle = "rgba(220,240,255,.4)", g.lineWidth = 3 * k, g.stroke(); }
  poly([at(0.2, 0.05, 0.2), at(0.8, 0.05, 0.2), at(0.8, 0.98, 0.2), at(0.2, 0.98, 0.2)], "#ffffff");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace, t.anisotropy = 8;
  return t;
}

/** Sparks off a fire: `n` of them, climbing, swaying and going out. Hands back what moves them. */
export function sparks(on: THREE.Object3D, n: number, at: P3, high = 3.2) {
  const seed = new Float32Array(n * 3), r = seeded(41); for (let i = 0; i < n * 3; i++) seed[i] = r();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, high: { value: high }, k: { value: 1 } },
    vertexShader: `uniform float t; uniform float high; uniform float k; varying float vA; void main() { float life = fract(position.x + t * (0.16 + position.y * 0.22)); vec3 p = vec3((position.z - 0.5) * 0.7, 0.3 + life * high * (0.5 + position.y * 0.7), (fract(position.z * 7.3) - 0.5) * 0.6); p.x += sin(t * 2.1 + position.z * 40.0 + life * 5.0) * 0.28 * life; p.z += cos(t * 1.7 + position.x * 50.0) * 0.28 * life; vA = (1.0 - life) * smoothstep(0.0, 0.06, life) * (0.5 + 0.5 * sin(t * 17.0 + position.x * 90.0)) * k; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (5.0 + position.y * 9.0) * 3.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(5.0, 1.7, 0.3) * vA * smoothstep(0.5, 0.05, d), 1.0); }` });
  const p = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(seed, 3)), m);
  p.position.set(...at), p.frustumCulled = false, on.add(p);
  return (t: number, k = 1) => { m.uniforms.t!.value = t, m.uniforms.k!.value = k; };
}
