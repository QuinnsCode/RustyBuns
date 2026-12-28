// A grey: a civil servant, 1.25 m tall, with a lanyard. A sculpted head with lids that blink, a pot belly, arms that
// bend to wherever a hand is wanted, and hands of three long fingers and a thumb that point, wring and hold things.
// Its pose is a pure function of what `pose` is given, so the scene can be held at any second.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp01, dice, drawn, ease, Limb, mesh, mix, V, wander, wire } from "./kit.ts";

type Curl = readonly [index: number, mid: number, ring: number, thumb: number, little?: number];
/** Where a hand goes, in the trunk's own space: place, the way the fingers go, the way the palm looks, each finger's curl. */
export interface Hand { p: THREE.Vector3; d: THREE.Vector3; n: THREE.Vector3; curl: Curl; spread: number }
const hand = (p: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, curl: Curl, spread = 0.12): Hand => ({ p, d: d.normalize(), n: n.normalize(), curl, spread });
const HIP = 0.5, UPPER = 0.25, FORE = 0.25;

/** The poses, written for the screen-right hand (+x); the other side is mirrored. */
export const HANDS = {
  rest: hand(V(0.19, 0.4, 0.05), V(0.1, -1, 0.15), V(-1, 0, 0), [0.35, 0.45, 0.55, 0.3]),
  startled: hand(V(0.23, 0.98, 0.19), V(0.25, 1, 0.12), V(-0.1, 0, 1), [0.12, 0.08, 0.15, -0.2], 0.34),
  wring: hand(V(0.03, 0.69, 0.215), V(-0.75, 0.42, 0.1), V(0, -0.2, -1), [0.8, 0.95, 1.05, 0.5], 0.08),
  big: hand(V(0.43, 1.12, 0.12), V(0.35, 0.9, 0.25), V(-0.7, 0, 0.6), [0.2, 0.25, 0.3, 0.1], 0.3),
  /** "Ooh, spooky": loose fingers wiggled at chest height by somebody who has said it at every house today. */
  spook: hand(V(0.19, 0.86, 0.26), V(0.12, 0.8, 0.5), V(-0.1, -0.5, 0.9), [0.4, 0.5, 0.6, 0.25], 0.24),
  /** Mortified: a hand to each cheek. */
  cheek: hand(V(0.128, 0.945, 0.15), V(-0.12, 1, -0.1), V(-1, 0, -0.35), [0.22, 0.26, 0.32, 0.1], 0.14),
  /** A hand over the eyes: it cannot look. */
  hide: hand(V(0.13, 1.03, 0.215), V(-0.72, 0.68, -0.05), V(-0.15, 0, -1), [0.18, 0.2, 0.24, 0.2], 0.1),
  /** Scratching its head. */
  scratch: hand(V(0.215, 1.2, 0.07), V(-0.62, 0.72, -0.1), V(-0.75, -0.6, -0.1), [0.55, 0.65, 0.75, 0.3], 0.2),
  offer: hand(V(0.105, 0.74, 0.32), V(-0.25, 0.1, 1), V(0, 1, 0.05), [0.12, 0.15, 0.2, 0.1], 0.16),
  hug: hand(V(0.05, 0.74, 0.17), V(-0.95, 0.25, 0.1), V(0, 0, -1), [0.25, 0.3, 0.35, 0.2], 0.12),
  board: hand(V(0.13, 0.7, 0.24), V(-0.5, 0.3, 0.6), V(-0.4, 0.5, -0.6), [0.7, 0.8, 0.9, 0.4], 0.1),
  brow: hand(V(0.13, 1.14, 0.17), V(-0.7, 0.6, 0), V(0, -0.2, -1), [0.5, 0.4, 0.4, 0.1], 0.12),
  /** Running: both arms held out stiff, wrists up, for balance. */
  waddle: hand(V(0.35, 0.7, -0.03), V(0.85, 0.5, 0.12), V(0.3, -1, 0), [0.1, 0.05, 0.1, -0.1], 0.32),
  /** A small, sorry wave. */
  sorry: hand(V(0.25, 0.93, 0.14), V(0.15, 1, 0.1), V(0, 0, 1), [0.3, 0.35, 0.45, 0.1], 0.2),
} satisfies Record<string, Hand>;
/** Metres it goes in one full stride (both feet), so a planted foot stays where it was put. */
export const STRIDE = 0.6;
/** Where a running foot is `phase` radians into its stride: off the ground and forward for half of it, planted and going back for the other. */
export const stepOf = (phase: number) => {
  const p = phase - Math.floor(phase / (Math.PI * 2)) * Math.PI * 2, up = p < Math.PI, reach = STRIDE / 4;
  return { y: up ? 0.095 * Math.sin(p) : 0, z: up ? -reach * Math.cos(p) : reach * (1 - (2 * (p - Math.PI)) / Math.PI), toe: up ? -0.75 * Math.max(0, Math.sin(p * 1.25 - 0.5)) : 0 };
};
/** Holding a flat thing by its side edge, fingers round onto its front: `at` its middle, `half` its width halved,
 *  `low` how far under the middle, `thick` from there to its front. `s` is the hand, -1 or 1. */
