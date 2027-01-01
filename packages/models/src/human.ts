// A human body, grown from a Build: one skinned mesh on a 17-bone skeleton, with a walk whose feet plant.
//
// The body is real anatomy in rings: a pelvis, a waist, a rib cage, a chest and sloped shoulders; thighs that taper to a
// knee, a calf that sits behind the shin; a deltoid, an upper arm, a forearm that flattens to a wrist, a hand with a
// thumb; a skull with a jaw, a brow, eye sockets, a nose, lips and a chin. A `Build` moves those rings the way bodies
// differ: height, frame (broad shoulders or wide hips), mass and where it sits (belly, or hips and thighs), muscle, bust,
// leg length. Clothes are layers over that body, so a jacket on a heavy build is a heavy build in a jacket.
// Skin has tone (flushed here, shaded there) and a surface: blotches, pores and freckles from the figure's one material.
//
// `human(build, outfit)` gives the figure; `figure.pose(move, dt)` walks it. The walk is inverse kinematics, not a
// swing: each foot is put on the ground where a step lands, stays there while the body passes over it, rolls from heel
// to toe and lifts, and the knees, hips and pelvis height follow from where the feet are. So feet don't slide, a stride
// grows with speed, a crouch is the same walk with the pelvis low, and a sidestep steps sideways.
//
// Feet at y 0, facing +z, metres. Geometry is shared by every figure with the same build and outfit shape; colours are
// one attribute per palette. No DOM.
import * as THREE from "three";
import { clamp, clamp01, lerp, mulberry32 } from "@rustybuns/util";
import { TUNE_STEPS, type Avatar } from "@rustybuns/util/avatar";
import type { Play } from "./character.ts";

/** How a body is built. Every number but `height` is 0 for the middle of the range. */
export interface Build {
  /** Standing height, metres. */
  height: number;
  /** -1 narrow shoulders over wide hips, 1 broad shoulders over narrow hips. */
  frame: number;
  /** -1 lean, 0 average, 1 heavy, 2 very heavy. */
  mass: number;
  /** 0 to 1. */
  muscle: number;
  /** Where the mass sits: -1 hips and thighs, 1 the belly. */
  belly: number;
  /** 0 to 1. */
  bust: number;
  /** -1 short legs under a long torso, 1 long legs. */
  legs: number;
  /** -1 short arms, 1 long ones; left out, 0. */
  arms?: number;
  /** Proportions pushed past the measured range, as a drawn hero's are; left out, the body is as people are measured. */
  style?: Style;
}

/** How far a body is pushed past what people measure. Each is a share more (or less) of the measured size, 0 or left
 *  out for none, so the joints stay where a body's are and it moves as a person does. */
export interface Style {
  /** How much further up the body the hips are, as a share of its height: longer legs under a shorter trunk. */
  legs?: number;
  /** The head's size, and the neck's length and thickness. */
  head?: number; neck?: number; nape?: number;
  /** The width of the shoulders and the chest under them, and of the waist. */
  shoulders?: number; waist?: number;
  /** How thick the upper arms and the forearms are; how big the hands and the feet. */
  upperArms?: number; forearms?: number; hands?: number; feet?: number;
  /** How thick the thighs are. */
  thighs?: number;
  /** How sharply the brow, the cheekbones, the jaw and the chin are cut. */
  planes?: number;
  /** How far the muscles stand apart: the shoulder from the upper arm, the arm from the elbow, the chest from the ribs. */
  cut?: number;
  /** Hands with fingers, and how far each is closed: 0.05 flat, 1 a fist. 0 or left out is the plain hand. */
  gripR?: number; gripL?: number;
}
const PLAIN: Required<Style> = { legs: 0, head: 0, neck: 0, nape: 0, shoulders: 0, waist: 0, upperArms: 0, forearms: 0, hands: 0, feet: 0, thighs: 0, planes: 0, cut: 0, gripR: 0, gripL: 0 };

/**
 * The muscles of a pushed body's arm, as swells and grooves round it: the shoulder's cap coming to a point on the outside,
 * the biceps in front and the triceps behind with a groove down each side between them, the elbow's point, then the forearm's
 * ridge off it and the flexors inside it. `x`, `z` is the arm's middle, `s` its side (-1 right), `u` and `v` how far down the upper arm
 * and the forearm the point is.
 */
function armPlanes(p: THREE.Vector3, x: number, z: number, s: number, u: number, v: number, cut: number): void {
  const out = (p.x - x) * s, fore = p.z - z, a = Math.atan2(fore, out);   // 0 faces out, pi/2 ahead, pi in to the body
  const lobe = (to: number, wide: number) => gauss(Math.atan2(Math.sin(a - to), Math.cos(a - to)), wide);
  const FRONT = Math.PI / 2, IN = Math.PI;
  const n = 0.1 * gauss(u - 0.2, 0.15) * lobe(0, 0.8) - 0.2 * gauss(u - 0.46, 0.07) * lobe(0.1, 0.45)
    + 0.25 * gauss(u - 0.6, 0.15) * lobe(FRONT, 0.45) + 0.21 * gauss(u - 0.5, 0.17) * lobe(-FRONT + 0.3, 0.5)
    - 0.27 * gauss(u - 0.62, 0.18) * (lobe(0.1, 0.22) + lobe(IN, 0.25))
    + 0.12 * gauss(v, 0.07) * lobe(-FRONT, 0.5) + 0.16 * gauss(v - 0.3, 0.16) * lobe(0.7, 0.4) + 0.07 * gauss(v - 0.26, 0.16) * lobe(IN - 0.3, 0.5) - 0.13 * gauss(v - 0.32, 0.2) * lobe(FRONT + 0.2, 0.22);
  p.x += (p.x - x) * n * cut;
  p.z += fore * n * cut;
}
/** How deep in one of those grooves a point is, 0 to 1: it is painted darker there. */
function armGroove(p: THREE.Vector3, x: number, z: number, s: number, u: number, v: number): number {
  const a = Math.atan2(p.z - z, (p.x - x) * s), at = (to: number, wide: number) => gauss(Math.atan2(Math.sin(a - to), Math.cos(a - to)), wide);
  return Math.min(1, gauss(u - 0.62, 0.17) * (at(0.1, 0.2) + at(Math.PI, 0.22)) + 0.9 * gauss(u - 0.44, 0.05) * at(0.1, 0.6) + 0.8 * gauss(v - 0.32, 0.2) * at(Math.PI / 2 + 0.2, 0.2));
}
/** Four fingers off a palm whose wrist is at `at`, each of three joints, closing towards the body by `grip`. */
function fingers(m: Builder, at: THREE.Vector3, s: number, k: number, grip: number, bone: number): void {
  const long = [0.92, 1.06, 1, 0.8], shut = grip ** 1.5, turn = new THREE.Matrix4();
  long.forEach((l, i) => {
    const r = (0.0092 - 0.0005 * i) * k, tip = new THREE.Vector3(at.x - 0.004 * k * s, at.y - (0.09 - 0.002 * i) * k, at.z + (0.031 - 0.0185 * i) * k);
    let bend = 0.12 * s;
    [0.04, 0.028, 0.021].forEach((len, j) => {
      bend += [1.35, 1.6, 0.9][j]! * shut * s + 0.04 * i * (1 - grip) * s;
      const L = len * l * k, q = new THREE.Matrix4().makeTranslation(tip.x, tip.y, tip.z).multiply(turn.makeRotationZ(-bend));
      m.tube([{ y: -L, w: r * 0.9, f: r * 0.9, b: -r * 0.9 }, { y: -L * 0.5, w: r * 0.94, f: r * 0.94, b: -r * 0.94 }, { y: 0, w: r, f: r, b: -r }],
        { seg: 8, step: 0.02 * k, capTop: r * 0.8, capBottom: r * 0.8, m: q, slot: "skin", skin: bone });
      tip.add(new THREE.Vector3(-Math.sin(bend) * L, -Math.cos(bend) * L, 0));
    });
  });
}

/** Ten body types, as a row of people is: nobody is the "default". */
export const BUILDS = {
  average: { height: 1.75, frame: 0.6, mass: 0.1, muscle: 0.25, belly: 0.2, bust: 0, legs: 0 },
  slender: { height: 1.68, frame: -0.6, mass: -0.6, muscle: 0, belly: 0, bust: 0.35, legs: 0.3 },
  athletic: { height: 1.82, frame: 1, mass: -0.2, muscle: 0.9, belly: 0, bust: 0, legs: 0.1 },
  curvy: { height: 1.64, frame: -1, mass: 0.4, muscle: 0, belly: -0.8, bust: 0.9, legs: 0 },
  heavy: { height: 1.78, frame: 0.6, mass: 1.4, muscle: 0.3, belly: 0.9, bust: 0.15, legs: -0.2 },
  pear: { height: 1.66, frame: -0.9, mass: 1.0, muscle: 0, belly: -1, bust: 0.5, legs: -0.1 },
  lanky: { height: 1.91, frame: 0.3, mass: -0.7, muscle: 0.05, belly: 0, bust: 0, legs: 0.7 },
  petite: { height: 1.56, frame: -0.5, mass: -0.2, muscle: 0.1, belly: 0, bust: 0.4, legs: 0 },
  stocky: { height: 1.65, frame: 0.9, mass: 0.7, muscle: 0.7, belly: 0.4, bust: 0, legs: -0.7 },
  strong: { height: 1.73, frame: -0.1, mass: 0.1, muscle: 0.8, belly: -0.2, bust: 0.45, legs: 0.1 },
} satisfies Record<string, Build>;
export type BuildName = keyof typeof BUILDS;

/** Heroic builds: the same body with its proportions pushed (`Style`), for a cast who should read across a room. */
export const HEROES = {
  leanTall: { height: 1.93, frame: 0.55, mass: -0.6, muscle: 0.3, belly: 0, bust: 0, legs: 1, arms: 0.35,
    style: { legs: 0.032, head: -0.05, neck: 0.28, shoulders: 0.1, waist: -0.02, forearms: 0.08, hands: 0.04, planes: 1, cut: 0.4 } },
  slimUpright: { height: 1.79, frame: 0.35, mass: -0.5, muscle: 0.35, belly: 0, bust: 0, legs: 0.6, arms: 0.1,
    style: { legs: 0.02, head: -0.03, neck: 0.14, shoulders: 0.09, waist: -0.02, forearms: 0.08, hands: 0.04, planes: 0.7, cut: 0.4 } },
  broadBurly: { height: 1.86, frame: 1, mass: 0.35, muscle: 1, belly: -0.1, bust: 0, legs: 0, arms: 0.2,
    style: { head: -0.05, neck: 0, nape: 0.24, shoulders: 0.28, waist: -0.03, upperArms: 0.36, forearms: 0.52, hands: 0.28, thighs: 0.24, feet: 0.2, planes: 1.1, cut: 1 } },
  compactWiry: { height: 1.66, frame: 0.75, mass: -0.55, muscle: 0.8, belly: 0, bust: 0, legs: 0.1, arms: 0.3,
    style: { legs: 0.008, head: -0.03, neck: 0.06, nape: 0.1, shoulders: 0.16, waist: -0.06, upperArms: 0.12, forearms: 0.36, hands: 0.14, thighs: 0.06, feet: 0.06, planes: 1.2, cut: 1 } },
  heavySet: { height: 1.8, frame: 0.8, mass: 1.25, muscle: 0.7, belly: 0.75, bust: 0, legs: -0.1, arms: 0,
    style: { head: -0.04, neck: -0.08, nape: 0.24, shoulders: 0.2, waist: 0.04, upperArms: 0.26, forearms: 0.42, hands: 0.28, thighs: 0.16, feet: 0.2, planes: 0.8, cut: 0.5 } },
} satisfies Record<string, Build>;
export type HeroName = keyof typeof HEROES;

/** How a face differs from the middle of the range, each -1 to 1, so two people of one build don't share a face. */
export interface Face {
  /** Narrow to wide at the jaw. */
  jaw: number;
  /** A small, set-back chin to a long, strong one. */
  chin: number;
  /** A short nose to a long one, and a narrow one to a broad one. */
  nose: number; noseWidth: number;
  /** A smooth brow to a heavy ridge. */
  brow: number;
  /** Flat to high, full cheekbones. */
  cheeks: number;
  /** Thin lips to full ones. */
  lips: number;
  /** Small eyes to big ones, and close-set to wide-set. */
  eyes: number; eyeGap: number;
  /** Pushed past what people measure, as a drawn character's is; left out, the face is as faces are measured. */
  cast?: Cast;
}
/**
 * How far a face is pushed past a measured one: a character's strong nose, jaw and brow, and its expression. A share is
 * how much more (or less) of the measured size, the rest are centimetres; 0 or left out for none. An avatar wears one
 * (`fromAvatar`); a face from a seed never does.
 */
export interface Cast {
  /** The head's outline: the width (shares) of the forehead, the cheekbones, the jaw and the chin, how much longer the
   *  face is under the eyes (a share), and how far the chin comes forward (cm). */
  forehead?: number; cheek?: number; jaw?: number; chin?: number; long?: number; chinOut?: number;
  /** The nose, in shares: its length, its width, how far it stands out, how big its tip is, a hump on its bridge; and how far its tip turns up (cm). */
  noseLong?: number; noseWide?: number; noseOut?: number; noseTip?: number; noseHump?: number; noseUp?: number;
  /** The eyes: their size (a share), how much further each is from the nose and how much higher (cm). */
  eyeBig?: number; eyeApart?: number; eyeUp?: number;
  /** The lids: how much wider open (a share), how far the upper comes down and the lower comes up (0 to 1, together 1
   *  is shut), how far the upper slants down to the nose, how far a shut eye curves up as a glad one does, and one eye shut
   *  that way (its own left). */
  lidOpen?: number; lidDown?: number; lidUp?: number; lidSlant?: number; lidArc?: number; wink?: boolean;
  /** The brows: how heavy the bone under them is and how thick they are (shares), how much higher they sit, how much
   *  more they arch, how far they tilt (cm, down at the nose when positive); or none. */
  ridge?: number; browThick?: number; browUp?: number; browArch?: number; browTilt?: number; browless?: boolean;
  /** The mouth: its width and its lips' fullness (shares), how much higher it sits, how far its corners turn up (or
   *  down), how far it is open (cm), and what shows in it. */
  mouthWide?: number; lips?: number; mouthUp?: number; smile?: number; open?: number; teeth?: boolean; tongue?: boolean;
}
const FACE_KEYS = ["jaw", "chin", "nose", "noseWidth", "brow", "cheeks", "lips", "eyes", "eyeGap"] as const;
/** A face from a seed: the same seed, the same face. Most numbers sit near the middle, as faces do. */
export function faceOf(seed: number): Face {
  const r = mulberry32(seed * 7919 + 17);
  const face = {} as Face;
  for (const k of FACE_KEYS) face[k] = Math.round(((r() + r() + r()) / 1.5 - 1) * 100) / 100;
  return face;
}
/** Eye colours, browns most often, as in a crowd. */
const EYES = ["#4a2e1a", "#5a3a22", "#3b2416", "#6b4a2b", "#7a5a32", "#5f6a3a", "#4f6f86", "#6c8aa0", "#3f5560"];
export const BUILD_NAMES = Object.keys(BUILDS) as BuildName[];

export type Top = "puffer" | "shirt" | "tee" | "fur";
export type HairStyle = "bald" | "short" | "curly" | "long";
export type Hat = "none" | "beanie" | "cap" | "bucket" | "campaign";
/** What changes the mesh: clothes, hair, hat, what is carried. */
export interface Outfit {
  top: Top;
  hair: HairStyle;
  hat: Hat;
  pack?: boolean;
  /** A duty belt with a radio and a pouch. */
  belt?: boolean;
  /** A reflective band round the chest (the `trim` slot), so a ranger is easy to spot. */
  stripe?: boolean;
  /** A flashlight in the right hand, pointing down the forearm. */
  torch?: boolean;
  /** Bare feet (with `top: "fur"`, a wild thing rather than a hiker). */
  barefoot?: boolean;
}
/** A colour (sRGB hex) for each slot the mesh is painted with; a slot left out takes `DEFAULT_PALETTE`'s. */
export type Palette = Partial<Record<Slot, string>>;

const SLOTS = ["skin", "lips", "eyeWhite", "iris", "pupil", "hair", "brow", "top", "topDark", "trim", "bottom", "bottomDark", "boot", "bootDark",
  "sole", "hat", "hatDark", "band", "pack", "packDark", "strap", "roll", "belt", "kit", "metal", "glow"] as const;
export type Slot = (typeof SLOTS)[number];
export const DEFAULT_PALETTE: Record<Slot, string> = {
  skin: "#c68a5e", lips: "#9c5a4a", eyeWhite: "#e6ddd2", iris: "#5a3a22", pupil: "#0c0907", hair: "#2a1b12", brow: "#22160e",
  top: "#d9482b", topDark: "#a83a24", trim: "#5e2216", bottom: "#3b3f4a", bottomDark: "#2c2f37", boot: "#5a3b24", bootDark: "#3d2818",
  sole: "#1d1611", hat: "#1aa39a", hatDark: "#127068", band: "#3b2a1a", pack: "#e0a526", packDark: "#86631a", strap: "#654a13",
  roll: "#5a6b3a", belt: "#3b2a1a", kit: "#1e2226", metal: "#c9a646", glow: "#fff8e0",
};

const SURFACE: Partial<Record<Slot, number>> = { skin: 1, lips: 1, hair: 2, brow: 2, eyeWhite: 3, iris: 3, pupil: 3 };

/** The bones, in skeleton order. `R` is the figure's own right (x < 0 when it faces +z). */
export const BONES = ["hips", "spine", "chest", "neck", "head", "armR", "foreR", "handR", "armL", "foreL", "handL",
  "thighR", "shinR", "footR", "thighL", "shinL", "footL"] as const;
export type BoneName = (typeof BONES)[number];
const B = Object.fromEntries(BONES.map((n, i) => [n, i])) as Record<BoneName, number>;
const PARENT: Record<BoneName, BoneName | null> = {
  hips: null, spine: "hips", chest: "spine", neck: "chest", head: "neck", armR: "chest", foreR: "armR", handR: "foreR",
  armL: "chest", foreL: "armL", handL: "foreL", thighR: "hips", shinR: "thighR", footR: "shinR", thighL: "hips", shinL: "thighL", footL: "shinL",
};

// ---- measurements ---------------------------------------------------------------------------------------------------

type V3 = [number, number, number];
/** A torso ring: half its width, how far its front and back are from the body's axis. */
type Girth = { y: number; w: number; f: number; b: number };
export interface Dims {
  k: number; g: number; fat: number; mu: number; height: number;
  headH: number; chin: number; eye: number; headZ: number; hs: number;
  hipY: number; hipX: number; ankle: number; thigh: number; shin: number;
  shoulderY: number; shoulderX: number; upper: number; fore: number;
  torso: Record<"crotch" | "hip" | "crest" | "waist" | "ribs" | "chest" | "armpit" | "shoulder" | "trap" | "neckBase" | "neckMid" | "neckTop", Girth>;
  joints: Record<BoneName, V3>;
  style: Required<Style>;
}

/** [width, front, back] for the broad frame, the wide-hipped frame, per unit of mass, per unit of muscle. */
const TORSO: Record<keyof Dims["torso"], [V3, V3, V3, V3]> = {
  crotch: [[0.085, 0.075, -0.085], [0.09, 0.075, -0.09], [0.02, 0.02, -0.02], [0, 0, 0]],
  hip: [[0.17, 0.098, -0.125], [0.186, 0.098, -0.134], [0.03, 0.03, -0.04], [0, 0, -0.008]],
  crest: [[0.158, 0.105, -0.108], [0.166, 0.1, -0.112], [0.04, 0.055, -0.025], [0, 0, 0]],
  waist: [[0.143, 0.108, -0.092], [0.124, 0.096, -0.086], [0.045, 0.07, -0.02], [0.002, 0, 0]],
  ribs: [[0.15, 0.116, -0.098], [0.13, 0.102, -0.092], [0.03, 0.05, -0.015], [0.006, 0.004, 0]],
  chest: [[0.166, 0.128, -0.108], [0.143, 0.114, -0.1], [0.02, 0.025, -0.012], [0.012, 0.014, -0.006]],
  armpit: [[0.162, 0.114, -0.116], [0.141, 0.104, -0.106], [0.012, 0.012, -0.012], [0.016, 0.006, -0.01]],
  shoulder: [[0.178, 0.07, -0.1], [0.155, 0.064, -0.092], [0.008, 0.008, -0.01], [0.012, 0, -0.008]],
  trap: [[0.114, 0.054, -0.104], [0.094, 0.048, -0.092], [0.008, 0.008, -0.008], [0.016, 0, -0.01]],
  neckBase: [[0.079, 0.056, -0.09], [0.066, 0.05, -0.08], [0.01, 0.012, -0.006], [0.007, 0.003, -0.005]],
  neckMid: [[0.057, 0.055, -0.063], [0.048, 0.048, -0.055], [0.0095, 0.012, -0.0055], [0.0068, 0.0028, -0.0048]],
  neckTop: [[0.05, 0.064, -0.056], [0.043, 0.057, -0.048], [0.008, 0.012, -0.004], [0.006, 0.002, -0.004]],
};
/**
 * The neck, from adult averages (cm): round the middle of the neck, a man's and a woman's. It had been a pipe under a
 * full-size head (its ring under the jaw 34.5 cm round on the broad frame, wider than the jaw), drawn with rings 2.2 cm
 * apart, so nothing on it could show. Now it narrows under the jaw, fills out lower down, and has rings every 6 mm.
 * Round 18: its base flares into a higher trapezius (wider at the sides and further back at the nape), so it reads as
 * a neck growing out of the shoulders, not a stalk. `neckMid` holds the girth 1.5 cm under the chin at `NECK_CM`, so
 * the flare stays in the neck's lowest 2 cm, as a real one's does. `NECK_CM.dip` is how far a neckline comes down at the
 * front from where it sits at the nape (a crew neck sits on the notch over the breastbone, not under the chin).
 */
export const NECK_CM = { circM: 38.0, circF: 32.5, dip: { tee: 6.0, shirt: 5.0, puffer: 1.2, fur: 0 } as Record<Top, number> };

