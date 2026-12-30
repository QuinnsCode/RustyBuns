// The Thunder Marines' landing craft for a close lens, on the battle dropship's own joints: a slab-sided tub with a blunt
// bow that carries twenty-four, a dozen lit ports a side, and a big engine on each wing tip that tilts. Upright they are
// rotors, for weather; laid forward (`cruise`) they are rockets, for orbit. The whole fleet is made of these.
import * as THREE from "three";
import { ball, cloneOf, cyl, dropship as battle, ring } from "../battle/models.ts";
import { Bench } from "./kit.ts";
import { BOLT, bolts, cut, hose, slab, tube, turned, type P3 } from "./shapes.ts";
import { lamp, surface } from "./surface.ts";

const seeded = (s: number) => () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
const paint = surface({ color: 0x363e46, rough: 0.48, metal: 0.35, size: 0.22, wear: 0.55, dirt: 0.4, seams: 0.62, grain: 0.05, clear: 0.15 });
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
  const ribs: Rib[] = [[-4.95, 1.3, 1.0, -0.35, 9], [-4.8, 1.42, 1.12, -0.55, 9], [-4.1, 1.52, 1.3, -1.0, 9], [-3.1, 1.54, 1.42, -1.25, 9], [0, 1.54, 1.5, -1.27, 9], [3.1, 1.52, 1.5, -1.25, 8], [3.9, 1.46, 1.46, -0.62, 7], [4.75, 1.26, 1.3, 0.12, 5], [5.05, 1.08, 1.16, 0.34, 4]];
  k.add(hull, loft(ribs), paint);
  // Frames over the skin, like a crate that has been banded, and rivets down each.
  for (const z of [-2.3, -1.15, 0, 1.15, 2.3, 3.1]) {
    const w = 1.55, h = [1.52, -1.28] as const;
    for (const s of [-1, 1]) k.add(hull, slab(0.05, 2.6, 0.13, 0.02), steel, { x: s * (w + 0.005), y: 0.12, z }), k.add(hull, bolts(Array.from({ length: 11 }, (_, i): P3 => [s * (w + 0.035), -0.9 + i * 0.22, z]), [s, 0, 0], 0.02), steel);
    for (const y of h) k.add(hull, slab(2.6, 0.05, 0.13, 0.02), steel, { y, z });
  }
  // The bow: a flat slab of armour, ribbed like a ramp and striped, and the pilots' cab perched up behind it.
  k.add(hull, slab(2.62, 1.42, 0.14, 0.05), steel, { y: 0.32, z: -4.98, rx: 0.1 });
  for (const x of [-1.0, -0.5, 0, 0.5, 1.0]) k.add(hull, slab(0.1, 1.3, 0.1, 0.02), paint, { x, y: 0.32, z: -5.08, rx: 0.1 });
  for (let i = 0; i < 12; i++) k.add(hull, slab(0.2, 0.17, 0.04, 0.01, (p, _u, v) => { p.x += v * 0.08; }), i % 2 ? black : orange, { x: -1.15 + i * 0.209, y: -0.26, z: -5.1, rx: 0.1 });
  k.add(hull, cut(BOLT, 0.05), orange, { y: 0.45, z: -5.17, rx: 0.1, ry: Math.PI, s: [5, 4.6, 1] });
  k.add(hull, loft([[-3.95, 0.8, 1.75, 1.2, 5], [-3.5, 0.98, 2.2, 1.2, 5], [-2.4, 1.0, 2.28, 1.2, 5], [-1.6, 0.8, 1.9, 1.2, 4]], 32), paint);
  for (const s of [-1, 1]) {
    k.add(hull, slab(0.82, 0.5, 0.06, 0.05), pane, { x: s * 0.44, y: 1.98, z: -3.76, rx: 0.78, ry: s * 0.06 }), k.add(hull, slab(0.06, 0.42, 0.8, 0.05), pane, { x: s * 0.98, y: 1.88, z: -2.9 });
    for (const x of [0.95, 1.2]) k.add(hull, cyl(0.1, 0.11, 0.1, 18).rotateX(Math.PI / 2), steel, { x: s * x, y: 0.86, z: -5.08 }), k.add(hull, cyl(0.085, 0.085, 0.02, 16).rotateX(Math.PI / 2), cold, { x: s * x, y: 0.86, z: -5.14 });
    // The gunwale: a thick white lip the length of the boat, and old tyres hung over the side for the docks.
    k.add(hull, slab(0.16, 0.17, 8.9, 0.05), white, { x: s * 1.56, y: 1.36, z: -0.5 });
    for (const z of [-3.6, -1.72, 2.72]) k.add(hull, new THREE.TorusGeometry(0.26, 0.09, 12, 28).rotateY(Math.PI / 2), black, { x: s * 1.66, y: -0.35, z });
    for (let i = 0; i < 12; i++) k.add(hull, slab(0.05, 0.2, 0.2, 0.05), warm, { x: s * 1.56, y: 0.82, z: -2.75 + i * 0.42 }), k.add(hull, slab(0.045, 0.28, 0.28, 0.06), steel, { x: s * 1.552, y: 0.82, z: -2.75 + i * 0.42 });
  }
  for (const s of [-1, 1]) {
    k.add(hull, cut(BOLT, 0.02), orange, { x: s * 1.6, y: -0.25, z: 0.5, ry: Math.PI / 2, s: [6.4, 5.6, 1] });
    k.add(hull, slab(0.34, 0.08, 1.5, 0.03), steel, { x: s * 1.66, y: -1.15, z: 0.58 });
    // Skids: a tube that has bent once already, braced, with a boot plate.
    k.add(hull, tube([[s * 1.35, -1.82, -3.1], [s * 1.35, -1.98, -2.6], [s * 1.36, -1.99, 0.5], [s * 1.34, -1.98, 2.8]], 0.075, 30, 12), steel);
    for (const z of [-1.8, 1.7]) k.add(hull, tube([[s * 1.36, -1.98, z], [s * 1.28, -1.6, z * 0.96], [s * 1.0, -1.2, z * 0.92]], 0.06, 12), steel), k.add(hull, cyl(0.09, 0.09, 0.42, 14), black, { x: s * 1.24, y: -1.55, z: z * 0.95, rz: s * 0.5 });
    k.add(hull, slab(0.24, 0.03, 1.7, 0.01), black, { x: s * 1.35, y: -1.9, z: 0.2 });
    // A gun pod, slung under a stub.
    k.add(hull, slab(0.7, 0.12, 0.6, 0.05), steel, { x: s * 1.75, y: -0.55, z: -1.8 }), k.add(hull, turned([[0, -0.75], [0.13, -0.72], [0.17, -0.5], [0.17, 0.5], [0.1, 0.72], [0, 0.72]], 22).rotateX(-Math.PI / 2), paint, { x: s * 2.05, y: -0.62, z: -1.85 });
    for (let i = 0; i < 6; i++) k.add(hull, cyl(0.02, 0.02, 0.7, 8).rotateX(Math.PI / 2), steel, { x: s * 2.05 + Math.cos(i * 1.047) * 0.075, y: -0.62 + Math.sin(i * 1.047) * 0.075, z: -2.8 });
    k.add(hull, ball(0.1, 14, 10), red, { x: s * 1.12, y: 0.98, z: 5.0 });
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
  for (let i = 0; i < 16; i++) k.add(hull, slab(0.18 + r() * 0.4, 0.06 + r() * 0.1, 0.18 + r() * 0.5, 0.02), r() < 0.5 ? steel : paint, { x: (r() - 0.5) * 1.1, y: 1.54, z: -1.2 + r() * 4 });
  k.add(hull, tube([[0.2, 1.6, -1.4], [0.1, 1.64, -0.4], [0.24, 1.6, 0.9], [0.05, 1.62, 2.5]], 0.03, 40), black);
  k.add(hull, ball(0.09, 14, 10), red, { y: 1.64, z: 3.6 }), k.add(hull, cyl(0.12, 0.14, 0.05, 16), steel, { y: 1.55, z: 3.6 });
  for (const x of [-0.5, 0.35]) k.add(hull, tube([[x, 1.6, 4.1], [x, 2.6, 4.4], [x * 1.1, 3.4, 5.0]], 0.012, 12, 6), black);
  // The ramp: ribbed deck, side rails, lamps under its lip.
  const ramp = at("ramp");
  k.add(ramp, slab(2.36, 0.13, 2.6, 0.03), steel, { z: 1.3 });
  for (let i = 0; i < 15; i++) k.add(ramp, slab(2.0, 0.03, 0.05, 0.01), black, { y: 0.075, z: 0.14 + i * 0.17 });
  for (const s of [-1, 1]) k.add(ramp, slab(0.1, 0.2, 2.55, 0.03), white, { x: s * 1.17, y: 0.03, z: 1.3 }), k.add(ramp, slab(0.05, 0.03, 2.2, 0.01), cold, { x: s * 1.08, y: 0.09, z: 1.25 });
  // The wing across her back, and an engine on each tip, hung so that it can tilt.
  k.add(hull, slab(8.4, 0.3, 1.7, 0.12, (p, u) => { p.z *= 1 - Math.abs(u) * 0.18; p.y += Math.abs(u) * 0.12; }, 11), paint, { y: 1.86, z: 0.3 });
  k.add(hull, slab(8.0, 0.06, 0.3, 0.02), white, { y: 2.06, z: -0.2 }), k.add(hull, slab(2.0, 0.5, 2.1, 0.15), paint, { y: 1.68, z: 0.3 });
  for (const s of [-1, 1]) {
    k.add(hull, tube([[s * 1.5, 0.9, 0.3], [s * 2.3, 1.35, 0.3], [s * 3.2, 1.8, 0.3]], 0.08, 14), steel);
    k.add(hull, ball(0.09, 14, 10), s < 0 ? red : green, { x: s * 3.7, y: 1.98, z: -0.62 });
    const rotor = at(s < 0 ? "rotorF" : "rotorB"), pod = k.joint(s < 0 ? "podL" : "podR", hull, s * 4.35, 2.0, 0.3);
    pod.add(rotor), rotor.position.set(0, 1.6, 0);
    k.add(pod, turned([[0.3, -1.3], [0.36, -1.7], [0.44, -1.7], [0.56, -1.2], [0.64, -0.5], [0.62, 0.1], [0.6, 0.7], [0.46, 1.25], [0.3, 1.45]], 34), paint);
    for (const y of [0.75, 0.1, -0.6]) k.add(pod, ring(0.62, 0.04, 34).rotateX(Math.PI / 2), y === 0.1 ? orange : steel, { y });
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.4; k.add(pod, slab(0.05, 0.6, 0.2, 0.02), steel, { x: Math.cos(a) * 0.63, y: -0.95, z: Math.sin(a) * 0.63, ry: -a }); }
    k.add(pod, cyl(0.33, 0.33, 0.05, 24), hot, { y: -1.5 }), k.add(pod, hose([[-s * 0.55, 0.4, 0.3], [-s * 1.0, 0.25, 0.45], [-s * 1.4, 0, 0.4]], 0.08, 14), black);
    // For orbit: a cap where the rotor was, and the fire out of the other end.
    k.add(k.joint("cap", pod), turned([[0.46, 1.25], [0.38, 1.6], [0.2, 1.92], [0, 2.0]], 30), white);
    const burn = k.joint("burn", pod, 0, -1.6, 0); burn.add(new THREE.Mesh(jet(0.36, 3.6).rotateX(Math.PI / 2), plume));
    k.add(rotor, turned([[0, -0.1], [0.3, -0.1], [0.36, -0.04], [0.34, 0.12], [0.2, 0.2], [0.1, 0.29], [0, 0.3]], 26), black);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3, c = Math.cos(a), n = -Math.sin(a);
      const blade = slab(2.1, 0.05, 0.36, 0.02, (p, u, _v, t) => { p.y += t * 0.05 - (u + 1) ** 2 * 0.03; }, 11);
      k.add(rotor, blade, black, { x: c * 1.35, y: 0.1, z: n * 1.35, ry: a }), k.add(rotor, slab(0.22, 0.055, 0.37, 0.02), orange, { x: c * 2.25, y: -0.01, z: n * 2.25, ry: a });
      k.add(rotor, cyl(0.05, 0.05, 0.45, 10).rotateZ(Math.PI / 2), steel, { x: c * 0.4, y: 0.1, z: n * 0.4, ry: a });
    }
    const blur = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48).rotateX(-Math.PI / 2), disc());
    blur.position.y = 0.04, rotor.add(blur);
  }
  k.add(at("chin"), turned([[0, -0.42], [0.2, -0.38], [0.36, -0.22], [0.42, 0], [0.42, 0.1]], 28), pane), k.add(at("chin"), ring(0.43, 0.03, 34).rotateX(Math.PI / 2), steel, { y: 0.04 });
  return k.bake("dropship");
}
export const dropship = () => cruise(cloneOf("film.dropship", buildDropship), 0);
/** Tilts the engines: 0 upright under their rotors, 1 laid right forward, capped and burning. */
export function cruise(ship: THREE.Group, k: number) {
  ship.traverse((o) => {
    if (o.name === "podL" || o.name === "podR") o.rotation.x = -k * Math.PI / 2;
    else if (o.name === "cap" || o.name === "burn") o.visible = k === 1;
    else if (o.name === "rotorF" || o.name === "rotorB") o.visible = k < 1;
  });
  return ship;
}

/** Exhaust: white at the bell, blue for a while, then gone. */
const plume = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main() { vL = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main() { float mid = pow(abs(dot(normalize(vN), normalize(vV))), 1.6), a = pow(1.0 - vL, 2.0) * mid; gl_FragColor = vec4(mix(vec3(0.15, 0.45, 1.0), vec3(1.0, 0.95, 0.85), pow(1.0 - vL, 5.0)) * a * 3.0, 1.0); }`,
});
const jet = (r: number, len: number) => { const g = new THREE.CylinderGeometry(r, r * 0.15, len, 28, 8, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); return g; };
