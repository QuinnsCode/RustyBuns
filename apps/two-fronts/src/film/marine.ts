// The Thunder Marine for a close lens. The joints, and where the hands go, are the battle model's own; everything hung on
// them is new: armour in layers over padded cloth, worn white trim, hoses, buckles, a diving mask with somebody in it,
// and a pack that has been to a lot of places. The proportions are the joke, so they stay.
import * as THREE from "three";
import { ball, cloneOf, cyl, marine as battle, rbox, ring } from "../battle/models.ts";
import type { Trooper } from "../battle/sim.ts";
import { Bench } from "./kit.ts";
import { BOLT, bolts, cut, hose, slab, sleeve, smooth, tube, turned, type P3 } from "./shapes.ts";
import { lamp, surface } from "./surface.ts";

const plate = surface({ color: 0x15171c, rough: 0.42, metal: 0.35, size: 0.06, wear: 0.6, dirt: 0.32, clear: 0.25, grain: 0.09 });
const cloth = surface({ color: 0x23252a, rough: 0.92, metal: 0, size: 0.03, wear: 0.12, under: 0x4a4d52, dirt: 0.35, grain: 0.5, weave: true });
const white = surface({ color: 0xd9dadb, rough: 0.55, metal: 0, size: 0.05, wear: 0.75, under: 0x34373c, dirt: 0.42, grain: 0.2 });
const gold = surface({ color: 0xc8922c, rough: 0.34, metal: 0.85, size: 0.06, wear: 0.4, under: 0x7a6a40, dirt: 0.25, grain: 0.06 });
const canvas = surface({ color: 0x33372f, rough: 0.95, metal: 0, size: 0.05, wear: 0.25, under: 0x5d6152, dirt: 0.45, grain: 0.55, weave: true });
const box = surface({ color: 0x272b31, rough: 0.6, metal: 0.2, size: 0.09, wear: 0.65, dirt: 0.4, grain: 0.2, seams: 0.33 });
const orange = surface({ color: 0xe0590c, rough: 0.48, metal: 0, size: 0.05, wear: 0.55, under: 0x3a2a22, dirt: 0.35, clear: 0.3, grain: 0.18 });
const steel = surface({ color: 0x4a4e55, rough: 0.36, metal: 0.9, size: 0.03, wear: 0.5, dirt: 0.25, grain: 0.2 });
const rubber = surface({ color: 0x0e0f11, rough: 0.72, metal: 0, size: 0.03, wear: 0.3, under: 0x2c2e31, dirt: 0.4, grain: 0.4 });
const mud = surface({ color: 0x33281c, rough: 1, metal: 0, size: 0.05, wear: 0, dirt: 0.8, grain: 1 });
const webbing = surface({ color: 0x4b4a3a, rough: 0.95, metal: 0, size: 0.012, wear: 0.3, under: 0x6f6d58, dirt: 0.4, grain: 0.7, weave: true });
const skin = new THREE.MeshPhysicalMaterial({ color: 0x9a6a4c, roughness: 0.55, sheen: 0.3 });
const sclera = new THREE.MeshPhysicalMaterial({ color: 0xe8e6e0, roughness: 0.2, clearcoat: 1, emissive: 0x20262b }), pupil = new THREE.MeshPhysicalMaterial({ color: 0x080606, roughness: 0.1, clearcoat: 1 });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x8fc4dc, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.4, depthWrite: false });
const red = lamp(0xff2a20, 3), green = lamp(0x4dff70, 2.4), cyan = lamp(0x8fe0ff, 2);

const SKINS = [0x8a5a3c, 0xc08a66, 0x4f3020, 0xa87452];
type On = THREE.Object3D;