/** A build's joints and girths, in metres. */
export function measure(b: Build): Dims {
  const st: Required<Style> = { ...PLAIN, ...b.style };
  const height = clamp(b.height, 1.3, 2.6), k = height / 1.75, g = clamp01((1 - b.frame) / 2);
  const fat = b.mass > 0 ? b.mass : b.mass * 0.45, mu = clamp01(b.muscle);
  const headH = 0.234 * Math.pow(k, 0.35) * (1 + st.head), hs = headH / 0.235;
  const chin = height - headH, eye = height - headH * 0.5, headZ = 0.014 * k;
  const hipY = height * (0.528 + 0.014 * b.legs + st.legs), ankle = 0.09 * k;
  const thigh = (hipY - ankle) * 0.505, shin = hipY - ankle - thigh;
  const shoulderY = chin - 0.118 * k * (1 + st.neck) - 0.006 * Math.max(0, fat);     // the joint: the point of the shoulder is 3.5 cm above it
  const shoulderX = (k * lerp(0.19, 0.166, g) + 0.012 * mu + 0.008 * Math.max(0, fat)) * (1 + st.shoulders);
  const hipX = k * lerp(0.086, 0.096, g) + 0.012 * Math.max(0, fat);
  const reach = 1 + 0.12 * clamp(b.arms ?? 0, -1, 1), upper = 0.172 * height * reach, fore = 0.146 * height * reach;
  const T = shoulderY - hipY;
  const ys: Record<keyof Dims["torso"], number> = {
    crotch: hipY - 0.105 * k, hip: hipY - 0.015 * k, crest: hipY + 0.2 * T, waist: hipY + 0.36 * T, ribs: hipY + 0.52 * T,
    chest: hipY + 0.7 * T, armpit: hipY + 0.86 * T, shoulder: shoulderY + 0.034 * k, trap: shoulderY + 0.074 * k,
    neckBase: shoulderY + 0.086 * k, neckMid: chin - 0.015 * k, neckTop: chin + 0.035 * k,
  };
  const bel = 1 + 0.5 * b.belly, hipBias = 1 - 0.5 * b.belly;
  // how much of a wider pair of shoulders, a narrower waist and a thicker neck each ring takes
  const wide: Partial<Record<keyof Dims["torso"], number>> = {
    crest: 0.5 * st.waist, waist: st.waist, ribs: 0.4 * st.waist + 0.45 * st.shoulders, chest: 0.8 * st.shoulders, armpit: st.shoulders,
    shoulder: st.shoulders, trap: 0.75 * st.shoulders + 0.5 * st.nape, neckBase: st.nape + 0.3 * st.shoulders, neckMid: st.nape, neckTop: 0.6 * st.nape,
  };
  const torso = {} as Dims["torso"];
  for (const key of Object.keys(TORSO) as (keyof Dims["torso"])[]) {
    const [m, f, df, dm] = TORSO[key];
    const low = key === "hip" || key === "crotch", mid = key === "crest" || key === "waist" || key === "ribs";
    const fw = fat * (low ? hipBias : 1), ff = fat * (mid ? bel : 1), fb = fat * (low ? hipBias : 1);
    torso[key] = {
      y: ys[key],
      w: (k * lerp(m[0], f[0], g) + df[0] * fw + dm[0] * mu) * (1 + (wide[key] ?? 0)),
      f: k * lerp(m[1], f[1], g) + df[1] * ff + dm[1] * mu,
      b: k * lerp(m[2], f[2], g) + df[2] * fb + dm[2] * mu,
    };
  }
  const elbow = shoulderY - upper, wrist = elbow - fore, knee = hipY - thigh;
  const side = (s: number, n: "R" | "L") => ({
    ["arm" + n]: [shoulderX * s, shoulderY, -0.012 * k], ["fore" + n]: [shoulderX * s, elbow, -0.012 * k], ["hand" + n]: [shoulderX * s, wrist, -0.012 * k],
    ["thigh" + n]: [hipX * s, hipY, 0], ["shin" + n]: [hipX * s, knee, 0], ["foot" + n]: [hipX * s, ankle, 0],
  });
  const joints = {
    hips: [0, hipY, 0], spine: [0, torso.crest.y, -0.02 * k], chest: [0, torso.ribs.y, -0.025 * k],
    neck: [0, torso.neckBase.y, -0.015 * k], head: [0, chin + 0.03 * k, 0], ...side(-1, "R"), ...side(1, "L"),
  } as Dims["joints"];
  return { k, g, fat, mu, height, headH, chin, eye, headZ, hs, hipY, hipX, ankle, thigh, shin, shoulderY, shoulderX, upper, fore, torso, joints, style: st };
}

// ---- the mesh: tubes of rings, skinned ------------------------------------------------------------------------------

/** One control ring of a tube: at `y`, half-width `w`, front at z `f`, back at z `b`, centred at x. */
interface Ctl { y: number; w: number; f: number; b: number; x?: number; p?: number }
type Ring = Required<Ctl>;
/** Two bones and the second one's share. */
type Skin = [a: number, b: number, share: number];
interface TubeOptions {
  /** Points round a ring, and the gap between rings. */
  seg: number; step: number;
  /** Heights where the ring is doubled, so a hem or a cuff is a crisp edge with a step in it. */
  cuts?: number[];
  /** A rounded end this tall, at the top and the bottom; left out, the end is flat. */
  capTop?: number; capBottom?: number;
  /** Changes a sampled ring: clothes over the body. `y` is a hair above or below a cut. */
  shape?: (r: Ring, y: number) => void;
  /** Moves one point: a nose on a face. */
  bump?: (p: THREE.Vector3, ang: number, y: number) => void;
  slot: Slot | ((y: number, p: THREE.Vector3, ang: number) => Slot);
  skin: number | ((y: number, p: THREE.Vector3) => Skin);
  /** Skin isn't one colour: how flushed (0 to 1) and how shaded (0 to 1) this point is. */
  tone?: ((p: THREE.Vector3, y: number) => [flush: number, shade: number]) | undefined;
  /** Puts the tube (built along y) somewhere else: a foot runs along z. */
  m?: THREE.Matrix4;
  /** The grain is the point where it was built, before `m`, times this: an eye's own ball, for its iris. */
  ownGrain?: number;
  /** 0 to 1: crowds the points toward the front, for a face. */
  front?: number;
  /** Over `from`, rings every `step` of `seg` points instead: a neck, whose muscles are finer than a chest. */
  fine?: { from: number; step: number; seg: number } | undefined;
}

class Builder {
  pos: number[] = []; idx: number[] = []; slot: number[] = []; bone: number[] = []; weight: number[] = []; tone: number[] = []; grain: number[] = [];
  /** Normals a part sets itself (point index, x y z, and how much of it over the one worked out from its triangles). */
  private laid: number[] = [];
  private v = new THREE.Vector3();

  /** Bends every point from `from` on (and the normals laid on them) through `f`: what is joined stays joined. */
  bend(from: number, f: (p: THREE.Vector3) => void) {
    const p = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), E = 1e-4;
    for (let k = 0; k < this.laid.length; k += 5) {
      const i = this.laid[k]!;
      if (i < from) continue;
      // the plane the normal stands on, bent: two steps along it, and their cross
      n.set(this.laid[k + 1]!, this.laid[k + 2]!, this.laid[k + 3]!);
      f(p.fromArray(this.pos, i * 3));
      a.set(n.z, 0, -n.x).normalize(); b.crossVectors(n, a);
      for (const t of [a, b]) { t.set(this.pos[i * 3]! + t.x * E, this.pos[i * 3 + 1]! + t.y * E, this.pos[i * 3 + 2]! + t.z * E); f(t); t.sub(p); }
      n.crossVectors(a, b).normalize();
      this.laid[k + 1] = n.x; this.laid[k + 2] = n.y; this.laid[k + 3] = n.z;
    }
    for (let i = from; i < this.pos.length / 3; i++) { f(p.fromArray(this.pos, i * 3)); p.toArray(this.pos, i * 3); }
  }

  private add(p: THREE.Vector3, y: number, ang: number, o: TubeOptions): number {
    const q = this.v.copy(p);
    o.bump?.(q, ang, y);
    const slot = typeof o.slot === "string" ? o.slot : o.slot(y, q, ang);
    const tone = o.tone?.(q, y);
    this.tone.push(tone ? clamp01(tone[0]) : 0, tone ? clamp01(tone[1]) : 0);
    if (o.ownGrain) this.grain.push(q.x * o.ownGrain, q.y * o.ownGrain, q.z * o.ownGrain);
    if (o.m) q.applyMatrix4(o.m);
    const sk: Skin = typeof o.skin === "number" ? [o.skin, o.skin, 0] : o.skin(y, q);
    this.pos.push(q.x, q.y, q.z);
    if (!o.ownGrain) this.grain.push(q.x, q.y, q.z);
    this.slot.push(SLOTS.indexOf(slot));
    this.bone.push(sk[0], sk[1], 0, 0);
    this.weight.push(1 - sk[2], sk[2], 0, 0);
    return this.pos.length / 3 - 1;
  }

  /** Rings stacked along y, splined through the control rings, skinned into one closed surface. */
  tube(ctl: Ctl[], o: TubeOptions) {
    const lo = ctl[0]!.y, hi = ctl.at(-1)!.y, mid = o.fine ? clamp(o.fine.from, lo, hi) : hi;
    // Where the rings go: evenly (finer over `fine.from`), with each cut twice (a hair below it, a hair above).
    const at: [y: number, sample: number][] = [];
    const cuts = (o.cuts ?? []).filter((c) => c > lo && c < hi).sort((a, b) => a - b);
    for (const [a, b, step, first] of [[lo, mid, o.step, 0], [mid, hi, o.fine?.step ?? o.step, 1]] as const) {
      if (b - a < 1e-9) continue;
      const n = Math.max(1, Math.round((b - a) / step));
      for (let i = first && at.length ? 1 : 0; i <= n; i++) {
        const y = a + ((b - a) * i) / n;
        if (cuts.some((c) => Math.abs(c - y) < step * 0.4)) continue;
        at.push([y, y]);
      }
    }
    for (const c of cuts) at.push([c, c - 1e-5], [c, c + 1e-5]);
    at.sort((a, b) => a[1] - b[1]);
    const rings: { y: number; r: Ring; scale: number; n: number }[] = at.map(([y, s]) => {
      const r = sample(ctl, y);
      o.shape?.(r, s);
      return { y, r, scale: 1, n: o.fine && y >= mid ? o.fine.seg : o.seg };
    });
    const dome = (end: { y: number; r: Ring; n: number }, tall: number, dir: number) => {
      const out: typeof rings = [];
      const n = clamp(Math.round(tall / o.step), 3, 9);
      for (let i = 1; i <= n; i++) {
        const a = (i / (n + 1)) * (Math.PI / 2);
        out.push({ y: end.y + dir * tall * Math.sin(a), r: end.r, scale: Math.cos(a), n: end.n });
      }
      return out;
    };
    const first = rings[0]!, last = rings.at(-1)!;
    const all = [...(o.capBottom ? dome(first, o.capBottom, -1).reverse() : []), ...rings, ...(o.capTop ? dome(last, o.capTop, 1) : [])];
    const p = new THREE.Vector3(), start: number[] = [];
    const k = o.front ?? 0;
    for (const { y, r, scale, n } of all) {
      start.push(this.pos.length / 3);
      const zc = (r.f + r.b) / 2, zd = ((r.f - r.b) / 2) * scale, e = 2 / r.p;
      for (let j = 0; j < n; j++) {
        const u = (j / n) * Math.PI * 2, t = u + k * Math.cos(u);
        const c = Math.cos(t), s = Math.sin(t);
        p.set(r.x + r.w * scale * Math.sign(c) * Math.abs(c) ** e, y, zc + zd * Math.sign(s) * Math.abs(s) ** e);
        this.add(p, y, t, o);
      }
    }
    // Two rings of as many points are joined in quads; where the count changes, whichever ring's next point comes
    // first round the tube steps on, in a triangle.
    for (let i = 0; i + 1 < all.length; i++) {
      const na = all[i]!.n, nb = all[i + 1]!.n, A = (j: number) => start[i]! + (j % na), B = (j: number) => start[i + 1]! + (j % nb);
      for (let ja = 0, jb = 0; ja < na || jb < nb;) {
        if (jb >= nb || (ja < na && (ja + 1) / na <= (jb + 1) / nb)) { this.idx.push(A(ja), B(jb), A(ja + 1)); ja++; }
        else { this.idx.push(A(ja), B(jb), B(jb + 1)); jb++; }
      }
    }
    // The ends: a point in the middle, fanned to the last ring.
    for (const [ring, dir, tall] of [[all[0]!, -1, o.capBottom ?? 0], [all.at(-1)!, 1, o.capTop ?? 0]] as const) {
      const s = ring === all[0] ? start[0]! : start.at(-1)!, n = ring.n;
      const y = ring.scale < 1 ? (dir < 0 ? first.y - tall : last.y + tall) : ring.y;
      const c = this.add(p.set(ring.r.x, y, (ring.r.f + ring.r.b) / 2), y, Math.PI / 2, o);
      for (let j = 0; j < n; j++) {
        const a = s + j, b2 = s + ((j + 1) % n);
        if (dir < 0) this.idx.push(c, a, b2); else this.idx.push(c, b2, a);
      }
    }
  }

  /**
   * A grid of points, `rows` by `cols`, joined round (the last column meets the first) and open at the bottom: hair,
   * whose edge is the hairline and not a level ring.
   */
  sheet(rows: number, cols: number, at: (i: number, j: number, out: THREE.Vector3) => void, slot: Slot | ((i: number, j: number) => Slot), skin: (p: THREE.Vector3) => Skin, tone?: (i: number, j: number) => [flush: number, shade: number], grain?: (i: number, j: number, out: THREE.Vector3) => void, normal?: (i: number, j: number, out: THREE.Vector3) => number) {
    const start = this.pos.length / 3, p = this.v, gr = new THREE.Vector3();
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        at(i, j, p);
        const sk = skin(p);
        this.pos.push(p.x, p.y, p.z);
        if (grain) grain(i, j, gr); else gr.copy(p);
        this.grain.push(gr.x, gr.y, gr.z);
        if (normal) { const w = normal(i, j, gr); if (w > 0) this.laid.push(start + i * cols + j, gr.x, gr.y, gr.z, w); }
        const t = tone?.(i, j);
        this.tone.push(t ? clamp01(t[0]) : 0, t ? clamp01(t[1]) : 0);
        this.slot.push(SLOTS.indexOf(typeof slot === "string" ? slot : slot(i, j)));
        this.bone.push(sk[0], sk[1], 0, 0);
        this.weight.push(1 - sk[2], sk[2], 0, 0);
      }
    }
    for (let i = 0; i + 1 < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = start + i * cols + j, c = start + i * cols + ((j + 1) % cols), b2 = a + cols, d = c + cols;
        this.idx.push(a, b2, c, c, b2, d);
      }
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), gr3 = new THREE.Vector3();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.bone, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.weight, 4));
    // where a point lies in the grain of what it is made of: its rest position, or for hair, round the head and up its column
    g.setAttribute("grain", new THREE.Float32BufferAttribute(this.grain, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const n = g.getAttribute("normal"), v = this.v;
    for (let k = 0; k < this.laid.length; k += 5) {
      const at = this.laid[k]!, w = this.laid[k + 4]!;
      v.set(n.getX(at), n.getY(at), n.getZ(at)).lerp(gr3.set(this.laid[k + 1]!, this.laid[k + 2]!, this.laid[k + 3]!), w).normalize();
      n.setXYZ(at, v.x, v.y, v.z);
    }
    g.userData.slots = Uint8Array.from(this.slot);
    g.userData.tone = Float32Array.from(this.tone);
    // What each point is made of, for the shader: 0 cloth, 1 skin, 2 an eye (wet), 3 hair.
    g.setAttribute("surface", new THREE.Float32BufferAttribute(this.slot.map((i) => SURFACE[SLOTS[i]!] ?? 0), 1));
    return g;
  }
}

/** The ring at `y`: a spline through the control rings (Catmull-Rom on every number). */
function sample(ctl: Ctl[], y: number): Ring {
  let i = 0;
  while (i + 2 < ctl.length && y > ctl[i + 1]!.y) i++;
  const a = ctl[i]!, b = ctl[i + 1]!, pa = ctl[i - 1] ?? a, nb = ctl[i + 2] ?? b;
  const h = b.y - a.y, t = clamp01((y - a.y) / h), t2 = t * t, t3 = t2 * t;
  const ch = (get: (c: Ctl) => number) => {
    const va = get(a), vb = get(b);
    const ma = pa === a ? vb - va : ((vb - get(pa)) / (b.y - pa.y)) * h, mb = nb === b ? vb - va : ((get(nb) - va) / (nb.y - a.y)) * h;
    const v = (2 * t3 - 3 * t2 + 1) * va + (t3 - 2 * t2 + t) * ma + (-2 * t3 + 3 * t2) * vb + (t3 - t2) * mb;
    // never past both neighbours: a spline that overshoots puts a dent or a bulge nobody drew
    return clamp(v, Math.min(va, vb) - Math.abs(vb - va) * 0.15, Math.max(va, vb) + Math.abs(vb - va) * 0.15);
  };
  return { y, w: ch((c) => c.w), f: ch((c) => c.f), b: ch((c) => c.b), x: ch((c) => c.x ?? 0), p: ch((c) => c.p ?? 2) };
}