export const clasp = (s: number, at: { x: number; y: number; z: number }, half: number, low: number, thick = 0): Hand => hand(V(half + 0.016 + s * at.x, at.y - low, at.z - 0.075 + thick), V(0, 0.22, 1), V(-1, 0, 0), [0.92, 0.98, 1.04, 0.5], 0.14);
export function blend(a: Hand, b: Hand, k: number): Hand {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const c = (i: 0 | 1 | 2 | 3) => mix(a.curl[i], b.curl[i], k);
  return { p: a.p.clone().lerp(b.p, k), d: a.d.clone().lerp(b.d, k), n: a.n.clone().lerp(b.n, k), curl: [c(0), c(1), c(2), c(3)], spread: mix(a.spread, b.spread, k) };
}
/** One pose after another, each over the last by how much it has come in. */
export const layered = (base: Hand, ...over: readonly (readonly [Hand, number])[]) => over.reduce((h, [to, k]) => blend(h, to, k), base);
const POINT: Curl = [0.02, 1.45, 1.55, 0.9];

export interface GreyPose {
  /** What it looks at, in the set. */
  look: THREE.Vector3;
  /** Forward lean at the hips and the sideways one, radians. */
  lean: number; tilt: number;
  /** Screen-left hand, screen-right hand. */
  left: Hand; right: Hand;
  /** 0..1 lids down (below 0, wide with alarm); 0..1 talking; 0..1 legs kicking in mid-air. */
  blink: number; talk: number; kick: number;
  /** Seconds, for breath and nerves. */
  t: number;
  roll?: number;
  /** 0..1: running, and how far through its stride it is, radians (2 PI for STRIDE metres). Still, one is nearly a person. Then it runs. */
  run?: number; stride?: number;
}