function legs(k: Bench, at: (n: string) => On) {
  for (const s of [-1, 1]) {
    const leg = at(s < 0 ? "legL" : "legR"), knee = at(s < 0 ? "kneeL" : "kneeR"), len = -knee.position.y;
    k.add(leg, sleeve(0.125, 0.1, len + 0.02, 5), cloth);
    // Thigh: a front plate that wraps round the outside, a strap behind it.
    k.add(leg, slab(0.255, 0.33, 0.12, 0.035, (p, u, v) => { p.z += u * u * 0.07; p.x *= 1 - 0.12 * -v * 0.5; p.z -= 0.012 * (1 - v * v); }), plate, { y: -0.2, z: -0.105 });
    k.add(leg, slab(0.05, 0.27, 0.19, 0.02), plate, { x: s * 0.125, y: -0.18, z: 0.0 });
    k.add(leg, slab(0.022, 0.2, 0.07, 0.008), white, { x: s * 0.152, y: -0.18, z: 0 });
    for (const y of [-0.12, -0.27]) k.add(leg, ring(0.127, 0.014, 24).rotateX(Math.PI / 2), webbing, { y, s: [1, 1.8, 1.03] });
    k.add(leg, bolts([[-0.1, -0.075, -0.142], [0.1, -0.075, -0.142], [-0.095, -0.325, -0.142], [0.095, -0.325, -0.142]], [0, 0, -1]), steel);
    // Knee: a white cup, bolted, with its spike.
    k.add(knee, slab(0.2, 0.19, 0.1, 0.045, (p, u, v) => { p.z += (u * u + v * v) * 0.035; }), white, { z: -0.115, y: 0.01 });
    k.add(knee, ring(0.062, 0.012, 24), steel, { z: -0.168, y: 0.01 });
    k.add(knee, turned([[0.045, 0], [0.036, 0.02], [0.02, 0.07], [0.002, 0.135]], 12).rotateX(-Math.PI / 2), gold, { y: 0.01, z: -0.162 });
    k.add(knee, sleeve(0.112, 0.09, 0.44, 5), cloth);
    k.add(knee, slab(0.235, 0.32, 0.15, 0.04, (p, u, v) => { p.z += u * u * 0.075; p.x *= 1 + v * 0.1; p.z -= Math.max(0, 1 - Math.abs(u) * 5) * 0.016; }), plate, { y: -0.24, z: -0.09 });
    k.add(knee, slab(0.17, 0.028, 0.03, 0.008, (p, u) => { p.z += u * u * 0.03; }), white, { y: -0.115, z: -0.168 });
    k.add(knee, slab(0.2, 0.28, 0.07, 0.03, (p, u) => { p.z -= u * u * 0.05; }), plate, { y: -0.23, z: 0.11 });
    for (const y of [-0.16, -0.31]) k.add(knee, slab(0.022, 0.036, 0.1, 0.008), webbing, { x: s * 0.118, y, z: 0.03 }), k.add(knee, slab(0.014, 0.045, 0.04, 0.006), steel, { x: s * 0.13, y, z: 0.0 });
    // Boot: a big one, laced by buckles, mud past the ankle, a sole you could climb with.
    k.add(knee, slab(0.24, 0.17, 0.27, 0.05, (p, _u, v, t) => { p.z *= 1 - v * 0.08; p.y += Math.max(0, -t) * -0.012; }), rubber, { y: -0.41, z: 0.0 });
    k.add(knee, slab(0.245, 0.135, 0.25, 0.055, (p, u, v, t) => { p.y -= Math.max(0, -t) * Math.max(0, v) * 0.035; p.x *= 1 + 0.06 * -t; p.z -= (1 - u * u) * 0.02 * Math.max(0, -t); }), plate, { y: -0.445, z: -0.13 });
    k.add(knee, slab(0.255, 0.085, 0.1, 0.035, (p, u) => { p.z += u * u * 0.04; }), white, { y: -0.455, z: -0.225 });
    k.add(knee, slab(0.27, 0.05, 0.43, 0.02, (p, u, _v, t) => { if (t < 0) p.x *= 1 - 0.12 * t * t; void u; }), mud, { y: -0.492, z: -0.075 });
    for (let i = 0; i < 7; i++) for (const x of [-0.075, 0.075]) k.add(knee, rbox(0.1, 0.034, 0.04, 0.008), rubber, { x, y: -0.523, z: 0.105 - i * 0.058, ry: x > 0 ? 0.25 : -0.25 });
    for (const y of [-0.36, -0.41]) k.add(knee, slab(0.2, 0.02, 0.022, 0.006, (p, u) => { p.z += u * u * 0.04; }), webbing, { y, z: -0.148 }), k.add(knee, slab(0.04, 0.03, 0.014, 0.005), steel, { x: s * 0.05, y, z: -0.158 });
  }
}