const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const gauss = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));
/** How far (x, y) is from the segment (ax, ay) to (bx, by). */
const segDist = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax, dy = by - ay, t = clamp01(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
/** A bone below `y0`, the next above `y1`, blended between. */
const blend = (a: number, b: number, y0: number, y1: number, y: number): Skin => [a, b, smooth(y0, y1, y)];
/** Grow a ring by `t` all round. */
const pad = (r: Ring, t: number) => { r.w += t; r.f += t; r.b -= t; };
/** A cheap, repeatable noise in 0..1 from a point. */
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

/** How far a top stands off the body, and where it ends. */
const TOPS: Record<Top, { thick: number; hem: number; baffles: boolean; sleeve: "long" | "short" }> = {
  puffer: { thick: 0.024, hem: -0.05, baffles: true, sleeve: "long" },
  shirt: { thick: 0.007, hem: 0.1, baffles: false, sleeve: "long" },
  tee: { thick: 0.006, hem: -0.04, baffles: false, sleeve: "short" },
  fur: { thick: 0.02, hem: -1, baffles: false, sleeve: "long" },
};

function buildMesh(d: Dims, b: Build, o: Outfit, face: Face): THREE.BufferGeometry {
  const m = new Builder(), k = d.k, t = d.torso, top = TOPS[o.top], fur = o.top === "fur";
  const shaggy = (amount: number) => (p: THREE.Vector3) => {
    if (!fur) return;
    const n = hash(p.x * 31.7, p.y * 17.3, p.z * 23.9) - 0.35;
    const r = Math.hypot(p.x, p.z) || 1;
    p.x += (p.x / r) * n * amount; p.z += (p.z / r) * n * amount; p.y -= Math.max(0, n) * amount * 0.8;
  };
  const baffle = (y: number) => (top.baffles ? 0.006 * Math.abs(Math.sin((y / (0.085 * k)) * Math.PI)) ** 0.6 : 0);

  // ---- torso and neck: crotch to the head ----
  const hem = fur ? -9 : top.hem < 0 ? d.hipY + top.hem * k : t.crest.y + (top.hem - 0.1) * k;   // a shirt tucks in at the belt
  const collar = t.neckBase.y + (o.top === "tee" ? 0.004 : 0.012) * k, collarTop = collar + (o.top === "puffer" ? 0.03 : o.top === "tee" ? 0.008 : 0.026) * k;
  const tucked = top.hem > 0;
  const beltLo = hem - 0.022 * k, beltHi = hem + 0.022 * k;
  const stripeLo = t.ribs.y - 0.005 * k, stripeHi = stripeLo + 0.04 * k;
  const torsoCtl: Ctl[] = (Object.keys(t) as (keyof Dims["torso"])[]).map((key) => ({ ...t[key], p: key === "crotch" || key === "hip" ? 2.5 : key === "trap" || key.startsWith("neck") ? 2 : 2.3 }));
  // The neck goes on up inside the head, narrowing toward the back of it, so it meets the skull under the jaw and at the
  // nape instead of ending in a flat top behind the jaw.
  if (!fur) torsoCtl.push({ y: t.neckTop.y + 0.045 * k, w: t.neckTop.w * 0.85, f: t.neckTop.f * 0.35, b: t.neckTop.b * 0.9, p: 2 });
  // The neckline comes down at the front (`NECK_CM.dip`), so the throat shows. The collar's rings stay whole, so its
  // edge is crisp: each point from a little under the chin to well down the chest is slid down by how far the neckline
  // dips over it (most at the front, none at the nape), and laid on the body where it lands.
  const dip = (NECK_CM.dip[o.top] / 100) * k, collarPad = o.top === "tee" ? 0.004 : o.top === "puffer" ? 0.015 : 0.01;
  const warpLo = collar - 0.12 * k, warpHi = d.chin + 0.085 * k;
  const slide = (ang: number, y: number) => dip * ((1 + Math.sin(ang)) / 2) ** 2 * (y < collar ? clamp01((y - warpLo) / (collar - warpLo)) : y <= collarTop ? 1 : clamp01((warpHi - y) / (warpHi - collarTop)));
  const male = clamp01(1 - 4 * b.bust);
  // The muscle that turns the head (sternocleidomastoid), from behind the ear down and forward to the notch over the
  // breastbone: one each side, standing out a few millimetres, more on a muscled build. Round the neck it goes from the
  // side behind the ear (angle -0.35, 0 being the side) to beside the front (angle 1.37), from the skull's mastoid down
  // to the notch. Over the front, under the jaw, a man's larynx (the Adam's apple) and the column it sits in.
  const scmLo = collarTop - dip, scmHi = d.eye - 0.045 * d.hs, ay = d.chin - 0.03 * k;
  const neckForm = (p: THREE.Vector3, ang: number, y: number) => {
    const c = Math.cos(ang), sn = Math.sin(ang), a = Math.atan2(sn, Math.abs(c));   // the angle on the left side, the right mirrored
    const u = clamp01((y - scmLo) / (scmHi - scmLo)), along = lerp(1.37, -0.35, u), r = 0.058 * k;
    let out = 0.0055 * (1 + 0.8 * d.mu) * k * gauss((a - along) * r, (0.008 + 0.004 * (1 - u)) * k) * smooth(0, 0.12, u) * smooth(1.05, 0.7, u);
    out -= 0.0015 * k * gauss((a - along - 0.42) * r, 0.007 * k) * smooth(0.15, 0.4, u) * smooth(0.9, 0.6, u);   // the hollow in front of it
    if (sn > 0) {
      out += sn * male * 0.007 * k * gauss(p.x, 0.0075 * k) * gauss(y - ay, 0.009 * k);
      out += sn * 0.0018 * k * gauss(p.x, 0.012 * k) * smooth(scmLo, ay - 0.01 * k, y) * smooth(d.chin + 0.012 * k, ay, y);
    }
    p.x += c * out; p.z += sn * out;
  };
  /** The point at angle `ang` round the body at height `y`, `out` off its skin: the ring there, as the tube lays it. */
  const onBody = (p: THREE.Vector3, ang: number, y: number, out: number) => {
    const r = sample(torsoCtl, y), e = 2 / r.p, c = Math.cos(ang), sn = Math.sin(ang), f = r.f + out, bk = r.b - out;
    p.set(r.x + (r.w + out) * Math.sign(c) * Math.abs(c) ** e, y, (f + bk) / 2 + ((f - bk) / 2) * Math.sign(sn) * Math.abs(sn) ** e);
  };
  m.tube(torsoCtl, {
    seg: 20, step: 0.022 * k, capBottom: 0.05 * k, fine: fur ? undefined : { from: collar - dip - 0.02 * k, step: 0.006 * k, seg: 32 },
    cuts: fur ? [] : [hem, collar, collarTop, ...(tucked ? [beltLo, beltHi] : []), ...(o.stripe ? [stripeLo, stripeHi] : [])],
    shape: (r, y) => {
      if (fur) return pad(r, y < t.neckTop.y - 0.02 ? top.thick : 0.012);
      if (y > collarTop) return;                                             // bare neck
      if (y > collar) return pad(r, collarPad);                               // the collar stands off the neck
      if (y > hem) {
        pad(r, top.thick + baffle(y));
        if (!tucked && y < hem + 0.03 * k) pad(r, 0.004);                    // a hem band
        if (tucked && y < beltHi) pad(r, 0.004);                             // the belt
      } else pad(r, 0.008);
    },
    bump: (p, ang, y) => {
      if (!fur && y > warpLo && y < warpHi) {
        const at = y - slide(ang, y);
        onBody(p, ang, at, y > collarTop ? 0 : y > collar ? collarPad : top.thick + baffle(at));
        if (y > collarTop) neckForm(p, ang, at);
      }
      // a bust, under whatever is worn over it
      if (b.bust > 0 && p.z > 0) for (const s of [-1, 1]) p.z += 0.045 * b.bust * k * gauss(Math.hypot(p.x - s * 0.068 * k, (p.y - (t.chest.y - 0.012 * k)) * 0.9), 0.05 * k);
      // the chest's two plates, their lower edge, and the line between them
      if (d.style.cut && p.z > 0 && y < collar) {
        const up = (p.y - t.chest.y) / k, side = Math.abs(p.x) / k;
        p.z += d.style.cut * k * (0.016 * gauss(side - 0.075, 0.05) * smooth(-0.05, -0.015, up) * smooth(0.1, 0.02, up) - 0.005 * gauss(side, 0.012) * gauss(up - 0.01, 0.05));
      }
      shaggy(0.05)(p);
    },
    tone: (p, y) => [0, 0.3 * smooth(d.chin - 0.05 * k, d.chin, y) * (0.5 + 0.5 * smooth(-0.02, 0.04, p.z - d.headZ))],
    slot: (y) => (fur ? "top" : y > collarTop ? "skin" : y > collar ? "topDark" : y > hem ? (tucked && y < beltHi ? "belt" : !tucked && y < hem + 0.03 * k ? "topDark" : o.stripe && y > stripeLo && y < stripeHi ? "trim" : "top") : "bottom"),
    skin: (y) => (y < t.waist.y ? blend(B.hips, B.spine, t.crest.y - 0.02, t.waist.y, y) : y < t.armpit.y ? blend(B.spine, B.chest, t.ribs.y - 0.03, t.chest.y, y)
      : y < t.neckBase.y + 0.02 ? blend(B.chest, B.neck, t.neckBase.y - 0.02, t.neckBase.y + 0.02, y) : blend(B.neck, B.head, d.chin, d.chin + 0.03, y)),
  });

  // ---- legs ----
  const tf = (1 + 0.2 * d.fat * (1 - 0.35 * b.belly) + 0.1 * d.mu + 0.05 * d.g) * (1 + d.style.thighs), cf = (1 + 0.1 * d.fat + 0.12 * d.mu) * (1 + 0.8 * d.style.thighs);
  const rT = t.hip.w - d.hipX + 0.004;
  const knee = d.hipY - d.thigh, bootTop = d.ankle + 0.1 * k;
  for (const [s, n] of [[-1, "R"], [1, "L"]] as const) {
    const thighB = B[`thigh${n}`], shinB = B[`shin${n}`], footB = B[`foot${n}`];
    const L = (rel: number, w: number, f: number, back: number, x = 0): Ctl => ({ y: d.hipY + rel, w, f, b: back, x: (d.hipX + x) * s });
    m.tube([
      L(-d.thigh - d.shin - 0.02 * k, 0.036 * k, 0.042 * k, -0.04 * k),
      L(-d.thigh - d.shin + 0.02 * k, 0.034 * k, 0.04 * k, -0.037 * k),
      L(-d.thigh - 0.7 * d.shin, 0.039 * k * cf, 0.041 * k, -0.045 * k * cf),
      L(-d.thigh - 0.32 * d.shin, 0.053 * k * cf, 0.047 * k, -0.07 * k * cf),
      L(-d.thigh - 0.12 * d.shin, 0.05 * k, 0.053 * k, -0.055 * k),
      L(-d.thigh, 0.054 * k, 0.063 * k, -0.052 * k),
      L(-0.85 * d.thigh, 0.058 * k * (0.5 + 0.5 * tf), 0.064 * k, -0.06 * k),
      L(-0.5 * d.thigh, 0.075 * k * tf, 0.084 * k * tf, -0.08 * k * tf, -0.004),
      L(-0.06 * k, rT * 0.92, 0.092 * k * (0.6 + 0.4 * tf), -0.098 * k * (0.6 + 0.4 * tf), -0.002),
      L(0.05 * k, rT * 0.62, 0.065 * k, -0.07 * k, -0.02),
    ], {
      seg: 14, step: 0.04 * k, capTop: 0.03 * k, cuts: fur || o.barefoot ? [] : [bootTop],
      shape: (r, y) => {
        if (fur) return pad(r, 0.016);
        if (o.barefoot) return;
        if (y > bootTop) pad(r, 0.009 + 0.008 * smooth(knee, bootTop, y));       // trousers hang loose toward the boot
        else pad(r, 0.01);
      },
      bump: shaggy(0.045),
      slot: (y) => (fur ? "top" : o.barefoot ? (y > knee - 0.1 ? "bottom" : "skin") : y > bootTop ? "bottom" : "boot"),
      skin: (y) => (y > knee - 0.2 ? blend(shinB, thighB, knee - 0.05 * k, knee + 0.05 * k, y) : blend(footB, shinB, d.ankle - 0.01, d.ankle + 0.04 * k, y)),
    });
    // The foot: a boot (or a bare foot) along z, its sole flat on the ground.
    const big = (fur ? 1.25 : 1) * (1 + d.style.feet);
    const F = (z: number, w: number, topY: number): Ctl => ({ y: -z * k * big, w: w * k * big, f: topY * k, b: 0, x: d.hipX * s, p: 3 });
    m.tube([F(0.2, 0.043, 0.046), F(0.15, 0.051, 0.054), F(0.09, 0.05, 0.07), F(0.03, 0.046, 0.1), F(-0.02, 0.042, 0.108), F(-0.062, 0.035, 0.08)], {
      seg: 12, step: 0.03 * k, capTop: 0.012 * k, capBottom: 0.018 * k,
      m: new THREE.Matrix4().makeRotationX(-Math.PI / 2),
      slot: (_y, p) => (fur || o.barefoot ? (fur ? "bootDark" : "skin") : p.z < 0.022 * k ? "sole" : p.y > 0.13 * k ? "bootDark" : "boot"),
      skin: footB,
    });
  }

  // ---- arms and hands ----
  const af = (1 + 0.16 * d.fat + 0.2 * d.mu) * (1 + d.style.upperArms), ff = (1 + 0.08 * d.fat + 0.14 * d.mu) * (1 + d.style.forearms);
  const hd = 1 + d.style.hands, wr = 1 + 0.4 * d.style.forearms, el = 1 + 0.25 * d.style.forearms;   // the hand, and the joints either end of the forearm
  const elbow = d.shoulderY - d.upper, wrist = elbow - d.fore, az = -0.012 * k;
  const cuff = wrist + 0.02 * k, sleeveEnd = top.sleeve === "long" ? cuff : d.shoulderY - 0.6 * d.upper;
  for (const [s, n] of [[-1, "R"], [1, "L"]] as const) {
    const armB = B[`arm${n}`], foreB = B[`fore${n}`], handB = B[`hand${n}`];
    const A = (rel: number, w: number, f: number, back: number, x = 0, p = 2): Ctl => ({ y: d.shoulderY + rel, w: w * k, f: f * k + az, b: back * k + az, x: (d.shoulderX + x * k) * s, p });
    const H = (rel: number, w: number, f: number, back: number, x: number, p: number) => A(-U - Fo - rel * k * hd, w * hd, f * hd, back * hd, x * hd, p);
    const U = d.upper, Fo = d.fore, grip = fur ? 0 : d.style[`grip${n}`];
    m.tube([
      ...(grip ? [] : [H(0.162, 0.01, 0.034, -0.008, -0.024, 2.6), H(0.13, 0.013, 0.04, -0.02, -0.013, 2.6)]),
      H(0.088, 0.016, 0.043, -0.03, -0.004, 2.6),
      H(0.04, 0.018, 0.04, -0.032, 0, 2.4),
      A(-U - Fo, 0.022 * wr, 0.03 * wr, -0.027 * wr),
      A(-U - 0.6 * Fo, 0.03 * ff, 0.034 * ff, -0.03 * ff),
      A(-U - 0.2 * Fo, 0.037 * ff, 0.043 * ff, -0.04 * ff),
      ...(d.style.cut ? [A(-U - 0.08 * Fo, 0.036 * (ff + el) / 2, 0.04 * (ff + el) / 2, -0.041 * (ff + el) / 2)] : []),
      A(-U, 0.035 * el, 0.037 * el, -0.041 * el),
      A(-0.88 * U, 0.036 * el, 0.039 * el, -0.039 * el),
      A(-0.5 * U, 0.043 * af, 0.049 * af, -0.046 * af),
      A(-0.09 * k, 0.049 * (0.4 + 0.6 * af), 0.054 * (0.5 + 0.5 * af), -0.053 * (0.5 + 0.5 * af)),
      A(-0.02 * k, 0.05 * (0.6 + 0.4 * af), 0.056, -0.056, -0.004),
      A(0.02 * k, 0.04, 0.046, -0.046, -0.012),
    ], {
      seg: d.style.cut ? 24 : 12, step: (d.style.cut ? 0.02 : 0.034) * k, capTop: 0.016 * k, capBottom: 0.012 * k, cuts: fur ? [] : [sleeveEnd],
      shape: (r, y) => {
        if (d.style.cut) {   // a little in under the shoulder's muscle and above the elbow; armPlanes does the rest
          const u = (d.shoulderY - y) / U, n = 1 + d.style.cut * (0.05 * gauss(u - 0.14, 0.12) - 0.03 * gauss(u - 0.38, 0.08) - 0.05 * gauss(u - 0.92, 0.1));
          r.w *= n; r.f = az + (r.f - az) * n; r.b = az + (r.b - az) * n;
        }
        if (fur) return pad(r, y > wrist ? 0.016 : 0);
        if (y > sleeveEnd) pad(r, top.thick * 0.85 + baffle(y) + (y < sleeveEnd + 0.03 * k ? 0.003 : 0));
      },
      bump: (p, _a, y) => {
        if (d.style.cut && y > wrist) armPlanes(p, d.shoulderX * s, az, s, (d.shoulderY - y) / U, (elbow - y) / Fo, d.style.cut);
        if (y > wrist) shaggy(0.05)(p);
      },
      tone: (p, y) => [0.45 * smooth(wrist - 0.06 * k, wrist - 0.15 * k, y) + 0.3 * gauss(y - (wrist - 0.085 * k), 0.012 * k) + 0.3 * gauss(y - elbow, 0.03 * k) + (d.style.cut && y > wrist ? 0.9 * d.style.cut * armGroove(p, d.shoulderX * s, az, s, (d.shoulderY - y) / U, (elbow - y) / Fo) : 0), 0],
      slot: (y) => (fur ? (y > wrist ? "top" : "bootDark") : y > sleeveEnd ? (y < sleeveEnd + 0.03 * k ? "topDark" : "top") : "skin"),
      skin: (y) => (y > elbow - 0.12 ? blend(foreB, armB, elbow - 0.04 * k, elbow + 0.04 * k, y) : blend(handB, foreB, wrist - 0.015 * k, wrist + 0.02 * k, y)),
    });
    if (grip) fingers(m, new THREE.Vector3(d.shoulderX * s, wrist, az), s, k * hd, grip, handB);
    // a thumb, on the front edge of the hand, folded over the fingers as they close
    const tm = new THREE.Matrix4().makeTranslation(d.shoulderX * s - (0.006 + 0.012 * grip) * k * s * hd, wrist - 0.035 * k * hd, az + (0.036 + 0.008 * grip) * k * hd).multiply(new THREE.Matrix4().makeRotationZ(-0.38 * grip * s)).multiply(new THREE.Matrix4().makeRotationX(0.55 - 0.65 * grip)).scale(new THREE.Vector3(hd, hd, hd));
    m.tube([{ y: -0.068 * k, w: 0.008 * k, f: 0.009 * k, b: -0.009 * k }, { y: -0.03 * k, w: 0.011 * k, f: 0.012 * k, b: -0.012 * k }, { y: 0.01 * k, w: 0.012 * k, f: 0.014 * k, b: -0.014 * k }],
      { seg: 8, step: 0.025 * k, capBottom: 0.008 * k, m: tm, slot: fur ? "bootDark" : "skin", skin: handB });
  }

  head(m, d, o, face);
  /** How far forward the front of the top is at (x, y): what a strap lies on. */
  const chestZ = (x: number, y: number) => {
    const r = sample(torsoCtl, y);
    pad(r, top.thick + 0.01);
    const u = Math.min(0.98, Math.abs(x) / r.w), z = (r.f + r.b) / 2 + ((r.f - r.b) / 2) * (1 - u ** r.p) ** (1 / r.p);
    return z + 0.045 * b.bust * k * gauss(Math.hypot(Math.abs(x) - 0.068 * k, (y - (t.chest.y - 0.012 * k)) * 0.9), 0.05 * k);
  };
  if (o.pack) pack(m, d, top.thick + 0.006, chestZ);
  if (o.belt) dutyBelt(m, d, hem);
  if (o.torch) torch(m, d, wrist, az);
  const g = m.geometry();
  // on hair, the zone's x is how thin it is (1 at its edge), for the shader to thin it into strands
  const zone = skinZones(g, d, face), tone: Float32Array = g.userData.tone, slots: Uint8Array = g.userData.slots, hair = SLOTS.indexOf("hair");
  for (let i = 0; i < slots.length; i++) if (slots[i] === hair) zone.setX(i, tone[i * 2]!);
  g.setAttribute("zone", zone);
  return g;
}

/**
 * The head's own sizes, from adult averages measured on real heads (anthropometric tables, in cm, men and women
 * between), so the skull has the shape of one rather than what looked right: vertex to chin (v-gn), its breadth
 * (eu-eu) and length (glabella to the back, g-op), the cheekbones' breadth (zy-zy) and the jaw's at its angles
 * (go-go). Depths are from the tragion (the notch in front of the ear), as the norms give them: the root of the nose
 * 8.9 cm in front of it, the chin's point 7.2 and its bottom 5.0, so a profile leans back from the nose to the chin,
 * and the jaw's angle 0.6 behind it and 8.0 under the eye line (the tragion itself 1.8 cm under the eye line and 1.2 in front
 * of the head's centre, `headZ`), so the jaw's lower edge climbs from the chin to the
 * ear instead of running flat back under it. `scratch/humans/measure.ts` measures the mesh against these.
 * The skull was 1.4 cm too deep at the eyes and 3.5 cm too deep at the chin (a face that was one flat plane, its chin
 * as far forward as its brow), its jaw a flat shelf, and its dome 5.3 cm over the hairline (4.3 in real heads).
 */
export const HEAD_CM = { vGn: 23.0, euEu: 15.0, gOp: 19.2, zyZy: 13.6, goGo: 10.4, tN: 8.9, tPg: 7.2, tMe: 5.0, tGo: -0.6, goY: -8.0, tragionY: -1.8, tragionZ: 1.2 };
/**
 * The skull's rings at head scale 1, y from the eye line and z from the head's centre: [y, half-width, front, back,
 * superellipse power, egg]. They are laid out from `HEAD_CM`: the chin's bottom on the face canon's menton, the backs
 * of the lowest rings along the jaw's lower edge from there up to its angle, and the fronts stepping back from the
 * mouth to the chin. `egg` narrows a ring toward its front and widens it toward its back: a skull is wider behind the
 * ears than at the temples, and from under the chin a jaw is a V, narrow at the chin and wide at its angles. The
 * chin's bottom is broad (its lowest ring had been 4 cm across, a knob hanging under the jaw that read as a double
 * chin). Over the top ring the dome (`CROWN` tall) rounds to the vertex, and the forehead reclines into it (`RECLINE`).
 */
const SKULL: [y: number, w: number, f: number, b: number, p: number, egg: number][] = [
  [-0.11, 0.029, 0.068, 0.046, 2.3, 0.24], [-0.103, 0.037, 0.079, 0.034, 2.25, 0.3],
  [-0.092, 0.042, 0.086, 0.02, 2.3, 0.3], [-0.08, 0.046, 0.088, 0.006, 2.4, 0.26], [-0.066, 0.054, 0.089, -0.018, 2.4, 0.2],
  [-0.05, 0.0595, 0.093, -0.043, 2.4, 0.13], [-0.032, 0.0645, 0.097, -0.064, 2.3, 0.09], [-0.015, 0.068, 0.096, -0.076, 2.2, 0.06],
  [0, 0.071, 0.095, -0.083, 2.2, 0.06], [0.015, 0.073, 0.097, -0.087, 2.1, 0.06], [0.03, 0.0748, 0.096, -0.088, 2.1, 0.07],
  [0.05, 0.0745, 0.0955, -0.087, 2.1, 0.07],
];
const CROWN = 0.064, RECLINE = 0.2;
/**
 * Where hair starts, going round from the front of the head (0) to the back (pi): the height of the hairline there
 * (face units, from the eye line: see `FS`). Across the forehead in a soft arc, back a little at each temple (the recession
 * most grown men have, about 7 mm), round the corner and down in front of the ear to a sideburn, up and over the ear,
 * then down behind it to the nape. The front's middle stays where the canon measures from (`CM`).
 */
const HAIRLINE: [a: number, y: number][] = [
  [-0.3, 0.0638], [0, 0.064], [0.3, 0.0648], [0.6, 0.0705], [0.8, 0.0665], [0.95, 0.056], [1.07, 0.042], [1.17, 0.03], [1.27, 0.018],
  [1.33, 0.004], [1.37, -0.017], [1.53, -0.02], [1.59, 0.006], [1.64, 0.024], [1.78, 0.03], [1.94, 0.024], [2.06, 0.005],
  [2.25, -0.03], [2.5, -0.058], [Math.PI, -0.066], [Math.PI + 0.3, -0.066],
];
function hairline(a: number): number {
  const k = clamp(HAIRLINE.findIndex(([x]) => x > a) - 1, 1, HAIRLINE.length - 3);
  const [x0, y0] = HAIRLINE[k - 1]!, [x1, y1] = HAIRLINE[k]!, [x2, y2] = HAIRLINE[k + 1]!, [x3, y3] = HAIRLINE[k + 2]!;
  // Catmull-Rom through the points, its tangents scaled for their uneven spacing
  const t = clamp01((a - x1) / (x2 - x1)), h = x2 - x1, m1 = ((y2 - y0) / (x2 - x0)) * h, m2 = ((y3 - y1) / (x3 - x1)) * h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * y2 + (t3 - t2) * m2;
}

/**
 * The face's heights, from adult averages measured on real faces (anthropometric tables, in cm), so the nose and the
 * mouth sit where a face's do rather than where they looked right: the hairline to the root of the nose (tr-n), the
 * root to the base of the nose (n-sn), the base to the chin (sn-gn), the base to where the lips meet (sn-sto), and how
 * far the tip stands out from its base (sn-prn), the eye's opening from corner to corner (en-ex) and the gap between
 * the two eyes' inner corners (en-en). The eyes were eyeballed at 2.5 cm wide and 4.4 cm apart: too small, too far apart.
 * The mouth: corner to corner (ch-ch), the upper lip's red from its border down to where the lips meet (ls-sto), the
 * lower lip's red from there down (sto-li), and the gap between the two peaks of the cupid's bow, where the philtrum's
 * ridges come down to it (cph-cph). The red had been 0.6 cm tall over the upper lip and its bow finer than the points
 * that drew it, so the mouth read as a slit.
 */
const CANON_CM = { trN: 6.3, nSn: 5.4, snGn: 7.0, snSto: 2.2, snPrn: 2.0, enEx: 3.0, enEn: 3.2, chCh: 5.2, lsSto: 0.85, stoLi: 1.0, cphCph: 1.1 };
/**
 * The brow, from the norms faces are drawn and restored to (cm, above the line through the pupils): its lower edge at
 * its head (`low`), how much higher that edge is at the peak in a man's brow (`arch`; a woman's arches more), and its
 * height at the head, the peak and the tail. Where it runs is set by the face itself: the head a little in from the
 * eye's inner corner (`headIn`), the peak over the iris's outer edge, the tail on the line from the nose's wing through
 * the eye's outer corner. That puts its top about 2.5 cm over the pupil, as measured faces have it.
 */
const BROW_CM = { low: 1.5, arch: 0.35, head: 1.0, peak: 0.8, tail: 0.25, headIn: 0.3 };
/** The chin's bottom on the skull, head scale 1 from the eye line (its last ring, and the chin's swell over it). */
const MENTON = -0.104;
/** One centimetre in head units: the canon's hairline-to-chin over the skull's. */
const CM = (hairline(0) - MENTON) / (CANON_CM.trN + CANON_CM.nSn + CANON_CM.snGn);
/**
 * The face (its heights, the eyes, the nose, the mouth, the brows, the hairline) is drawn in face units, where a canon
 * centimetre is `CM`; the skull is in head units, where it is 0.01, a real one. `FS` takes the one to the other. The
 * face had been drawn at head scale (`FS` 1): 0.9 of a real face's size on a real head's skull, so it sat small in a
 * tall dome, its eyes 5.6 cm apart at the pupils (6.3 in real faces).
 */
const FS = 0.01 / CM;
/** The root of the nose (between the eyes), its base, and the line where the lips meet: head scale 1, from the eye line. */
const NASION = hairline(0) - CANON_CM.trN * CM, SUBNASALE = NASION - CANON_CM.nSn * CM, STOMION = SUBNASALE - CANON_CM.snSto * CM;
/** The chin's point (pogonion), a centimetre over its bottom, and the groove over the chin, just under the lower lip's red. */
const CHIN_PT = MENTON + CM, GROOVE = STOMION - (CANON_CM.stoLi + 0.45) * CM;
/** How far the nose stands out, over what its rings were drawn for (a tip 0.0235 off the face). */
const NOSE_OUT = (CANON_CM.snPrn * CM) / 0.0235;

/** The middle of the eye across, head scale 1 from the midline: half the gap between the eyes plus half an eye. */
function eyeX(fc: Face): number {
  return (CANON_CM.enEn / 2 + (CANON_CM.enEx / 2) * (1 + 0.07 * fc.eyes)) * CM + 0.0022 * fc.eyeGap + ((fc.cast?.eyeApart ?? 0) + (fc.cast?.eyeBig ?? 0) * 0.8) * CM;
}

/**
 * Skin isn't the same all over the face. For each point of skin, how much it is of three zones, 0 to 1, for the shader:
 * - fine (x): the lids, the cheeks and the lips, where pores are small and the skin is smooth;
 * - coarse (y): the nose and the chin, where pores are larger and deeper;
 * - oily (z): the forehead and the nose (the T-zone), where the skin has a soft sheen, and the lips, which are wet.
 * Everywhere else (the neck, the ears, the temples) is none of them. It is worked out from where the point sits on the
 * head at rest, against the face's canon heights, so it costs no triangles.
 */
function skinZones(g: THREE.BufferGeometry, d: Dims, fc: Face): THREE.Float32BufferAttribute {
  const pos = g.getAttribute("position"), surface = g.getAttribute("surface"), slots: Uint8Array = g.userData.slots;
  const lips = SLOTS.indexOf("lips"), out = new Float32Array(pos.count * 3), ex = eyeX(fc), top = hairline(0);
  for (let i = 0; i < pos.count; i++) {
    if (surface.getX(i) !== 1) continue;
    const fs = d.hs * FS, x = pos.getX(i) / fs, y = (pos.getY(i) - d.eye) / fs, z = (pos.getZ(i) - d.headZ) / d.hs, ax = Math.abs(x);
    // The face ends at the chin (menton): under it is neck, plain skin, so the zones fade out within half a centimetre of it.
    const front = smooth(0.02, 0.045, z) * smooth(MENTON - 0.004, MENTON + 0.004, y);
    if (front === 0) continue;
    const lid = gauss(ax - ex, 1.5 * CM) * gauss(y - 0.1 * CM, 1.0 * CM);
    const cheek = gauss(ax - ex - 0.4 * CM, 2.0 * CM) * gauss(y + 3.0 * CM, 1.8 * CM) * smooth(0.8 * CM, 2.0 * CM, ax);
    const nose = gauss(x, (1.0 + smooth(NASION, SUBNASALE, y)) * CM) * smooth(NASION + 0.5 * CM, NASION - 1.0 * CM, y) * smooth(SUBNASALE - 0.8 * CM, SUBNASALE, y);
    const chin = gauss(x, 2.0 * CM) * gauss(y - MENTON - 2.2 * CM, 1.4 * CM);
    const brow = gauss(x, 4.5 * CM) * smooth(NASION, NASION + 1.5 * CM, y) * smooth(top + 0.2 * CM, top - 1.0 * CM, y);
    const fine = slots[i] === lips ? 1 : clamp01(Math.max(lid, cheek * (1 - nose)));
    out[i * 3] = fine * front;
    out[i * 3 + 1] = clamp01(Math.max(nose, chin)) * front;
    out[i * 3 + 2] = (slots[i] === lips ? 0.4 : clamp01(Math.max(brow, nose * 0.9))) * front;     // the lips are wet: a sheen
  }
  return new THREE.Float32BufferAttribute(out, 3);
}

const NO_CAST: Required<Cast> = {
  forehead: 0, cheek: 0, jaw: 0, chin: 0, long: 0, chinOut: 0, noseLong: 0, noseWide: 0, noseOut: 0, noseTip: 0, noseHump: 0, noseUp: 0,
  eyeBig: 0, eyeApart: 0, eyeUp: 0, lidOpen: 0, lidDown: 0, lidUp: 0, lidSlant: 0, lidArc: 0, wink: false,
  ridge: 0, browThick: 0, browUp: 0, browArch: 0, browTilt: 0, browless: false,
  mouthWide: 0, lips: 0, mouthUp: 0, smile: 0, open: 0, teeth: false, tongue: false,
};
/**
 * A cast face's outline, and where its features sit, as a bend of the finished head: every piece of it (the skull, the
 * lids, the ears, the hair, the hat) goes through the same bend, so no seam opens. `tip` is the nose's and `mw` half
 * the mouth's width, in face units.
 */
function castBend(d: Dims, c: Required<Cast>, tip: number, mw: number) {
  const { hs, eye, headZ: z0 } = d;
  return (p: THREE.Vector3) => {
    const x = p.x / hs, y = (p.y - eye) / hs, z = (p.z - z0) / hs, ax = Math.abs(x), front = smooth(0.02, 0.06, z);
    // face units, a centimetre `CM`: where the features are
    const fx = ax / FS, fy = y / FS;
    let dy = front * CM * (c.eyeUp * gauss(fy - 0.012, 0.03) + c.mouthUp * gauss(fy - STOMION, 0.018));
    // the corners of the mouth turn up in a curve, the cheek beside them going along
    dy += front * CM * c.smile * (Math.min(1.25, fx / mw) ** 2 - 0.25) * smooth(2.1 * mw, 1.2 * mw, fx) * gauss(fy - STOMION, 0.014);
    // the nose's tip, by how far it stands out of the face
    dy += CM * c.noseUp * gauss(x / FS, 0.016) * gauss(fy - tip, 0.012) * smooth(0.098, 0.118, z);
    const long = c.long * -MENTON * smooth(0, MENTON, y);
    const side = smooth(0.012, 0.05, ax);
    const wide = side * (c.forehead * smooth(0.015, 0.055, y) + c.cheek * gauss(y + 0.02, 0.032) + c.jaw * gauss(y + 0.07, 0.03))
      + smooth(0.004, 0.02, ax) * c.chin * gauss(y - MENTON, 0.022) * smooth(-0.02, 0.03, z);
    p.x *= 1 + wide;
    p.y += (dy * FS - long) * hs;
    p.z += c.chinOut * 0.01 * gauss(y - MENTON - 0.01, 0.02) * gauss(x, 0.035) * smooth(0.02, 0.07, z) * hs;
  };
}

function head(m: Builder, d: Dims, o: Outfit, fc: Face) {
  const c: Required<Cast> = { ...NO_CAST, ...fc.cast }, from = m.pos.length / 3;
  const hs = d.hs, eyeY = d.eye, z0 = d.headZ, fur = o.top === "fur";
  const cut = 1 + d.style.planes;   // how sharply the face's planes are cut
  const jaw = lerp(1.05, 0.93, d.g) + 0.03 * d.mu + 0.05 * fc.jaw + 0.035 * d.style.planes, full = Math.max(0, d.fat), brow = lerp(1.25, 0.6, d.g) * (1 + 0.35 * fc.brow) * (1 + 0.45 * d.style.planes) * (1 + c.ridge);
  // Where the eyes sit and how big they are, and the nose's length and width, from the face.
  const er = (1 + 0.07 * fc.eyes) * (1 + c.eyeBig), ex = eyeX(fc), nl = (1 + 0.07 * fc.nose) * (1 + c.noseLong), nw = (1 + 0.16 * fc.noseWidth) * (1 + c.noseWide), out = NOSE_OUT * (1 + c.noseOut);
  // the canon's 5.4 cm root-to-base is a man's; a woman's is about 5.0
  const tip = NASION - ((CANON_CM.nSn - 0.4 * d.g) * CM - 0.002) * nl, wing = tip + 0.013;
  const ctl = (grow = 0, lift = 0): Ctl[] => SKULL.map(([y, w, f, back, p]) => {
    const low = smooth(0, -0.08, y);                                   // 0 at the eyes, 1 at the jaw
    return { y: eyeY + (y + lift) * hs, w: (w * lerp(1, jaw, low) + 0.006 * full * low + grow) * hs, f: z0 + (f + grow) * hs, b: z0 + (back - grow) * hs + 0.006 * full * low, p };
  });
  // The skull in head units (`X`, `Y`); the face on it in face units (`FX`, `FY`, `fs`: see `FS`).
  const X = (v: number) => v * hs, Y = (v: number) => eyeY + v * hs, fs = hs * FS, FX = (v: number) => v * fs, FY = (v: number) => eyeY + v * fs;
  // The eye: a ball of radius `r` beside the nose on the eye line, and over it the lid, a shell a little bigger than the
  // ball and wider than it is tall (`WIDE`), with an almond opening. `edge(u)` is the opening's top and bottom,
  // in the lid's own units: `u` across (toward the temple when positive) and up, in balls. The upper edge peaks a little
  // toward the nose and the lower one dips a little toward the temple, and the outer corner sits a touch higher than the
  // inner one, as most eyes tilt.
  const WIDE = 1.12, R1 = (CANON_CM.enEx / 2) * CM / (0.86 * WIDE), ek = R1 / 0.0118;   // the ball at er 1, and over the old one
  const r = R1 * fs * er;
  const edge = (u: number) => {
    const w = Math.sqrt(Math.max(0, 1 - (u / 0.86) ** 2));
    return [0.37 * w ** 0.75 * (1 - 0.12 * u) + 0.05 * u, -0.36 * w ** 1.1 * (1 + 0.15 * u) + 0.05 * u] as const;
  };
  /** The opening as a cast face holds it: the lids wider, or down and up toward each other, or shut (side `s`). */
  const held = (u: number, s: number) => {
    const [hi, lo] = edge(u), tall = hi - lo, shut = c.wink && s > 0;
    const arc = (shut ? 0.34 : c.lidArc) * Math.max(0, 1 - (u / 0.86) ** 2);
    const down = shut ? 0.6 : clamp01(c.lidDown + c.lidSlant * smooth(0.5, -0.8, u)), up = shut ? 0.36 : Math.min(c.lidUp, 0.98 - down);
    return [hi * (1 + c.lidOpen) - down * tall + arc, lo * (1 + 0.7 * c.lidOpen) + up * tall + arc] as const;
  };
  // The mouth: its centre (the line where the lips meet) and half its width, head scale 1. Its own mesh lies over a
  // shallow dent in the skull under the lower lip (`mouthDent`, `v` up from the centre), so the groove over the chin can
  // sink below the face's surface. The dent is broad and soft: the skull's coarse triangles can't follow a sharp one,
  // and would poke through the mouth where they cut across it.
  const MY = STOMION, MW = (CANON_CM.chCh / 2) * CM * (1 + 0.04 * fc.lips) * (1 + c.mouthWide), plump = lerp(0.85, 1.15, d.g) * (1 + 0.22 * fc.lips) * (1 + c.lips);
  const mouthDent = (x: number, v: number) => 0.0017 * gauss(x, 0.018) * gauss(v + 0.0145, 0.005)
    + (c.open ? 0.005 * Math.min(1, c.open) * gauss(x, 0.75 * MW) * gauss(v + 0.4 * c.open * CM, 0.008) : 0);   // and behind an open mouth
  // The face, as heights on the front of the skull.
  const face = (p: THREE.Vector3) => {
    if (p.z < z0 + 0.03 * hs) return;
    const x = p.x / fs, y = (p.y - eyeY) / fs, ax = Math.abs(x);
    let dz = 0;
    // eye sockets: an almond, wider than tall, a little deeper toward the nose, shallow enough that the lids lie on the skin
    // (as deep in real millimetres as it was before the face grew to the canon: `FS` deeper read as pinched, hollow eyes)
    dz -= (0.0058 / FS) * er * ek * gauss(ax - ex + 0.002, 0.0165 * er * ek) * gauss(y + 0.0005, 0.0072 * er * ek);
    dz += 0.0045 * brow * gauss(y - 0.019, y > 0.019 ? 0.013 : 0.0075) * smooth(0.058, 0.03, ax);   // the brow ridge, easing up into the forehead
    dz += 0.0014 * brow * gauss(ax - ex - 0.012, 0.012) * gauss(y - 0.016, 0.006);              // its outer end, over the eye's corner
    dz += 0.0022 * gauss(ax - ex - 0.014, 0.013) * gauss(y + 0.027, 0.0065);                    // the cheekbone, under the eye's outer half
    dz += 0.0026 * gauss(ax - ex, 0.014) * gauss(y + 0.014, 0.006);                            // the soft fullness under the lower lid
    dz += 0.0045 * gauss(ax - ex - 0.014 * ek, 0.0065) * gauss(y + 0.001, 0.009);                    // the skin wrapping the outer corner, over the ball
    const down = clamp01((NASION - y) / (NASION - tip + 0.004));                              // 0 at the bridge, 1 at the tip
    // the skin rising to meet the nose (its own mesh, below), so it grows out of the face instead of sitting on it: from
    // the brow's ridge down the bridge, where the nose's top dives under it, to the tip, with no edge at either end
    if (y < NASION + 0.034 && y > tip - 0.006) {
      dz += lerp(0.0028, 0.009 * out, down ** 1.2) * gauss(x, lerp(0.0095, 0.016 * nw, down)) * smooth(tip - 0.006, tip + 0.012, y) * smooth(NASION + 0.034, NASION + 0.006, y);
    }
    dz += 0.0022 * gauss(ax - 0.0175 * nw, 0.006) * gauss(y - wing - 0.002, 0.007);           // the cheek filling up to each wing
    dz -= 0.001 * gauss(ax - 0.0185 * nw, 0.0026) * gauss(y - wing + 0.006, 0.006);           // the crease round each wing, faint
    // the fold from each wing of the nose down past the corner of the mouth, soft, with the cheek full above it
    const fold = segDist(ax, y, 0.0215 * nw, wing - 0.002, MW + 0.0085, MY - 0.011);
    dz -= 0.0011 * gauss(fold, 0.0035) * smooth(wing + 0.004, wing - 0.004, y);
    dz -= mouthDent(x, y - MY);                                                                // under the mouth, its own mesh (below)
    // the chin's swell, on its point (pogonion) and gone by its bottom, so the underside stays one plane back to the neck
    dz += 0.0065 * (1 + 0.5 * fc.chin) * (1 + 0.4 * d.style.planes) * gauss(x, 0.017 * (1 + 0.15 * fc.jaw)) * gauss(y - CHIN_PT, 0.009) * smooth(MENTON, MENTON + 0.008, y);
    dz += (0.004 + 0.004 * full + 0.0022 * fc.cheeks) * gauss(ax - 0.046, 0.018) * gauss(y + 0.03 - 0.006 * fc.cheeks, 0.02); // cheeks
    p.z += dz * fs * smooth(0.03, 0.055, (p.z - z0) / hs);
  };
  // Blood shows in the cheeks, the nose and the chin; the sockets, under the nose and under the jaw sit in shadow.
  const faceTone = (p: THREE.Vector3): [number, number] => {
    const x = p.x / fs, y = (p.y - eyeY) / fs, ax = Math.abs(x), front = smooth(0.02, 0.06, (p.z - z0) / hs);
    const flush = front * (0.9 * gauss(ax - 0.044, 0.017) * gauss(y + 0.03, 0.018) + 0.8 * gauss(x, 0.012) * gauss(y + 0.04, 0.011) + 0.35 * gauss(x, 0.02) * gauss(y + 0.1, 0.012));
    const shade = front * (0.6 * gauss(ax - ex, 0.013) * gauss(y - 0.004, 0.008) + 0.45 * gauss(ax - 0.0075 * nw, 0.003) * gauss(y - tip - 0.0055, 0.0024) + 0.12 * gauss(x, 0.014) * gauss(y - GROOVE, 0.004))
      + 0.4 * smooth(MENTON + 0.002, MENTON - 0.012, y);   // under the jaw, from the chin's bottom (from 0.9 cm over it, the chin's front went dark under a line)
    return [flush, shade];
  };
  // The bones under the sides of the face: the cheekbone under the eye's outer corner and its arch back toward the ear,
  // the hollow under it (less in a fuller face), the temple dipping in above it, and the angle of the jaw under the ear.
  // Each is how far (head scale 1) it pushes the side of the head out, at (x, y, z) with z forward from the head's centre.
  const lean = 1 - smooth(0, 0.8, full), goZ = (HEAD_CM.tragionZ + HEAD_CM.tGo) / 100, goY = HEAD_CM.goY / 100;
  const bones = (x: number, y: number, z: number) => cut * smooth(0.03, 0.055, Math.abs(x)) * (
    0.0042 * (1 + 0.4 * fc.cheeks) * gauss(y + 0.022, 0.009) * gauss(z - 0.045, 0.02)
    - 0.0038 * lean * gauss(y + 0.055, 0.012) * gauss(z - 0.05, 0.016)
    - 0.0016 * gauss(y - 0.032, 0.012) * gauss(z - 0.05, 0.014)
    + 0.005 * (1 + 0.6 * fc.jaw + 0.3 * d.mu) * gauss(y - goY, 0.009) * gauss(z - goZ, 0.014)
    // the jaw's back edge, from its angle up to under the ear, and the hollow behind it before the neck's muscle
    + 0.0024 * (1 + 0.4 * fc.jaw) * gauss(segDist(z, y, goZ, goY, goZ + 0.006, -0.032), 0.0045)
    - 0.0022 * lean * gauss(segDist(z, y, goZ - 0.016, goY + 0.008, goZ - 0.012, -0.034), 0.0055));
  const bone = (p: THREE.Vector3) => { p.x += Math.sign(p.x) * bones(p.x / hs, (p.y - eyeY) / hs, (p.z - z0) / hs) * hs; };
  const skull = ctl(), lowY = SKULL[0]![0], topY = SKULL.at(-1)![0];
  /** The skull's `egg` at height y (head scale 1), straight between its rings. */
  const eggAt = (y: number) => {
    const above = SKULL.findIndex(([ry]) => ry > y), k = above < 0 ? SKULL.length - 1 : Math.max(1, above), [y0, , , , , e0] = SKULL[k - 1]!, [y1, , , , , e1] = SKULL[k]!;
    return lerp(e0, e1, clamp01((y - y0) / (y1 - y0)));
  };
  // The skull's own shape over its rings: narrower toward its front and wider toward its back by `egg`, and the
  // forehead reclining from the brow into the dome, as the norms' profile has it.
  // All of it but the turn round the head hangs on the height alone, and points come many to a height, so the last
  // height's answer is kept.
  const levelAt = (py: number) => {
    const y = (py - eyeY) / hs, ring = sample(skull, clamp(py, Y(lowY), Y(topY))), over = y - 0.035;
    // over the top ring the dome shrinks each ring as the tube lays it, so its front is still the front
    const dome = Math.sqrt(Math.max(0.01, 1 - (Math.max(0, y - topY) / CROWN) ** 2));
    return { py, ring, zc: (ring.f + ring.b) / 2, half: ((ring.f - ring.b) / 2) * dome, egg: eggAt(y), back: RECLINE * 0.5 * (over + Math.hypot(over, 0.012)) * hs };
  };
  let level = levelAt(eyeY);
  const shape = (p: THREE.Vector3) => {
    if (p.y !== level.py) level = levelAt(p.y);
    const zn = clamp((p.z - level.zc) / level.half, -1, 1);
    p.x *= 1 - level.egg * zn;
    p.z -= level.back * smooth(0, 1, zn);
  };
  m.tube(skull, {
    tone: fur ? undefined : faceTone,
    seg: 52, step: 0.0044 * hs, capTop: CROWN * hs, capBottom: 0.006 * hs, front: 0.62,
    bump: (p) => {
      shape(p);
      face(p);
      bone(p);
      if (!fur || (p.z > z0 + 0.05 * hs && p.y < Y(0.03))) return;
      const n = 1 + 0.2 * hash(p.x * 31.7, p.y * 17.3, p.z * 23.9);
      p.x *= n; p.z = z0 + (p.z - z0) * n;
    },
    slot: (y, p) => (!fur ? "skin" : p.z < z0 + 0.05 * hs || p.y > Y(0.028) ? "top" : "bootDark"),
    skin: B.head,
  });
  /** How far forward the front of the skull is at (x, y), in place: with the face on it, or bare. */
  const lay = (x: number, y: number, withFace: boolean) => {
    if (y !== level.py) level = levelAt(y);
    const ring = level.ring, v = new THREE.Vector3();
    // the egg and the bones move points sideways, so start from the point that lands at x
    let from = x;
    for (let i = 0; i < 4; i++) {
      const t = clamp01(Math.abs(from - ring.x) / ring.w);   // on the ring's superellipse, as the tube lays it
      v.set(from, y, (ring.f + ring.b) / 2 + ((ring.f - ring.b) / 2) * (1 - t ** ring.p) ** (1 / ring.p));
      shape(v);
      if (withFace) face(v);
      bone(v);
      from -= v.x - x;
    }
    return v.z;
  };
  /** How far forward the skin of the face is at (x, y), in face units (y from the eye line). */
  const skinAt = (yy: number, xx: number) => lay(FX(xx), FY(yy), true);
  // A sheet asks for each of its points up to three times (its place, its normal, its tone), so the last answer is kept.
  let lastY = NaN, lastX = NaN, lastZ = 0;
  const surf = (yy: number, xx: number) => {
    if (yy !== lastY || xx !== lastX) { lastZ = skinAt(yy, xx); lastY = yy; lastX = xx; }
    return lastZ;
  };
  /** The face's own normal at (x, y) in place, from the slope of `skinAt` (a sheet laid on the face shades as the face does). */
  const faceNormal = (x: number, y: number, out: THREE.Vector3) => {
    const E = 0.0004 * fs, sx = Math.sign(x) || 1, fx = Math.abs(x) / fs, fy = (y - eyeY) / fs, e = E / fs;
    out.crossVectors(fnU.set(2 * E * sx, 0, skinAt(fy, fx + e) - skinAt(fy, fx - e)), fnV.set(0, 2 * E, skinAt(fy + e, fx) - skinAt(fy - e, fx))).normalize();
    if (out.z < 0) out.negate();
    return out;
  };
  const fnU = new THREE.Vector3(), fnV = new THREE.Vector3();
  // the ball's front on the bare skull, as the sockets are cut round it
  const eyeZ = lay(FX(ex), FY(0.001), false) - R1 * fs * (1 + 0.9 * c.eyeBig);   // a cast eye grows round, not out
  if (!fur) nose(m, FX, FY, fs, tip, nw, out, c, surf, faceTone);
  // Eyes: a ball in each socket with a coloured iris and a pupil on its front, under lids that make an almond of it:
  // the upper lid covers the top of the iris, the lower one meets its bottom, so the eye looks out rather than stares.
  for (const s of [-1, 1]) {
    const em = new THREE.Matrix4().makeTranslation(FX(ex) * s, FY(0.001), eyeZ).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
    const ball = (y: number): Ctl => { const w = Math.sqrt(1 - y * y) * r; return { y: y * r, w, f: w, b: -w }; };
    m.tube([ball(0.65), ball(0.8), ball(0.88), ball(0.94), ball(0.985), ball(0.995)],
      // the ball turned a little out toward the temple, as eyes look, so the iris sits mid-opening rather than by the nose
      { seg: 16, step: r * 0.08, cuts: [r * 0.865, r * 0.99], capTop: r * 0.005, ownGrain: 1 / r, m: new THREE.Matrix4().makeTranslation(FX(ex) * s, FY(0.001), eyeZ).multiply(new THREE.Matrix4().makeRotationY(0.14 * s)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), slot: (y) => (fur ? "glow" : y > r * 0.99 ? "pupil" : y > r * 0.865 ? "iris" : "eyeWhite"), skin: B.head });
    if (fur) continue;
    // The lids: rings of points round the opening, from just behind the ball's front (so the edge tucks in) out to where
    // they go under the skin of the face, each ring the almond grown a little. Near the edge the lid is a shell over the
    // ball; the upper one folds into a crease a little above its edge, with the soft skin under the brow over it; further
    // out it lies a hair off the face and then dives under it between two rings, so the lid's own fine points, not the
    // skull's coarse ones, draw the eye and the two meet along a clean line. The lower lid is the upper one, narrower.
    const RINGS = [-0.12, -0.03, 0, 0.035, 0.08, 0.14, 0.2, 0.26, 0.3, 0.34, 0.38, 0.42, 0.46, 0.5], AROUND = 44;
    const thOf = (j: number) => ((s * j) / AROUND) * Math.PI * 2;                  // round the way that faces out, on either side
    const lidPoint = (i: number, j: number, out: THREE.Vector3) => {
      const th = thOf(j), c = Math.cos(th), sn = Math.sin(th), t = RINGS[i]!;
      // a point on the opening's edge, then out from it
      const u = 0.86 * Math.sign(c) * Math.abs(c) ** 0.8, [hi, lo] = edge(u);
      const upE = sn >= 0 ? lerp(lo, hi, 0.5 + 0.5 * Math.min(1, sn * 6)) : lerp(hi, lo, 0.5 + 0.5 * Math.min(1, -sn * 6));
      const n = Math.hypot(u, upE * 2) || 1, upper = smooth(-0.35, 0.35, sn), rho = t * lerp(0.85, 1, upper);
      const uu = u + (rho * u) / n, [hi2, lo2] = fc.cast ? held(u, s) : [hi, lo];
      // a held lid's edge is where `held` puts it, and its outer rings where they always are, so it still covers the ball
      const to = fc.cast ? lerp(sn >= 0 ? lerp(lo2, hi2, 0.5 + 0.5 * Math.min(1, sn * 6)) : lerp(hi2, lo2, 0.5 + 0.5 * Math.min(1, -sn * 6)), upE, smooth(0, 0.3, t)) : upE;
      const up = to + (rho * upE * 2) / n;
      const xw = FX(ex) * s + uu * WIDE * r * s, yw = FY(0.001) + up * r;
      const shell = (k: number) => eyeZ + r * Math.sqrt(Math.max(0, k * k - (uu * WIDE) ** 2 - up * up));
      const skin = surf((yw - eyeY) / fs, xw / fs);
      let z: number;
      if (t <= 0) z = lerp(shell(0.94), shell(1.06), smooth(-0.12, 0, t));                       // tucked in behind the ball's front
      else {
        const fold = upper * (-0.035 * gauss(t - 0.25, 0.04) + 0.015 * gauss(t - 0.38, 0.06));    // the crease and the fold over it
        const lid = shell(1.06 + 0.04 * smooth(0, 0.08, t) + fold), lie = skin + 0.00015 * fs;
        // never under the ball, which stands out of the face below the eye; at the last rings, gently under the skin
        z = Math.max(shell(1.035), lerp(Math.max(lid, lie), lie, smooth(0.14, 0.36, t))) - 0.0007 * fs * smooth(0.38, 0.5, t);
      }
      out.set(xw, yw, z);
    };
    const at = new THREE.Vector3();
    // a dark lash line along the top edge, a fainter one along the bottom
    const lash = (i: number, j: number) => { const sn = Math.sin(thOf(j)); return (i === 2 || i === 3) && Math.abs(Math.cos(thOf(j))) < 0.93 && (sn > 0.1 || (i === 2 && sn < -0.1)); };
    m.sheet(RINGS.length, AROUND, lidPoint, (i, j) => (lash(i, j) ? "brow" : "skin"),
      () => [B.head, B.head, 0],
      // the rim catches the light, the crease and the corners sit in shadow, and the lid is a touch pinker than the face;
      // out where it meets the face it takes the face's own tone, so no line shows there. The lashes are solid hair.
      (i, j) => {
        if (lash(i, j)) return [0, 0];
        const t = RINGS[i]!, th = thOf(j), up = Math.sin(th) > 0, corner = smooth(0.75, 1, Math.abs(Math.cos(th)));
        lidPoint(i, j, at);
        const [fl, sh] = faceTone(at), w = smooth(0.2, 0.38, t);
        return [lerp(0.35 * gauss(t - 0.08, 0.1), fl, w), lerp((up ? 0.12 + 0.45 * gauss(t - 0.25, 0.04) : 0.08 + 0.2 * gauss(t - 0.1, 0.06)) + 0.25 * corner * smooth(0.2, 0, t), sh, w)];
      },
      undefined,
      // and out there it shades as the face does too: its own normals tilt where it dives under, and outlined the eye
      (i, j, out) => { lidPoint(i, j, at); faceNormal(at.x, at.y, out); return smooth(0.2, 0.38, RINGS[i]!); });
    // the tear duct: a little pink mound in the inner corner, against the ball
    m.tube([ball(0.3), ball(0.6), ball(0.9)].map((c) => ({ ...c, w: c.w * 0.18, f: c.f * 0.18, b: c.b * 0.18, y: c.y * 0.18 })), {
      seg: 8, step: r * 0.04, capTop: r * 0.04, capBottom: r * 0.03, slot: "lips", skin: B.head, tone: () => [0.6, 0.2],
      m: em.clone().multiply(new THREE.Matrix4().makeTranslation(-0.74 * r * WIDE * s, 0.55 * r, 0.02 * r)),
    });
    // an ear, and a brow that sits on the ridge
    const ear = new THREE.Matrix4().makeTranslation(X(0.0705) * s, Y(-0.012), z0 + X(HEAD_CM.tragionZ / 100) - FX(0.013)).multiply(new THREE.Matrix4().makeRotationY(-0.35 * s)).multiply(new THREE.Matrix4().makeRotationZ(-0.12 * s)).multiply(new THREE.Matrix4().makeRotationX(-0.26));
    auricle(m, FX, s, ear);
    if (!fur && !c.browless) brows(m, FX, FY, fs, s, d.g, c, ex, r / fs, nw, wing, surf, faceTone, faceNormal);
  }
  if (fur) return;
  mouth(m, FX, FY, fs, MY, MW, plump, c, mouthDent, surf, faceTone);

  // Hair: a sheet over the skull that starts a little under the hairline. Its fine points (many more than the skull's)
  // let the edge thin in over a few millimetres the way hair does: it lies almost on the skin there, and the shader
  // (the `zone` attribute's x on hair, see buildMesh) keeps only some of its strands, fewer the thinner it is, so the
  // skin shows between them and a few stray hairs reach past the line. How far a point is from the edge is measured across the
  // hairline, not up its column, so the steep edges (the temple, the sideburn's front) thin in as the forehead does.
  // Long hair carries on down the back, behind the ears. A hat presses the top of it flat.
  if (o.hair !== "bald") {
    const under = o.hat !== "none", long = o.hair === "long";
    const thick = o.hair === "curly" ? 0.022 : long ? 0.012 : 0.008;
    const ROWS = 22, COLS = 192, TOP = 0.05 + CROWN, FALL = -0.25;
    // Hair lies in locks, not a shell: clumps a centimetre or two across that swell in the middle and part in a
    // shaded crease. They sweep round a little as they rise (combed back and over, not spokes from the crown), each a
    // little fuller or flatter than its neighbours, and each ends in its own rounded tip at the hairline.
    const LOCKS = o.hair === "curly" ? 30 : 22, lockDepth = o.hair === "curly" ? 0.008 : long ? 0.006 : 0.0075;
    /** Where a point is in its lock, 0 in the crease to 1 at its middle, and how full that lock is. */
    const lock = (u: number, yy: number): [mid: number, full: number] => {
      const ph = (u / (Math.PI * 2)) * LOCKS + 1.6 * Math.sin(u) * smooth(0, TOP, yy) + 0.25 * Math.sin(yy * 60 + u * 3);
      const id = Math.floor(ph), v = ph - id;
      return [Math.sin(Math.PI * v) ** 0.7, 0.6 + 0.8 * hash(((id % LOCKS) + LOCKS) % LOCKS, 0.7, 5)];
    };
    const crease = new Float32Array(ROWS * COLS);
    const edgeAt = (a: number) => (long && a > 1.72 ? FALL : hairline(a) * FS);
    /** How far (x, head scale 1) a point at this turn and height is above the hairline, across it. */
    const fromEdge = (a: number, yy: number) => {
      const slope = (edgeAt(a + 0.02) - edgeAt(a - 0.02)) / 0.04 / 0.075;   // height per arc length round the head
      return (yy - edgeAt(a)) / Math.hypot(1, slope);
    };
    const near = new Float32Array(ROWS * COLS);
    // rows close together at the hairline, where the hair thins in, and again at the crown, where the dome turns over
    const rowT = (i: number) => (1 - Math.cos(Math.PI * (i / (ROWS - 1)) ** 1.3)) / 2;
    /** The point on the skull at this turn round it and this height (from the eye line, head scale 1). */
    const scalp = (u: number, yy: number, out: THREE.Vector3) => {
      const t = u + 0.5 * Math.cos(u), hang = long && yy < -0.02;
      const r = sample(skull, Y(clamp(yy, -0.02, 0.05)));
      const q = clamp01((yy - 0.05) / CROWN), scale = Math.sqrt(1 - q * q) * (hang ? lerp(1, 0.86, (yy + 0.02) / (FALL + 0.02)) : 1);
      const c = Math.cos(t), sn = Math.sin(t), e = 2 / r.p, zc = (r.f + r.b) / 2, zd = (r.f - r.b) / 2;
      out.set(r.w * scale * Math.sign(c) * Math.abs(c) ** e, Y(yy), zc + zd * scale * Math.sign(sn) * Math.abs(sn) ** e);
      // on the skull as its tube lays it: its egg, the forehead reclining, the temples
      shape(out);
      bone(out);
      return out;
    };
    const tmp = new THREE.Vector3(), out = new THREE.Vector3();
    const cols = Array.from({ length: COLS }, (_, j) => {
      const u = (j / COLS) * Math.PI * 2;
      scalp(u, 0.02, tmp);
      const a = Math.abs(Math.atan2(tmp.x, tmp.z - z0));
      // a hairline is never a clean line: each column starts a little higher or lower than its neighbours, and all of
      // them a few millimetres under the line, where only stray hairs are
      // the line is made of the locks' tips, each a soft round reaching a little further down in its middle
      const [mid, full] = lock(u, edgeAt(a));
      return { u, a, lo: edgeAt(a) - 0.0025 - 0.0035 * (mid * full - 0.5) * (long && a > 1.72 ? 0 : 1) + 0.0005 * (hash(j * 1.7, 0.3, 3) - 0.5) };
    });
    m.sheet(ROWS, COLS, (i, j, p) => {
      const { u, a, lo } = cols[j]!, yy = lerp(lo, TOP, rowT(i));
      scalp(u, yy, p);
      const edge = fromEdge(a, yy) + 0.0008 * (hash(j * 1.7, 0.3, 3) - 0.5);
      near[i * COLS + j] = edge + 0.0018 * (hash(i * 5.1, j * 2.3, 4) - 0.5);
      // the edge of the hair: on the skin, then full a few millimetres in; over the ears and down the sideburns it stays
      // short, as hair cut close there does
      const rise = smooth(0, 0.026, edge), sides = long ? 1 : lerp(0.12, 1, smooth(0, 0.055, yy));
      let grow = 0.0004 + 0.0008 * smooth(0, 0.003, edge) + thick * rise * sides;
      if (o.hair === "curly") grow += rise * 0.016 * hash(i * 7.3, j * 3.1, 1);
      // more on top, swept up at the front; at the crown the same for every column, or the pole they meet at tears
      if (o.hair === "short") grow += rise * 0.007 * smooth(0.03, 0.09, yy) * lerp(smooth(1.7, 0.5, a), 0.5, smooth(TOP - 0.03, TOP, yy));
      // the locks: fuller in their middles, down into a crease between, all of it smoothed out at the crown
      const [mid, full] = lock(u, yy), atCrown = smooth(TOP - 0.025, TOP, yy);
      grow += rise * sides * lockDepth * (mid * full - 0.55) * (1 - atCrown);
      crease[i * COLS + j] = rise * (1 - mid) * (1 - atCrown);
      if (long) grow += rise * 0.006 * smooth(0.02, -0.1, yy);
      if (under && yy > 0.024) grow = Math.min(grow, 0.003);
      p.add(out.set(p.x, (p.y - eyeY) * 0.6, p.z - z0 + 0.005 * hs).setLength(grow * hs));
    }, "hair", (p) => (p.y < d.chin ? blend(B.chest, B.head, d.chin - 0.12 * hs, d.chin, p.y) : [B.head, B.head, 0]),
    // hair's tone is how thin it is (1 under the line, 0 full a few millimetres in) and how deep in shadow
    (i, j) => [1 - smooth(-0.002, 0.014, near[i * COLS + j]!), crease[i * COLS + j]!],
    // its grain runs up each column, from the hairline over the top of the head (and down the back for long hair)
    (i, j, g) => { const { u, lo } = cols[j]!; g.set(0.075 * hs * Math.cos(u), Y(lerp(lo, TOP, rowT(i))), 0.075 * hs * Math.sin(u)); });
  }
  hat(m, d, o.hat, ctl);
  if (fc.cast) m.bend(from, castBend(d, c, tip, MW));
}

/**
 * An ear, side `s`, at `at` (x out from the head, y up, z forward; face units through `X`). One sheet, its rows from
 * the bowl (the concha) out to the rim, over the rim and back to the head; its columns round the ear's outline, `th` 0
 * at the front, up over the top and down the back to the lobe. The rim (the helix) rolls over from the front of the
 * top, round the top and down the back, and fades into the soft lobe; inside it a groove (the scapha), then a ridge
 * (the antihelix) beside it, then the bowl going in toward the canal, with the tragus a flap in front of the bowl and
 * the helix's root crossing into it from the front. Blood shows in the rim and the lobe; the bowl and groove sit in shade.
 */
function auricle(m: Builder, X: (v: number) => number, s: number, at: THREE.Matrix4) {
  const FRONT = 16, RIM = 8, BACK = 4, COLS = 44, TAU = Math.PI * 2;
  const A = 0.0175, H = 0.031, CZ = -0.002, CY = 0.002, BZ = CZ + 0.006, BY = CY - 0.007;   // the outline; the bowl
  const ang = (a: number, b: number) => { const d = (((a - b) % TAU) + TAU) % TAU; return d > Math.PI ? d - TAU : d; };
  // column j's angle: decreasing on the right, so the faces wind outward on both sides
  const thOf = (j: number) => ((((s > 0 ? -j : j) / COLS) * TAU) % TAU + TAU) % TAU;
  const rimK = (th: number) => smooth(0.3, 0.8, th) * smooth(4.5, 4.0, th);                  // the helix's run
  const lobeK = (th: number) => gauss(ang(th, 4.62), 0.5), frontK = (th: number) => gauss(ang(th, 0.1), 0.5);
  const outline = (th: number): [z: number, y: number] => {
    const c = Math.cos(th), sn = Math.sin(th), low = Math.max(0, -sn) ** 2;
    return [CZ + A * Math.sign(c) * Math.abs(c) ** (c > 0 ? 0.6 : 1) * (1 - 0.3 * low) + 0.003 * low, CY + H * sn];
  };
  // How far out of the head the front of the ear stands at (z, y), `t` out along its row (0 the bowl, 1 the rim)
  const face = (z: number, y: number, t: number, th: number) => {
    const bowl = Math.hypot(z - BZ, (y - BY) * 0.8), rk = rimK(th);
    return 0.0025 + 0.0035 * smooth(BZ + 0.008, CZ - A, z)                                          // further out toward the back
      - 0.0075 * (1 - smooth(0.004, 0.0115, bowl))                                                   // the bowl
      + 0.0022 * rk * gauss(t - 0.66, 0.1) - 0.0022 * rk * gauss(t - 0.88, 0.05)                      // the antihelix, the scapha
      + 0.0028 * gauss(ang(th, 0.7), 0.2) * smooth(0.25, 0.6, t)                                     // the helix's root
      + 0.0045 * gauss(Math.hypot(z - BZ - 0.0105, y - BY - 0.001), 0.0028)                           // the tragus
      + 0.0022 * gauss(Math.hypot(z - BZ + 0.004, y - BY + 0.0095), 0.0028)                           // the antitragus
      + 0.002 * lobeK(th) * smooth(0.2, 0.8, t) - 0.004 * frontK(th) * smooth(0.6, 1, t);            // a full lobe; flush in front
  };
  const point = (i: number, j: number, out: THREE.Vector3) => {
    const th = thOf(j), [oz, oy] = outline(th), dz = oz - BZ, dy = oy - BY, R = Math.hypot(dz, dy), uz = dz / R, uy = dy / R;
    const rr = 0.0014 + 0.0014 * rimK(th) + 0.0012 * lobeK(th), rim = R - 2 * rr, hc = face(BZ + uz * rim, BY + uy * rim, 1, th);
    let rad: number, lat: number;
    if (i < FRONT) { const t = 0.05 + (0.95 * i) / (FRONT - 1); rad = t * rim; lat = face(BZ + uz * rad, BY + uy * rad, t, th); }
    else if (i < FRONT + RIM) { const a = -Math.PI / 2 + ((i - FRONT + 1) / RIM) * 1.5 * Math.PI; rad = rim + rr + rr * Math.sin(a); lat = hc + rr * Math.cos(a) * (1 + 0.4 * rimK(th)); }
    else { const t = (i - FRONT - RIM + 1) / BACK; rad = lerp(rim + rr, 0.55 * R, t); lat = lerp(hc - rr, -0.004, t ** 0.7); }
    out.set(s * X(lat), X(BY + uy * rad), X(BZ + uz * rad)).applyMatrix4(at);
  };
  m.sheet(FRONT + RIM + BACK, COLS, point, "skin", () => [B.head, B.head, 0], (i, j) => {
    const th = thOf(j), [oz, oy] = outline(th), t = i < FRONT ? 0.05 + (0.95 * i) / (FRONT - 1) : 1;
    const bowl = Math.hypot(t * (oz - BZ), t * (oy - BY) * 0.8), rk = rimK(th), under = i >= FRONT + RIM / 2;
    const flush = 0.25 + 0.35 * (i >= FRONT ? 1 : smooth(0.8, 1, t)) * (rk + lobeK(th)) + 0.3 * lobeK(th);
    const shade = 0.75 * (1 - smooth(0.003, 0.012, bowl)) * (i < FRONT ? 1 : 0) + 0.4 * rk * gauss(t - 0.88, 0.06) * (i < FRONT ? 1 : 0) + (under ? 0.35 : 0) + 0.1;
    return [flush, shade];
  });
}

/**
 * A brow, side `s`, lying on the skin: rings of points round its spine (the middle, ring 0) out to its ragged edge,
 * where the bare points are the face's own skin. The hair is thickest along the middle and thins out to its edges,
 * sparse at the head and thinning to nothing at the tail, its colour coming in from the skin's own (with the face's
 * shade) to the brow's, in clumps, so the brow has no outline. Its grain runs the way brow hair grows: up at the head,
 * then out along the brow toward the temple, so the strands lie along it. `ex` and `er` are the eye's centre and size,
 * `wing` the height of the nose's wing (head scale 1), `g` 0 for a man's brow and 1 for a woman's.
 */
function brows(m: Builder, X: (v: number) => number, Y: (v: number) => number, hs: number, s: number, g: number, cast: Required<Cast>, ex: number, er: number,
  nw: number, wing: number, surf: (y: number, x: number) => number, faceTone: (p: THREE.Vector3) => [number, number],
  faceNormal: (x: number, y: number, out: THREE.Vector3) => THREE.Vector3) {
  const inner = ex - 0.86 * 1.12 * er, outer = ex + 0.86 * 1.12 * er, limbus = ex + 0.5 * er + 0.14 * er, alaX = 0.0185 * nw;
  const x0 = inner - BROW_CM.headIn * CM, low = (BROW_CM.low + cast.browUp) * CM, arch = (BROW_CM.arch * lerp(1, 1.6, g) + cast.browArch) * CM;
  // the tail: on the line from the wing through the eye's outer corner, at the tail's own height
  const tailY = BROW_CM.low * CM + 0.1 * CM, x1 = outer + ((outer - alaX) / (0.003 - wing)) * (tailY - 0.003);
  const peakA = clamp01((limbus - x0) / (x1 - x0)), thin = lerp(1, 0.75, g) * (1 + cast.browThick), tilt = cast.browTilt * CM;
  /** The lower edge's height and the brow's height at `a` along it (0 at the head, 1 at the tail), head scale 1. */
  const at = (a: number) => {
    const rise = a < peakA ? smooth(0, peakA, a) : lerp(1, 0.25, smooth(peakA, 1, a));
    const tall = a < peakA ? lerp(BROW_CM.head, BROW_CM.peak, a / peakA) : lerp(BROW_CM.peak, BROW_CM.tail, ((a - peakA) / (1 - peakA)) ** 0.8);
    return [low + arch * rise + tilt * (a - 0.5), tall * thin * CM] as const;
  };
  const RINGS = [0, 0.25, 0.45, 0.62, 0.76, 0.87, 0.95, 1.05, 1.15], AROUND = 48;
  const len = x1 - x0, tmp = new THREE.Vector3();
  /** The brow's own coordinates at ring `i`, point `j`: along it (0 to 1, past the ends a little), up across it from its middle. */
  const local = (i: number, j: number) => {
    const th = ((-s * j) / AROUND) * Math.PI * 2, rho = RINGS[i]!, c = Math.cos(th), sn = Math.sin(th);
    const a = 0.5 - 0.5 * c * (1 + 0.07 * rho);
    return { a, ac: clamp01(a), up: Math.sign(sn) * Math.abs(sn) ** 0.55 * rho, rho };
  };
  const point = (i: number, j: number, out: THREE.Vector3) => {
    const { a, ac, up, rho } = local(i, j), [lo, tall] = at(ac);
    const x = x0 + a * len, y = lo + tall / 2 + (up * tall) / 2;
    // a hair off the skin in the middle, easing down to just over it at the edge (it never dives: a sheet that dives
    // under the face tilts its light, and its edge read as a raised, pale rim round the brow)
    const lift = 0.0001 + 0.0004 * smooth(1.15, 0.8, rho);
    out.set(X(x) * s, Y(y), surf(y, x) + X(lift));
  };
  // the face's own normal under each point: a sheet's normals from its own triangles tilt at its open edge, and the
  // edge read as a raised outline round the brow
  const normal = (i: number, j: number, out: THREE.Vector3) => { point(i, j, tmp); faceNormal(tmp.x, tmp.y, out); return 1; };
  /** How thick the hair is: 1 in the middle of the brow, 0 at its edge; sparser at the head, none at the tail's tip. */
  const density = (i: number, j: number) => {
    const { a, ac, rho } = local(i, j);
    // the head fades in over its first few millimetres (it had a cut end by the nose)
    const ends = smooth(-0.06, 0.2, a) ** 0.6 * smooth(1, 0.72, ac);
    // the edge is ragged: a hair here and there strays out past it, so the brow falls into the skin with no line
    const stray = 0.3 * (hash(i * 5.1, j * 2.3, 11 + s) - 0.5) * smooth(0.6, 1.05, rho);
    return clamp01(smooth(1.15, 0.35, rho + stray) ** 0.9 * ends * (0.8 + 0.4 * hash(i * 3.7, j * 1.9, 7 + s)));
  };
  // where no hair grows, the sheet is the face's own skin, shaded and flushed as the face is, so it has no patch of its own
  const bare = (i: number, j: number) => density(i, j) < 0.2;
  m.sheet(RINGS.length, AROUND, point, (i, j) => (bare(i, j) ? "skin" : "brow"), () => [B.head, B.head, 0],
    // a brow point's tone is how thin the hair is there (1: the skin showing) and the face's own shade under it
    (i, j) => {
      point(i, j, tmp);
      const [fl, sh] = faceTone(tmp);
      return bare(i, j) ? [fl, sh] : [1 - density(i, j), sh];
    },
    (i, j, gr) => {
      const { a, up } = local(i, j), [, tall] = at(clamp01(a)), phi = lerp(1.35, 0.25, smooth(0, 0.3, a)) - 0.2 * smooth(0.7, 1, a);
      const u = a * len * hs, v = (up * tall * hs) / 2, c = Math.cos(phi), sn = Math.sin(phi);
      // across the hairs in x, along them in y (the strands are drawn long in y): finer and shorter than the scalp's, a centimetre
      gr.set((u * sn - v * c) * 1.5, (u * c + v * sn) * 4, 0);
    }, normal);
}

/**
 * The nose, a piece of its own on the face (the skull's points are too far apart to model one in): a narrow bridge from
 * the brow, a tip that rounds under, a wing on each side and two nostrils under it. `surf(y, x)` is how far forward the
 * face is there (head scale 1); each ring's back sits deep in the face, so its sides meet the skin at a slope, not a step.
 * Its length runs from `NASION` to `tip` and its depth is the canon's (`NOSE_OUT`, or a cast nose's: `k`). Its top dives under the skin of the
 * brow, and its wings' tops under the cheeks, and up there it takes the face's own tone, so no seam shows where they meet.
 */
function nose(m: Builder, X: (v: number) => number, Y: (v: number) => number, hs: number, tip: number, nw: number, k: number, cast: Required<Cast>,
  surf: (y: number, x: number) => number, faceTone: (p: THREE.Vector3) => [number, number]) {
  const len = NASION - tip, ball = 1 + cast.noseTip, hump = 1 + cast.noseHump;
  // [y, half-width, how far it stands off the face], down the ridge from the tip, up the bridge to between the eyes,
  // and on under the skin of the brow
  // Round 23: the bridge is broader all the way up (it had been 1.2 cm across at its middle, a blade). A tip that rounds
  // under in more rings tilts the nostrils to face forward, and two judges read them as a hole under a beak
  const RIDGE: [number, number, number][] = [[tip - 0.002, 0.0098 * ball, 0.0205 * k], [tip + 0.002, 0.0108 * ball, 0.0235 * k],
    [tip + 0.16 * len, 0.0090 * (1 + 0.6 * cast.noseTip), 0.0205 * k], [tip + 0.43 * len, 0.0076, 0.0142 * k * hump], [tip + 0.73 * len, 0.0070, 0.0074 * k * hump], [NASION - 0.006, 0.0068, 0.0022],
    [NASION + 0.002, 0.0074, -0.0004], [NASION + 0.012, 0.0095, -0.0035]];
  const ring = ([y, w, out]: [number, number, number], x = 0): Ctl => {
    const wide = lerp(1, nw, smooth(-0.02, tip, y)), face = surf(y, x);
    return { y: Y(y), x: X(x), w: X(w * wide), f: face + X(out), b: face - X(1.6 * Math.max(0, out) + 0.004) };
  };
  const front = surf(tip, 0) + X(0.0235 * k);
  const flush = (p: THREE.Vector3) => smooth(Y(tip + 0.025), Y(tip), p.y) * 0.75;
  // 0 low on the nose, 1 where it meets the face: there its tone is the face's
  const blend = (own: [number, number], p: THREE.Vector3, from: number, to: number): [number, number] => {
    const t = smooth(Y(from), Y(to), p.y), f = faceTone(p);
    return [lerp(own[0], f[0], t), lerp(own[1], f[1], t)];
  };
  m.tube(RIDGE.map((r) => ring(r)), {
    // twelve rings whatever its length, so every face of a build has the same number of points
    seg: 16, step: X(NASION + 0.014 - tip) / 12, capBottom: X(0.0075), front: 0.5, skin: B.head,
    // the nostrils: two dark ovals under the tip, either side of the skin between them (round 23: bigger, darker
    // teardrops read to two judges as a pinched, beak-like tip with a hole under it)
    slot: (y, p) => {
      if (y > Y(tip - 0.0025)) return "skin";
      const nx = (Math.abs(p.x) / hs - 0.0047 * nw) / (0.0022 * nw), nz = ((front - p.z) / hs - 0.011 * k) / (0.0052 * k);
      return nx * nx + nz * nz < 1 ? "pupil" : "skin";
    },
    // the sides of the ridge turn from the light; the underside is in shadow, and a crease runs round each wing's top
    tone: (p, y) => {
      const ax = Math.abs(p.x) / hs;
      const crease = 0.3 * gauss(ax - 0.0088 * nw, 0.0012) * smooth(Y(tip - 0.002), Y(tip + 0.002), p.y) * smooth(Y(tip + 0.011), Y(tip + 0.006), p.y);
      const side = 0.3 * smooth(0.0025, 0.008, ax) * smooth(Y(tip), Y(tip + 0.012), p.y);
      return blend([flush(p), y < Y(tip - 0.002) ? 0.55 : Math.max(side, crease)], p, NASION - 0.3 * len, NASION);
    },
  });
  // the wings: a teardrop each side, broad and round at the bottom, leaning in to the ridge as it narrows upward, its
  // top under the cheek
  for (const s of [-1, 1]) {
    // Round 23: thinner, tucked in against the tip and set higher, so the skin between the nostrils is the lowest point
    // and tip and wings read as one base, not three balls side by side (a pig-nose to a judge); less flushed than the tip
    const WING: [number, number, number, number][] = [[tip - 0.0005, 0.0040, 0.0080 * k, 0.0104], [tip + 0.0045, 0.0046, 0.0100 * k, 0.0106], [tip + 0.0130, 0.0026, -0.0010, 0.0078]];
    m.tube(WING.map(([y, w, out, x]) => ring([y, w, out], x * nw * s)), {
      seg: 10, step: X(0.004), capBottom: X(0.0025), capTop: X(0.004), skin: B.head, slot: "skin",
      tone: (p) => blend([0.35 * flush(p), 0.3 * smooth(Y(tip + 0.002), Y(tip - 0.005), p.y)], p, tip + 0.003, tip + 0.009),
    });
  }
}

/**
 * The mouth, built as the lids are: rings of its own fine points round the line where the lips meet, from just inside
 * it out to where it goes under the face. Each point lies on the face (`surf`, plus back the dent the skull has there)
 * at the height `lipH` gives it, so the lips, the philtrum, the corners and the groove over the chin are one surface
 * with no edge; the outer rings dive gently under the skin and take the face's own tone, so no line shows there either.
 * The red of the lips (a cupid's bow over a fuller lower lip, sized by the canon) ends on one ring laid along its border,
 * and takes the face's shade, darker where the lips meet and in the corners, with its own flush and a wet sheen.
 * Round 19: the lips part along a dark line (about 2.5 mm open in the middle, closing to the corners: it had been
 * 0.6 mm, a seam the sheen washed out), each corner is a small pit in shade, and the red is duskier (less flush, a
 * little shade all over) with a quarter of its old sheen. It had read as a glossy salmon slab pasted on the face.
 */
function mouth(m: Builder, X: (v: number) => number, Y: (v: number) => number, hs: number, MY: number, MW: number, plump: number, cast: Required<Cast>,
  dent: (x: number, v: number) => number, surf: (y: number, x: number) => number, faceTone: (p: THREE.Vector3) => [number, number]) {
  const cw = (x: number) => Math.sqrt(Math.max(0, 1 - (x / MW) ** 2));
  const UPPER = CANON_CM.lsSto * CM * plump, LOWER = CANON_CM.stoLi * CM * plump, PEAK = (CANON_CM.cphCph / 2) * CM;
  // The top of the upper lip's red: the cupid's bow. Up from a dip under the philtrum to a peak each side, where the
  // philtrum's ridges come down, then down and out to the corner, staying full most of the way.
  const top = (x: number) => {
    const ax = Math.abs(x);
    if (ax < PEAK) return UPPER * (0.72 + 0.28 * smooth(0, PEAK, ax));
    return UPPER * Math.sin((Math.PI / 2) * clamp01((MW - ax) / (MW - PEAK))) ** 1.15;
  };
  // the bottom of the lower lip's red: fuller than the upper and flatter along its bottom
  const bottom = (x: number) => -LOWER * Math.max(0, 1 - Math.abs(x / MW) ** 2.4) ** 0.8;
  /** How far the mouth stands off the face (not counting the dent), head scale 1. */
  const lipH = (x: number, v: number) => {
    const ax = Math.abs(x), c = cw(x), ub = top(x), lb = bottom(x);
    let h = 0.0064 * plump * c ** 0.8 * gauss(v - 0.55 * ub, 0.42 * ub + 0.0004);                        // the upper lip
    h += 0.0012 * gauss(x, 0.0045) * gauss(v - 0.3 * UPPER, 0.25 * UPPER);                             // its tubercle, in the middle
    h += 0.0096 * plump * c ** 0.7 * gauss(v - 0.56 * lb, -0.4 * lb + 0.0004);                          // the lower one, fuller
    h += 0.0011 * c * gauss(v - ub, 0.0009);                                                           // the white roll along the border
    h -= 0.0017 * c * gauss(v, 0.0008);                                                                // where they meet, rolling in
    h += 0.0012 * gauss(x, 0.018) * smooth(0.016, 0.006, v) * smooth(-0.001, 0.004, v);                // the upper lip's skin, over the teeth
    // the philtrum: two ridges from the bow's peaks up to the nose, closer together at the top, and the groove between
    const rise = clamp01((v - ub) / (0.012)), ridge = lerp(PEAK, 0.65 * PEAK, rise);
    const philtrum = smooth(ub - 0.001, ub + 0.0015, v) * smooth(0.0175, 0.0125, v);
    h += philtrum * (0.0019 * gauss(ax - ridge, 0.0014) - 0.0012 * gauss(x, 0.0022));
    h += 0.0008 * gauss(ax - MW - 0.0045, 0.003) * gauss(v, 0.0045);                                   // the cheek round each corner, so it tucks in
    h -= 0.0013 * gauss(ax - MW, 0.0022) * gauss(v, 0.0024);                                           // and the corner itself, a pit
    h -= 0.0019 * gauss(x, 0.016) * gauss(v + LOWER + 0.0045, 0.0035);                                 // the groove over the chin, a shadow under the lip
    return h;
  };
  // Around each ring the points crowd toward the middle (the power over 1), where the bow's dip and the philtrum's
  // groove are narrower than the corners: at 0.85 they were 3 mm apart there, wider than the dip.
  const RINGS = [-0.12, 0, 0.03, 0.07, 0.12, 0.18, 0.25, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.88, 0.94, 1], AROUND = 72;
  // Inside the red the rings run along its border, and one ring lies on it (RU over the line, RD under it), so the red
  // ends on a line that follows the bow instead of stepping from ring to ring. Out from there they open to the face.
  const UP = 0.018, DOWN = 0.025, SIDE = 0.013, RU = 0.4, RD = 0.32;
  const flat = (i: number, j: number) => {
    const th = (j / AROUND) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th), rho = Math.max(0, RINGS[i]!), up = sn > 0;
    const x = Math.sign(c) * Math.abs(c) ** 1.25 * (MW + SIDE * rho);
    const edge = up ? top(x) : bottom(x), R = up ? RU : RD, out = sn * (up ? UP : DOWN);
    const v = sn * (i === 0 ? 0.0001 : i === 1 ? 0.0003 + 0.0009 * cw(x) ** 0.6 : 0.0003) + (rho <= R ? edge * (rho / R) : lerp(edge, up ? Math.max(out, edge) : Math.min(out, edge), (rho - R) / (1 - R)));
    return [x, v, RINGS[i]!, rho <= (up ? RU : RD) && Math.abs(x) < MW, up] as const;
  };
  // Open, the lips part: the upper one up a little, the lower one down more, both whole; the skin round them closes up.
  const gapUp = 0.3 * cast.open * CM, gapDown = 0.7 * cast.open * CM;
  const parted = (x: number, v: number, rho: number, up: boolean) => (cast.open ? v + (up ? gapUp : -gapDown) * cw(x) ** 0.8 * smooth(1, up ? RU : RD, rho) : v);
  const point = (i: number, j: number, out: THREE.Vector3) => {
    const [x, v, rho, , up] = flat(i, j), y = MY + parted(x, v, rho, up);
    // the lips stand out as far, in real millimetres, as before the face grew to the canon (`FS` further read as a pout)
    let z = surf(y, x) + X(dent(x, y - MY) + (lipH(x, v) / FS) * smooth(0.98, 0.7, rho) + 0.0002) - X(0.00015) * smooth(0.7, 1, rho);
    if (rho < 0) z = cast.open ? surf(y, x) + X(0.0012) : z - X(0.004);                                                                        // into the mouth
    out.set(X(x), Y(y), z);
  };
  const at = new THREE.Vector3();
  m.sheet(RINGS.length, AROUND, point,
    (i, j) => {
      if (i === 0) return "pupil";
      return flat(i, j)[3] ? "lips" : "skin";
    },
    () => [B.head, B.head, 0],
    // the lips flushed, darker where they meet and in the corners, the upper one (turned down, away from the light) a
    // little darker than the lower; out where the mouth meets the face it takes the face's tone
    (i, j) => {
      const [x, v, rho, red] = flat(i, j), ax = Math.abs(x);
      point(i, j, at);
      const [fl, sh] = faceTone(at), w = smooth(0.55, 0.85, rho);
      if (red) return [0.45, 0.25 + Math.max(sh, 1.3 * smooth(0.09, 0, rho)) + 0.28 * smooth(0, 0.002, v) + 0.45 * smooth(0.6 * MW, MW, ax)];
      // the philtrum's groove and the skin just under the nose a little in shade, and each corner's pit
      const groove = 0.18 * gauss(x, 0.0022) * smooth(top(x), top(x) + 0.003, v) * smooth(0.019, 0.012, v);
      const corner = 0.9 * gauss(ax - MW - 0.0008, 0.0022) * gauss(v, 0.002);
      return [lerp(Math.max(fl, 0.35), fl, w), lerp(Math.max(sh, 1.3 * smooth(0.09, 0, rho)), sh, w) + groove + corner];
    });
  // In an open mouth: the dark behind the lips, the upper teeth, one curved band under the upper lip, and a tongue out over the lower one.
  if (cast.open) m.sheet(4, 32, (i, j, p) => {
    const th = (j / 32) * Math.PI * 2, rho = [0.02, 0.4, 0.8, 1.04][i]!, x = Math.cos(th) * Math.min(0.999, rho) * MW, sn = Math.sin(th);
    const y = MY + Math.sign(sn) * (sn > 0 ? gapUp : gapDown) * cw(Math.cos(th) * MW) ** 0.8 * rho + (0.5 - rho / 2) * (gapUp - gapDown) * 0.5;
    p.set(X(x), Y(y), surf(y, x) + X(0.0012));
  }, "pupil", () => [B.head, B.head, 0]);
  if (cast.teeth) m.sheet(4, 32, (i, j, p) => {
    const th = (j / 32) * Math.PI * 2, rho = [0.02, 0.4, 0.8, 1][i]!, x = Math.cos(th) * rho * 0.86 * MW, tall = Math.min(0.62 * (gapUp + gapDown), 0.8 * CM) * cw(x) ** 0.8;
    const y = MY + (gapUp + 0.001) * cw(x) ** 0.8 - tall * (0.5 - 0.5 * Math.sign(Math.sin(th)) * Math.abs(Math.sin(th)) ** 0.5 * rho);
    p.set(X(x), Y(y), surf(y, x) + X(0.0026 - 0.0012 * rho * rho));
    // wet and white as an eye is: their grain is a spot on the white of one, clear of the iris and the lid's shade
  }, "eyeWhite", () => [B.head, B.head, 0], undefined, (_i, _j, g) => g.set(0.58, -1, 0));
  if (cast.tongue) {
    const root = MY - 0.25 * gapDown, len = 1.9 * CM, lie = surf(MY - gapDown, 0) + X(0.0105);
    m.tube([[0, 0.62, 0], [0.35, 0.8, 0.1], [0.7, 0.9, 0], [1, 1, -0.45]].map(([w, a, out]) => ({ y: Y(root - len * (1 - w!)), w: X(1.0 * CM * a!), f: lie + X(0.003 + 0.01 * out!), b: lie - X(0.006 - 0.01 * out!) })),
      { seg: 16, step: X(0.002), capBottom: X(0.005), front: 0.3, slot: "lips", skin: B.head, tone: (p) => [0.7, 0.35 * gauss(p.x / hs, 0.0012)] });
  }
}