function headGeometry() {
  const g = new THREE.SphereGeometry(1, 72, 56), p = g.getAttribute("position"), colour = new Float32Array(p.count * 3), v = V();
  const bump = (x: number, y: number, sx: number, sy: number) => Math.exp(-(((v.x - x) / sx) ** 2 + ((v.y - y) / sy) ** 2)) * (v.z > 0 ? 1 : 0);
  const both = (x: number, y: number, sx: number, sy: number) => bump(x, y, sx, sy) + bump(-x, y, sx, sy);
  const r = dice(5), blot = Array.from({ length: 22 }, () => ({ at: V(r() - 0.5, r() * 0.9 - 0.1, r() - 0.5).normalize(), s: 0.1 + r() * 0.22 }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const low = clamp01((0.3 - v.y) / 1.3), socket = both(0.44, -0.06, 0.34, 0.25), brow = both(0.4, 0.3, 0.4, 0.14), cheek = both(0.55, -0.42, 0.2, 0.16);
    const nose = bump(0, -0.38, 0.09, 0.13), lips = bump(0, -0.7, 0.24, 0.07), slit = bump(0, -0.7, 0.2, 0.022), nostril = both(0.035, -0.43, 0.02, 0.025);
    const temple = Math.exp(-(((Math.abs(v.x) - 0.9) / 0.25) ** 2 + ((v.y - 0.1) / 0.3) ** 2));
    const out = 1 - 0.13 * socket + 0.045 * brow + 0.05 * cheek + 0.07 * nose + 0.03 * lips - 0.05 * slit - 0.04 * temple;
    const narrow = 1 - 0.6 * low ** 1.35, back = v.z < 0 ? 1 + 0.16 * clamp01(v.y + 0.35) : 1;
    const mark = Math.min(1, blot.reduce((s, b) => s + Math.exp(-((v.distanceTo(b.at) / b.s) ** 2)), 0));
    p.setXYZ(i, v.x * narrow * out * 0.9, v.y * (v.y < 0 ? 1.16 : 1.04) * mix(1, out, 0.4), v.z * mix(1, 0.62, low ** 1.6) * out * back);
    const shade = 1 - 0.42 * socket - 0.5 * slit - 0.26 * mark + 0.06 * cheek - 0.55 * nostril;
    colour.set([shade, shade * (1 + 0.02 * mark), shade], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colour, 3)); g.computeVertexNormals();
  return g;
}
/** Rings [y, half width, half depth, forward] up the trunk: hips, pot belly, ribs, shoulders, neck. */
const TRUNK: readonly (readonly [number, number, number, number])[] = [[0.47, 0.01, 0.01, 0], [0.48, 0.07, 0.055, 0], [0.52, 0.098, 0.08, 0.004], [0.57, 0.104, 0.098, 0.014], [0.62, 0.1, 0.105, 0.02], [0.68, 0.09, 0.088, 0.014],
  [0.74, 0.094, 0.076, 0.004], [0.79, 0.112, 0.07, 0], [0.83, 0.122, 0.06, -0.004], [0.858, 0.1, 0.052, -0.006], [0.88, 0.052, 0.042, -0.004], [0.91, 0.036, 0.036, 0], [0.96, 0.033, 0.035, 0.004], [1.03, 0.04, 0.042, 0.01]];
function trunkGeometry() {
  const N = 48, SUB = 8, rows = TRUNK.length - 1, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const row = (n: number, i: 0 | 1 | 2 | 3) => TRUNK[Math.min(rows, Math.max(0, n))]![i];
  const at = (k: number, i: 0 | 1 | 2 | 3) => {
    const a = Math.floor(k), x = k - a, p0 = row(a - 1, i), p1 = row(a, i), p2 = row(a + 1, i), p3 = row(a + 2, i);
    return p1 + 0.5 * x * (p2 - p0 + x * (2 * p0 - 5 * p1 + 4 * p2 - p3 + x * (3 * (p1 - p2) + p3 - p0)));
  };
  for (let r = 0; r <= rows * SUB; r++) for (let j = 0; j <= N; j++) {
    const k = r / SUB, a = (j / N) * Math.PI * 2, y = at(k, 0), front = Math.max(0, Math.sin(a));
    const rib = y > 0.68 && y < 0.8 ? 0.0022 * Math.sin(y * 190) * (1 - Math.abs(Math.cos(a)) * 0.4) * (0.3 + 0.7 * front) : 0, s = 0.86 + 0.14 * front + rib * 30;
    const c = Math.cos(a), back = Math.max(0, -Math.sin(a)), near = (v: number, w: number) => Math.exp(-((v / w) ** 2));
    const spine = back ** 2 * near(c, 0.13) * (y > 0.53 && y < 0.94 ? 1 : 0), knob = 0.5 + 0.5 * Math.sin(y * 205), blade = back * near(Math.abs(c) - 0.55, 0.2) * near(y - 0.775, 0.045), collar = front * near(Math.abs(c) - 0.5, 0.36) * near(y - 0.848 - 0.012 * Math.abs(c), 0.009), hip = front * near(Math.abs(c) - 0.72, 0.16) * near(y - 0.565, 0.022);
    const bony = 0.0075 * spine * (knob - 0.75) + 0.0105 * blade + 0.0075 * collar + 0.006 * hip, dark = 1 - 0.3 * spine * (1 - knob) + 0.1 * (blade + collar) - 0.16 * front * near(c, 0.5) * near(y - 0.832, 0.01);
    pos.push(Math.cos(a) * (Math.max(0.004, at(k, 1)) + rib + bony), y, Math.sin(a) * (Math.max(0.004, at(k, 2)) + rib + bony) + at(k, 3));
    uv.push((j / N) * 2, k / 4); col.push(s * dark, s * dark, s * dark);
    if (r < rows * SUB && j < N) { const q = r * (N + 1) + j; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** One bone of a finger: a capsule `len` up +y, `r0` thick at its root and `r1` at its tip. */
function bone(len: number, r0: number, r1: number) {
  const g = new THREE.CapsuleGeometry(1, 1, 4, 9), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = clamp01(y + 0.5), r = mix(r0, r1, k);
    p.setXYZ(i, p.getX(i) * r, y > 0.5 ? len + (y - 0.5) * r1 : y < -0.5 ? (y + 0.5) * r0 : k * len, p.getZ(i) * r);
  }
  g.computeVertexNormals();
  return g;
}
/** Each finger: across the palm, up it, how long, how thick; the last is the thumb. */
const FINGERS = [[-0.017, 0.055, 0.052, 0.0075], [0, 0.061, 0.058, 0.0078], [0.017, 0.054, 0.048, 0.0072], [-0.022, 0.018, 0.034, 0.0078]] as const;
/** A hand: a grey's by default, yours when things.ts asks with five fingers and a wider palm. */
export function makeHand(skin: THREE.Material, side: number, fingers: readonly (readonly [number, number, number, number])[] = FINGERS, wide: readonly [number, number, number] = [0.024, 0.036, 0.013]) {
  const root = new THREE.Group(), palm = mesh(new THREE.SphereGeometry(1, 16, 12), skin, V(0, wide[1] * 0.78, 0)); palm.scale.set(...wide); root.add(palm);
  const joints = fingers.map(([x, y, len, r]) => {
    const a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group();
    a.position.set(x * side, y, 0); b.position.y = len; c.position.y = len * 0.75;
    a.add(mesh(bone(len, r, r * 0.86), skin), b); b.add(mesh(bone(len * 0.75, r * 0.95, r * 0.76), skin), c); c.add(mesh(bone(len * 0.45, r * 0.8, r * 0.72), skin));
    root.add(a);
    return { a, b, c };
  });
  const basis = new THREE.Matrix4(), x = V(), y = V(), z = V();
  return { root, set(h: Hand) {
    y.copy(h.d).setX(h.d.x * side).normalize(); z.copy(h.n).setX(h.n.x * side); z.addScaledVector(y, -z.dot(y)).normalize(); x.crossVectors(y, z);
    root.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z)); root.position.copy(h.p).setX(h.p.x * side);
    joints.forEach(({ a, b, c }, i) => { const k = h.curl[i]!; a.rotation.set(k * 0.75, 0, (i === 3 ? 0.85 : (1 - (i === 4 ? 3 : i)) * h.spread) * side); b.rotation.x = k; c.rotation.x = k * 0.7; });
  } };
}

/** The badge on the lanyard: a photograph of itself, and an office. */
const badge = (name: string, no: string) => drawn(128, 176, (g) => {
  g.fillStyle = "#e9ecdf"; g.fillRect(0, 0, 128, 176); g.fillStyle = "#2f6f78"; g.fillRect(0, 0, 128, 34);
  g.fillStyle = "#f3f6ea"; g.font = "700 15px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.fillText("COLLECTIONS", 64, 22);
  g.fillStyle = "#9db1a6"; g.fillRect(34, 44, 60, 68); g.fillStyle = "#6e8278"; g.beginPath(); g.ellipse(64, 74, 18, 23, 0, 0, 7); g.fill(); g.fillRect(56, 94, 16, 18);
  g.fillStyle = "#0a0d0c"; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(64 + s * 8, 76, 6, 4, s * -0.4, 0, 7); g.fill(); }
  g.fillStyle = "#22302c"; g.font = "700 17px ui-monospace, Menlo, monospace"; g.fillText(name, 64, 135); g.font = "12px ui-monospace, Menlo, monospace"; g.fillText(no, 64, 156);
});