function trunk(k: Bench, at: (n: string) => On) {
  const hips = at("hips"), torso = at("torso");
  k.add(hips, slab(0.47, 0.25, 0.32, 0.09, (p, _u, v) => { p.x *= 1 + v * 0.06; }), cloth, { y: 0.01 });
  k.add(hips, slab(0.2, 0.2, 0.08, 0.03, (p, u, v) => { p.x *= 1 + v * 0.35; p.z += u * u * 0.03; }), plate, { y: -0.06, z: -0.17 });
  for (const s of [-1, 1]) k.add(hips, slab(0.09, 0.24, 0.28, 0.03, (p, _u, v) => { p.x += s * (1 - v) * 0.018; }), plate, { x: s * 0.255, y: -0.05, z: 0 });
  k.add(hips, slab(0.54, 0.075, 0.37, 0.05), webbing, { y: 0.12 });
  k.add(hips, slab(0.13, 0.095, 0.035, 0.014), steel, { y: 0.12, z: -0.195 }), k.add(hips, slab(0.075, 0.045, 0.02, 0.01), gold, { y: 0.12, z: -0.214 });
  for (const [x, z, ry] of [[0.17, -0.2, 0], [-0.17, -0.2, 0], [0.285, -0.06, 1.4], [-0.285, -0.06, -1.4], [0.285, 0.1, 1.57], [-0.285, 0.1, -1.57]] as const) {
    k.add(hips, slab(0.105, 0.14, 0.075, 0.02, (p, _u, v) => { p.z *= 1 - v * 0.12; }), canvas, { x, y: 0.04, z, ry });
    k.add(hips, slab(0.112, 0.055, 0.085, 0.016), canvas, { x, y: 0.095, z, ry });
    k.add(hips, ball(0.0105, 8, 6), steel, { x: x + Math.sin(-ry) * 0.045, y: 0.078, z: z - Math.cos(ry) * 0.045 });
  }
  // Padded waist, then three lames that slide over one another, then the chest: built like a fridge.
  k.add(torso, turned([[0.2, -0.04], [0.215, 0], [0.2, 0.03], [0.218, 0.06], [0.203, 0.09], [0.222, 0.12], [0.21, 0.16]], 30), cloth, { s: [1.05, 1, 0.8] });
  for (let i = 0; i < 3; i++) k.add(torso, slab(0.34 + i * 0.045, 0.085, 0.05, 0.018, (p, u) => { p.z += u * u * 0.07; }), plate, { y: 0.045 + i * 0.062, z: -0.185 - i * 0.012, rx: -0.14 });
  k.add(torso, slab(0.74, 0.44, 0.4, 0.12, (p, u, v, t) => { p.x *= 1 + v * 0.05; if (t < 0) p.z -= (1 - u * u) * 0.035 + Math.max(0, v) * 0.012; p.z *= 1 + v * 0.05; }, 13), plate, { y: 0.4 });
  for (const s of [-1, 1]) k.add(torso, slab(0.3, 0.23, 0.05, 0.03, (p, u, v) => { p.z += u * s * u * s * 0.012 + v * v * 0.012; p.y += u * s * 0.02; }), plate, { x: s * 0.175, y: 0.44, z: -0.232, ry: -s * 0.1 });
  k.add(torso, slab(0.46, 0.2, 0.03, 0.014, (p, u, v) => { p.z += u * u * 0.022; p.x *= 1 + v * 0.1; }), white, { y: 0.455, z: -0.272 });
  k.add(torso, bolts([[-0.21, 0.53, -0.272], [0.21, 0.53, -0.272], [-0.195, 0.385, -0.272], [0.195, 0.385, -0.272]], [0, 0, -1], 0.012), steel);
  k.add(torso, cut(BOLT, 0.018), orange, { y: 0.455, z: -0.296, s: [1.05, 0.78, 1] });
  for (const s of [-1, 1]) {
    k.add(torso, ring(0.036, 0.01, 18), steel, { x: s * 0.21, y: 0.27, z: -0.243 });
    k.add(torso, turned([[0.034, 0], [0.028, 0.02], [0.016, 0.07], [0.002, 0.125]], 12).rotateX(-Math.PI / 2), gold, { x: s * 0.21, y: 0.27, z: -0.24 });
    // Pack straps over the shoulders, a buckle each, and an air hose under the arm.
    k.add(torso, slab(0.075, 0.022, 0.5, 0.008, (p, _u, _v, t) => { p.y -= t * t * 0.09; }), webbing, { x: s * 0.2, y: 0.655, z: 0.02 });
    k.add(torso, slab(0.07, 0.17, 0.02, 0.008), webbing, { x: s * 0.2, y: 0.575, z: -0.238, rx: 0.1 });
    k.add(torso, slab(0.092, 0.045, 0.025, 0.01), steel, { x: s * 0.2, y: 0.565, z: -0.253 });
    k.add(torso, hose([[s * 0.12, 0.33, -0.25], [s * 0.3, 0.2, -0.27], [s * 0.42, 0.16, -0.05], [s * 0.4, 0.22, 0.25]], 0.026, 17), rubber);
    k.add(torso, cyl(0.034, 0.034, 0.035, 12).rotateX(Math.PI / 2), steel, { x: s * 0.12, y: 0.335, z: -0.247 });
  }
  // Two grenades, on the side the hand is.
  for (const y of [0.33]) k.add(torso, turned([[0, -0.05], [0.03, -0.045], [0.036, 0], [0.03, 0.045], [0.014, 0.055], [0.014, 0.075], [0, 0.076]], 14), canvas, { x: -0.31, y, z: -0.25 }), k.add(torso, ring(0.016, 0.0035, 12), steel, { x: -0.31, y: y + 0.075, z: -0.262 });
  // The tabard, hanging in folds, its bolt painted on.
  const fold = (p: THREE.Vector3, u: number, v: number) => { p.z += Math.sin(u * 7 + 0.6) * 0.012 * (1 - v) + (1 - v) * -0.008; p.x *= 1 + (1 - v) * 0.05; };
  k.add(torso, slab(0.27, 0.33, 0.014, 0.005, fold, 15), white, { y: -0.13, z: -0.232 });
  k.add(torso, cut(BOLT, 0.005, 0.001), orange, { y: -0.12, z: -0.253, s: [1.1, 0.85, 1] });
  // The gorget.
  k.add(torso, turned([[0.2, 0], [0.225, 0.02], [0.215, 0.075], [0.19, 0.1], [0.175, 0.095], [0.18, 0.02]], 32), plate, { y: 0.585, s: [1.12, 1, 1] });
  k.add(torso, ring(0.203, 0.013, 36).rotateX(Math.PI / 2), white, { y: 0.678, s: [1.12, 1, 1] });
}