function hat(m: Builder, d: Dims, kind: Hat, ctl: (grow?: number, lift?: number) => Ctl[]) {
  if (kind === "none") return;
  const hs = d.hs, eyeY = d.eye, z0 = d.headZ, Y = (v: number) => eyeY + v * hs, X = (v: number) => v * hs;
  const skull = ctl(), ring = (y: number, grow: number): Ctl => { const r = sample(skull, Y(y)); pad(r, grow * hs); return r; };
  const top = (y: number, grow: number, scale: number, rise = 0): Ctl => {
    // above the last skull ring the head is a dome: its radius at this height, then the hat's thickness
    const base = skull.at(-1)!, t = clamp01((y - 0.05) / CROWN), c = Math.sqrt(Math.max(0, 1 - t * t)) * scale;
    const zc = (base.f + base.b) / 2, zd = (base.f - base.b) / 2;
    return { y: Y(y + rise), w: base.w * c + grow * hs, f: zc + zd * c + grow * hs, b: zc - zd * c - grow * hs, p: 2 };
  };
  const on = { slot: "hat" as Slot, skin: B.head };
  if (kind === "beanie") {
    m.tube([ring(0.03, 0.013), ring(0.05, 0.014), top(0.058, 0.013, 1)], { seg: 24, step: X(0.01), ...on, slot: "hatDark" });
    m.tube([top(0.058, 0.009, 1), top(0.08, 0.009, 1), top(0.1, 0.01, 1, 0.004), top(0.112, 0.012, 0.9, 0.01)], { seg: 24, step: X(0.009), capTop: X(0.03), ...on });
    const pm = new THREE.Matrix4().makeTranslation(0, Y(0.158), z0 - X(0.006));
    m.tube([{ y: -X(0.012), w: X(0.02), f: X(0.02), b: -X(0.02) }, { y: X(0.012), w: X(0.02), f: X(0.02), b: -X(0.02) }], { seg: 10, step: X(0.012), capTop: X(0.012), capBottom: X(0.012), m: pm, slot: "trim", skin: B.head });
    return;
  }
  if (kind === "cap") {
    m.tube([ring(0.036, 0.006), top(0.058, 0.006, 1), top(0.09, 0.007, 1), top(0.108, 0.008, 0.92, 0.004)], { seg: 24, step: X(0.01), capTop: X(0.024), ...on });
    // the bill: a flat tongue out over the brow
    const bm = new THREE.Matrix4().makeTranslation(0, Y(0.038), z0 + X(0.088)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 + 0.16));
    m.tube([{ y: -X(0.012), w: X(0.074), f: X(0.004), b: -X(0.003), p: 2 }, { y: X(0.03), w: X(0.07), f: X(0.004), b: -X(0.002), p: 2 }, { y: X(0.062), w: X(0.052), f: X(0.004), b: -X(0.001), p: 2 }],
      { seg: 14, step: X(0.015), capTop: X(0.014), m: bm, slot: "hatDark", skin: B.head });
    return;
  }
  if (kind === "bucket") {
    m.tube([ring(0.034, 0.006), top(0.058, 0.006, 1), top(0.085, 0.008, 1), top(0.098, 0.014, 0.97, 0.004)], { seg: 24, step: X(0.01), capTop: X(0.012), ...on });
    // the brim slopes down and out
    const brim = (y: number, grow: number): Ctl => ring(y, grow);
    m.tube([brim(0.006, 0.062), brim(0.01, 0.06), brim(0.038, 0.01)], { seg: 24, step: X(0.012), ...on, slot: "hatDark" });
    return;
  }
  // The campaign hat: a stiff flat brim, a band, and a tall crown pinched in at four points.
  m.tube([ring(0.036, 0.085), ring(0.04, 0.088), ring(0.045, 0.085)], { seg: 28, step: X(0.004), ...on });
  m.tube([ring(0.04, 0.008), ring(0.062, 0.008)], { seg: 24, step: X(0.011), ...on, slot: "band" });
  m.tube([top(0.06, 0.007, 1), top(0.09, 0.009, 1.02), top(0.108, 0.02, 0.96, 0.02), top(0.11, 0.02, 0.8, 0.045)], {
    seg: 24, step: X(0.009), capTop: X(0.022), ...on,
    bump: (p, ang, y) => {
      const up = smooth(0.085, 0.16, (y - eyeY) / hs), pinch = Math.cos(2 * ang) ** 2;       // four dents, between front, back and sides
      p.x *= 1 - 0.3 * up * pinch; p.z = z0 + (p.z - z0) * (1 - 0.3 * up * pinch);
    },
  });
}

