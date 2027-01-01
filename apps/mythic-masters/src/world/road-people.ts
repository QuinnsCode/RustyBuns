// The people you meet on the road (src/road.ts): the Second Opinion, three con artists with a build, a face and a way of
// standing each, dressed for every show; and whoever the chance meetings have. They are the shared human (people.ts) with
// clothes and things in their hands from the road's parts kit. They breathe, look at you when you come near, and each has
// a habit of their own.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { BUILDS, type BoneName, type Build, type Face, type Human, type Outfit, type Palette } from "@rustybuns/models/human";
import type { Prop, Vehicle } from "../road.ts";
import { armTo, cloth, dressed, figureSoon, type Folk, type Look } from "./people.ts";
import type { Kit } from "./road-view.ts";
import { FACES, type Story } from "./story-folk.ts";
import { hash } from "./seed.ts";

/** Something worn or held. `on` a bone; "feet", standing on the ground with them; "level", in the left hand but always level. */
interface Part { on: BoneName | "feet" | "level"; draw(k: Kit): void }
/** What somebody drawn as the player is keeps of it: what is in their hands. Their clothes come with the figure. */
const held = (p: Part) => p.on === "feet" || p.on === "level" || p.on === "handL" || p.on === "handR";
interface Cast {
  look: Look; seed: number; x: number; z: number; yaw: number; wear: Part[];
  /** Their habit: the last word on the pose, `t` seconds into it. */
  act(h: Human, t: number): void;
  /** How fast their head comes round to you, a second; and how far round it goes, radians. */
  eyes?: [number, number];
}
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
/** 0, then up to 1 for `len` seconds of every `every`, eased in and out. */
const now = (t: number, every: number, len: number, from = 0) => { const s = (((t - from) % every) + every) % every, e = Math.min(0.7, len / 3), u = clamp(Math.min(s, len - s) / e, 0, 1); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** A coat below the waist, hung on the hips: `open` radians at the front, gathered in `folds`. */
function skirt(k: Kit, hex: number, o: { top?: number; hem: number; len: number; open?: number; folds?: number; from?: number; deep?: number }) {
  const { top = 0.2, open = 0.3, folds = 9, from = 0.08, deep = 0.8 } = o, rows = 8, cols = 72, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = j / rows, a = open / 2 + (i / cols) * (Math.PI * 2 - open), r = mix(top, o.hem, v ** 0.85) + Math.sin(a * folds) * 0.017 * v + Math.sin(a * folds * 2.3 + 1) * 0.006 * v;
    pos.push(Math.sin(a) * r, from - v * o.len + Math.sin(a * folds) * 0.006 * v, Math.cos(a) * r * deep);
    if (i < cols && j < rows) { const p = j * (cols + 1) + i; idx.push(p, p + cols + 1, p + 1, p + 1, p + cols + 1, p + cols + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(idx);
  k.add(g, hex, [0, 0, 0]);
}
/** A hat turned on a lathe: [radius, height] from the brim up, and how it sits on the head bone. */
const turned = (k: Kit, pts: [number, number][], hex: number, y: number, tilt = 0, z = 0.012) => k.add(new THREE.LatheGeometry(pts.map(([x, h]) => V2(x, h)), 28), hex, [0, y, z], [tilt, 0, 0], [0.9, 1, 1.12]);
const hat = {
  /** A guide's peaked cap: all three the same. */
  guide: (k: Kit) => { turned(k, [[0.099, 0], [0.101, 0.035]], 0xf0c040, 0.138, -0.1); turned(k, [[0.101, 0.035], [0.135, 0.075], [0.125, 0.092], [0, 0.1]], 0xc8402e, 0.138, -0.1); k.add(new THREE.CylinderGeometry(0.12, 0.125, 0.008, 20, 1, false, -1.1, 2.2), 0x2a1a18, [0, 0.157, 0.03], [0.4, 0, 0], [0.88, 1, 1.12]); k.ball(0.016, 0xf4e6b8, [0, 0.185, 0.142]); },
  hard: (k: Kit) => { turned(k, [[0.128, 0], [0.112, 0.012], [0.11, 0.05], [0.09, 0.095], [0.05, 0.12], [0, 0.126]], 0xf2f0ea, 0.135, -0.08); for (const x of [-0.03, 0, 0.03]) k.add(new THREE.TorusGeometry(0.108, 0.007, 6, 20, Math.PI), 0xf2f0ea, [x, 0.143, 0.01], [0, Math.PI / 2, 0], [1.12, 1.12, 1]); },
  /** An admiral's, worn across. */
  bicorne: (k: Kit, hex: number, trim: number) => {
    const s = new THREE.Shape([V2(-0.2, 0.015), V2(-0.13, 0.03), V2(0, 0.0), V2(0.13, 0.03), V2(0.2, 0.015), V2(0.15, 0.1), V2(0.07, 0.17), V2(0, 0.19), V2(-0.07, 0.17), V2(-0.15, 0.1)]);
    for (const z of [0.062, -0.075]) { k.add(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), hex, [0, 0.142, z]); k.add(new THREE.ShapeGeometry(s), trim, [0, 0.14, z > 0 ? 0.08 : -0.079], undefined, [1.05, 1.06, 1]); }
    turned(k, [[0.094, 0], [0.096, 0.09], [0.05, 0.13], [0, 0.13]], hex, 0.14); k.add(new THREE.ShapeGeometry(s), hex, [0, 0.145, 0.0835], undefined, [0.95, 0.92, 1]); k.ball(0.026, trim, [0.06, 0.24, 0.088], [1, 1, 0.3]); k.ball(0.014, 0xc8402e, [0.06, 0.24, 0.096], [1, 1, 0.4]);
  },
  foil: (k: Kit, tall: number) => { const g = new THREE.ConeGeometry(0.108, tall, 11, 5, true), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { const d = 1 + ((i * 7) % 5 - 2) * 0.03; p.setXYZ(i, p.getX(i) * d, p.getY(i), p.getZ(i) * d); } k.add(g, 0xd8dce2, [0, 0.135 + tall / 2, 0], [-0.08, 0, 0], [0.92, 1, 1.12]); turned(k, [[0.12, 0], [0.125, 0.02], [0.105, 0.03]], 0xb8bec6, 0.132, -0.08); k.tube(0.004, 0.004, 0.09, 0x9aa0a8, [0, 0.17 + tall, -0.02], undefined, 6); k.ball(0.026, 0x9ae070, [0, 0.22 + tall, -0.025]); },
  boater: (k: Kit, ribbon: number) => { turned(k, [[0.165, 0], [0.17, 0.006], [0.165, 0.012], [0.1, 0.012]], 0xe2c67c, 0.152, -0.12); turned(k, [[0.1, 0.012], [0.1, 0.075], [0.096, 0.08], [0, 0.08]], 0xe8d090, 0.152, -0.12); turned(k, [[0.102, 0.014], [0.102, 0.042]], ribbon, 0.152, -0.12); },
  /** The Captain's own: a yachting cap that has never been to sea. */
  captain: (k: Kit) => { turned(k, [[0.098, 0], [0.1, 0.034]], 0x1c2a34, 0.142, -0.12); turned(k, [[0.1, 0.034], [0.138, 0.06], [0.13, 0.082], [0, 0.092]], 0xece6d6, 0.142, -0.12); k.add(new THREE.CylinderGeometry(0.122, 0.127, 0.008, 20, 1, false, -1.05, 2.1), 0x12181c, [0, 0.158, 0.028], [0.42, 0, 0], [0.88, 1, 1.12]); k.tube(0.02, 0.02, 0.006, 0xd8b04a, [0, 0.176, 0.128], [Math.PI / 2, 0, 0]); },
  knit: (k: Kit, hex: number) => { turned(k, [[0.103, 0], [0.108, 0.02], [0.104, 0.04]], hex, 0.14, -0.14); turned(k, [[0.1, 0.03], [0.09, 0.09], [0.05, 0.125], [0, 0.13]], hex, 0.14, -0.14); k.ball(0.028, 0xf0e8d8, [0, 0.275, -0.025]); },
  /** Leaves with a face looking out of them. */
  leaves: (k: Kit, n: number, r: number, up: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4, v = i / n, w = r * Math.sin(Math.acos(1 - 1.7 * v) * 0.9 + 0.35), y = up + r * (1 - 1.7 * v) * 0.95, z = Math.cos(a) * w - 0.03; if (y < 0.19 && z > 0.02) continue; k.add(new THREE.IcosahedronGeometry(0.066 + ((i * 5) % 4) * 0.011, 1), [0x4c7a3a, 0x628f42, 0x3e6a32, 0x7aa04c][i % 4]!, [Math.sin(a) * w, y, z], [a, i, 0], [1, 0.72, 1]); } },
};

const MID: Omit<Face, "cast"> = { jaw: 0, chin: 0, nose: 0, noseWidth: 0, brow: 0, cheeks: 0, lips: 0, eyes: 0, eyeGap: 0 };
type Dress = Partial<Outfit> & { paint?: Palette };
const own: Dress = {};
/** What all three put on for a show, in the order Delve, Level, Nil. */
const SHOW: Record<Vehicle, [Dress, Dress, Dress]> = {
  bus: [own, own, own], punt: [own, own, own], barrow: [own, own, own], feet: [own, own, own],
  van: [{ stripe: true, paint: { ...cloth("#e8782c", "#4a4440"), trim: "#f0ec8a" } }, { stripe: true, paint: { ...cloth("#e8782c", "#c9bfa8"), trim: "#f0ec8a" } }, { stripe: true, paint: { ...cloth("#e8782c", "#55535a"), trim: "#f0ec8a" } }],
  hearse: [{ paint: cloth("#a8342a", "#4a5878") }, { paint: cloth("#a8342a", "#5a4632") }, { paint: cloth("#a8342a", "#3a3a48") }],
  sidecar: [{ paint: cloth("#24365a", "#e4dcc8") }, { paint: cloth("#ece8dc", "#24365a") }, { paint: cloth("#2f5a48", "#24242a") }],
  tandem: [{ paint: cloth("#5a4530", "#5a4530") }, { paint: cloth("#6a5238", "#6a5238") }, { paint: cloth("#3e5a30", "#4a4030") }],
  trolley: [{ top: "puffer", paint: cloth("#c4cad2", "#b4bac4") }, { top: "puffer", paint: cloth("#d0d6dc", "#bcc2ca") }, { top: "puffer", paint: cloth("#c4cad2", "#b4bac4") }],
};
const lookOf = (build: Build, outfit: Outfit, paint: Palette, face: Partial<Face>, d: Dress): Look => { const { paint: over, ...wear } = d; return { build, outfit: { ...outfit, ...wear }, palette: { ...paint, ...over }, face }; };

const COAT = { delve: 0xd9cba6, level: 0x2a5666, nil: 0x6a6872 };
const epaulettes = (gold: number): Part => ({ on: "chest", draw: (k) => { for (const s of [-1, 1]) { k.add(new THREE.CylinderGeometry(0.052, 0.058, 0.022, 14), gold, [s * 0.165, 0.265, 0], [0, 0, -s * 0.35], [1, 1, 1.15]); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; k.limb([s * (0.17 + Math.cos(a) * 0.05), 0.245, Math.sin(a) * 0.06], [s * (0.178 + Math.cos(a) * 0.054), 0.2, Math.sin(a) * 0.066], 0.007, gold); } } } });

