// The Wooka for a close lens, on the battle model's own joints, so every pose of the film fits both. Same creature: round,
// fluffy, knee-high, big black eyes with nothing behind them, and a club with a nail in it. Here it has a coat of hair,
// a wet nose, gums, claws, and the leather and bone it wears are sewn and worn.
import * as THREE from "three";
import { ball, cloneOf, cyl, rbox, ring } from "../battle/models.ts";
import type { WookaRole } from "../battle/sim.ts";
import { Bench } from "./kit.ts";
import { Pelt, blob, bump, limb } from "./fur.ts";
import { lamp, surface } from "./surface.ts";

const leather = surface({ color: 0x5a3519, rough: 0.55, metal: 0, size: 0.03, under: 0xa07a4c, wear: 0.5, dirt: 0.35, grain: 0.35 });
const hide = surface({ color: 0x7d5a36, rough: 0.8, metal: 0, size: 0.05, under: 0xb08d5e, wear: 0.35, dirt: 0.4, grain: 0.4 });
const rag = surface({ color: 0x8c2a20, rough: 0.9, metal: 0, size: 0.04, under: 0xa8705a, wear: 0.4, dirt: 0.45, grain: 0.4, weave: true });
const bone = surface({ color: 0xd9ccaa, rough: 0.5, metal: 0, size: 0.03, under: 0x8a7448, wear: 0.5, dirt: 0.3, mud: 0x4a3620, grain: 0.25 });
const wood = surface({ color: 0x5e3c20, rough: 0.75, metal: 0, size: 0.03, under: 0x9a7348, wear: 0.6, dirt: 0.3, grain: 0.6 });
const iron = surface({ color: 0x6d6a66, rough: 0.45, metal: 0.9, size: 0.02, under: 0x7a4326, wear: 0.7, dirt: 0.2, grain: 0.3 });
const rope = surface({ color: 0xa88a52, rough: 0.95, metal: 0, size: 0.012, under: 0xc8ad74, wear: 0.4, dirt: 0.4, grain: 0.8 });
const claw = surface({ color: 0x1c1512, rough: 0.35, metal: 0, size: 0.02, under: 0x5a4a3c, wear: 0.4, dirt: 0.2, grain: 0.2 });
const pad = surface({ color: 0x2a1c18, rough: 0.7, metal: 0, size: 0.02, under: 0x4a3530, wear: 0.4, dirt: 0.5, grain: 0.7 });
const gum = new THREE.MeshPhysicalMaterial({ color: 0x3a1012, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2 });
const wet = new THREE.MeshPhysicalMaterial({ color: 0x0b0807, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 });
/** Black all the way through, but an eye: a brown ring you only see when the light is right, and a wet front. */
const eye = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.015, envMapIntensity: 1.6 });
eye.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vE;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvE = normal;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vE;").replace("#include <color_fragment>", `#include <color_fragment>
    float off = acos(clamp(-normalize(vE).z, -1.0, 1.0)), spoke = 0.75 + 0.25 * sin(atan(vE.y, vE.x) * 46.0 + sin(atan(vE.y, vE.x) * 13.0) * 2.0);
    diffuseColor.rgb = mix(vec3(0.0015), vec3(0.075, 0.026, 0.008) * spoke, smoothstep(0.62, 0.8, off) * (1.0 - smoothstep(0.98, 1.12, off)));`);
};
const spark = lamp(0xffffff, 1.6), pin = lamp(0xc01414, 0.9), hex = lamp(0x7dff6a, 2.4), ember = lamp(0xff6a1a, 5);

const C = (h: number) => new THREE.Color(h), BROWN = C(0x6e3f1e), DARK = C(0x3a1e0e), CREAM = C(0xb98d58), GREY = C(0x4b4744);
const c0 = new THREE.Color();
const step = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** A tooth: bent, thick at the gum. */
function fang(len: number, r: number, bend = 0.3) {
  const g = new THREE.CylinderGeometry(r * 0.08, r, len, 10, 8).translate(0, len / 2, 0), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) / len; p.setZ(i, p.getZ(i) + k * k * len * bend); }
  g.computeVertexNormals();
  return g;
}
/** A flat strap round the body, tipped over one shoulder. */
function strap(rx: number, rz: number, wide: number, thick: number) {
  const s = new THREE.Shape([[-thick / 2, -wide / 2], [thick / 2, -wide / 2 + 0.006], [thick / 2, wide / 2 - 0.006], [-thick / 2, wide / 2]].map(([x, y]) => new THREE.Vector2(x, y)));
  const path = new THREE.CatmullRomCurve3(Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * rx, 0, Math.sin(a) * rz); }), true);
  return new THREE.ExtrudeGeometry(s, { steps: 90, extrudePath: path });
}
const tube = (pts: readonly (readonly [number, number, number])[], r: number, seg = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 8);

/** How close the lens gets: 2 fills the frame, 1 is in the scene, 0 is back in the trees. */
export type Near = 0 | 1 | 2;
function build(role: WookaRole, near: Near) {
  const k = new Bench(), fur = new Pelt(), fine = near === 2 ? 28 : near ? 20 : 9;
  const body = k.joint("body"), elder = role === "shanti";
  body.scale.setScalar(role === "chub" ? 1.4 : 1);
  const main = elder ? C(0x8d7a66) : BROWN;
  // A pear with a belly, a hump at the shoulders and a seat: paler down the front, dark along the spine.
  const pear = (d: THREE.Vector3) => 1 + bump(d, 0, -0.5, -0.8, 0.8, 0.1) + bump(d, 0, 0.75, 0.6, 0.6, 0.08) - bump(d, 0, 1, -0.2, 0.5, 0.05) + bump(d, 0, -0.8, 0.5, 0.6, 0.06);
  fur.add(body, blob(0.43, pear, fine), {
    tint: (p) => { const front = step(-0.12, -0.34, p.z) * (1 - step(0.2, 0.34, Math.abs(p.x))) * (1 - step(0.16, 0.36, p.y)), back = step(0.14, 0.4, p.z) * (1 - step(0.02, 0.2, Math.abs(p.x))); return c0.copy(main).lerp(CREAM, front * 0.85).lerp(DARK, back * 0.8); },
    long: (p) => 0.075 + 0.05 * step(0, 0.35, p.z) + 0.03 * step(0.1, -0.4, p.y),
  }, { y: 0.56, s: [1, 1.06, 0.96] });
  // A strap over one shoulder, a pouch on it, and a cord of other people's teeth.
  k.add(body, strap(0.485, 0.47, 0.07, 0.022), leather, { y: 0.6, rz: 0.62, ry: 0.35 });
  k.add(body, rbox(0.17, 0.15, 0.09, 0.035), leather, { x: 0.25, y: 0.38, z: -0.42, ry: -0.45, rz: 0.15 });
  k.add(body, rbox(0.18, 0.07, 0.1, 0.03), hide, { x: 0.25, y: 0.44, z: -0.425, ry: -0.45, rz: 0.15 });
  k.add(body, ball(0.017, 10, 8), bone, { x: 0.275, y: 0.415, z: -0.482 });
  const cord = (a: number): [number, number, number] => [Math.sin(a) * 0.37, 0.83 - 0.13 * Math.cos(a) ** 2, -Math.cos(a) * 0.46];
  k.add(body, tube(Array.from({ length: 11 }, (_, i) => cord(-1.25 + i * 0.25)), 0.009, 40), leather);
  for (let i = 0; i < 9; i++) { const a = -1 + i * 0.25, [x, y, z] = cord(a); k.add(body, fang(0.055 + ((i * 5) % 4) * 0.014, 0.016, 0.25), bone, { x, y: y + 0.004, z: z - 0.012, rx: Math.PI, rz: a * 0.35 }); }
  if (role === "chub") for (let i = 0; i < 5; i++) k.add(body, fang(0.17, 0.034, 0.3), bone, { x: -0.26 + i * 0.13, y: 0.77 - (2 - Math.abs(i - 2)) * 0.035, z: -0.44 - (2 - Math.abs(i - 2)) * 0.012, rx: Math.PI });

  const head = k.joint("head", body, 0, 1.0, -0.02);
  // Cheeks out, brow over, sockets in.
  const skull = (d: THREE.Vector3) => 1 + bump(d, 0.8, -0.45, -0.45, 0.42, 0.1) + bump(d, -0.8, -0.45, -0.45, 0.42, 0.1) - bump(d, 0.4, 0.1, -0.9, 0.3, 0.13) - bump(d, -0.4, 0.1, -0.9, 0.3, 0.13) + bump(d, 0, 0.72, -0.66, 0.42, 0.05);
  fur.add(head, blob(0.355, skull, fine), {
    tint: (p) => { const muzzle = step(-0.2, -0.32, p.z) * (1 - step(0.13, 0.25, Math.hypot(p.x, (p.y + 0.09) * 1.2))), mask = [-1, 1].reduce((m, s) => Math.max(m, 1 - step(0.13, 0.22, Math.hypot(p.x - s * 0.155, p.y - 0.04))), 0) * step(-0.12, -0.24, p.z), cheek = step(0.17, 0.3, Math.abs(p.x)) * step(0.05, -0.12, p.y); return c0.copy(main).lerp(CREAM, cheek * 0.5).lerp(DARK, mask * 0.8).lerp(CREAM, muzzle * 0.9); },
    long: (p) => { const face = step(-0.12, -0.3, p.z) * (1 - step(0.16, 0.32, Math.hypot(p.x, p.y * 0.9))); return (0.075 + 0.075 * step(0.2, 0.36, p.y) + 0.03 * step(0.2, 0.34, Math.abs(p.x))) * (1 - 0.84 * face); },
  }, { s: [1.08, 0.97, 1] });
  // The muzzle: two soft pads over a chin, short velvet all over it.
  for (const s of [-1, 1]) fur.add(head, blob(0.078, undefined, near ? 10 : 5), { tint: 0xd8b07c, long: 0.017 }, { x: s * 0.05, y: -0.105, z: -0.375, s: [1.05, 0.86, 0.95] });
  fur.add(head, blob(0.062, undefined, near ? 8 : 4), { tint: 0xc79a64, long: 0.022 }, { y: -0.185, z: -0.335, s: [1.25, 0.7, 0.9] });
  k.add(head, blob(0.05, (d) => 1 + bump(d, 0, 0.6, -0.5, 0.7, 0.18) - bump(d, 0.5, -0.35, -0.8, 0.3, 0.3) - bump(d, -0.5, -0.35, -0.8, 0.3, 0.3), 14), wet, { y: -0.045, z: -0.445, s: [1.32, 0.86, 0.85] });
  k.add(head, tube([[0, -0.085, -0.458], [0, -0.122, -0.452]], 0.006, 6), gum);
  k.add(head, tube([[-0.115, -0.128, -0.395], [-0.06, -0.162, -0.438], [0, -0.13, -0.448], [0.06, -0.162, -0.438], [0.115, -0.128, -0.395]], 0.0085, 30), gum);
  for (const [x, l] of [[-0.075, 0.075], [0.07, 0.062], [-0.032, 0.034], [0.03, 0.038]] as const) k.add(head, fang(l, 0.015, 0.15), bone, { x, y: -0.152, z: -0.433, rx: Math.PI, rz: x * 1.2 });
  for (const s of [-1, 1]) {
    k.add(head, ball(0.125, 40, 28), eye, { x: s * 0.14, y: 0.05, z: -0.29, s: [1, 1.12, 0.72] });
    k.add(head, ring(0.122, 0.012, 36), wet, { x: s * 0.14, y: 0.05, z: -0.312, s: [1, 1.12, 1], ry: -s * 0.12 });           // the lids' wet edge
    k.add(head, ball(0.024, 12, 10), spark, { x: s * 0.14 - 0.042, y: 0.108, z: -0.366, s: [1, 1.1, 0.4] });
    k.add(head, ball(0.009, 8, 6), spark, { x: s * 0.14 + 0.034, y: 0.002, z: -0.376, s: [1, 1, 0.4] });
    k.add(head, ball(0.0085, 8, 6), pin, { x: s * 0.14, y: 0.04, z: -0.381, s: [1, 1, 0.4] });
    fur.add(head, limb(0.03, 0.024, 0.17), { tint: 0x2c160a, long: 0.035 }, { x: s * 0.06, y: 0.172, z: -0.345, rz: s * 1.25 });     // a scowl
    const ear = k.joint(s < 0 ? "earL" : "earR", head, s * 0.25, 0.25, 0.02);
    fur.add(ear, blob(0.115, (d) => 1 - bump(d, 0, 0.1, -1, 0.75, 0.42), near ? 12 : 5), { tint: (p) => c0.copy(main).lerp(DARK, step(0.02, 0.1, p.y) * 0.7).lerp(CREAM, step(-0.02, -0.045, p.z) * 0.8), long: (p) => 0.045 - 0.025 * step(0, -0.05, p.z) }, { y: 0.03, s: [1, 1.05, 0.55] });
  }

  for (const s of [-1, 1]) {
    const arm = k.joint(`arm${s < 0 ? "L" : "R"}`, body, s * 0.39, 0.74, -0.04);
    arm.rotation.z = s * 0.35;
    fur.add(arm, limb(0.1, 0.072, 0.31), { tint: (p) => c0.copy(main).lerp(DARK, step(-0.1, -0.28, p.y) * 0.75), long: (p) => 0.075 - 0.04 * step(-0.14, -0.3, p.y) });
    fur.add(arm, blob(0.07, undefined, near ? 8 : 4), { tint: 0x33190b, long: 0.02 }, { y: -0.295, s: [1.05, 0.85, 1.1] });
    for (let i = 0; i < 4; i++) { // fingers, curled, a claw on each
      const a = (i - 1.2) * 0.42;
      k.add(arm, limb(0.024, 0.019, 0.075), pad, { x: Math.sin(a) * 0.052, y: -0.322, z: -0.035 - Math.cos(a) * 0.022, rx: 0.55, rz: a * 0.5 });
      k.add(arm, fang(0.042, 0.011, -0.4), claw, { x: Math.sin(a) * 0.07, y: -0.382, z: -0.075 - Math.cos(a) * 0.022, rx: Math.PI - 0.7, rz: a * 0.5 });
    }
    if (s < 0 && elder) {
      const staff = k.joint("staff", arm, 0, -0.28, -0.02);
      k.add(staff, tube([[0.01, -0.36, 0], [-0.012, 0, 0.012], [0.014, 0.4, -0.01], [0, 0.72, 0.01], [0.03, 0.9, 0]], 0.024, 40), wood);
      for (let i = 0; i < 5; i++) { const a = i * 1.257; k.add(staff, tube([[0, 0.86, 0], [Math.cos(a) * 0.09, 0.93, Math.sin(a) * 0.09], [Math.cos(a) * 0.1, 1.03, Math.sin(a) * 0.1], [Math.cos(a) * 0.045, 1.1, Math.sin(a) * 0.045]], 0.011, 16), wood); }
      k.add(staff, blob(0.062, (d) => 1 + 0.12 * Math.sin(d.x * 9) * Math.sin(d.y * 7), 8), hex, { y: 0.99 });
      for (let i = 0; i < 6; i++) k.add(staff, ring(0.029, 0.008, 14).rotateX(Math.PI / 2), rope, { y: 0.74 + i * 0.014 });
      for (let i = 0; i < 4; i++) k.add(staff, fang(0.07, 0.014, 0.2), bone, { x: Math.cos(i * 1.57) * 0.03, y: 0.72, z: Math.sin(i * 1.57) * 0.03, rx: Math.PI });
    } else if (s > 0 && role !== "boomie" && !elder) {
      const club = k.joint("club", arm, 0, -0.28, -0.02);
      club.rotation.x = 0.45;
      if (role === "sticky") {
        k.add(club, tube([[0, -0.4, 0], [0.012, 0.1, 0.008], [-0.01, 0.6, -0.008], [0, 1.02, 0]], 0.02, 40), wood);
        k.add(club, new THREE.OctahedronGeometry(0.1, 1), claw, { y: 1.12, s: [0.42, 1.35, 0.2] });
        for (let i = 0; i < 6; i++) k.add(club, ring(0.024, 0.008, 12).rotateX(Math.PI / 2), rope, { y: 0.95 + i * 0.014 });
      } else {
        if (role === "chub") club.scale.setScalar(1.5);
        // A root, knuckled and split, with cord on the grip and a nail through it, bent.
        k.add(club, new THREE.LatheGeometry([[0, -0.17], [0.04, -0.16], [0.034, -0.08], [0.032, 0.1], [0.046, 0.26], [0.085, 0.4], [0.118, 0.52], [0.116, 0.62], [0.08, 0.7], [0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)), 20), wood);
        for (const [a, y, r] of [[0.4, 0.5, 0.05], [2.3, 0.6, 0.045], [4.1, 0.44, 0.04], [5.2, 0.62, 0.035]] as const) k.add(club, blob(r, (d) => 1 + 0.15 * Math.sin(d.x * 8 + d.y * 5), 6), wood, { x: Math.cos(a) * 0.1, y, z: Math.sin(a) * 0.1 });
        for (let i = 0; i < 9; i++) k.add(club, ring(0.036, 0.0095, 14).rotateX(Math.PI / 2), rope, { y: -0.08 + i * 0.018, rz: 0.08 });
        k.add(club, tube([[-0.13, 0.57, 0], [0.05, 0.575, 0], [0.17, 0.58, 0], [0.235, 0.605, 0]], 0.0095, 20), iron);
        k.add(club, cyl(0.026, 0.026, 0.01, 12), iron, { x: -0.13, y: 0.57, rz: Math.PI / 2 });
      }
    }
    const foot = k.joint(s < 0 ? "footL" : "footR", body, s * 0.19, 0.2, 0);
    fur.add(foot, limb(0.125, 0.1, 0.24), { tint: main.getHex(), long: 0.07 }, { y: 0.02 });
    fur.add(foot, blob(0.115, undefined, near ? 9 : 4), { tint: 0x35190a, long: 0.03 }, { y: -0.135, z: -0.065, s: [0.98, 0.52, 1.35] });
    for (const x of [-0.062, 0, 0.062]) {
      k.add(foot, blob(0.036, undefined, 5), pad, { x, y: -0.155, z: -0.205 + Math.abs(x) * 0.3, s: [0.9, 0.8, 1.15] });
      k.add(foot, fang(0.05, 0.013, -0.25), claw, { x, y: -0.152, z: -0.235 + Math.abs(x) * 0.3, rx: -Math.PI / 2 - 0.25 });
    }
  }
  if (!elder) {
    // Slept in it: burrs, a leaf, twigs in the back.
    for (let i = 0; i < 3; i++) k.add(body, tube([[0.3 - i * 0.3, 0.55 + i * 0.1, 0.4], [0.34 - i * 0.32, 0.66 + i * 0.1, 0.5], [0.42 - i * 0.36, 0.74 + i * 0.12, 0.54]], 0.009, 8), wood);
    if (role === "fodder" || role === "sticky") {
      // The cap: a hide cone that has given up, sewn down one side, a knuckle bone on the end of it.
      const g = new THREE.ConeGeometry(0.215, 0.5, 28, 14, true).translate(0, 0.25, 0), p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 0.5, a = v * v * 1.9, w = 1 + 0.06 * Math.sin(v * 21 + p.getX(i) * 9); const x = p.getX(i) * w, up = 0.27 * Math.sin(Math.min(a, 1.7)) + v * 0.04; p.setXYZ(i, x * Math.cos(a) + 0.26 * v * v, up + x * -Math.sin(a) * 0.5, p.getZ(i) * w); }
      g.computeVertexNormals();
      const cloth = role === "sticky" ? rag : hide;
      cloth.side = THREE.DoubleSide;
      k.add(head, g, cloth, { x: 0.05, y: 0.3, z: 0.03, rz: -0.16, rx: 0.08 });
      k.add(head, ring(0.212, 0.026, 30).rotateX(Math.PI / 2), hide, { x: 0.05, y: 0.31, z: 0.03, rz: -0.16, rx: 0.08 });
      for (let i = 0; i < 9; i++) k.add(head, rbox(0.007, 0.03, 0.007, 0.003), rope, { x: 0.05 + Math.sin(-1 + i * 0.25) * 0.24, y: 0.315 - Math.sin(-1 + i * 0.25) * 0.035, z: 0.03 - Math.cos(-1 + i * 0.25) * 0.236, rz: i % 2 ? 0.7 : -0.7 });
      k.add(head, blob(0.05, (d) => 1 + bump(d, 0.5, 0.7, 0, 0.5, 0.25) + bump(d, -0.5, 0.7, 0, 0.5, 0.25), 8), bone, { x: 0.4, y: 0.37, z: 0.03, rz: -1.4 });
    }
  }
  if (role === "chub" || role === "sticky") {
    const h = role === "chub" ? 1.9 : 1.5, w = 0.6, pole = k.joint("flag", body, 0.15, 0.5, 0.46);
    k.add(pole, tube([[0, 0, 0], [0.015, h * 0.4, 0.01], [-0.01, h * 0.75, 0], [0, h, 0]], 0.024, 30), wood);
    k.add(pole, fang(0.2, 0.034, 0.3), bone, { y: h });
    const cloth = k.joint("flagB", pole, 0, h - 0.08, 0), g = new THREE.PlaneGeometry(w, 0.42, 22, 12), p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5, v = p.getY(i) / 0.42; p.setXYZ(i, u * w * (1 - 0.18 * Math.abs(Math.sin(v * 13))), p.getY(i) * (1 - 0.35 * u) - 0.19, Math.sin(u * 7 + v * 2) * 0.05 * u); }
    g.computeVertexNormals(), hide.side = THREE.DoubleSide;
    k.add(cloth, g, hide, { ry: Math.PI / 2 });
    k.add(cloth, blob(0.066, (d) => 1 - bump(d, 0.4, 0.1, -0.9, 0.3, 0.3) - bump(d, -0.4, 0.1, -0.9, 0.3, 0.3), 9), bone, { z: -w * 0.45, y: -0.17, x: 0.02 });
  }
  if (role === "boomie") {
    k.add(body, cyl(0.21, 0.21, 0.45, 20), wood, { y: 0.7, z: 0.46, rx: 0.2 });
    for (const y of [0.55, 0.85]) k.add(body, ring(0.215, 0.017, 26).rotateX(Math.PI / 2), iron, { y, z: 0.43 + (y - 0.55) * 0.2, rx: 0.2 });
    k.add(body, ball(0.035, 10, 8), ember, { y: 1.02, z: 0.52 });
  }
  if (elder) {
    // A skull for a mask, with the light on behind it, and a mantle of somebody grey.
    const mask = (d: THREE.Vector3) => 1 - bump(d, 0.42, 0.14, -0.9, 0.24, 0.4) - bump(d, -0.42, 0.14, -0.9, 0.24, 0.4) + bump(d, 0.75, -0.2, -0.6, 0.3, 0.1) + bump(d, -0.75, -0.2, -0.6, 0.3, 0.1) - bump(d, 0, -0.32, -1, 0.13, 0.22) + bump(d, 0, 0.45, -0.9, 0.35, 0.05);
    k.add(head, blob(0.235, mask, 26), bone, { y: 0.03, z: -0.235, s: [1.1, 1.12, 0.92] });
    for (const x of [-0.1, 0.1]) k.add(head, ball(0.034, 14, 10), hex, { x, y: 0.068, z: -0.37 });
    for (let i = 0; i < 7; i++) k.add(head, fang(0.05, 0.013, 0.1), bone, { x: (i - 3) * 0.032, y: -0.165, z: -0.41 + Math.abs(i - 3) * 0.012, rx: Math.PI });
    for (const s of [-1, 1]) k.add(head, tube([[s * 0.17, 0.25, -0.14], [s * 0.32, 0.38, -0.12], [s * 0.36, 0.55, -0.06], [s * 0.28, 0.68, -0.02]], 0.021, 24), bone);
    fur.add(body, blob(0.36, (d) => 1 - bump(d, 0, 1, 0, 0.6, 0.25), fine), { tint: (p) => c0.copy(GREY).lerp(C(0xb9b2a6), step(-0.05, 0.12, p.y) * 0.5), long: 0.15 }, { y: 0.84, z: 0.05, s: [1.35, 0.55, 1.25] });
  }
  if (role === "sticky") for (let i = 0; i < 3; i++) k.add(body, tube([[-0.15 + i * 0.08, 0.5, 0.45], [-0.25 + i * 0.1, 1.35, 0.52]], 0.012, 4), wood);
  k.bake("wooka", { hero: false, role });
  fur.grow(near === 2 ? 40 : near ? 24 : 9, near === 2 ? 190 : near ? 150 : 90);
  return k.root;
}
export const wooka = (role: WookaRole = "fodder", near: Near = 1) => cloneOf(`film.wooka:${role}:${near}`, () => build(role, near));