/** A day pack on the back, a bedroll under it, straps over the shoulders. */
function pack(m: Builder, d: Dims, over: number, chestZ: (x: number, y: number) => number) {
  const k = d.k, t = d.torso, back = Math.min(t.chest.b, t.armpit.b) - over;
  const P = (y: number, w: number, deep: number, p = 3.4): Ctl => ({ y, w: w * k, f: back + 0.012, b: back - deep * k, p });
  m.tube([P(t.waist.y - 0.02 * k, 0.118, 0.1), P(t.ribs.y, 0.13, 0.135), P(t.armpit.y, 0.128, 0.125), P(t.shoulder.y + 0.01 * k, 0.11, 0.09)],
    { seg: 14, step: 0.04 * k, capTop: 0.03 * k, capBottom: 0.02 * k, slot: (y) => (y > t.armpit.y + 0.01 * k ? "packDark" : "pack"), skin: B.chest });
  m.tube([P(t.ribs.y - 0.05 * k, 0.085, 0.165), P(t.ribs.y + 0.06 * k, 0.085, 0.165)], { seg: 10, step: 0.05 * k, capTop: 0.012 * k, capBottom: 0.012 * k, slot: "packDark", skin: B.chest });
  // the bedroll, across the bottom
  const rm = new THREE.Matrix4().makeTranslation(0, t.waist.y - 0.06 * k, back - 0.06 * k).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
  m.tube([{ y: -0.15 * k, w: 0.052 * k, f: 0.052 * k, b: -0.052 * k }, { y: 0.15 * k, w: 0.052 * k, f: 0.052 * k, b: -0.052 * k }], { seg: 12, step: 0.1 * k, capTop: 0.006, capBottom: 0.006, m: rm, slot: "roll", skin: B.spine });
  // Straps: a band from the top of the pack, over the shoulder and down the chest to the bottom of the pack.
  for (const s of [-1, 1]) {
    const x = (t.trap.w + 0.02 * k) * s, lo = t.ribs.y - 0.03 * k, hi = t.shoulder.y - 0.004 * k;
    const pts: V3[] = [[x * 1.2, lo - 0.03 * k, chestZ(x, lo) * 0.4], ...Array.from({ length: 7 }, (_, i): V3 => { const y = lerp(lo, hi, i / 6); return [x, y, chestZ(x, y)]; }),
      [x, t.shoulder.y + 0.026 * k + over, 0.012 * k], [x, t.shoulder.y + 0.014 * k + over, -0.06 * k], [x, t.armpit.y, back + 0.012]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = new THREE.Vector3(...pts[i]!), c = new THREE.Vector3(...pts[i + 1]!), len = a.distanceTo(c);
      const sm = new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1));
      m.tube([{ y: -len / 2 - 0.006, w: 0.017 * k, f: 0.006, b: -0.006, p: 4 }, { y: len / 2 + 0.006, w: 0.017 * k, f: 0.006, b: -0.006, p: 4 }], { seg: 6, step: len, m: sm, slot: "strap", skin: B.chest });
    }
  }
}