/** Dr. Philippa Delve, the Earth is hollow: small and round, white hair on end, and she never puts the microphone down. */
function delve(v: Vehicle): Cast {
  const [d] = SHOW[v], coat = d === own;
  const wear: Part[] = [
    { on: "head", draw: (k) => {
      for (const s of [-1, 1]) { k.ring(0.027, 0.0042, 0x3a2a20, [s * 0.035, 0.083, 0.121]); k.limb([s * 0.062, 0.086, 0.115], [s * 0.084, 0.088, 0.02], 0.003, 0x3a2a20); } k.limb([-0.008, 0.088, 0.123], [0.008, 0.088, 0.123], 0.003, 0x3a2a20);
      const under = v === "bus" || v === "van" || v === "sidecar" || v === "punt" || v === "hearse" || v === "trolley" || v === "tandem"; // a hat holds the top down, and the rest gets out at the sides
      for (let i = 0; i < 26; i++) { const a = i * 2.4, u = under ? 0.05 + (i % 5) * 0.022 : 0.1 + (i / 26) * 0.09, w = under ? 1 : 1 - (i / 26) ** 2 * 0.8, x = Math.sin(a) * 0.082 * w, z = Math.cos(a) * 0.085 * w - 0.012; if (z > 0.035 && u < 0.17) continue; const out = under ? 1.25 : 1.1 * w + 0.15; k.add(new THREE.ConeGeometry(0.022, 0.11 + (i % 3) * 0.022, 6), i % 3 ? 0xeceae4 : 0xd8d6d0, [x * (1 + out * 0.45), u + (under ? 0.015 : 0.045), z * (1 + out * 0.45)], [Math.cos(a) * out, 0, -Math.sin(a) * out]); }
    } },
    { on: "handR", draw: (k) => { k.limb([0.0, -0.1, 0.075], [0, -0.09, -0.06], 0.013, 0x24211f); k.ball(0.031, 0x8a8e92, [0, -0.1, 0.1]); k.ring(0.03, 0.005, 0xc9ccd0, [0, -0.1, 0.088]); } },
    ...(coat ? [{ on: "hips" as const, draw: (k: Kit) => { skirt(k, COAT.delve, { top: 0.205, hem: 0.32, len: 0.5, open: 0.16, folds: 8, from: 0.12, deep: 0.9 }); k.add(new THREE.CylinderGeometry(0.208, 0.212, 0.04, 40, 1, true), 0x7a5a3a, [0, 0.105, 0], undefined, [1, 1, 0.9]); k.box(0.055, 0.05, 0.015, 0xd8b04a, [0, 0.105, 0.192]); } }] : []),
    { on: "chest", draw: (k) => { if (coat || v === "van") { k.limb([-0.05, 0.27, 0.07], [0, 0.12, 0.175], 0.006, 0x5a3a24); k.limb([0.05, 0.27, 0.07], [0, 0.12, 0.175], 0.006, 0x5a3a24); k.ball(0.028, 0x4f8a6a, [0, 0.105, 0.18]); k.ring(0.029, 0.004, 0xd8b04a, [0, 0.105, 0.18]); } } }, // a little hollow Earth on a string
  ];
  return {
    look: lookOf({ height: 1.56, frame: -0.5, mass: 1.15, muscle: 0, belly: 0.5, bust: 0.75, legs: -0.4 }, { top: "shirt", hair: "short", hat: "none" },
      { ...cloth("#d9cba6", "#6a4a3a"), skin: "#e2a988", lips: "#b8503e", hair: "#eceae4", brow: "#d2cfc8", iris: "#4f7a86", boot: "#7a3a2a", bootDark: "#5a2a1e" },
      { ...MID, cheeks: 0.8, cast: { cheek: 0.16, jaw: 0.14, chin: -0.05, long: -0.08, noseLong: -0.1, noseWide: 0.25, noseOut: 0.25, noseTip: 0.55, noseUp: 0.2, eyeBig: 0.3, lidOpen: 0.4, browUp: 0.55, browArch: 0.6, browThick: 0.5, smile: 0.6, open: 0.8, teeth: true, mouthWide: 0.2 } }, d),
    seed: 311, x: -1.4, z: 0.1, yaw: 0.16, wear, eyes: [5, 0.9],
    act(h, t) {
      // talks into the microphone with her whole body; now and then stabs a finger at the ground, where the rest of the Earth isn't
      const down = now(t, 7, 2.6, 1.5), stab = down * Math.max(0, Math.sin(t * 6)), talk = Math.sin(t * 7.3) * 0.5 + Math.sin(t * 4.1) * 0.5;
      armTo(h, "R", 0.98 + talk * 0.03, 2.08, -0.02, 0.62);
      armTo(h, "L", mix(0.75 + Math.sin(t * 1.7) * 0.25, 0.55 + stab * 0.18, down), mix(1.15 + Math.sin(t * 2.3) * 0.3, 0.12, down), mix(0.42 + Math.sin(t * 1.7) * 0.12, 0.2, down), mix(-0.5, 0, down));
      h.bones.head.rotateX(0.04 * talk + 0.2 * down); h.bones.chest.rotateX(0.1 * down); h.bones.chest.rotateY(0.07 * Math.sin(t * 1.1));
    },
  };
}
/** Captain Horace Level, the Earth is flat: the tallest hat in the road, and a spirit level that agrees with him. */
function level(v: Vehicle): Cast {
  const [, d] = SHOW[v], coat = d === own || v === "sidecar", hex = v === "sidecar" ? 0xece8dc : COAT.level, shirt = v === "hearse";
  const wear: Part[] = [
    { on: "head", draw: (k) => { // a moustache you could hang two coats on
      for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.041, 0.13), new THREE.Vector3(s * 0.035, 0.033, 0.128), new THREE.Vector3(s * 0.078, 0.036, 0.105), new THREE.Vector3(s * 0.108, 0.068, 0.088), new THREE.Vector3(s * 0.1, 0.09, 0.086)]), g = new THREE.TubeGeometry(c, 18, 0.0125, 8), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 9) / 18, q = c.getPointAt(u), f = 1.15 * (1 - u) ** 0.7 + 0.16; p.setXYZ(i, q.x + (p.getX(i) - q.x) * f, q.y + (p.getY(i) - q.y) * f, q.z + (p.getZ(i) - q.z) * f); } k.add(g, 0x3a2418, [0, 0, 0]); }
    } },
    ...(coat ? [
      { on: "hips" as const, draw: (k: Kit) => { skirt(k, hex, { top: 0.182, hem: 0.27, len: 0.66, open: 0.2, folds: 7, from: 0.13 }); } },
      { on: "chest" as const, draw: (k: Kit) => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.ball(0.0125, 0xe0b84a, [s * (0.052 + i * 0.006), 0.02 + i * 0.062, 0.147 - Math.abs(i - 1.6) * 0.006], [1, 1, 0.5]); k.add(new THREE.CylinderGeometry(0.074, 0.088, 0.05, 20, 1, true, 0.3, Math.PI * 2 - 0.6), hex, [0, 0.318, 0.012]); } },
    ] : []),
    ...(shirt ? [] : [{ on: "level" as const, draw: (k: Kit) => { k.box(0.56, 0.07, 0.032, 0xe0b030, [0.02, 0, 0]); k.box(0.12, 0.034, 0.036, 0xf2f6e8, [0.02, 0.006, 0]); k.tube(0.011, 0.011, 0.1, 0x9ae070, [0.02, 0.008, 0.014], [0, 0, Math.PI / 2]); k.ball(0.009, 0xf6fff0, [0.02, 0.012, 0.024], [1.6, 0.8, 0.6]); for (const s of [-1, 1]) k.box(0.018, 0.076, 0.036, 0x7a5a1a, [0.02 + s * 0.272, 0, 0]); } }]),
  ];
  return {
    look: lookOf({ height: 1.98, frame: 0.35, mass: -0.85, muscle: 0.1, belly: 0.1, bust: 0, legs: 0.8, arms: 0.3, style: { neck: 0.35, shoulders: 0.08, hands: 0.1 } }, { top: "shirt", hair: "short", hat: "none" },
      { ...cloth("#2a5666", "#d8ceb8"), skin: "#a8714e", lips: "#8a4a3a", hair: "#3a2418", brow: "#2a1a10", boot: "#2a221e", bootDark: "#1a1512", iris: "#3a2a1c" },
      { ...MID, nose: 0.6, brow: 0.5, cast: { long: 0.24, jaw: -0.06, cheek: -0.07, chin: 0.2, chinOut: 0.8, noseLong: 0.14, noseWide: -0.2, noseOut: 0.75, noseTip: -0.1, noseHump: 0.7, browThick: 0.8, browArch: 0.35, browUp: 0.3, ridge: 0.4, lidDown: 0.34, smile: -0.25 } }, d),
    seed: 47, x: 0, z: 0.35, yaw: 0, wear, eyes: [2.6, 0.8],
    act(h, t) {
      // points at the horizon, chin up; then checks it with the level, held up to one eye
      const c = shirt ? 0 : now(t, 9, 3.4, 5), wave = Math.sin(t * 2.1) * 0.05 * (1 - c);
      if (shirt) { armTo(h, "R", 0.05, 0.1, -0.1); armTo(h, "L", 0.05, 0.1, -0.1); } // no sleeves left for him
      else { armTo(h, "R", mix(1.05 + wave, 0.35, c), mix(0.08, 1.5, c), mix(1.62 + wave, 0.1, c), mix(-0.1, 0.5, c)); armTo(h, "L", mix(0.55, 1.18, c), mix(1.02, 1.3, c), mix(0.02, 0.06, c), mix(0.5, 0.62, c)); }
      h.bones.head.rotateX(mix(-0.14, 0.1, c)); h.bones.head.rotateZ(-0.16 * c); h.bones.chest.rotateX(-0.07 + 0.05 * c);
    },
  };
}
/** Miss Nil, there is no Earth: grey on grey, and very still. Her sign has nothing on it. */
function nil(v: Vehicle): Cast {
  const [, , d] = SHOW[v], coat = d === own, sign = v !== "feet" && v !== "barrow" && v !== "van" && v !== "hearse";
  const HAIR = 0x201e25;
  const wear: Part[] = [
    { on: "head", draw: (k) => { // straight black hair to the shoulders, and a fringe she looks out from under
      const g = new THREE.CylinderGeometry(0.098, 0.118, 0.25, 40, 6, true, 0.75, Math.PI * 2 - 1.5), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), f = 1 + 0.018 * Math.sin(a * 22); p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); } k.add(g, HAIR, [0, 0.045, 0.002], undefined, [0.98, 1, 1.05]);
      k.add(new THREE.SphereGeometry(0.106, 36, 14, 0, Math.PI * 2, 0, 1.45), HAIR, [0, 0.128, 0.008], undefined, [0.95, 0.95, 1.13]);
      for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 1.75; k.limb([Math.sin(a) * 0.092, 0.158, Math.cos(a) * 0.112 + 0.012], [Math.sin(a) * 0.095, 0.106 + (i % 2) * 0.004, Math.cos(a) * 0.12 + 0.012], 0.0095, HAIR); }
    } },
    ...(coat ? [{ on: "hips" as const, draw: (k: Kit) => { skirt(k, COAT.nil, { top: 0.17, hem: 0.25, len: 0.78, open: 0.02, folds: 11, from: 0.12 }); } }, { on: "chest" as const, draw: (k: Kit) => { k.add(new THREE.CylinderGeometry(0.058, 0.074, 0.075, 24, 1, true), 0x55535e, [0, 0.325, 0.012]); } }] : []),
    ...(sign ? [{ on: "feet" as const, draw: (k: Kit) => { k.tube(0.017, 0.017, 2.02, 0x8a6a44, [0.27, 1.03, 0.32]); k.box(0.66, 0.42, 0.028, 0xf2ead8, [0.27, 2.2, 0.32]); for (const y of [1.99, 2.41]) k.box(0.7, 0.03, 0.036, 0x8a6a44, [0.27, y, 0.32]); } }] : []),
    ...(v === "van" ? [{ on: "level" as const, draw: (k: Kit) => { k.box(0.23, 0.31, 0.012, 0x7a5232, [-0.03, 0.1, 0.05], [0.7, 0, 0]); k.box(0.2, 0.26, 0.004, 0xf4f0e4, [-0.03, 0.095, 0.042], [0.7, 0, 0]); k.box(0.08, 0.03, 0.024, 0xb8bcc0, [-0.03, 0.21, 0.145], [0.7, 0, 0]); } }] : []),
  ];
  return {
    look: lookOf({ height: 1.7, frame: -0.6, mass: -0.8, muscle: 0, belly: 0, bust: 0.15, legs: 0.35, style: { neck: 0.25 } }, { top: "shirt", hair: "short", hat: "none" },
      { ...cloth("#6a6872", "#46444c"), skin: "#e4d4ca", lips: "#8a6068", hair: "#201e25", brow: "#201e25", iris: "#7a8088", boot: "#26242a", bootDark: "#18171b" },
      { ...MID, cheeks: 0.3, cast: { forehead: 0.05, cheek: 0.02, jaw: -0.16, chin: -0.3, long: 0.1, noseLong: 0.02, noseWide: -0.25, noseOut: -0.1, eyeBig: 0.22, lidDown: 0.42, browless: true, smile: -0.12, mouthWide: -0.22, lips: 0.1 } }, d),
    seed: 90, x: 1.1, z: 0, yaw: -0.14, wear, eyes: [0.55, 1.25], // her head comes round slowly, and further than you would like
    act(h, t) {
      const no = now(t, 13, 2.8, 8);
      if (v === "van") { const w = now(t, 6, 3.5, 1); armTo(h, "L", 0.7, 1.2, 0, 0.35); armTo(h, "R", 0.75, 1.3 + Math.sin(t * 9) * 0.03 * w, 0, 0.62 + Math.sin(t * 6) * 0.06 * w); }
      else if (v === "hearse") { armTo(h, "R", 0.05, 0.1, -0.1); armTo(h, "L", 0.12, 0.35, 0.1); }
      else if (sign) { armTo(h, "L", 0.62, 0.95, 0.12, 0); armTo(h, "R", 0.32, 0.95, -0.06, 0.85); }
      else { armTo(h, "R", 0.32, 0.95, -0.06, 0.85); armTo(h, "L", 0.36, 0.95, -0.06, 0.85); }
      h.bones.head.rotateY(Math.sin(t * 3.4) * 0.16 * no); // no
    },
  };
}
/** The three of them, dressed for this show. */
function crew(v: Vehicle): Cast[] {
  const all = [delve(v), level(v), nil(v)] as const, [a, b, c] = all, tops: Partial<Record<Vehicle, (k: Kit, i: number) => void>> = {
    bus: (k) => hat.guide(k), van: (k) => hat.hard(k), hearse: (k, i) => hat.knit(k, [0x3a5a7a, 0x4f6a3a, 0x3a3a40][i]!), punt: (k, i) => hat.boater(k, [0xc8402e, 0x2f8a8a, 0x3a3a40][i]!),
    sidecar: (k, i) => hat.bicorne(k, [0x1c2a48, 0xe8e2d2, 0x24463a][i]!, [0xe0b84a, 0x2a4a8a, 0xc8ccd2][i]!), trolley: (k, i) => hat.foil(k, [0.24, 0.34, 0.28][i]!), tandem: (k, i) => { if (i < 2) hat.leaves(k, i ? 46 : 40, i ? 0.25 : 0.21, i ? 0.27 : 0.23); else hat.leaves(k, 16, 0.15, 0.17); },
  };
  const top = tops[v]; if (top) all.forEach((p, i) => p.wear.push({ on: "head", draw: (k) => top(k, i) })); else b.wear.push({ on: "head", draw: hat.captain });
  if (v === "sidecar") { a.wear.push(epaulettes(0xe0b84a), medals(4, 0.02)); b.wear.push(epaulettes(0x2a4a8a), medals(2, 0)); c.wear.push(epaulettes(0xc8ccd2)); }
  if (v === "tandem") { // a tree, a different tree, and a bush: twigs off the arms, and Nil in leaves to the knee
    for (const p of [a, b]) for (const s of ["L", "R"] as const) p.wear.push({ on: `fore${s}`, draw: (k) => { for (let i = 0; i < 4; i++) { const q = i * 1.9, y = -0.04 - i * 0.05; k.limb([0, y, 0], [Math.sin(q) * 0.13, y + 0.03, Math.cos(q) * 0.13], 0.007, 0x5a4530); k.add(new THREE.IcosahedronGeometry(0.036, 1), i % 2 ? 0x628f42 : 0x4c7a3a, [Math.sin(q) * 0.14, y + 0.04, Math.cos(q) * 0.14], undefined, [1, 0.7, 1]); } } });
    c.wear.push({ on: "spine", draw: (k) => { for (let i = 0; i < 90; i++) { const q = i * 2.4, u = i / 90, y = 0.26 - u * 0.78, r = 0.2 + Math.sin(u * 2.7) * 0.13; k.add(new THREE.IcosahedronGeometry(0.075 + ((i * 5) % 4) * 0.01, 1), [0x4c7a3a, 0x628f42, 0x3e6a32, 0x7aa04c][i % 4]!, [Math.sin(q) * r, y, Math.cos(q) * r * 0.85], [q, i, 0], [1, 0.75, 1]); } } });
  }
  if (v === "trolley") for (const p of all) p.wear.push({ on: "chest", draw: (k) => { for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.085, 0.13, 9, 2, true), 0xd8dce2, [s * 0.205, 0.265, 0], [0, 0, -s * 1.15]); k.tube(0.045, 0.045, 0.02, 0x9ae070, [0, 0.13, 0.165], [Math.PI / 2, 0, 0]); } });
  if (v === "hearse") { // all three in one shirt: they stand close, and only the outside arms have sleeves
    Object.assign(a, { x: -0.42, z: 0.02, yaw: 0.05 }); Object.assign(b, { x: 0, z: 0 }); Object.assign(c, { x: 0.4, z: 0.02, yaw: -0.05 });
    b.wear.push({ on: "feet", draw: oneShirt }); c.wear.push({ on: "handL", draw: (k) => { k.limb([0, -0.55, 0.02], [0, 0.22, 0.02], 0.016, 0x9a7044); k.box(0.022, 0.1, 0.17, 0x8a9094, [0, -0.52, 0.09]); k.box(0.012, 0.13, 0.03, 0xd4d8dc, [0, -0.52, 0.18]); } });
  }
  if (v === "bus" || v === "barrow" || v === "feet" || v === "punt") { a.look.story = "delve"; b.look.story = "level"; }
  return [...all];
}
const medals = (n: number, y: number): Part => ({ on: "chest", draw: (k) => { for (let i = 0; i < n; i++) { const x = 0.055 + (i % 2) * 0.034, h = 0.17 + y - Math.floor(i / 2) * 0.055; k.box(0.02, 0.026, 0.006, [0xc8402e, 0x3a6ca8, 0x4f9a78, 0xe8e0d0][i % 4]!, [x, h, 0.142 + y]); k.tube(0.013, 0.013, 0.006, 0xe0b84a, [x, h - 0.024, 0.146 + y], [Math.PI / 2, 0, 0]); } } });
/** A checked shirt round three people of three heights: its shoulders step with them. */
function oneShirt(k: Kit) {
  const cols = 120, rows = 26, half = 0.46, r = 0.235, shoulder = (x: number) => { const s = (at: number, w: number) => Math.exp(-(((x - at) / w) ** 4)); return 1.2 + 0.44 * s(0, 0.21) + 0.22 * s(0.42, 0.18) + 0.1 * s(-0.44, 0.2); };
  const p: THREE.Vector3[][] = [];
  for (let j = 0; j <= rows; j++) p.push(Array.from({ length: cols + 1 }, (_, i) => {
    // round the outside of a flat oval, with a sag between each two of them
    const a = (i / cols) * Math.PI * 2, x = clamp(Math.sin(a) * 1.35, -1, 1) * half + Math.sin(a) * r * 0.72, top = shoulder(x), v = j / rows, y = mix(top, 0.7, v), waist = 0.88 + 0.16 * v + Math.sin(x * 34) * 0.02 * v, close = v < 0.12 ? mix(0.45, 1, v / 0.12) : 1;
    return new THREE.Vector3(x, y, Math.cos(a) * r * waist * close - 0.0);
  }));
  const bands: Record<number, number[]> = {};
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const c = (i % 8 < 3 ? 1 : 0) + (j % 6 < 2 ? 1 : 0), hex = [0xb8362a, 0x7a221c, 0x2a1414][c]!, q = [p[j]![i]!, p[j + 1]![i]!, p[j]![i + 1]!, p[j]![i + 1]!, p[j + 1]![i]!, p[j + 1]![i + 1]!]; (bands[hex] ??= []).push(...q.flatMap((w) => [w.x, w.y, w.z])); }
  for (const hex in bands) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(bands[hex]!, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(bands[hex]!.length), 3)); k.add(g, Number(hex), [0, 0, 0]); }
  for (let i = 0; i < 6; i++) k.ball(0.014, 0xf0e8d8, [0, 1.46 - i * 0.13, 0.2 + (i ? 0.004 * i : -0.02)], [1, 1, 0.5]);
}

