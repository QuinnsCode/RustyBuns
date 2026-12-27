// What flies off a breaking ship: hull plate with its ribs still on, crumpled skin, bent beams, snapped pipes, splinters,
// and lumps of ice off a shelled rock. Six small shapes made here, each drawn instanced. No two pieces come out alike:
// the shader bends, creases and tears every one by its own seed, so a torn edge is cut out of the sheet, not modelled.
import * as THREE from "three";
import type { Shard } from "./fx.ts";

export const SHAPES = ["plate", "skin", "beam", "pipes", "splinter", "ice"] as const;
export type Shape = (typeof SHAPES)[number];

const part = (seed: number, k: number) => { const v = Math.abs(Math.sin(seed * 127.1 + k) * 43758.5453); return v - Math.floor(v); };

/** Under this many battle units across, a piece is a splinter: half of what a blast throws. */
const SMALL = 1.1, BIG = 3;

/** Which shape a piece is, by its size and seed, and how it is drawn: its scale, and its spin (heavy ones turn slowly). */
export function cut(s: Pick<Shard, "size" | "seed" | "heat" | "spin">): { shape: Shape; size: [number, number, number]; spin: number } {
  const [x, y, z] = s.size, long = Math.max(x, y, z), k = part(s.seed, 3.7);
  // A cold lump as thick as it is wide came off a rock.
  if (s.heat === 0 && Math.min(x, y, z) > long * 0.6) return { shape: "ice", size: [x, y, z], spin: s.spin };
  const spin = (s.spin * 2.4) / (1 + long * 0.55);
  if (long < SMALL) return { shape: "splinter", size: [long * 1.3, long * 0.5, long * 0.55], spin };
  const shape = long < BIG ? (k < 0.5 ? "skin" : k < 0.58 ? "plate" : k < 0.82 ? "beam" : "pipes") : k < 0.45 ? "plate" : k < 0.6 ? "skin" : k < 0.84 ? "beam" : "pipes";
  if (shape === "beam") return { shape, size: [long * 1.6, long * 0.22, long * 0.18], spin };
  if (shape === "pipes") return { shape, size: [long * 1.3, long * 0.36, long * 0.36], spin };
  const wide = Math.max(Math.min(x, z), long * 0.5);
  return { shape, size: [long * 1.15, Math.sqrt(long * wide), wide * 1.3], spin };
}

type P = readonly [x: number, y: number, z: number];
/** Triangles, each corner with `aCut` (where it is on the piece, for the tear; how far past the tear it hangs on) and
 *  `aBare` (1 bare metal, 0 the ship's paint; and how hot it is of itself). */
class Build {
  private at: number[] = [];
  private cuts: number[] = [];
  private bare: number[] = [];
  /** A sheet `n` by `m`, bent later by the shader. `where` puts a point of the unit square; `on` says where the tear sees it. */
  sheet(n: number, m: number, where: (a: number, b: number) => P, on: (p: P) => readonly [number, number], reach: number, bare: number, hot = 0) {
    const put = (i: number, j: number) => { const p = where(i / n, j / m); this.at.push(...p); this.cuts.push(...on(p), reach); this.bare.push(bare, hot); };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { put(i, j); put(i, j + 1); put(i + 1, j); put(i + 1, j); put(i, j + 1); put(i + 1, j + 1); }
    return this;
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute("aCut", new THREE.Float32BufferAttribute(this.cuts, 3));
    g.setAttribute("aBare", new THREE.Float32BufferAttribute(this.bare, 2));
    return g;
  }
}
const flat = (p: P) => [p[0] * 2, p[2] * 2] as const;

/** Outer skin and inner skin, a hand apart; with `ribs`, the frames and stringers still riveted to its back. */
function panel(ribs: boolean) {
  const b = new Build(), thick = ribs ? 0.035 : 0.014;
  b.sheet(8, 6, (a, c) => [a - 0.5, 0, c - 0.5], flat, 0, 0).sheet(8, 6, (a, c) => [a - 0.5, -thick, 0.5 - c], flat, 0.02, 1);
  if (!ribs) return b.done();
  for (const x of [-0.36, -0.13, 0.11, 0.35]) {
    b.sheet(6, 1, (a, c) => [x, -thick - c * 0.085, a - 0.5], flat, 0.13, 1);
    b.sheet(6, 1, (a, c) => [x + (c - 0.5) * 0.06, -thick - 0.085, a - 0.5], flat, 0.13, 1);
  }
  for (const z of [-0.22, 0.2]) b.sheet(8, 1, (a, c) => [a - 0.5, -thick - c * 0.05, z], flat, 0.2, 1);
  return b.done();
}