/** On the belt: a radio on the right hip with its aerial, a pouch on the left, a buckle. */
function dutyBelt(m: Builder, d: Dims, y: number) {
  const k = d.k, w = d.torso.crest.w + 0.012;
  const box = (x: number, yy: number, z: number, sx: number, sy: number, sz: number, slot: Slot) => m.tube(
    [{ y: -sy / 2, w: sx / 2, f: sz / 2, b: -sz / 2, p: 6 }, { y: sy / 2, w: sx / 2, f: sz / 2, b: -sz / 2, p: 6 }],
    { seg: 8, step: sy, m: new THREE.Matrix4().makeTranslation(x, yy, z), slot, skin: B.hips });
  box(-w - 0.012 * k, y + 0.01 * k, -0.01, 0.03 * k, 0.095 * k, 0.05 * k, "kit");
  box(-w - 0.012 * k, y + 0.1 * k, -0.025, 0.008 * k, 0.09 * k, 0.008 * k, "kit");
  box(w + 0.012 * k, y - 0.012 * k, 0, 0.034 * k, 0.07 * k, 0.075 * k, "band");
  box(0, y, d.torso.crest.f + 0.014, 0.06 * k, 0.045 * k, 0.012 * k, "metal");
}

/** A flashlight in the right hand, along the forearm; its lens is the `glow` slot. */
function torch(m: Builder, d: Dims, wrist: number, az: number) {
  const k = d.k, x = -d.shoulderX - 0.004 * k, tm = new THREE.Matrix4().makeTranslation(x, wrist - 0.07 * k, az + 0.03 * k);
  const c = (y: number, r: number): Ctl => ({ y: y * k, w: r * k, f: r * k, b: -r * k });
  m.tube([c(-0.2, 0.031), c(-0.165, 0.031), c(-0.13, 0.02), c(0.07, 0.02)], { seg: 10, step: 0.03 * k, m: tm, slot: "kit", skin: B.handR });
  m.tube([c(-0.206, 0.027), c(-0.2, 0.027)], { seg: 10, step: 0.01, m: tm, slot: "glow", skin: B.handR });
}

// ---- the figure: mesh, bones, and the walk --------------------------------------------------------------------------

/** How the figure is moving this frame. */
export interface Move {
  /** Ground speed, m/s. */
  speed: number;
  /** Which way it travels, radians from the way it faces: 0 ahead, pi/2 to its left, pi backwards. */
  heading?: number;
  /** Crouched: true or false, or how far (0 to 1). */
  crouch?: boolean | number;
  /** Looking up (+) or down (-), radians. */
  pitch?: number;
  /** Holds the right forearm out ahead (a flashlight shines that way). */
  aim?: boolean;
  /** Sat on the ground, out of the game. */
  down?: boolean;
}

export interface Human {
  /** Feet at its origin. Holds the mesh and the bones. */
  root: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bones: Record<BoneName, THREE.Bone>;
  /** Standing height, metres (hair and hats not counted). */
  height: number;
  /** The base of the skull after the last pose, in the figure's own space: a name tag sits above it. */
  headAt: THREE.Vector3;
  pose(move: Move, dt: number): void;
  /** Where in the stride it is, 0 to 1 (one step with each foot); with a number, puts it there (a still for a picture or a test). */
  stride(at?: number): number;
  /** Repaints it: the mesh is shared, the colours are this figure's. */
  paint(palette: Palette): void;
  dispose(): void;
}