/** Whoever a chance meeting has. Someone you meet twice is the same person both times. */
function met(prop: Prop, id: string): Cast[] {
  const who = id.replace(/-\d+$/, ""), seed = 3 + Math.floor(hash(who.length, who.charCodeAt(0), who.charCodeAt(who.length - 1)) * 900), base = { seed, x: 0, z: 0, yaw: 0, wear: [] as Part[] };
  const look = (role: string, over: { build?: Build; outfit?: Partial<Outfit>; paint?: Palette } = {}): Look => { const l = dressed(role, seed); return { ...l, face: { cast: { smile: 0.55, browUp: 0.35, browArch: 0.3, eyeBig: 0.14 } }, build: over.build ?? l.build, outfit: { ...l.outfit, ...over.outfit }, palette: { ...l.palette, ...over.paint } }; };
  const story = (s: Story | undefined, over: Parameters<typeof look>[1]): Look => ({ ...look("", over), ...(s && { story: s }) });
  const staff: Part = { on: "feet", draw: (k) => { k.tube(0.016, 0.021, 1.5, 0x7a5c3c, [-0.34, 0.75, 0.3], [0, 0, 0.03]); k.ball(0.03, 0x6a4c30, [-0.362, 1.5, 0.3]); } };
  const lean = (h: Human, t: number) => { armTo(h, "R", 0.62, 0.95, 0.12, 0); armTo(h, "L", 0.05 + now(t, 9, 2.2, 3) * 1.9, 0.3 + now(t, 9, 2.2, 3) * 1.75, 0.05); };
  switch (prop === "cart" ? "cart" : prop === "scope" ? "scope" : id === "band" ? "band" : who) {
    case "cart": return [{ ...base, look: story(who === "pedlar" ? "pedlar" : undefined, who === "pedlar" ? { build: BUILDS.slender, outfit: { top: "puffer", hat: "campaign", pack: true }, paint: { ...cloth("#7a4a6a", "#4a4238"), hat: "#8a6a3e", hatDark: "#6a4e2c", band: "#c8402e", pack: "#a8783a" } } : { build: BUILDS.heavy, outfit: { top: "shirt", hat: "bucket" }, paint: { ...cloth("#6a7a4a", "#3f5a78"), hat: "#d8c078", hatDark: "#a89050" } }),
      act(h, t) { const heave = who === "mudcart" && id !== "mudcart-2" ? now(t, 6, 2, 2) : 0; armTo(h, "L", 0.5 + heave * 0.2, 0.45, 0.16); const wipe = now(t, 11, 2.4, 6); armTo(h, "R", 0.12 + wipe * 1.75, 0.3 + wipe * 1.7, 0.05, wipe * 0.5); h.bones.chest.rotateX(heave * 0.22); } }];
    case "scope": return [{ ...base, look: look("", { build: BUILDS.lanky, outfit: { top: "puffer", hat: "beanie" }, paint: { ...cloth("#3a4a78", "#2e3440"), hat: "#c08a3e" } }), yaw: 0.35, wear: [{ on: "hips", draw: (k) => skirt(k, 0x3a4a78, { top: 0.19, hem: 0.25, len: 0.45, open: 0.5 }) }], eyes: [1.5, 0.9],
      act(h, t) { const up = now(t, 10, 4, 5); armTo(h, "L", 0.95, 0.5, 0.05, 0.1); armTo(h, "R", 0.2 + up * 1.7, 0.4 - up * 0.3, 0.1 + up * 0.35); h.bones.head.rotateX(-0.4 * up); } }];
    case "band": return [{ ...base, look: look("", { build: BUILDS.average, outfit: { top: "shirt", hat: "none" }, paint: { ...cloth("#5a2a4a", "#2a2830"), skin: "#7a5038", hair: "#1e1a18" } }), z: 0.74, yaw: Math.PI, eyes: [2, 1.3], // at the keys, his back to the road
      act(h, t) { const n = (s: number) => Math.max(0, Math.sin(t * 5 + s)) * 0.12; armTo(h, "L", 0.62 + n(0), 0.95 - n(0), 0.12 + Math.sin(t * 0.7) * 0.14, 0); armTo(h, "R", 0.62 + n(2), 0.95 - n(2), 0.12 + Math.sin(t * 0.9 + 1) * 0.14, 0); h.bones.head.rotateX(0.12 + Math.sin(t * 5) * 0.05); h.bones.chest.rotateZ(Math.sin(t * 1.25) * 0.05); } }];
    case "hiker": return [{ ...base, look: look("", { outfit: { top: "puffer", hat: "campaign", pack: true }, paint: { ...cloth("#c0622e", "#5a4632"), hat: "#8a6a3e", hatDark: "#6a4e2c", band: "#3a2a1c" } }), wear: [staff], act: lean }];
    case "photo": return [{ ...base, look: story("photo", { build: BUILDS.slender, outfit: { top: "shirt", hat: "cap" }, paint: { ...cloth("#8a7a5e", "#3b3f4a"), hat: "#4a4438", ...(id === "photo-2" ? { skin: "#efe4da", lips: "#b89a94" } : {}) } }), wear: [{ on: "level", draw: (k) => { k.box(0.17, 0.115, 0.09, 0x2a2624, [-0.1, 0.04, 0.03]); k.tube(0.045, 0.045, 0.09, 0x4a4642, [-0.1, 0.035, 0.11], [Math.PI / 2, 0, 0]); k.tube(0.037, 0.037, 0.006, 0x8ab0c4, [-0.1, 0.035, 0.157], [Math.PI / 2, 0, 0]); k.box(0.06, 0.03, 0.05, 0xb9b2a4, [-0.1, 0.11, 0.03]); } }],
      act(h, t) { const eye = now(t, 7, 2.6, 2); for (const s of ["L", "R"] as const) armTo(h, s, mix(0.55, 1.22, eye), mix(1.45, 1.55, eye), 0.02, 0.3); } }];
    case "scientist": return [{ ...base, look: { ...look("institute", { outfit: { top: "shirt" } }), kit: undefined }, wear: [{ on: "feet", draw: (k) => { k.tube(0.42, 0.42, 0.012, 0x5a7686, [0, 0.006, 0.72], undefined, 30); k.tube(0.004, 0.004, 0.78, 0xe8dcc0, [-0.1, 0.4, 0.62], undefined, 5); } }, { on: "hips", draw: (k) => skirt(k, 0xe9ecee, { top: 0.21, hem: 0.29, len: 0.52, open: 0.4 }) }],
      act(h, t) { const pull = Math.sin(t * 2.6); armTo(h, "R", 1.0 + pull * 0.1, 0.5, 0, 0.35); armTo(h, "L", 0.85 - pull * 0.1, 0.8, 0, 0.5); h.bones.chest.rotateX(0.3); h.bones.head.rotateX(0.12); } }];
    case "fisher": return [{ ...base, look: look("fisher"), act(h, t) { const bite = now(t, 8, 1.2, 4); armTo(h, "R", 0.75 + bite * 0.35, 0.75, 0.02, 0.1); armTo(h, "L", 0.7 + bite * 0.35, 1.0, 0, 0.6); } }];
    case "limp": return [{ ...base, look: look("", { outfit: { hat: "none", top: "puffer" }, paint: { hair: "#c9c2b8", brow: "#a8a298" } }), wear: [{ on: "feet", draw: (k) => { k.tube(0.013, 0.011, 0.84, 0x4a2e1e, [-0.3, 0.42, 0.18]); k.limb([-0.3, 0.85, 0.12], [-0.3, 0.85, 0.24], 0.016, 0x4a2e1e); } }],
      act(h, t) { armTo(h, "R", 0.28, 0.3, 0.06); armTo(h, "L", 0.1 + now(t, 10, 2.4, 4) * 1.2, 0.2 + now(t, 10, 2.4, 4) * 1.5, 0.2); h.bones.hips.rotateZ(0.06); h.bones.chest.rotateZ(-0.05); } }];
    default: return [{ ...base, look: look(""), act(h, t) { const hi = now(t, 7, 2.6, 1); armTo(h, "R", 0.1 + hi * 2.3, 0.25 + hi * (0.5 + Math.sin(t * 9) * 0.28), 0.06 + hi * 0.3); armTo(h, "L", 0.1, 0.25); } }];
  }
}
/** Whether somebody comes with this. */
export const peopled = (t: { crew?: Vehicle; prop?: Prop; id: string }) => !!t.crew || t.prop === "person" || t.prop === "cart" || t.prop === "scope" || t.id === "band";