/** An I-beam: a web, two flanges with some thickness, and the stubs of what was welded to it. */
function beam() {
  const b = new Build(), n = 8;
  // Each part tears at its own length: the second number tells the shader which part it is.
  const id = (k: number) => (p: P) => [p[0] * 2, k + p[2] * 0.6 + p[1] * 0.4] as const;
  b.sheet(n, 3, (a, c) => [a - 0.5, c - 0.5, 0.03], id(0), 0, 1).sheet(n, 3, (a, c) => [a - 0.5, 0.5 - c, -0.03], id(0), 0, 1);
  for (const [k, y] of [[2, 0.5], [4, -0.5]] as const) for (const h of [0, 0.09]) b.sheet(n, 2, (a, c) => [a - 0.5, y - Math.sign(y) * h, c - 0.5], id(k), 0, h ? 1 : 0);
  for (const [k, y] of [[2, 0.5], [4, -0.5]] as const) for (const z of [-0.5, 0.5]) b.sheet(n, 1, (a, c) => [a - 0.5, y - Math.sign(y) * c * 0.09, z], id(k), 0, 0.5);
  for (const x of [-0.24, 0.04, 0.27]) b.sheet(1, 1, (a, c) => [x, a - 0.5, (c - 0.5) * 0.94], id(0), 9, 1);
  b.sheet(3, 1, (a, c) => [0.04 + c * 0.07, 0.1 + a * 0.2, 0.05 + a * 1.2], id(0), 9, 1, 0.35);
  return b.done();
}

/** Four pipes of different bores, in two clamps, each snapped where it liked. */
function pipes() {
  const b = new Build(), sides = 7;
  ([[0.2, 0.12, 0.24], [-0.24, 0.2, 0.17], [-0.14, -0.26, 0.21], [0.27, -0.27, 0.11]] as const).forEach(([y, z, r], i) =>
    b.sheet(8, sides, (a, c) => { const w = c * Math.PI * 2; return [a - 0.5, y + Math.cos(w) * r, z + Math.sin(w) * r]; }, (p) => [p[0] * 2, i * 3 + Math.atan2(p[2] - z, p[1] - y) * 0.25], 0, i === 1 ? 0 : 0.7));
  for (const x of [-0.2, 0.18]) for (const [y0, z0, y1, z1] of [[0.48, -0.5, 0.48, 0.5], [-0.5, 0.5, -0.5, -0.5], [0.48, 0.5, -0.5, 0.5]] as const)
    b.sheet(2, 1, (a, c) => [x + (c - 0.5) * 0.035, y0 + (y1 - y0) * a, z0 + (z1 - z0) * a], (p) => [p[0] * 2, 0], 9, 0.8);
  return b.done();
}

/** A sliver with a fold in it: the shader throws its corners about, so its outline is never the same twice. */
function splinter() {
  const b = new Build(), pts: P[] = [[-0.5, 0, 0.05], [-0.16, 0.06, 0.42], [-0.08, -0.05, -0.36], [0.14, 0.12, 0.08], [0.5, -0.04, -0.08], [0.24, 0, 0.5]];
  for (const [i, j, k, bare] of [[0, 1, 3, 0], [0, 3, 2, 0], [3, 4, 2, 1], [1, 5, 3, 1]] as const) {
    const corner = (n: number) => pts[n] ?? pts[0]!;
    b.sheet(1, 1, (a, c) => corner(a + c === 0 ? i : a === 0 ? j : k), (p) => [p[0] * 2, pts.findIndex((q) => q === p)], 9, bare, 0.45);
  }
  return b.done();
}