const meshes = new Map<string, { geo: THREE.BufferGeometry; dims: Dims }>();
/**
 * One material for the whole figure. What a point is made of (the `surface` attribute) changes how it's lit:
 * - skin is mottled (blotches a few centimetres across, pores under a millimetre), smoother than cloth where the pores
 *   aren't, and glows warm at its edges where light gets into it and back out. It changes by zone (the `zone`
 *   attribute, from `skinZones`): finer on the lids, the cheeks and the lips, larger pores on the nose and the chin,
 *   and a soft oily sheen on the forehead and the nose;
 * - eyes are wet, so they catch a highlight; the iris is fibres running out from the pupil, darkest at its rim (the
 *   limbus), the pupil a soft dark hole in it, and the upper lid and its lashes shade the top of the ball;
 * - hair has strands: streaks that run the way it falls. Where it thins (the hairline) only some strands are kept, the
 *   rest cut out, so the skin shows between them and the edge is a fringe of hairs, not a line;
 * - cloth has a weave.
 * The patterns are worked out from where the point is on the body at rest, so they stay put as it moves.
 */
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
material.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute float surface;\nvarying float vSurface;\nvarying vec3 vRest;\nattribute vec3 grain;\nvarying vec3 vGrain;\nattribute vec3 zone;\nvarying vec3 vZone;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = surface;\nvRest = position;\nvGrain = grain;\nvZone = zone;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>
varying float vSurface;
varying vec3 vRest;
varying vec3 vGrain;
varying vec3 vZone;
float hHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hHash(i), hHash(i + vec3(1, 0, 0)), f.x), mix(hHash(i + vec3(0, 1, 0)), hHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hHash(i + vec3(0, 0, 1)), hHash(i + vec3(1, 0, 1)), f.x), mix(hHash(i + vec3(0, 1, 1)), hHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float hSkin, hEye, hHair, hCloth, hPore, hOil;`)
    .replace("#include <color_fragment>", `#include <color_fragment>
// at a multisampled edge the vertex colour is read a hair outside its triangle and can land below zero: the painted
// look takes a root of it, and one pixel that is not a number goes through a bloom as a black screen (#8286)
diffuseColor.rgb = max(diffuseColor.rgb, 0.0);
hSkin = 1.0 - smoothstep(0.0, 0.5, abs(vSurface - 1.0));
hEye = 1.0 - smoothstep(0.0, 0.5, abs(vSurface - 3.0));
hHair = 1.0 - smoothstep(0.0, 0.5, abs(vSurface - 2.0));
hCloth = 1.0 - smoothstep(0.0, 0.5, vSurface);
// a pattern finer than a pixel would only shimmer: fade each one out as the figure gets far away
float hPx = length(fwidth(vRest));
float hFine = 1.0 - smoothstep(0.25, 0.9, hPx * 1300.0), hMid = 1.0 - smoothstep(0.25, 0.9, hPx * 500.0);
float hBlotch = hNoise(vRest * 38.0) * 0.5 + hNoise(vRest * 110.0) * 0.3 + hNoise(vRest * 300.0) * 0.2 * hMid;
// Pores are pits in a fine grain. Their size and depth go by zone (see skinZones): small and shallow on the lids, the
// cheeks and the lips, larger and deeper on the nose and the chin. The grain is gentler where the skin is fine.
float hZFine = vZone.x, hZCoarse = vZone.y;
float hMicro = hNoise(vRest * 2600.0) * 0.5 + hNoise(vRest.yzx * 4100.0) * 0.5;
float hPf = mix(1900.0, 1150.0, hZCoarse) * mix(1.0, 1.35, hZFine);
float hPit = smoothstep(0.22, 0.08, hNoise(vRest * hPf) * 0.65 + hNoise(vRest.zxy * hPf * 1.7 + 7.3) * 0.35);
hPore = mix(0.5, 0.5 + (hMicro - 0.5) * mix(0.55, 0.22, hZFine) - hPit * mix(0.32, 0.6, hZCoarse) * (1.0 - 0.8 * hZFine), hFine);
// the T-zone's oil, in patches
hOil = vZone.z * (0.65 + 0.35 * hNoise(vRest * 70.0));
// a few freckles and moles: rare dark specks (rarer since the skin got smoother: more of them read as stains)
float hSpeck = smoothstep(0.74, 0.84, hNoise(vRest * 610.0) * hNoise(vRest.zxy * 470.0 + 3.1) * 1.7) * hMid;
// skin: blotches that shift it redder or paler, and pores that speckle it
diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0 + (hBlotch - 0.5) * 0.12, 1.0 + (hBlotch - 0.5) * 0.4, 1.0 + (hBlotch - 0.5) * 0.46) * (0.96 + hMicro * 0.06 * hFine - hPit * 0.05 * hFine) * (1.0 - 0.1 * hSpeck), hSkin);
// hair: strands, long the way it grows (its grain is round the head in x and z, and up from the hairline in y)
float hStrand = mix(0.5, hNoise(vGrain * vec3(520.0, 28.0, 520.0)), hMid) * 0.65 + hNoise(vGrain * vec3(160.0, 9.0, 160.0)) * 0.35;
diffuseColor.rgb *= mix(1.0, 0.78 + hStrand * 0.45, hHair);
// where hair thins (vZone.x on hair, 1 at its edge) it is single strands, under a millimetre across and of every length,
// with skin between: keep a strand only where it is thick enough to have one there. Far off it is a soft line.
float hCover = mix(0.5, hNoise(vGrain * vec3(3200.0, 80.0, 3200.0)) * 0.6 + hNoise(vGrain * vec3(1100.0, 30.0, 1100.0)) * 0.4, hMid);
if (hHair > 0.5 && hCover * 1.3 < vZone.x) discard;
// cloth: a weave
float hWeave = mix(0.5, hNoise(vRest * 900.0), hFine);
diffuseColor.rgb *= mix(1.0, 0.9 + 0.14 * hWeave + 0.08 * hNoise(vRest * 45.0), hCloth);
// eyes: the grain is the point on its own ball (radius 1), y out along the gaze and -z up. The iris is the front 0.5
// of it across: fibres that run out from the pupil, a paler ring round the pupil, darker out to its rim, and a dark
// soft ring where it meets the white (the limbus). The pupil is a soft dark hole, not a disc with an edge. The white
// is a touch greyer and pinker toward the corners, and the top of the ball sits in the upper lid's and lashes' shade.
float hRho = length(vGrain.xz), hUp = -vGrain.z;
vec2 hDir = vGrain.xz / max(hRho, 0.001);
float hFib = hNoise(vec3(hDir * 34.0, hRho * 7.0)) * 0.6 + hNoise(vec3(hDir * 95.0, hRho * 16.0 + 5.0)) * 0.4;
float hIris = (1.0 - smoothstep(0.46, 0.52, hRho)) * step(0.0, vGrain.y);
vec3 hEyeCol = diffuseColor.rgb * mix(1.0, (0.62 + 0.7 * hFib) * mix(1.25, 0.6, smoothstep(0.22, 0.5, hRho)) + 0.35 * exp(-pow((hRho - 0.25) / 0.04, 2.0)), hIris);
hEyeCol *= 1.0 - 0.6 * exp(-pow((hRho - 0.5) / 0.035, 2.0));
hEyeCol *= mix(0.08, 1.0, smoothstep(0.1, 0.19, hRho));
hEyeCol *= mix(vec3(1.0), vec3(0.93, 0.84, 0.82), smoothstep(0.6, 0.95, hRho) * (1.0 - hIris));
hEyeCol *= 1.0 - 0.6 * smoothstep(0.05, 0.38, hUp) - 0.2 * smoothstep(-0.15, -0.36, hUp);
diffuseColor.rgb = mix(diffuseColor.rgb, hEyeCol, hEye);`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
// Pores, strands and the weave are bumps too: tilt the surface by their slope, so a highlight breaks up on them. Each
// pattern's own slope is weighed by how much of that surface the point is, so where one surface gives way to another
// (a brow thinning out onto the skin) the weights' change is no slope of its own, and draws no line.
vec2 hPoreD = vec2(dFdx(hPore), dFdy(hPore)), hStrandD = vec2(dFdx(hStrand), dFdy(hStrand)), hWeaveD = vec2(dFdx(hWeave), dFdy(hWeave));
vec2 hSlope = hSkin * hPoreD * 0.00035 + hHair * hStrandD * 0.0012 + hCloth * hWeaveD * 0.0004;
vec3 hDx = dFdx(-vViewPosition), hDy = dFdy(-vViewPosition);
vec3 hR1 = cross(hDy, normal), hR2 = cross(normal, hDx);
float hDet = dot(hDx, hR1);
normal = normalize(abs(hDet) * normal - sign(hDet) * (hSlope.x * hR1 + hSlope.y * hR2));`)
    .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.47 + hPore * 0.16 + hBlotch * 0.08 + 0.04 * hZFine - 0.3 * hOil, hSkin);
roughnessFactor = mix(roughnessFactor, 0.06, hEye);
roughnessFactor = mix(roughnessFactor, 0.42 + hStrand * 0.3, hHair);`)
    .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
// light that goes into skin comes back out red, most where the surface turns away from the eye
float hRim = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 2.2);
reflectedLight.indirectDiffuse += hSkin * hRim * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * vec3(0.75, 0.2, 0.1);
// a wet eye always holds a small bright window of the sky, up and to one side, and a sheen where it turns away
float hGlint = pow(saturate(dot(reflect(-geometryViewDir, normal), normalize(vec3(-0.3, 0.42, 0.86)))), 220.0);
reflectedLight.directSpecular += hEye * (hGlint * 2.2 + 0.12 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0)) * vec3(1.0, 0.98, 0.95);`);
};

/** The painted look's bands and its range of light (below), in GLSL: wants `pBrush`, `hSkin`, `hHair`, `hEye` and `hOil`. */
const BANDS = `
const vec3 pY = vec3(0.299, 0.587, 0.114);
// smoothing at a figure's edge can carry a colour just below zero, and a root or power of that is one broken pixel, which
// the studio's glow spreads into a black block: so colour and light stop at zero
vec3 pBase = max(diffuseColor.rgb, vec3(0.0));
float pD = max(dot(reflectedLight.directDiffuse, pY), 0.0), pI = max(dot(reflectedLight.indirectDiffuse, pY), 0.0);
float pS = pD / (pD + pI + 0.0001) + pBrush;
float pT = sqrt((pD + pI) / (dot(pBase, pY) + 0.001));
// skin's light, held between the least and the most this tone still shows its own colour in (pY0: how light the tone is)
float pY0 = max(dot(pBase, pY), 0.02), pDark = hSkin * (1.0 - smoothstep(0.02, 0.35, pY0)), pPale = hSkin * smoothstep(0.35, 0.7, pY0), pX = pT * sqrt(pT);
float pLow = 0.18 * mix(0.5, 0.8, pDark) * inversesqrt(pY0) / mix(0.41, 0.76, pDark), pHigh = (1.3 + 0.65 * pDark) * (0.76 + 0.5 * (1.0 - smoothstep(0.03, 0.13, pY0)) + 0.28 * pPale);
// the middle tones sit higher and the one below them lower, so neighbours stay apart in shade as well as in light
float pTan = smoothstep(0.4, 0.62, pY0), pUp = smoothstep(0.12, 0.33, pY0) * (1.0 - smoothstep(0.385, 0.545, pY0)), pDown = 0.1 * smoothstep(0.04, 0.1, pY0) * (1.0 - smoothstep(0.1, 0.2, pY0));
pLow *= 1.0 + 0.42 * pUp + 0.2 * pTan - pDown; pHigh *= 1.0 + 0.36 * pUp - pDown;
pT = mix(pT, mix(pLow, pHigh, pX / (1.0 + pX)) * smoothstep(0.0, 0.12, pT), hSkin);
// hair and brows stop brightening before they are as light as a dark skin, or the brows go from its face
pT = mix(pT, pT / sqrt(1.0 + pT * pT / 1.96), hHair);
vec3 pCol = mix(pBase * mix(vec3(0.44, 0.38, 0.66), vec3(0.86, 0.72, 0.94), pDark), pBase * 0.97, smoothstep(0.17, 0.23, pS));
// a dark face in flat shade has no nose or cheeks: there it darkens a little as it turns away, which draws them
pCol *= mix(1.0, 0.55 + 0.65 * pow(saturate(dot(geometryNormal, geometryViewDir)), 1.5), pDark * (1.0 - smoothstep(0.17, 0.3, pS)));
// tone mapping bleaches a pale skin as it brightens: its lit band is its own colour, stronger, and not a warmer one.
// Green and blue skins (pCool) it bleaches more, so they get more
float pCool = smoothstep(0.0, 0.12, max(pBase.g, pBase.b) - pBase.r);
pCol = mix(pCol, pBase * mix(vec3(1.2, 1.13, 1.02), (1.1 - 0.05 * pCool) * pow(pBase / pY0 + 0.001, vec3(smoothstep(0.5, 1.2, pT) * (1.0 + 0.8 * pCool))), pPale), smoothstep(0.52, 0.58, pS));
pCol = mix(pCol, pBase * vec3(1.12, 0.62, 0.52), hSkin * (smoothstep(0.12, 0.19, pS) - smoothstep(0.24, 0.34, pS)) * 0.8);
vec2 pC = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / 5.0;
pCol *= 1.0 - 0.3 * step(length(fract(pC) - 0.5), (1.0 - smoothstep(0.0, 0.2, pS)) * 0.45);
outgoingLight = pCol * pT + reflectedLight.directSpecular * (hEye + 0.3 * hSkin * hOil);
#include <opaque_fragment>`;
/**
 * The painted look: real shapes drawn like a comic, so a figure reads as a character and not a shop dummy. The same
 * surfaces as above (pores, eyes, hair, weave), then:
 * - the light falls in three flat bands, shade, middle and lit, by how much of it comes straight from a lamp, so the
 *   bands are the same in a dim room and a bright one; their edges are brushed, not ruled;
 * - shade goes cool violet, never black or grey, and lit goes a little warm;
 * - on skin, a warm red line where the light turns to shade (light that went into the skin and came back out);
 * - a halftone of dots in the deepest shade, fixed to the screen like print;
 * - an ink line round the figure (`ink`, below).
 * How bright the light on skin counts is held to a range (#8647): without one, the page's tone mapping turned the palest
 * skin white under strong lamps and the darkest black in a dim room. More light is still brighter, and no light is still
 * black. A darker skin's range sits higher and its shade is less deep, so its features have something to show against.
 * The eyes keep their wet glint and the T-zone a little shine.
 */
const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
const floors = new WeakMap<THREE.WebGLRenderer, THREE.Color>();
/** The light a room's floor throws back on the painted people this renderer draws, for a room without a light of its own
 *  for it (black, so none, until a room sets it). With only lamps overhead, all that faces down falls in the shade band
 *  at one hard edge across the face. A floor is wide: a cheek facing it gets all of this, an upright one half, the top
 *  of a head none. */
export function floorLight(renderer: THREE.WebGLRenderer): THREE.Color {
  let f = floors.get(renderer);
  if (!f) floors.set(renderer, (f = new THREE.Color(0, 0, 0)));
  return f;
}
painted.onBeforeCompile = (shader, renderer) => {
  shader.uniforms.floorLight = { value: floorLight(renderer) };
  shader.fragmentShader = "uniform vec3 floorLight;\n" + shader.fragmentShader.replace("#include <aomap_fragment>", `
reflectedLight.directDiffuse += floorLight * (0.5 - 0.5 * dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * BRDF_Lambert(diffuseColor.rgb);
#include <aomap_fragment>`);
  material.onBeforeCompile(shader, renderer);
  shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `float pBrush = hNoise(vRest * vec3(70.0, 240.0, 70.0)) * 0.16 - 0.08;${BANDS}`);
};
painted.customProgramCacheKey = () => "human-painted";
/** The painted look's skin on a material of your own (the studio's hands), so it matches the arm it is on in any light. */
export function paintedSkin(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `const float hSkin = 1.0, hHair = 0.0, hEye = 0.0, hOil = 0.3, pBrush = 0.0;${BANDS}`);
  };
  m.customProgramCacheKey = () => "painted-skin";
  return m;
}
/** The ink line: the figure again, pushed out along its normals by a couple of millimetres and drawn from behind. */
const ink = new THREE.MeshBasicMaterial({ color: "#1b1410", side: THREE.BackSide });
ink.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += objectNormal * 0.0022;");
};

/** Wears the painted look (see `painted`). Once per figure; its shape, bones, colours and walk stay its own. */
export function paintedLook(h: Human): void {
  h.mesh.material = painted;
  const line = new THREE.SkinnedMesh(h.mesh.geometry, ink);
  line.name = "ink";
  line.frustumCulled = false;
  line.bind(h.mesh.skeleton, h.mesh.bindMatrix);
  h.root.add(line);
}

/** What `human` is asked for before its colours: who, in what, with which face. */
export interface Ask { build: Build; outfit: Outfit; seed: number; /** What of the seed's face is set by hand, as in `human`. */ face?: Partial<Face> }
const faceFor = (a: Ask): Face => ({ ...faceOf(a.seed), ...a.face });
const keyOf = (b: Build, o: Outfit, f: Face) => JSON.stringify([b, o, f]);
const SHARED = ["position", "normal", "skinIndex", "skinWeight", "surface", "grain", "zone"] as const;
/** A sculpted body as plain numbers, to send from a worker to the page. */
export interface Body { ask: Ask; at: Record<(typeof SHARED)[number], { array: THREE.TypedArray; size: number }>; index: Uint32Array; slots: Uint8Array; tone: Float32Array }
/** Sculpts a body (about 70 ms) and returns its numbers: for a worker, so the page never waits for one. */
export function sculpt(ask: Ask): Body {
  const g = buildMesh(measure(ask.build), ask.build, ask.outfit, faceFor(ask)), at = {} as Body["at"];
  for (const n of SHARED) { const a = g.getAttribute(n); at[n] = { array: a.array, size: a.itemSize }; }
  return { ask, at, index: Uint32Array.from(g.getIndex()!.array), slots: g.userData.slots, tone: g.userData.tone };
}
/** Is the body `human` would use for this already sculpted? */
export const hasBody = (a: Ask) => meshes.has(keyOf(a.build, a.outfit, faceFor(a)));
/** Takes in a body sculpted elsewhere: the next `human` asked for the same uses it. */
export function keepBody(b: Body) {
  if (hasBody(b.ask)) return;
  const geo = new THREE.BufferGeometry();
  for (const n of SHARED) geo.setAttribute(n, new THREE.BufferAttribute(b.at[n].array, b.at[n].size));
  geo.setIndex(new THREE.BufferAttribute(b.index, 1));
  geo.userData.slots = b.slots; geo.userData.tone = b.tone;
  meshes.set(keyOf(b.ask.build, b.ask.outfit, faceFor(b.ask)), { geo, dims: measure(b.ask.build) });
}

/** A figure of this build in this outfit, standing at the origin. */
export function human(build: Build | BuildName, outfit: Outfit, palette: Palette = {}, seed = 1, face: Partial<Face> = {}): Human {
  const b = typeof build === "string" ? BUILDS[build] : build;
  // The seed picks the face and the eye colour; `face` and `palette.iris` override them.
  const f: Face = { ...faceOf(seed), ...face };
  palette = { iris: EYES[Math.floor(mulberry32(seed * 31 + 5)() * EYES.length)]!, ...palette };
  const key = keyOf(b, outfit, f);
  let made = meshes.get(key);
  if (!made) { const dims = measure(b); meshes.set(key, (made = { geo: buildMesh(dims, b, outfit, f), dims })); }
  const d = made.dims;
  // The mesh's shape, bones and weights are shared; its colours are its own.
  const geo = new THREE.BufferGeometry();
  for (const name of SHARED) geo.setAttribute(name, made.geo.getAttribute(name));
  geo.setIndex(made.geo.getIndex());
  const slots: Uint8Array = made.geo.userData.slots, tone: Float32Array = made.geo.userData.tone;
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(slots.length * 3), 3));

  const bones = {} as Record<BoneName, THREE.Bone>;
  for (const n of BONES) {
    const bone = (bones[n] = new THREE.Bone());
    bone.name = n;
    const p = PARENT[n], at = d.joints[n], from: V3 = p ? d.joints[p] : [0, 0, 0];
    bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    if (p) bones[p].add(bone);
  }
  const root = new THREE.Group();
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.castShadow = true;
  mesh.frustumCulled = false;       // its bounds are the rest pose's; a crouch or a stride leaves them
  root.add(bones.hips, mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(BONES.map((n) => bones[n])));
  const eye = palette.iris;
  const paint = (p: Palette) => {
    const col = geo.getAttribute("color") as THREE.BufferAttribute, c = new THREE.Color();
    const rgb = SLOTS.map((s) => { c.set(p[s] ?? (s === "iris" ? eye : undefined) ?? DEFAULT_PALETTE[s]); return [c.r, c.g, c.b] as const; });
    const skin = SLOTS.indexOf("skin"), hair = SLOTS.indexOf("hair"), brow = SLOTS.indexOf("brow"), lips = SLOTS.indexOf("lips"), [sr, sg, sb] = rgb[skin]!;
    for (let i = 0; i < slots.length; i++) {
      const [r, g, bl] = rgb[slots[i]!]!, flush = tone[i * 2]! * (slots[i] === lips ? 1 : 0.55), lit = 1 - 0.42 * tone[i * 2 + 1]!;
      // flushed skin (and the lips, which are skin and always flushed: their own red over any palette) keeps its red and loses green and blue; shaded skin goes darker and a little warmer
      if (slots[i] === skin || slots[i] === lips) col.setXYZ(i, r * lerp(1, 1.06, flush) * lit, g * lerp(1, 0.66, flush) * lit * lit, bl * lerp(1, 0.64, flush) * lit * lit);
      // thin hair is single strands (the shader cuts out the rest), a little paler where the light gets through them
      // and darker down in the crease between two locks, where the light doesn't reach
      else if (slots[i] === hair) { const th = tone[i * 2]! * 0.3, sh = 1 - 0.6 * tone[i * 2 + 1]!; col.setXYZ(i, lerp(r, sr * 0.9, th) * sh, lerp(g, sg * 0.88, th) * sh, lerp(bl, sb * 0.88, th) * sh); }
      // a thin brow is the skin under it, in the face's shade, so it has no outline (the lashes are solid: tone 0)
      else if (slots[i] === brow) { const th = tone[i * 2]!; col.setXYZ(i, lerp(r, sr * lit, th), lerp(g, sg * lit * lit, th), lerp(bl, sb * lit * lit, th)); }
      else col.setXYZ(i, r, g, bl);
    }
    col.needsUpdate = true;
  };
  paint(palette);
  const gait = new Gait(d, bones, seed);
  const me: Human = { root, mesh, bones, height: d.height, headAt: gait.headAt, paint, pose: (mv, dt) => gait.step(mv, dt),
    stride: (at) => (at === undefined ? gait.phase : (gait.phase = ((at % 1) + 1) % 1)), dispose: () => { geo.dispose(); mesh.skeleton.dispose(); } }; // the bones are a texture on the GPU
  me.pose({ speed: 0 }, 0);
  return me;
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e1 = new THREE.Euler();
const m1 = new THREE.Matrix4();
const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), t4 = new THREE.Vector3();

/** The turn that takes a limb hanging straight down (its hinge bending toward +z) to `dir`, bending toward `pole`. */
function limbTurn(out: THREE.Quaternion, dir: THREE.Vector3, pole: THREE.Vector3): THREE.Quaternion {
  const y = v3.copy(dir).negate().normalize();
  const x = v4.crossVectors(y, pole).normalize();
  const z = v2.crossVectors(x, y);
  return out.setFromRotationMatrix(m1.makeBasis(x, y, z));
}

/**
 * The walk. Everything is worked out in the figure's own space (feet at y 0, facing +z): where each foot is, then the
 * pelvis as high as the legs allow, then the knees by two-bone IK, then the spine, arms and head on top.
 */
class Gait {
  /** Where in the stride it is: 0 to 1 is one step with each foot. */
  phase: number;
  private speed = 0; private crouch = 0; private run = 0; private down = 0; private aim = 0; private t: number;
  private hx = 0; private hz = 1;
  // where the eyes are going, standing about: the head turns there fast, overshoots a little and settles
  private look = { yaw: 0, pitch: 0, vy: 0, vp: 0, toYaw: 0, toPitch: 0, next: 1 };
  private rng: () => number;
  private pelvisY: number;
  private foot = [new THREE.Vector3(), new THREE.Vector3()];
  private legLen: number;
  headAt = new THREE.Vector3();

  constructor(private d: Dims, private bones: Record<BoneName, THREE.Bone>, seed: number) {
    const r = mulberry32(seed);
    this.phase = r(); this.t = r() * 20;
    this.rng = r;
    this.pelvisY = d.hipY;
    this.legLen = d.thigh + d.shin;
  }