const shapes = new Map<string, THREE.BufferGeometry>(), spin = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), hand = new THREE.Vector3();
/** Them, standing in `into` as soon as they are sculpted: `me` is where you are, in its space. */
export function roadPeople(into: THREE.Object3D, t: { crew?: Vehicle; prop?: Prop; id: string }, kit: () => Kit, mat: THREE.Material) {
  const cast = t.crew ? crew(t.crew) : met(t.prop!, t.id), up: { f: Folk; level: THREE.Mesh[]; yaw: number }[] = [];
  function dress(c: Cast, i: number, f: Folk) {
    const level: THREE.Mesh[] = [];
    (c.look.story && FACES !== "old" ? c.wear.filter(held) : c.wear).forEach((p, n) => {
      const key = `${t.crew ?? t.id}:${i}:${n}`; let g = shapes.get(key);
      if (!g) { const k = kit(); p.draw(k); g = k.done(); g.computeVertexNormals(); shapes.set(key, g); }
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
      (p.on === "feet" || p.on === "level" ? f.root : f.bones[p.on]).add(m); if (p.on === "level") level.push(m);
    });
    f.root.traverse((o) => { o.castShadow = true; });
    into.add(f.root);
    return { f, level, yaw: 0 };
  }
  return {
    update(dt: number, me: { x: number; z: number }, off: number) {
      let dressing = false; // one of them a frame: their clothes take a few milliseconds to cut
      cast.forEach((c, i) => {
        let p = up[i]; if (!p) { const f = dressing ? undefined : figureSoon(c.look, c.seed); if (!f) return; dressing = true; p = up[i] = dress(c, i, f); }
        const u = p, d = Math.hypot(me.x - c.x, me.z - c.z), round = Math.atan2(me.x - c.x, me.z - c.z) - c.yaw, to = Math.atan2(Math.sin(round), Math.cos(round)), [quick, far] = c.eyes ?? [3, 1];
        // they notice you at fourteen metres; behind them, they don't
        const want = d < 14 && Math.abs(to) < 2 ? clamp(to, -far, far) : 0; u.yaw += (want - u.yaw) * Math.min(1, dt * quick);
        u.f.update(dt, { x: c.x, y: 0, z: c.z, yaw: c.yaw, speed: 0, then: (h, s) => {
          c.act(h, s);
          h.bones.neck.quaternion.multiply(spin.setFromAxisAngle(UP, u.yaw * 0.35)); h.bones.head.quaternion.multiply(spin.setFromAxisAngle(UP, u.yaw * 0.65));
          for (const m of u.level) { h.bones.handL.updateWorldMatrix(true, false); m.position.copy(u.f.root.worldToLocal(hand.set(0, -0.09, 0.02).applyMatrix4(h.bones.handL.matrixWorld))); }
        } }, off);
        u.f.root.visible = true; // as far off as what they came in
      });
    },
    dispose() { for (const p of up) p?.f.dispose(); },
  };
}