function lump() {
  const g = new THREE.IcosahedronGeometry(0.62, 1), n = g.getAttribute("position").count;
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  g.setAttribute("aCut", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? 9 : 0)), 3));
  g.setAttribute("aBare", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

export const shapeOf = (s: Shape): THREE.BufferGeometry => (s === "plate" || s === "skin" ? panel(s === "plate") : s === "beam" ? beam() : s === "pipes" ? pipes() : s === "splinter" ? splinter() : lump());

const HASH = /* glsl */ `
float h1(float n){ return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
float jag(float x, float s){ float i = floor(x); return mix(h1(i + s), h1(i + 1. + s), x - i); }
`;

const VERT = /* glsl */ `#include <common>
attribute vec4 aAt, aVel, aTime; attribute vec3 aSize, aTint, aCut; attribute vec2 aBare; uniform float uT;
varying float vHot; varying vec3 vTintS, vCut; varying vec2 vBare; flat varying float vKind, vSeed;
${HASH}
vec3 turn(vec3 v, vec3 ax, float a){ return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1. - cos(a)); }
/* Bent by what tore it off, by its own seed. Sheets curl, crease and lift a corner; long things bow, kink and twist. */
vec3 wreck(vec3 p, float s, float kind){
  if (kind < 1.5) {
    float a = h1(s) * 6.283, c = h1(s + 1.) * 6.283, e = h1(s + 2.) * 6.283, thin = kind;
    float bow = dot(p.xz, vec2(cos(a), sin(a))), fold = dot(p.xz, vec2(cos(c), sin(c))), lift = dot(p.xz, vec2(cos(e), sin(e)));
    p.y += (h1(s + 3.) - .5) * (1. + thin) * bow * bow + (h1(s + 4.) - .5) * (1.1 + thin * 1.2) * max(0., fold - (h1(s + 5.) - .5) * .4);
    p.y += (.25 + .7 * h1(s + 6.)) * pow(max(0., lift - .2), 1.6) * 1.8;
    p.y += (sin(p.x * 13. + s * 40.) * sin(p.z * 11. + s * 70.) * .012 + sin(p.x * 17. - p.z * 15. + s * 9.) * .006) * (1. + thin * 2.6);
    return p;
  }
  if (kind < 3.5) {
    float x = p.x, k = (h1(s + 5.) - .5) * .5, away = max(0., x - k), tw = (h1(s + 1.) - .5) * 2.6 * x;
    if (kind > 2.5) { float id = floor(aCut.y / 3. + .5), far = max(0., abs(x) - .2); p.y += (h1(s + id * 3.1 + sign(x)) - .5) * far * far * 9.; p.z += (h1(s + id * 5.3 + sign(x)) - .5) * far * far * 9.; }
    p.yz = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * p.yz;
    p.y += (h1(s + 2.) - .5) * 3.4 * x * x + (h1(s + 3.) - .5) * 3.6 * away; p.z += (h1(s + 4.) - .5) * 3. * away;
    return p;
  }
  float at = dot(floor(p * 97. + .5), vec3(1., 7.3, 3.1));
  if (kind < 4.5) return p * (.45 + 1.1 * vec3(h1(at + s * 7.), h1(at + s * 11.), h1(at + s * 13.))) + vec3(0., (h1(at + s * 17.) - .5) * .7, 0.);
  return p * (.76 + .4 * h1(at + s * 7.)) * vec3(1., .7 + .5 * h1(s), .75 + .4 * h1(s + 1.));
}`;

const PLACE = /* glsl */ `float age = uT - aTime.x, k = age / max(aTime.y, 1e-4), s = aAt.w * 61.;
vec3 ax = normalize(vec3(sin(aAt.w * 91.), cos(aAt.w * 57.), sin(aAt.w * 23. + 1.)));
float show = age < 0. || k >= 1. ? 0. : smoothstep(1., .85, k);
vec3 transformed = aAt.xyz + aVel.xyz * age;
/* Most pieces are not thrown yet, or gone: they cost no bending. */
if (show > 0.) transformed += turn(wreck(position, s, aTime.w) * aSize, ax, aAt.w * 6.28 + age * aVel.w) * show;
vHot = aTime.z * exp(-age * .55); vTintS = aTint; vCut = aCut; vBare = aBare; vKind = aTime.w; vSeed = s;`;

// How far a point is outside what is left of the piece: over 0 it was torn away.
const TEAR = /* glsl */ `#include <common>
varying float vHot; varying vec3 vTintS, vCut; varying vec2 vBare; flat varying float vKind, vSeed;
${HASH}
float tear(vec2 q, float s){
  if (vKind > 3.5) return -1.;
  if (vKind > 1.5) { float e = sign(q.x) * 5. + floor(q.y * .5 + .5) * 3.; return abs(q.x) - .97 + .3 * h1(s + e) + (vKind > 2.5 ? .16 * jag(q.y * 4. + 20., s + e) : .26 * jag(q.y * 6. + 20., s + e)); }
  float d = max(abs(q.x), abs(q.y)) - .98 + .1 * jag((q.x + q.y) * 9., s);
  for (int i = 0; i < 5; i++) {
    float f = float(i), a = (f + .85 * h1(s + f)) * 1.2566; vec2 n = vec2(cos(a), sin(a)); float t = dot(q, vec2(-n.y, n.x)), rough = h1(s + f + 20.);
    d = max(d, dot(q, n) - .62 - .4 * h1(s + f + 9.) + ((jag(t * 2.3 + 9., s + f * 7.) - .3) * .42 + (jag(t * 7. + 30., s + f * 3.) - .4) * .15) * (.15 + rough));
  }
  float a = h1(s + 31.) * 6.283; vec2 n = vec2(cos(a), sin(a)); float on = dot(q, n) - .1 * h1(s + 33.), off = dot(q, vec2(-n.y, n.x)) + (jag(on * 6. + 9., s + 40.) - .5) * .3;
  d = max(d, on * .2 - abs(off));
  if (h1(s + 50.) > .7) { vec2 c = q - (vec2(h1(s + 51.), h1(s + 52.)) - .5) * .8; d = max(d, .1 + .16 * h1(s + 53.) - length(c) * (.7 + .6 * jag(atan(c.y, c.x) * 2.2 + 9., s))); }
  return d;
}`;

const SKIN = /* glsl */ `#include <color_fragment>
float d = tear(vCut.xy, vSeed) - vCut.z, soft = max(fwidth(d), 1e-4);
if (d > soft) discard;
diffuseColor.a = clamp(.5 - d / soft, 0., 1.);
float grime = jag(vCut.x * 5. + 20., vSeed) * jag(vCut.y * 6. + 20., vSeed + 3.), lip = smoothstep(-.07, -.03, d), bare = max(vBare.x, lip);
if (vKind < 3.5 && vKind > 2.5 && !gl_FrontFacing) bare = 1.;
vec2 seam = abs(fract(vCut.xy * vec2(1.6, 2.3) + h1(vSeed)) - .5); float line = vKind < 1.5 ? smoothstep(.47, .485, max(seam.x, seam.y)) : 0.;
vec3 paint = vTintS * (.7 + .5 * grime) * (1. - .6 * line) * mix(1., .28, smoothstep(-.3, -.04, d) * step(vKind, 3.5));
diffuseColor.rgb = vKind > 4.5 ? diffuseColor.rgb * vTintS * .75 : diffuseColor.rgb * mix(paint, vec3(.105, .1, .098) * (.7 + .6 * grime), bare);`;

// Only a torn edge burns, brightest at the lip and not all the way round; the back of the piece holds a little of it.
const GLOW = /* glsl */ `float edge = smoothstep(vKind < 1.5 ? -.42 : -.24, 0., d), side = vSeed * 7.3, patchy = vKind > 1.5 ? 1. : smoothstep(-.1, .75, dot(vCut.xy, vec2(cos(side), sin(side))) + (jag((vCut.x - vCut.y) * 2.6 + 20., vSeed + 60.) - .5) * .9);
float hot = vHot * (edge * edge * edge * patchy + vBare.y * smoothstep(-.7, 1., vCut.x) * smoothstep(-.7, 1., vCut.x) + vBare.x * .03);
totalEmissiveRadiance += vec3(1., .26, .05) * hot * 4.5 + vec3(1., .72, .36) * hot * hot * hot * 7.;`;

/** One material for all six: three.js's own lit one, placed, bent and torn in its shader. */
export function wreckage(uT: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.65, flatShading: true, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms["uT"] = uT;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", VERT).replace("#include <begin_vertex>", PLACE);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", TEAR).replace("#include <color_fragment>", SKIN).replace("#include <emissivemap_fragment>", GLOW);
  };
  return m;
}