/** A long flat foot, heel to three long toes. */
function footGeometry(side: number) {
  const part = (g: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0) => g.rotateY(turn).translate(x, y, z);
  const ball = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, 16, 10).scale(x, y, z);
  return mergeGeometries([part(ball(0.022, 0.021, 0.028), 0, 0.002, -0.036), part(ball(0.029, 0.0165, 0.052), 0, 0, 0.004),
    ...[-1, 0, 1].map((i) => part(new THREE.CapsuleGeometry(0.0098, 0.036, 4, 9).rotateX(Math.PI / 2), i * 0.019, -0.006, 0.058 + (i === 0 ? 0.008 : i * side * -0.005), i * 0.24))]);
}

export type Grey = ReturnType<typeof makeGrey>;
export function makeGrey(o: { colour: number; bumps: THREE.Texture; mottle: THREE.Texture; name: string; no: string; tie: boolean; size: number; seed: number; /** How far its lids slope down at the outside: worried is more, stern is less. */ worry: number; /** Half its head's width, height and depth. */ skull: readonly [number, number, number] }) {
  const root = new THREE.Group(), trunk = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  const skin = new THREE.MeshPhysicalMaterial({ color: o.colour, map: o.mottle, roughness: 0.6, bumpMap: o.bumps, bumpScale: 1.6, vertexColors: true, sheen: 0.25, sheenRoughness: 0.5, sheenColor: 0x7fb8a4 });
  /** Damp, thin skin: light comes through where there is little of it (fingers, neck, the edge of anything), and veins show at the temples. */
  const alive = (m: THREE.MeshPhysicalMaterial, veins: number) => {
    m.customProgramCacheKey = () => `grey:${veins}`;
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vObj;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vObj;
float gHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float gNoise( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( gHash( i ), gHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( gHash( i + vec3( 0, 1, 0 ) ), gHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( gHash( i + vec3( 0, 0, 1 ) ), gHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( gHash( i + vec3( 0, 1, 1 ) ), gHash( i + vec3( 1 ) ), f.x ), f.y ), f.z ); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
{ vec3 o = vObj * ${veins > 0 ? "1.0" : "7.0"}; float warp = gNoise( o * 2.4 ), line = abs( gNoise( o * 3.1 + warp * 1.6 ) - 0.5 ), blotch = gNoise( o * 5.0 + 3.0 ), pore = gNoise( o * 46.0 );
  float vein = ( 1.0 - smoothstep( 0.0, 0.035, line ) ) * smoothstep( 0.35, 0.7, gNoise( o * 1.3 + 9.0 ) );
  diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.62, 0.74, 0.86 ), vein * ${(0.35 + veins * 0.4).toFixed(2)} );
  diffuseColor.rgb *= mix( vec3( 0.84, 0.95, 0.92 ), vec3( 1.28, 1.02, 0.96 ), smoothstep( 0.25, 0.8, blotch ) ) * ( 0.88 + 0.2 * pore ); }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
{ // what light there is behind it comes through its edges, pink-green, as through an ear
  float thin = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 2.2 );
  float over = 0.0; 
  #if NUM_SPOT_LIGHTS > 0
  vec3 toLamp = spotLights[ 0 ].position + vViewPosition; over = pow( clamp( dot( normalize( toLamp ), - normalize( vViewPosition ) ), 0.0, 1.0 ), 2.0 ) * min( dot( spotLights[ 0 ].color, vec3( 0.33 ) ) / ( 8.0 + dot( toLamp, toLamp ) ), 1.6 );
  #endif
  totalEmissiveRadiance += diffuseColor.rgb * ( vec3( 1.0, 0.6, 0.5 ) * thin * ( 0.03 + 0.5 * over ) + vec3( 0.034, 0.026, 0.024 ) ); }`);
    };
  };
  skin.roughness = 0.62; skin.clearcoat = 0.1; skin.clearcoatRoughness = 0.5; skin.envMapIntensity = 0.45; skin.specularIntensity = 0.55; skin.sheen = 0;
  const plain = skin.clone(); plain.vertexColors = false; plain.color.multiplyScalar(0.93); alive(skin, 1); alive(plain, 0);
  root.scale.setScalar(o.size); root.add(trunk); trunk.position.y = HIP; trunk.add(body); body.position.y = -HIP;
  body.add(mesh(trunkGeometry(), skin));
  // the head, big for the neck, and the eyes set into it
  const face = mesh(headGeometry(), skin); face.scale.set(...o.skull); head.add(face); head.position.set(0, 1.13, 0.022); body.add(head);
  const eyeball = new THREE.MeshPhysicalMaterial({ color: 0x020303, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.4 }), lids: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(s * 0.06, -0.008, 0.112); eye.rotation.set(0.06, s * 0.42, s * 0.42); eye.scale.set(0.058, 0.041, 0.031);
    const lid = mesh(new THREE.SphereGeometry(1.05, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), plain); lid.rotation.order = "ZYX"; lid.rotation.z = -s * o.worry; lids.push(lid);
    eye.add(mesh(new THREE.SphereGeometry(1, 32, 20), eyeball), lid); head.add(eye);
  }
  const mouth = mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: 0x1a1413, roughness: 0.5 }), V(0, -0.138, 0.083)); head.add(mouth);
  // the office's things: a lanyard and its badge, and for one of them a tie
  const strap = new THREE.MeshStandardMaterial({ color: o.tie ? 0xb8862f : 0x1f7f86, roughness: 0.8 });
  body.add(wire([V(0, 0.885, -0.05), V(-0.048, 0.885, -0.01), V(-0.062, 0.83, 0.055), V(-0.03, 0.72, 0.088), V(0, 0.665, 0.116), V(0.03, 0.72, 0.088), V(0.062, 0.83, 0.055), V(0.048, 0.885, -0.01)], 0.0036, strap, true, 60));
  body.add(mesh(new THREE.BoxGeometry(0.062, 0.086, 0.004), new THREE.MeshStandardMaterial({ map: badge(o.name, o.no), roughness: 0.35 }), V(0, 0.617, 0.132)));
  if (o.tie) {
    const s = new THREE.Shape([new THREE.Vector2(-0.011, 0), new THREE.Vector2(-0.019, -0.15), new THREE.Vector2(0, -0.178), new THREE.Vector2(0.019, -0.15), new THREE.Vector2(0.011, 0)]);
    const tie = new THREE.MeshStandardMaterial({ color: 0x7a1f1d, roughness: 0.65 }), cloth = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }), tie, V(0, 0.862, 0.052)); cloth.rotation.x = -0.2;
    const knot = mesh(new THREE.SphereGeometry(1, 12, 8), tie, V(0, 0.872, 0.045)); knot.scale.set(0.016, 0.016, 0.012);
    body.add(cloth, knot, wire([V(0, 0.878, -0.046), V(-0.045, 0.88, 0), V(0, 0.875, 0.046), V(0.045, 0.88, 0)], 0.006, tie, true));
  }
  const arm = (s: number) => { const limb = new Limb(plain, [0.034, 0.028, 0.02, 0.0175, 0.0265, 0.0205, 0.0215, 0.0165, 0.0125]), h = makeHand(plain, s); const cap = mesh(new THREE.SphereGeometry(0.036, 18, 12), plain, V(s * 0.1, 0.819, -0.002)); cap.scale.set(1.15, 0.95, 0.95); body.add(limb.mesh, h.root, cap); return { s, limb, h, shoulder: V(s * 0.112, 0.822, 0) }; };
  const arms = [arm(-1), arm(1)] as const;
  const legs = [-1, 1].map((s) => { const limb = new Limb(plain, [0.054, 0.047, 0.036, 0.0265, 0.0355, 0.0265, 0.0295, 0.024, 0.0165, 0.021], 26, 16), foot = mesh(footGeometry(s), plain); root.add(limb.mesh, foot); return { s, limb, foot }; });
  root.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true; });
  const elbow = V(), wrist = V(), reach = V(), pole = V(), here = V();
  return {
    root, body, head,
    /** The hand's group, to hang what it holds on: 0 screen-left, 1 screen-right. */
    hold: (i: 0 | 1) => arms[i].h.root,
    pose(p: GreyPose) {
      const nerves = wander(p.t * 1.6, o.seed), breath = Math.sin(p.t * 2.3 + o.seed);
      const run = ease(p.run ?? 0), beat = p.stride ?? 0;
      // it throws its weight over each foot in turn, belly first, and its head comes along a moment late
      trunk.rotation.set(p.lean + 0.012 * breath - 0.1 * run, 0.16 * run * Math.cos(beat), p.tilt + nerves * 0.018 + 0.21 * run * Math.sin(beat));
      trunk.position.y = HIP + run * (0.018 * Math.abs(Math.sin(beat)) - 0.03); body.scale.set(1 + 0.012 * breath, 1, 1 + 0.03 * breath);
      root.updateMatrixWorld(true);
      // the head turns to what it looks at, as far as a neck goes
      here.copy(p.look); body.worldToLocal(here).sub(head.position);
      const nod = p.talk * (Math.sin(p.t * 9.5 + o.seed) * 0.05 + Math.sin(p.t * 5.3) * 0.045);
      head.rotation.set(THREE.MathUtils.clamp(-Math.atan2(here.y, Math.hypot(here.x, here.z)), -0.95, 0.42) + nod + run * (0.1 + 0.13 * Math.sin(beat * 2 - 1.1)), THREE.MathUtils.clamp(Math.atan2(here.x, here.z), -1.2, 1.2) + nerves * 0.05, (p.roll ?? 0) - 0.38 * run * Math.sin(beat - 0.75) + nerves * 0.05 + p.talk * Math.sin(p.t * 3.1 + o.seed) * 0.06, "YXZ");
      for (const l of lids) l.rotation.x = mix(-0.72, 1.62, p.blink);
      const open = p.talk * (0.35 + 0.65 * Math.abs(Math.sin(p.t * 11 + o.seed) * Math.sin(p.t * 6.1)));
      mouth.scale.set(mix(0.022, 0.016, open), mix(0.0015, 0.014, open), 0.012);
      for (const a of arms) {
        a.h.set(a.s < 0 ? p.left : p.right);
        wrist.copy(a.h.root.position); reach.subVectors(wrist, a.shoulder);
        const d = Math.min(reach.length(), UPPER + FORE - 0.002); reach.normalize(); wrist.copy(a.shoulder).addScaledVector(reach, d); a.h.root.position.copy(wrist);
        const along = (d * d + UPPER * UPPER - FORE * FORE) / (2 * d), off = Math.sqrt(Math.max(0, UPPER * UPPER - along * along));
        pole.set(a.s * 0.75, -0.8, -0.45); pole.addScaledVector(reach, -pole.dot(reach)).normalize();
        elbow.copy(a.shoulder).addScaledVector(reach, along).addScaledVector(pole, off);
        a.limb.bend(a.shoulder, elbow, wrist);
      }
      for (const l of legs) {
        if (run > 0) {
          const f = stepOf(beat + (l.s > 0 ? Math.PI : 0)), x = l.s * mix(0.075, 0.1, run), y = 0.018 + f.y * run, z = 0.01 + f.z * run;
          l.limb.bend(V(l.s * 0.052, 0.51, 0), V(l.s * mix(0.068, 0.15, run), 0.27 + 0.5 * f.y * run, 0.04 + 0.6 * f.z * run + 0.7 * f.y * run), V(x, y + 0.02, z));
          l.foot.position.set(x + l.s * 0.012 * run, y, z + 0.03); l.foot.rotation.set(f.toe * run, l.s * 0.5 * run, 0);
          continue;
        }
        l.foot.rotation.set(0, 0, 0);
        const k = ease(p.kick), w = Math.sin(p.t * 13 + l.s * 1.6), x = l.s * mix(0.075, 0.13, k), y = mix(0.018, 0.1, k), z = mix(0.01, 0.22 * w, k);
        l.limb.bend(V(l.s * 0.052, 0.53, 0), V(l.s * mix(0.068, 0.12, k), 0.27, mix(0.035, 0.12 + 0.14 * w, k)), V(x, y + 0.02, z)); l.foot.position.set(x, y, z + 0.03);
      }
    },
    /** A hand on side `side`, one finger pointing at `target` (in the set), held `far` from the shoulder or from `base`. */
    pointing(side: 1 | -1, target: THREE.Vector3, far = 0.42, base = V(0.112, 0.822, 0)): Hand {
      root.updateMatrixWorld(true);
      const to = body.worldToLocal(target.clone()); to.x *= side;
      const d = to.sub(base).normalize();
      return hand(base.clone().addScaledVector(d, far), d.clone(), V(-0.2, -1, 0), POINT, 0.1);
    },
  };
}