function helmet(k: Bench, head: On, kit: Trooper) {
  const tint = skin.clone(); tint.color.set(SKINS[["assault", "engineer", "sniper", "heavy"].indexOf(kit)] ?? SKINS[0]!);
  // Whoever is in there, as far as the mask shows them.
  k.add(head, ball(0.135, 24, 18), tint, { y: 0.075, z: -0.075, s: [0.92, 1, 0.8] });
  k.add(head, ball(0.026, 14, 10), tint, { y: 0.048, z: -0.19, s: [0.9, 1.1, 1] });
  for (const s of [-1, 1]) {
    k.add(head, ball(0.03, 18, 14), sclera, { x: s * 0.05, y: 0.1, z: -0.162 });
    k.add(head, ball(0.0145, 14, 10), pupil, { x: s * 0.048, y: 0.099, z: -0.1885, s: [1, 1, 0.42] });
    k.add(head, slab(0.062, 0.017, 0.02, 0.007, (p, u) => { p.y -= u * u * 0.006; }), rubber, { x: s * 0.052, y: 0.146, z: -0.175, rz: s * -0.16 });
    k.add(head, ball(0.0325, 16, 10), tint, { x: s * 0.05, y: 0.111, z: -0.156, s: [1.02, 0.7, 0.95] });
  }
  // The shell: open at the front where the mask goes.
  const dome = new THREE.SphereGeometry(0.212, 48, 32), p = dome.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i); let z = p.getZ(i);
    const in_ = Math.hypot(x / 0.165, (y + 0.03) / 0.135);
    if (z < 0 && in_ < 1) z = Math.max(z, -0.06 - 0.1 * in_ ** 6);
    p.setXYZ(i, x, y * 1.07, z * 1.08);
  }
  k.add(head, smooth(dome), plate, { y: 0.12 });
  k.add(head, slab(0.36, 0.05, 0.17, 0.02, (q, u) => { q.z += u * u * 0.1; q.y -= u * u * 0.03; }), plate, { y: 0.235, z: -0.15, rx: 0.22 });           // brow
  k.add(head, slab(0.35, 0.022, 0.012, 0.005, (q, u) => { q.z += u * u * 0.1; q.y -= u * u * 0.03; }), white, { y: 0.214, z: -0.238, rx: 0.22 });
  k.add(head, tube(Array.from({ length: 11 }, (_, i): P3 => { const a = 0.75 + (i / 10) * 2.3; return [0, 0.12 + Math.sin(a) * 0.233, -Math.cos(a) * 0.236]; }), 0.017, 40), white);   // ridge
  k.add(head, cut([[-0.13, 0], [-0.1, 0.075], [0.02, 0.115], [0.16, 0.085], [0.19, 0.0], [0.1, 0.02], [-0.04, 0.03]], 0.02, 0.006), orange, { y: 0.335, z: 0.01, ry: -Math.PI / 2 }); // crest
  k.add(head, slab(0.36, 0.09, 0.32, 0.035, (q, u, v, t) => { if (t < 0) q.z += u * u * 0.05; q.x *= 1 - (1 - v) * 0.05; }), plate, { y: -0.035, z: 0.035 }); // jaw
  for (const s of [-1, 1]) {
    k.add(head, turned([[0.045, 0], [0.036, 0.04], [0.022, 0.11], [0.004, 0.19]], 12), rubber, { x: s * 0.155, y: 0.275, z: 0.0, rz: -s * 0.55 });              // little horns
    k.add(head, ring(0.043, 0.008, 16).rotateX(Math.PI / 2), steel, { x: s * 0.157, y: 0.28, z: 0, rz: -s * 0.55 });
    k.add(head, turned([[0, 0.035], [0.05, 0.035], [0.066, 0.02], [0.072, 0], [0.072, -0.03]], 26).rotateZ(-s * Math.PI / 2), plate, { x: s * 0.215, y: 0.08 }); // ear cups
    k.add(head, ring(0.05, 0.0085, 24), white, { x: s * 0.247, y: 0.08, ry: Math.PI / 2 });
    k.add(head, bolts([[s * 0.25, 0.08, 0]], [s, 0, 0], 0.02), steel);
    k.add(head, slab(0.012, 0.035, 0.2, 0.004, (q, _u, _v, t) => { q.x -= s * Math.max(0, -t) * 0.028; }), rubber, { x: s * 0.213, y: 0.095, z: -0.095 });        // the mask's strap
  }
  // The mask: rubber skirt, white frame with its screws, glass.
  const oval = (r: number, z: number, n = 30) => Array.from({ length: n + 1 }, (_, i): P3 => { const a = (i / n) * Math.PI * 2, w = Math.max(0, -Math.sin(a)) * Math.max(0, 1 - Math.abs(Math.cos(a)) * 4) * 0.02; return [Math.cos(a) * r * 1.17, Math.sin(a) * r * 0.84 + w, z + Math.cos(a) ** 2 * 0.045]; });
  k.add(head, tube(oval(0.148, -0.175), 0.03, 80, 12), rubber, { y: 0.09 });
  k.add(head, tube(oval(0.146, -0.213), 0.0165, 80, 12), white, { y: 0.09 });
  for (let i = 0; i < 8; i++) { const [x, y, z] = oval(0.146, -0.213)[Math.round(((i + 0.5) / 8) * 30)]!; k.add(head, bolts([[x, y + 0.09, z - 0.015]], [0, 0, -1], 0.0075), steel); }
  k.add(head, ball(0.15, 40, 24), glass, { y: 0.09, z: -0.155, s: [1.12, 0.8, 0.52] });
  // The regulator, and the snorkel up past the cheek.
  k.add(head, turned([[0, 0.075], [0.035, 0.075], [0.05, 0.062], [0.06, 0.03], [0.066, 0], [0.06, -0.04]], 26).rotateX(-Math.PI / 2), orange, { y: -0.03, z: -0.235 });
  k.add(head, ring(0.052, 0.008, 24), steel, { y: -0.03, z: -0.297 });
  for (let i = -2; i <= 2; i++) k.add(head, rbox(0.058 - Math.abs(i) * 0.009, 0.006, 0.01, 0.003), rubber, { y: -0.03 + i * 0.0145, z: -0.311 });
  k.add(head, hose([[0.05, -0.03, -0.262], [0.12, -0.035, -0.262], [0.19, 0.01, -0.215], [0.215, 0.09, -0.17]], 0.027, 9), rubber);
  k.add(head, tube([[0.215, 0.085, -0.172], [0.225, 0.2, -0.15], [0.222, 0.36, -0.125], [0.2, 0.52, -0.1]], 0.029, 30, 16), orange);
  for (const [y, z] of [[0.13, -0.163], [0.42, -0.116]] as const) k.add(head, ring(0.031, 0.007, 20).rotateX(Math.PI / 2 + 0.15), white, { x: y > 0.4 ? 0.214 : 0.221, y, z });
  k.add(head, slab(0.03, 0.05, 0.03, 0.008), steel, { x: 0.205, y: 0.2, z: -0.13 });
  k.add(head, turned([[0.03, -0.03], [0.045, -0.02], [0.047, 0.04], [0.036, 0.06], [0, 0.064]], 20), orange, { x: 0.197, y: 0.545, z: -0.097 });
  for (let i = 0; i < 6; i++) k.add(head, rbox(0.008, 0.04, 0.012, 0.002), rubber, { x: 0.197 + Math.cos(i * 1.05) * 0.045, y: 0.552, z: -0.097 + Math.sin(i * 1.05) * 0.045, ry: -i * 1.05 });
  if (kit === "sniper") {
    k.add(head, slab(0.07, 0.075, 0.13, 0.02), plate, { x: -0.205, y: 0.2, z: -0.14 }), k.add(head, turned([[0.02, 0], [0.034, 0], [0.036, 0.05], [0.028, 0.055], [0.026, 0.03]], 18).rotateX(-Math.PI / 2), steel, { x: -0.205, y: 0.2, z: -0.2 });
    k.add(head, cyl(0.024, 0.024, 0.006, 16).rotateX(Math.PI / 2), red, { x: -0.205, y: 0.2, z: -0.232 });
  }
}