  step(mv: Move, dt: number) {
    const d = this.d, bn = this.bones, k = d.k;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate) || (dt === 0 ? 1 : 0);
    this.t += dt;
    this.speed += (Math.max(0, mv.speed) - this.speed) * ease(9);
    this.crouch += ((typeof mv.crouch === "number" ? clamp01(mv.crouch) : mv.crouch ? 1 : 0) - this.crouch) * ease(9);
    this.down += ((mv.down ? 1 : 0) - this.down) * ease(5);
    this.aim += ((mv.aim ? 1 : 0) - this.aim) * ease(8);
    const v = this.speed, c = Math.max(this.crouch, this.down), sit = this.down;
    this.run += (smooth(2.6, 3.8, v) * (1 - c) - this.run) * ease(6);
    const run = this.run;
    // Which way the feet travel: the heading, eased so a change of direction is a turn of the stride, not a snap.
    const head = mv.heading ?? 0;
    this.hx += (Math.sin(head) - this.hx) * ease(10); this.hz += (Math.cos(head) - this.hz) * ease(10);
    const hl = Math.hypot(this.hx, this.hz) || 1, dx = this.hx / hl, dz = this.hz / hl;
    const back = dz < -0.3 ? 1 : 0;

    // A stride (two steps) grows with the square root of speed, as people's do; a crouch shortens it.
    const stride = Math.max(0.05, d.height * 0.7 * Math.sqrt(v) * (1 - 0.3 * c) * (1 - 0.25 * back));
    const go = smooth(0.05, 0.5, v);                       // 0 standing, 1 walking
    if (v > 0.03) this.phase = (this.phase + (dt * v) / stride) % 1;
    const duty = lerp(0.62, 0.36, run);                    // how much of a stride a foot is down
    const reach = stride * duty;

    // ---- feet ----
    const stanceX = d.hipX * lerp(0.98, 0.6, go) + 0.05 * k * c + 0.04 * sit, toeOut = 0.12 + 0.1 * c;
    const heel = v1.set(0, 0, -0.055 * k), ball = v2.set(0, 0, 0.125 * k);
    const pitch: number[] = [0, 0], ankleUp = d.ankle;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, p = (this.phase + (i ? 0.5 : 0)) % 1;
      let along: number, lift = 0, th: number;
      const strike = -0.32 * go * (1 - c) * (1 - back), off = lerp(0.95, 1.1, run) * go * (1 - 0.4 * c) * (1 - 0.6 * back);
      if (p < duty) {
        const u = p / duty;
        along = reach * (0.5 - u);
        th = u < 0.14 ? strike * (1 - u / 0.14) : u > 0.5 ? off * ((u - 0.5) / 0.5) ** 1.5 : 0;
      } else {
        const w = (p - duty) / (1 - duty), e = w * w * (3 - 2 * w);
        along = reach * (e - 0.5);
        lift = go * lerp(0.05 + 0.03 * c, 0.16, run) * k * Math.sin(Math.PI * Math.pow(w, 0.75)) + run * 0.12 * k * Math.sin(Math.PI * w) ** 2;
        th = lerp(off, strike, smooth(0.1, 0.95, w)) + run * 0.5 * Math.sin(Math.PI * w);
      }
      // a crouch is staggered: one foot ahead of the other
      const stagger = (c * 0.09 + sit * 0.1) * k * -s;
      const f = this.foot[i]!;
      const behind = 0.09 * reach * (1 - back);
      f.set(s * stanceX + dx * along, lift, dz * (along - behind) + stagger + 0.02 * k - 0.04 * k * run);
      // the ankle: the foot turns about its heel when the toes are up, about the ball when the heel is
      const piv = th > 0 ? ball : heel, cs = Math.cos(th), sn = Math.sin(th);
      f.z += piv.z + ankleUp * sn - piv.z * cs;
      f.y = lift + ankleUp * cs + piv.z * sn;
      pitch[i] = th;
    }

    // ---- pelvis ----
    const sway = Math.sin(this.phase * Math.PI * 2), lead = Math.cos(this.phase * Math.PI * 2), fwd = dz >= -0.2 ? 1 : -1;
    const drop = (0.44 * c + 0.2 * sit) * this.legLen;
    let py = d.hipY - 0.001 * k - drop + run * 0.035 * k * Math.sin(this.phase * Math.PI * 4 + 2.45);
    const lean = 0.03 + 0.1 * run + 0.42 * c - 0.2 * sit + 0.02 * go;
    // Standing, nobody is still: the weight drifts from foot to foot, slowly, the hips tipping over the foot that takes it.
    const still = (1 - go) * (1 - c), shift = Math.sin(this.t * 0.33) * still;
    const px = -sway * 0.022 * k * go * (1 - run) + shift * 0.018 * k, pz = (0.02 + 0.1 * c - 0.14 * sit) * k;
    const yaw = lead * 0.07 * go * fwd * (1 + run), roll = -sway * 0.035 * go * (1 - c) + shift * 0.025;
    // as high as both legs allow, a little short of straight (a soft minimum, so the two arcs meet without a corner)
    const max = this.legLen * 0.9985;
    let soft = 0, hard = Infinity;
    for (let i = 0; i < 2; i++) {
      const f = this.foot[i]!, s = i ? 1 : -1;
      const h2 = max * max - (f.x - (px + s * d.hipX)) ** 2 - (f.z - pz) ** 2;
      const top = f.y + Math.sqrt(Math.max(0.01, h2));
      hard = Math.min(hard, top); soft += Math.exp(-90 * (top - d.hipY));
    }
    py = Math.min(py, d.hipY - Math.log(soft) / 90 + Math.LN2 / 90, hard);
    if (sit) py = lerp(py, 0.2 * k, sit);
    this.pelvisY = py;
    const hips = bn.hips;
    hips.position.set(px, py, pz);
    hips.quaternion.setFromEuler(e1.set(lean * 0.45 - 0.5 * sit, yaw, roll, "YXZ"));

    // ---- legs: hip to ankle, knee forward ----
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, n = i ? "L" : "R", f = this.foot[i]!;
      const hip = v1.set(s * d.hipX, 0, 0).applyQuaternion(hips.quaternion).add(hips.position);
      const to = v2.copy(f).sub(hip);
      let len = to.length();
      const a = d.thigh, bl = d.shin;
      if (len > (a + bl) * 0.999) { len = (a + bl) * 0.999; to.setLength(len); }
      // the knee: off the hip-to-ankle line toward the pole, by the law of cosines
      const pole = v3.set(Math.sin(toeOut * s) + 0.25 * s * (c + sit), 0.15 * sit, Math.cos(toeOut * s)).normalize();
      const along = (a * a - bl * bl + len * len) / (2 * len), out = Math.sqrt(Math.max(0, a * a - along * along));
      const dir = v4.copy(to).divideScalar(len);
      const perp = pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const kneeP = t1.copy(hip).addScaledVector(dir, along).addScaledVector(perp, out);
      const ankle = t2.copy(hip).add(to);
      const toe = t3.set(Math.sin(toeOut * s), 0, Math.cos(toeOut * s));
      limbTurn(q1, t4.copy(kneeP).sub(hip), toe);
      bn[`thigh${n}`].quaternion.copy(q2.copy(hips.quaternion).invert()).multiply(q1);
      limbTurn(q3, t4.copy(ankle).sub(kneeP), toe);
      bn[`shin${n}`].quaternion.copy(q1.invert()).multiply(q3);
      // the foot keeps its own pitch, whatever the shin does
      q2.setFromEuler(e1.set(pitch[i]!, toeOut * s, 0, "YXZ"));
      bn[`foot${n}`].quaternion.copy(q3.invert()).multiply(q2);
    }

    // ---- spine, arms, head ----
    // A breath you can see: the chest lifts on each one, and every half minute or so a deeper one, a sigh.
    const air = Math.sin(this.t * 1.25) * 0.5 + 0.5, sigh = Math.max(0, Math.sin(this.t * 0.21)) ** 8;
    const breathe = -0.012 * air * (1 - go), inhale = -(0.03 * air + 0.03 * sigh) * still;
    const lk = this.look, h = Math.min(dt, 0.05);
    if ((lk.next -= dt) <= 0) {
      lk.next = 0.8 + this.rng() * 2.6;
      lk.toYaw = this.rng() < 0.35 ? 0 : (this.rng() - 0.5) * 0.7; lk.toPitch = (this.rng() - 0.6) * 0.22;
    }
    lk.vy += (140 * (lk.toYaw - lk.yaw) - 17 * lk.vy) * h; lk.yaw += lk.vy * h;
    lk.vp += (140 * (lk.toPitch - lk.pitch) - 17 * lk.vp) * h; lk.pitch += lk.vp * h;
    q1.setFromEuler(e1.set(lean * 0.3 + 0.12 * c + breathe, -yaw * 0.9, -roll * 0.8, "YXZ"));
    bn.spine.quaternion.copy(q1);
    q2.setFromEuler(e1.set(lean * 0.25 + 0.1 * c + 0.25 * sit + inhale, -yaw * 1.1 * (1 + 0.4 * run), -roll * 0.5 - shift * 0.03, "YXZ"));
    bn.chest.quaternion.copy(q2);
    const tip = lean + 0.22 * c + 0.25 * sit;              // how far the chest leans forward, all told
    const swing = go * lerp(0.5, 0.9, run) * (1 - 0.5 * c) * Math.min(1, stride / (d.height * 0.8) + 0.3);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, n = i ? "L" : "R";
      const sw = s * Math.cos(this.phase * Math.PI * 2 - 0.3) * swing * fwd;     // against the leg on its own side
      const aiming = i === 0 ? this.aim : 0;
      // An arm hangs from a chest that leans, so it turns forward by that lean to hang straight down; then it swings,
      // further back than forward, the elbow folding as it comes forward. Aiming, the forearm points where the eyes look.
      const part = sw / (swing || 1);
      const ax = lerp(sw * (sw > 0 ? lerp(0.8, 0.6, run) : 1.1) + tip * 0.55 + 0.3 * sit, 0.57 + (mv.pitch ?? 0) + tip, aiming);
      const bend = lerp(0.2 + 0.3 * go * Math.max(0, part) + run * (1.35 + 0.35 * part) + 0.45 * c + 0.5 * sit, 1.0, aiming);
      const out = (0.09 + 0.05 * d.fat + 0.04 * d.mu + 0.06 * run + 0.05 * c) * s;
      bn[`arm${n}`].quaternion.setFromEuler(e1.set(-ax, 0, out, "ZXY"));
      bn[`fore${n}`].quaternion.setFromEuler(e1.set(-bend, 0.25 * s * (1 - aiming), 0, "YXZ"));
      bn[`hand${n}`].quaternion.setFromEuler(e1.set(-0.12, 0, -0.1 * s, "XYZ"));
    }
    // The head stays level and faces where the figure faces: it undoes what the pelvis and spine did, then looks.
    q3.copy(hips.quaternion).multiply(bn.spine.quaternion).multiply(bn.chest.quaternion);
    bn.neck.quaternion.copy(q3).invert().slerp(q1.identity(), 0.5);
    // where the head ends up: down the chain from the hips
    this.headAt.copy(bn.head.position).applyQuaternion(q1.copy(q3).multiply(bn.neck.quaternion));
    this.headAt.add(t1.copy(bn.neck.position).applyQuaternion(q3)).add(t1.copy(bn.chest.position).applyQuaternion(q2.copy(hips.quaternion).multiply(bn.spine.quaternion)));
    this.headAt.add(t1.copy(bn.spine.position).applyQuaternion(hips.quaternion)).add(hips.position);
    q3.multiply(bn.neck.quaternion).invert();
    bn.head.quaternion.copy(q3).multiply(q2.setFromEuler(e1.set(-(mv.pitch ?? 0) * 0.8 + 0.25 * c * (1 - sit) + lk.pitch * still, lk.yaw * still, -shift * 0.02, "YXZ")));
  }
}


// ---- from an eqosys avatar ---------------------------------------------------------------------------------------------

const AVATAR_BUILD: Record<string, BuildName> = { slim: "slender", round: "heavy", tall: "lanky", short: "stocky" };
const AVATAR_HAIR: Record<string, HairStyle> = {
  none: "bald", buzz: "short", short: "short", spiky: "short", mohawk: "short", pompadour: "short", "flat-top": "short", mullet: "short",
  afro: "curly", curly: "curly", locs: "curly", braids: "curly",
};
const AVATAR_HAT: Record<string, Hat> = { cap: "cap", beanie: "beanie", bucket: "bucket" };
const tint = (c: string, k: number, to = "#000000") => `#${new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString()}`;

// What each choice on the Face tab does to the mesh, pushed so it reads across a room. None of it looks at the skin's
// colour, and each is a shape with a plain name, never a kind of people.
const CAST_SHAPE: Record<string, Cast> = {
  round: { cheek: 0.13, jaw: 0.15, chin: 0.1, long: -0.07, chinOut: -0.2 },
  oval: { forehead: -0.02, cheek: -0.03, jaw: -0.07, chin: -0.08, long: 0.05 },
  square: { forehead: 0.04, cheek: 0.03, jaw: 0.27, chin: 0.42, long: 0.03, chinOut: 0.5, ridge: 0.5 },
  heart: { forehead: 0.1, cheek: 0.12, jaw: -0.17, chin: -0.32, long: 0.03, chinOut: 0.3 },
  long: { forehead: -0.05, cheek: -0.08, jaw: -0.05, chin: 0.08, long: 0.24, chinOut: 0.5, ridge: 0.3 },
};
const CAST_NOSE: Record<string, Required<Pick<Cast, "noseLong" | "noseWide" | "noseOut" | "noseTip" | "noseUp" | "noseHump">>> = {
  button: { noseLong: -0.16, noseWide: -0.1, noseOut: -0.12, noseTip: 0.12, noseUp: 0.35, noseHump: -0.15 },
  round: { noseLong: 0, noseWide: 0.2, noseOut: 0.3, noseTip: 0.5, noseUp: 0, noseHump: 0 },
  pointy: { noseLong: 0.12, noseWide: -0.25, noseOut: 0.6, noseTip: -0.3, noseUp: -0.15, noseHump: 0.35 },
  wide: { noseLong: 0.03, noseWide: 0.5, noseOut: 0.1, noseTip: 0.25, noseUp: 0, noseHump: 0.1 },
  none: { noseLong: -0.25, noseWide: -0.35, noseOut: -0.6, noseTip: -0.2, noseUp: 0.1, noseHump: -0.4 },
};
const CAST_EYES: Record<string, Cast> = {
  dot: {}, wide: { lidOpen: 0.65 }, sleepy: { lidDown: 0.62 }, happy: { lidDown: 0.45, lidUp: 0.47, lidArc: 0.34 }, wink: { wink: true },
  angry: { lidDown: 0.08, lidUp: 0.1, lidSlant: 0.42 },
};
const CAST_BROWS: Record<string, Cast> = {
  soft: {}, thick: { browThick: 0.75, ridge: 0.5 }, arched: { browArch: 0.65, browThick: -0.1 }, flat: { browArch: -0.4, browUp: -0.15, browThick: 0.15 },
  worried: { browTilt: -1.1, browUp: 0.15 }, none: { browless: true },
};
const CAST_MOUTH: Record<string, Cast> = {
  smile: { smile: 0.75, mouthWide: 0.1 }, grin: { smile: 0.7, open: 1.1, teeth: true, mouthWide: 0.16 }, flat: { smile: -0.05, lips: -0.12 },
  o: { open: 1.35, mouthWide: -0.42, lips: 0.1 }, tongue: { smile: 0.35, open: 0.7, tongue: true, mouthWide: 0.06 }, frown: { smile: -0.8 },
};
/** An avatar's face on this body: every number set, so the same avatar has the same face whoever's name is on it. */
function castFace(a: Avatar): Face {
  const step = (k: number | undefined) => (k ?? 0) / TUNE_STEPS, shape = CAST_SHAPE[a.face] ?? {}, brows = CAST_BROWS[a.brows] ?? {}, eyes = CAST_EYES[a.eyes] ?? {}, mouth = CAST_MOUTH[a.mouth] ?? {};
  const nose = CAST_NOSE[a.nose] ?? CAST_NOSE.button!, big = step(a.noseSize), mid = Object.fromEntries(FACE_KEYS.map((k) => [k, 0])) as Record<(typeof FACE_KEYS)[number], number>;
  const cast: Cast = {
    ...shape, ...brows, ...eyes, ...nose, ...mouth,
    ridge: (shape.ridge ?? 0) + (brows.ridge ?? 0),
    // bigger is bigger every way, on whichever nose; longer only a little, or it meets the mouth
    noseLong: Math.min(0.17, nose.noseLong + 0.12 * big), noseWide: (1 + nose.noseWide) * (1 + 0.35 * big) - 1, noseOut: (1 + nose.noseOut) * (1 + 0.4 * big) - 1,
    eyeBig: 0.18 + 0.34 * step(a.eyeSize), eyeApart: 0.5 * step(a.eyeGap), eyeUp: 0.6 * step(a.eyeHeight),
    // angry eyes bring the brows down in the middle, as they do in 2D
    browUp: (brows.browUp ?? 0) + 0.6 * step(a.browHeight) - (a.eyes === "angry" ? 0.25 : 0), browTilt: a.eyes === "angry" ? 1.3 : brows.browTilt ?? 0,
    mouthWide: (1 + (mouth.mouthWide ?? 0)) * (1 + 0.32 * step(a.mouthSize)) - 1, lips: (1 + (mouth.lips ?? 0)) * (1 + 0.25 * step(a.mouthSize)) - 1, mouthUp: 0.5 * step(a.mouthHeight),
  };
  return { ...mid, cast };
}

/**
 * A saved avatar (@rustybuns/util/avatar) as this body wears it: its build (and height slider), its face, its skin, hair
 * and its colour, a hat the body has (a cap, a beanie or a bucket), and its top and trousers. A dress is a curvy build in
 * a tee, a suit or a lab coat a long-sleeved shirt in its colour. `avatarBody` puts it all on.
 */
export function fromAvatar(a: Avatar): { build: Build; outfit: Outfit; palette: Palette; face: Face } {
  const base = BUILDS[a.top === "dress" && a.build !== "round" ? "curvy" : AVATAR_BUILD[a.build] ?? "average"];
  const build: Build = { ...base, height: base.height * (1 + 0.025 * (a.height ?? 0)) };
  const top: Top = ["hoodie", "suit", "labcoat"].includes(a.top) ? "shirt" : "tee";
  const topColor = a.top === "suit" ? "#2e3439" : a.top === "labcoat" ? "#f4f5f5" : a.topColor;
  const bottom = a.top === "overalls" ? "#3a6bd8" : a.bottomColor;
  const outfit: Outfit = { top, hair: AVATAR_HAIR[a.hair] ?? "long", hat: AVATAR_HAT[a.hat] ?? "none" };
  const palette: Palette = {
    iris: EYES[0]!, skin: a.skin, lips: tint(a.skin, 0.4, "#8a2f2f"), hair: a.hairColor, brow: tint(a.hairColor, 0.25),
    top: topColor, topDark: tint(topColor, 0.3), trim: tint(topColor, 0.45), bottom, bottomDark: tint(bottom, 0.25),
    boot: "#24272c", bootDark: "#17191c", sole: "#f1ede4", hat: tint(topColor, 0.15), hatDark: tint(topColor, 0.4),
  };
  return { build, outfit, palette, face: castFace(a) };
}

/** The person an avatar is, in the painted look: the maker, the room and every crowd get theirs here, so they are the
 *  same person in all of them. `seed` (a name's) sets only how they stand and shift, never who they are. */
export function avatarBody(a: Avatar, seed = 1): Human {
  const { build, outfit, palette, face } = fromAvatar(a), h = human(build, outfit, palette, seed, face);
  paintedLook(h);
  return h;
}
/** Lets go of the sculpted body kept for an avatar (a figure wearing it keeps its own): a maker tries on hundreds. */
export function forgetAvatarBody(a: Avatar): void {
  const { build, outfit, face } = fromAvatar(a);
  meshes.delete(keyOf(build, outfit, face));
}

// ---- sitting and playing ------------------------------------------------------------------------------------------------

/** How a body sits: its hip joints' height over the floor (shins straight down, thighs level), and the underside of its
 *  thighs (what rests on a seat), in metres. */
export function seatOf(h: Human): { hip: number; seat: number } {
  const k = h.height / 1.75, hip = h.bones.footR.position.length() + 0.09 * k;
  return { hip, seat: hip - 0.08 * k };
}

/** Sits a posed body (after `pose({ speed: 0 })`): thighs level, shins down, leaning in a little more when it plays. */
export function sit(h: Human, playing: boolean) {
  const bn = h.bones;
  bn.hips.position.set(0, seatOf(h).hip, 0);
  bn.hips.quaternion.identity();
  for (const [n, s] of [["R", -1], ["L", 1]] as const) {
    bn[`thigh${n}`].quaternion.setFromEuler(e1.set(-(Math.PI / 2 - 0.05), 0, s * 0.12));
    bn[`shin${n}`].quaternion.setFromEuler(e1.set(Math.PI / 2 - 0.05, 0, -s * 0.12));
    bn[`foot${n}`].quaternion.setFromEuler(e1.set(0, s * 0.15, 0));
  }
  bn.spine.quaternion.setFromEuler(e1.set(playing ? 0.08 : 0.02, 0, 0));
  bn.chest.quaternion.setFromEuler(e1.set(playing ? 0.06 : 0.02, 0, 0));
  bn.neck.quaternion.identity(); bn.head.quaternion.identity();
}

/**
 * An arm's pose while seated or playing, `s` 1 for the right arm and -1 the left, in the frame of an arm facing -z (the
 * old character's): the shoulder's swing forward (x) and out to its side (z), the elbow's and the wrist's bend.
 */
export function playArm(s: number, t: number, play: Play | null): { sx: number; sz: number; ex: number; wx: number } {
  if (play === "keys") {
    const tap = Math.max(0, Math.sin(t * 11 + (s > 0 ? 0 : 1.9)));
    return { sx: 0.75, sz: s * 0.12, ex: 1.75 - tap * 0.12, wx: -0.75 + tap * 0.25 };
  }
  if (play === "sticks") {
    const hit = Math.pow(Math.max(0, Math.sin(t * 9 + (s > 0 ? 0 : Math.PI))), 3);
    return { sx: 0.9 + (1 - hit) * 0.45, sz: s * 0.3, ex: 0.9 - hit * 0.6, wx: -0.4 + hit * 0.5 };
  }
  if (play === "strings") {
    if (s < 0) return { sx: 0.75, sz: -0.75, ex: 0.55 + Math.sin(t * 2) * 0.05, wx: -0.3 };
    const strum = Math.sin(t * 12);
    return { sx: 0.55, sz: -0.45, ex: 1.05 + strum * 0.18, wx: strum * 0.25 };
  }
  return { sx: 0.35, sz: s * 0.12, ex: 0.9, wx: 0 };
}

const HALF = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
/** Puts both of a body's arms in `playArm`'s pose (its own hands, no fingers: a preview, not the room). */
export function playArms(h: Human, t: number, play: Play | null) {
  for (const [s, n] of [[1, "R"], [-1, "L"]] as const) {
    const p = playArm(s, t, play);
    // the arm frame faces -z, the body +z: the same turn seen from behind is a half turn, the turn, and a half turn back
    for (const [bone, x, z] of [[h.bones[`arm${n}`], p.sx, p.sz], [h.bones[`fore${n}`], p.ex, 0], [h.bones[`hand${n}`], p.wx, 0]] as const)
      bone.quaternion.copy(HALF).multiply(q1.setFromEuler(e1.set(x, 0, z))).multiply(HALF);
  }
}

/** Whether the body wears an avatar's choice itself (true), or the nearest it has (nothing, for a beard, glasses, blush
 *  or freckles) until it grows one. */
export function wearsAsIs(part: keyof Avatar, v: string): boolean {
  if (part === "top") return v === "tee";
  if (part !== "hair" && part !== "hat") return v === "none" || !["beard", "glasses", "cheeks"].includes(part);
  if (v === "none") return true;
  return part === "hair" ? (AVATAR_HAIR[v] ?? "long") === v : AVATAR_HAT[v] === v;
}