function pack(k: Bench, at: (n: string) => On, kit: Trooper) {
  const torso = at("torso"), P = { y: 0.48, z: 0.56, w: 0.95, h: 1.32, d: 0.72 }, top = P.y + P.h / 2, X = P.w / 2, back = P.z + P.d / 2;
  k.add(torso, slab(P.w * 0.95, P.h * 0.97, P.d * 0.95, 0.1, undefined, 11), box, { y: P.y, z: P.z });
  // A frame outside it, that everything else is tied to.
  for (const x of [-X, X]) for (const z of [P.z - P.d / 2 + 0.03, back - 0.03]) k.add(torso, tube([[x, P.y - P.h / 2, z], [x * 1.02, P.y, z], [x, top, z]], 0.026, 12), steel);
  for (const y of [P.y - 0.42, P.y + 0.43]) k.add(torso, slab(P.w + 0.06, 0.075, P.d + 0.06, 0.03), white, { y, z: P.z }), k.add(torso, bolts([-0.4, -0.2, 0.2, 0.4].map((x): P3 => [x, y, back + 0.03]), [0, 0, 1], 0.014), steel);
  k.add(torso, slab(0.6, 0.36, 0.05, 0.03), plate, { y: P.y + 0.02, z: back });
  for (let i = 0; i < 7; i++) k.add(torso, slab(0.48, 0.022, 0.05, 0.008), rubber, { y: P.y - 0.12 + i * 0.045, z: back + 0.018, rx: 0.5 });
  for (const s of [-1, 1]) {
    const x = s * (X + 0.075), z = P.z + 0.1;
    k.add(torso, turned([[0, -0.5], [0.06, -0.495], [0.105, -0.46], [0.112, -0.42], [0.112, 0.4], [0.105, 0.44], [0.06, 0.475], [0.03, 0.48], [0.03, 0.52], [0, 0.52]], 28), plate, { x, y: P.y + 0.03, z });
    for (const y of [-0.33, 0.34]) k.add(torso, ring(0.116, 0.015, 28).rotateX(Math.PI / 2), white, { x, y: P.y + y, z }), k.add(torso, slab(0.09, 0.05, 0.05, 0.01), steel, { x: x - s * 0.09, y: P.y + y, z });
    k.add(torso, ring(0.036, 0.009, 18), orange, { x, y: P.y + 0.575, z }), k.add(torso, cyl(0.012, 0.012, 0.05, 8), steel, { x, y: P.y + 0.55, z });
    k.add(torso, hose([[x, P.y + 0.52, z - 0.03], [x, P.y + 0.62, z - 0.16], [s * 0.4, P.y + 0.5, z - 0.4], [s * 0.36, P.y + 0.2, 0.2]], 0.022, 20), rubber);
    k.add(torso, slab(0.12, 0.24, 0.3, 0.03, (p, _u, v) => { p.x *= 1 - v * 0.1; }), canvas, { x: s * (X + 0.05), y: P.y - 0.33, z: P.z - 0.22 });   // side pockets
    k.add(torso, slab(0.135, 0.07, 0.32, 0.02), canvas, { x: s * (X + 0.05), y: P.y - 0.225, z: P.z - 0.22 });
  }
  // A bedroll under, a net of cord over the front corner, and the radio with its lights on top.
  k.add(torso, turned([[0, -0.46], [0.06, -0.465], [0.115, -0.45], [0.12, 0], [0.115, 0.45], [0.06, 0.465], [0, 0.46]], 22).rotateZ(Math.PI / 2), canvas, { y: P.y - P.h / 2 - 0.06, z: P.z + 0.12 });
  for (const x of [-0.3, 0, 0.3]) k.add(torso, ring(0.126, 0.012, 24), webbing, { x, y: P.y - P.h / 2 - 0.06, z: P.z + 0.12, ry: Math.PI / 2, s: [1, 1, 2] });
  k.add(torso, slab(0.44, 0.2, 0.32, 0.03), plate, { x: -0.18, y: top + 0.08, z: P.z - 0.05 });
  k.add(torso, slab(0.4, 0.13, 0.02, 0.008), steel, { x: -0.18, y: top + 0.08, z: P.z - 0.215 });
  for (const x of [-0.32, -0.24]) k.add(torso, cyl(0.022, 0.026, 0.03, 14).rotateX(Math.PI / 2), rubber, { x, y: top + 0.08, z: P.z - 0.235 });
  k.add(torso, rbox(0.13, 0.05, 0.008, 0.003), cyan, { x: -0.09, y: top + 0.1, z: P.z - 0.227 }), k.add(torso, ball(0.012, 8, 6), green, { x: -0.03, y: top + 0.045, z: P.z - 0.229 });
  k.add(torso, turned([[0.02, 0], [0.07, 0.012], [0.12, 0.04], [0.165, 0.085], [0.158, 0.088], [0.11, 0.048], [0.02, 0.012]], 30), white, { x: 0.24, y: top + 0.13, z: P.z + 0.15, rx: -0.5 });
  k.add(torso, cyl(0.006, 0.006, 0.11, 6), steel, { x: 0.24, y: top + 0.18, z: P.z + 0.12, rx: -0.5 }), k.add(torso, cyl(0.02, 0.026, 0.14, 12), steel, { x: 0.24, y: top + 0.06, z: P.z + 0.15 });
  k.add(torso, tube([[0.24, top + 0.05, P.z + 0.1], [0.1, top + 0.03, P.z - 0.05], [0.03, top + 0.12, P.z - 0.08]], 0.01, 20), rubber);
  for (const [i, h] of [2.6, 3.4, 1.9].entries()) {
    const base = at(`ant${i}`), mid = at(`ant${i}b`);
    k.add(base, turned([[0, 0.14], [0.02, 0.14], [0.026, 0.1], [0.045, 0.09], [0.052, 0.03], [0.065, 0.02], [0.065, 0]], 18), rubber);
    k.add(base, new THREE.TorusGeometry(0.03, 0.007, 6, 14).rotateX(Math.PI / 2), steel, { y: 0.15 });
    k.add(base, cyl(0.012, 0.019, h / 2, 8), steel, { y: h / 4 }), k.add(base, cyl(0.024, 0.024, 0.05, 12), white, { y: h / 2 - 0.02 });
    k.add(mid, cyl(0.006, 0.011, h / 2, 6), steel, { y: h / 4 }), k.add(mid, ball(0.03, 14, 10), red, { y: h / 2 }), k.add(mid, cyl(0.02, 0.02, 0.03, 10), rubber, { y: h / 2 - 0.03 });
  }
  if (kit === "engineer") {
    k.add(torso, slab(0.7, 0.34, 0.28, 0.03), orange, { y: P.y - 0.46, z: back + 0.16 }), k.add(torso, slab(0.72, 0.05, 0.3, 0.015), steel, { y: P.y - 0.35, z: back + 0.16 });
    for (const x of [-0.2, 0.2]) k.add(torso, slab(0.06, 0.08, 0.02, 0.008), steel, { x, y: P.y - 0.36, z: back + 0.31 });
    k.add(torso, tube([[-0.12, P.y - 0.32, back + 0.16], [-0.1, P.y - 0.24, back + 0.16], [0.1, P.y - 0.24, back + 0.16], [0.12, P.y - 0.32, back + 0.16]], 0.015, 20), rubber);
    k.add(torso, cyl(0.026, 0.03, 0.75, 12), steel, { x: -0.58, y: P.y + 0.1, z: P.z - 0.12 }), k.add(torso, new THREE.TorusGeometry(0.08, 0.026, 10, 22, Math.PI * 1.5), steel, { x: -0.58, y: P.y + 0.53, z: P.z - 0.12, ry: Math.PI / 2 });
    for (let i = 0; i < 4; i++) k.add(torso, ring(0.15 - i * 0.008, 0.014, 26), orange, { x: 0.62 + i * 0.02, y: P.y - 0.05, z: P.z - 0.18, ry: Math.PI / 2 });
  }
}

function arms(k: Bench, at: (n: string) => On) {
  const torso = at("torso");
  for (const s of [-1, 1]) {
    const side = s < 0 ? "L" : "R", arm = at(`arm${side}`), elbow = at(`elbow${side}`), len = -elbow.position.y;
    // The pauldron: three lames over one another, a white rolled rim, rivets, and its spike.
    const lame = (r: number, y: number) => { const g = new THREE.SphereGeometry(r, 40, 14, 0, Math.PI * 2, 0, Math.PI * 0.5); return smooth(g.scale(1, 0.82, 1.1).translate(0, y, 0)); };
    for (const [r, y] of [[0.262, -0.075], [0.272, -0.035], [0.28, 0.01]] as const) k.add(torso, lame(r, y), plate, { x: s * 0.48, y: 0.58, z: -0.02, rz: -s * 0.35 }), k.add(torso, ring(r, 0.007, 44).rotateX(Math.PI / 2), steel, { x: s * 0.48 + s * Math.sin(0.35) * y, y: 0.58 + y * Math.cos(0.35), z: -0.02, rz: -s * 0.35, s: [1, 1, 1.1] });
    k.add(torso, ring(0.274, 0.026, 48).rotateX(Math.PI / 2), white, { x: s * 0.48 - s * Math.sin(0.35) * 0.09, y: 0.58 - 0.085, z: -0.02, rz: -s * 0.35, s: [1, 1, 1.1] });
    k.add(torso, turned([[0.06, 0], [0.052, 0.022], [0.034, 0.06], [0.018, 0.14], [0.002, 0.235]], 14), gold, { x: s * 0.557, y: 0.775, z: -0.02, rz: -s * 0.45 }), k.add(torso, ring(0.056, 0.01, 20).rotateX(Math.PI / 2), steel, { x: s * 0.56, y: 0.785, z: -0.02, rz: -s * 0.45 });
    k.add(arm, sleeve(0.1, 0.082, len, 5), cloth);
    k.add(arm, slab(0.18, 0.18, 0.18, 0.045, (p, _u, v) => { p.x *= 1 - v * 0.06; }), plate, { y: -0.17 }), k.add(arm, slab(0.186, 0.026, 0.186, 0.012), white, { y: -0.24 });
    k.add(elbow, slab(0.13, 0.13, 0.09, 0.04, (p, u, v) => { p.z -= (u * u + v * v) * 0.02; }), plate, { z: 0.06 });
    const fore = 0.3;
    k.add(elbow, sleeve(0.085, 0.066, fore - 0.02, 4), cloth);
    k.add(elbow, slab(0.155, 0.19, 0.16, 0.04, (p, _u, v) => { p.x *= 1 + v * 0.12, p.z *= 1 + v * 0.12; }), plate, { y: -0.14 });
    k.add(elbow, slab(0.176, 0.034, 0.18, 0.014), white, { y: -0.055 });
    if (s < 0) k.add(elbow, slab(0.09, 0.075, 0.025, 0.01), steel, { y: -0.14, z: -0.088 }), k.add(elbow, rbox(0.068, 0.05, 0.006, 0.002), cyan, { y: -0.14, z: -0.103 });
    // A glove: a cuff, a palm with a plate on the back of it, four fingers closed and a thumb over.
    const y0 = -fore + 0.01;
    k.add(elbow, turned([[0.075, 0.03], [0.082, 0.02], [0.08, -0.02], [0.066, -0.03]], 20), rubber, { y: y0 + 0.03 });
    k.add(elbow, slab(0.088, 0.1, 0.06, 0.024), rubber, { y: y0 - 0.045 }), k.add(elbow, slab(0.075, 0.06, 0.02, 0.009), plate, { y: y0 - 0.035, z: 0.036 });
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.0225, l = 0.04 - Math.abs(i - 1.3) * 0.003;
      k.add(elbow, tube([[x, y0 - 0.085, 0.012], [x, y0 - 0.085 - l * 0.8, 0.004], [x, y0 - 0.088 - l, -0.03], [x, y0 - 0.07 - l * 0.3, -0.05]], 0.0125, 14, 8), rubber);
      k.add(elbow, rbox(0.018, 0.018, 0.012, 0.005), plate, { x, y: y0 - 0.092, z: 0.022, rx: -0.3 });
    }
    k.add(elbow, tube([[-s * 0.038, y0 - 0.02, -0.01], [-s * 0.052, y0 - 0.055, -0.035], [-s * 0.03, y0 - 0.085, -0.058]], 0.0145, 12, 8), rubber);
  }
}

function weapon(k: Bench, gun: On, kit: Trooper) {
  if (kit === "heavy") {
    k.add(gun, turned([[0.1, -0.72], [0.128, -0.7], [0.128, 0.66], [0.15, 0.7], [0.158, 0.78], [0.13, 0.785], [0.112, 0.7], [0.105, 0.2]], 34).rotateX(-Math.PI / 2), plate, { z: -0.2 });
    for (const z of [-0.78, -0.2, 0.3]) k.add(gun, turned([[0.13, -0.045], [0.15, -0.035], [0.15, 0.035], [0.13, 0.045]], 34).rotateX(Math.PI / 2), white, { z });
    k.add(gun, turned([[0.13, 0], [0.165, 0.02], [0.18, 0.09], [0.172, 0.12], [0.135, 0.11], [0.12, 0.02]], 34).rotateX(-Math.PI / 2), orange, { z: -0.88 });
    k.add(gun, turned([[0, 0.12], [0.045, 0.05], [0.09, 0], [0.105, -0.05]], 26).rotateX(-Math.PI / 2), steel, { z: -0.87 });
    k.add(gun, turned([[0.13, 0], [0.145, 0.05], [0.2, 0.17], [0.19, 0.175], [0.12, 0.04]], 34).rotateX(Math.PI / 2), steel, { z: 0.5 });
    k.add(gun, slab(0.1, 0.13, 0.24, 0.02), plate, { x: -0.18, y: 0.09, z: -0.35 }), k.add(gun, cyl(0.036, 0.036, 0.012, 20).rotateX(Math.PI / 2), cyan, { x: -0.18, y: 0.1, z: -0.475 });
    k.add(gun, slab(0.045, 0.16, 0.06, 0.018), rubber, { y: -0.2, z: -0.05, rx: -0.2 }), k.add(gun, slab(0.045, 0.14, 0.06, 0.018), rubber, { y: -0.19, z: -0.45 }), k.add(gun, slab(0.06, 0.04, 0.55, 0.015), steel, { y: -0.135, z: -0.25 });
    return;
  }
  const r = kit === "sniper" ? 0.5 : 0;
  k.add(gun, slab(0.085, 0.13, 0.5, 0.02, (p, _u, v) => { p.x *= 1 - v * 0.12; }), steel, { y: 0.03, z: -0.12 });
  k.add(gun, slab(0.1, 0.11, 0.34 + r * 0.3, 0.028), plate, { y: 0.03, z: -0.5 - r * 0.15 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.add(gun, slab(0.008, 0.034, 0.036, 0.004), rubber, { x: s * 0.05, y: 0.045, z: -0.38 - i * 0.055 - r * 0.15 });
  for (let i = 0; i < 14; i++) k.add(gun, rbox(0.038, 0.012, 0.014, 0.003), steel, { y: 0.1, z: 0.09 - i * 0.034 });
  k.add(gun, slab(0.104, 0.02, 0.2, 0.006), white, { y: 0.075, z: -0.52 - r * 0.15 });
  k.add(gun, turned([[0.014, -0.02], [0.022, 0], [0.022, 0.2 + r * 0.9], [0.034, 0.205 + r * 0.9], [0.036, 0.3 + r * 0.9], [0.028, 0.305 + r * 0.9], [0.014, 0.28 + r * 0.9]], 20).rotateX(-Math.PI / 2), steel, { y: 0.04, z: -0.6 - r * 0.3 });
  k.add(gun, slab(0.045, 0.22, 0.08, 0.014, (p, _u, v) => { p.z -= (1 - v) * (1 - v) * 0.018; }), rubber, { y: -0.11, z: -0.2, rx: 0.15 });
  k.add(gun, slab(0.045, 0.14, 0.055, 0.018), rubber, { y: -0.075, z: 0.01, rx: -0.3 }), k.add(gun, tube([[0, -0.03, -0.03], [0, -0.075, -0.045], [0, -0.075, -0.1], [0, -0.03, -0.12]], 0.006, 16, 6), steel);
  k.add(gun, slab(0.055, 0.12, 0.25, 0.022, (p, _u, v, t) => { p.y -= t > 0 ? (1 - v) * t * 0.02 : 0; }), plate, { z: 0.26 }), k.add(gun, slab(0.06, 0.13, 0.025, 0.01), rubber, { y: -0.005, z: 0.39 });
  k.add(gun, slab(0.045, 0.11, 0.05, 0.016), rubber, { y: -0.05, z: -0.4 - r * 0.15 });
  if (r) {
    k.add(gun, turned([[0.05, -0.24], [0.052, -0.17], [0.036, -0.13], [0.034, 0.1], [0.05, 0.13], [0.056, 0.24], [0.044, 0.245], [0.04, 0.2]], 24).rotateX(-Math.PI / 2), rubber, { y: 0.175, z: -0.15 }), k.add(gun, cyl(0.043, 0.043, 0.006, 20).rotateX(Math.PI / 2), cyan, { y: 0.175, z: -0.372 });
    for (const s of [-1, 1]) k.add(gun, tube([[s * 0.03, 0, -0.9], [s * 0.04, -0.02, -0.55]], 0.01, 4, 8), steel);
  } else k.add(gun, slab(0.045, 0.055, 0.11, 0.012), rubber, { y: 0.135, z: -0.1 }), k.add(gun, rbox(0.02, 0.02, 0.006, 0.002), red, { y: 0.14, z: -0.157 });
}

function build(kit: Trooper) {
  const rig = battle(false, kit), k = new Bench(), old: THREE.Object3D[] = [];
  rig.traverse((o) => { if (o instanceof THREE.Mesh) old.push(o); });
  for (const o of old) o.removeFromParent();
  k.root.add(...rig.children);
  const at = (n: string) => { const o = k.root.getObjectByName(n); if (!o) throw new Error(`no joint ${n} on the marine`); return o; };
  legs(k, at), trunk(k, at), helmet(k, at("head"), kit), pack(k, at, kit), arms(k, at), weapon(k, at("gun"), kit);
  return k.bake("marine", { hero: false });
}
export const marine = (kit: Trooper = "assault") => cloneOf(`film.marine:${kit}`, () => build(kit));
