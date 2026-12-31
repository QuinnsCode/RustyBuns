// How each of the cast stands: where their hands are, how they hold their head and set their feet. A hand is put at a
// place on their own body (the small of the back, the belt, the opposite elbow) and the arm is worked out from it, so
// one stance fits a thin Director and a heavy admiral. Nothing here keeps time: a stance is the same at any second.
import * as THREE from "three";
import type { Dims, Human } from "@rustybuns/models/human";
import type { Body } from "./wardrobe.ts";

export type Stance = NonNullable<Body["stance"]>;

/**
 * Where a wrist goes. `front`, `back`: off the front or the back of the trunk at (x, y); `side`: off its side; `hang`: at the end of a straight arm, whatever its length; `out`: free of
 * it, from the middle. x is in half shoulder-widths towards the hand's own side (negative crosses over), y is 0 at the
 * waist and 1 at the shoulder, off is metres from the cloth on a 1.75 m body. `elbow` is which way it points, and
 * `point` is where the fingers point; left out, they follow the forearm.
 */
interface Hand { on: "front" | "back" | "side" | "hang" | "out"; x?: number; y?: number; off: number; elbow: [out: number, up: number, ahead: number]; point?: [out: number, up: number, ahead: number] }
interface Pose {
  R?: Hand; L?: Hand;
  /** Radians: chin up (+) or down, the head turned and tipped to their left, the chest thrown out (-) or bowed (+), and turned. */
  chin?: number; look?: number; tip?: number; bow?: number; turn?: number;
  /** How far each hand is closed: 0.05 flat, 1 a fist; left out, a relaxed hand. */
  grip?: [R: number, L: number];
  /** How far each leg is set out, and each foot turned out. */
  feet?: number; toes?: number;
}

const both = (h: Hand): Pick<Pose, "R" | "L"> => ({ R: h, L: h });
const onHip: Hand = { on: "side", y: 0.03, off: 0.1, elbow: [1, 0, -0.45], point: [-0.9, -0.4, 0.15] };
const atSide: Hand = { on: "hang", off: 0.02, elbow: [0.3, 0, -1], point: [-0.05, -1, 0.1] };
const inBelt: Hand = { on: "front", x: 0.86, y: 0.02, off: 0.05, elbow: [1, 0, -0.55], point: [-0.75, -0.6, 0] };

const POSES: Record<Stance, Pose> = {
  attention: { ...both({ on: "hang", off: 0.01, elbow: [0.1, 0, -1] }), grip: [1, 1], chin: 0.05, bow: -0.05, feet: -0.02, toes: 0.3 },
  imperious: { R: { on: "front", x: 0.3, y: 0.16, off: 0.05, elbow: [1, 0, -0.5], point: [-0.95, 0.15, 0.1] }, L: { on: "back", x: 0.05, y: 0.05, off: 0.05, elbow: [1, 0, -0.4] }, chin: 0.2, bow: -0.09, look: -0.12, toes: 0.25 },
  behindBack: { ...both({ on: "back", x: 0.04, y: 0.02, off: 0.05, elbow: [1, 0, -0.6] }), chin: -0.02, bow: -0.05, feet: 0.05, toes: 0.2 },
  clasped: { R: { on: "front", x: 0.3, y: -0.14, off: 0.095, elbow: [1, 0, -0.6], point: [-0.9, -0.35, 0] }, L: { on: "front", x: 0.24, y: -0.2, off: 0.05, elbow: [1, 0, -0.6], point: [-0.9, -0.25, 0] }, grip: [0.45, 0.3], chin: 0.04, bow: -0.03, toes: 0.2 },
  fistsOnHips: { ...both(onHip), grip: [1, 1], chin: -0.08, bow: -0.06, feet: 0.13, toes: 0.3 },
  folded: {
    R: { on: "front", x: -0.3, y: 0.42, off: 0.12, elbow: [1, -0.5, 0.35], point: [-0.8, 0.25, -0.6] },
    L: { on: "front", x: -0.3, y: 0.5, off: 0.06, elbow: [1, -0.5, 0.35], point: [-0.8, -0.1, -0.6] },
    grip: [0.35, 0.35], chin: -0.1, bow: -0.04, feet: 0.12, toes: 0.3,
  },
  thumbInBelt: { R: inBelt, L: atSide, grip: [0.85, 0.3], chin: 0.05, look: 0.14, bow: -0.04, feet: 0.06, toes: 0.25 },
  oneHip: { R: onHip, L: atSide, grip: [1, 0.3], chin: 0.02, look: 0.28, tip: -0.05, turn: 0.12, feet: 0.08, toes: 0.3 },
  listening: { R: { on: "out", x: 0.92, y: 1.42, off: 0.02, elbow: [1, -0.4, 0.3], point: [-0.3, 0.95, 0] }, L: atSide, grip: [0.2, 0.3], chin: -0.06, look: 0.25, tip: 0.1, toes: 0.2 },
  salute: { R: { on: "out", x: 1.1, y: 1.6, off: 0.07, elbow: [1, -0.25, 0], point: [-0.72, 0.68, 0] }, L: { ...atSide }, grip: [0.05, 1], chin: 0.06, bow: -0.06, feet: -0.02, toes: 0.3 },
  handsTogether: { R: { on: "front", x: 0.28, y: 0.14, off: 0.12, elbow: [1, -0.6, -0.3], point: [-0.9, -0.3, -0.05] }, L: { on: "front", x: 0.24, y: 0.08, off: 0.07, elbow: [1, -0.6, -0.3], point: [-0.9, -0.2, 0] }, grip: [0.5, 0.35], chin: -0.1, tip: 0.06, bow: 0.03, feet: -0.01, toes: 0.1 },
  signalling: { R: { on: "out", x: 1.7, y: 1.5, off: 0.12, elbow: [1, -0.6, -0.1] }, L: { on: "out", x: 1.55, y: 0.1, off: 0.22, elbow: [1, -0.4, -0.6] }, grip: [1, 1], chin: 0.1, look: -0.2, feet: 0.12, toes: 0.25 },
  helmetUnderArm: { L: { on: "out", x: 1.02, y: 0.02, off: 0.1, elbow: [0.7, 0, -1], point: [-0.35, 0.35, 1] }, R: onHip, grip: [1, 0.45], chin: 0.08, look: -0.18, tip: 0.05, bow: -0.05, feet: 0.09, toes: 0.3 },
  braced: { ...both({ on: "side", y: -0.3, off: 0.17, elbow: [1, 0, -0.5] }), grip: [1, 1], chin: -0.06, bow: 0.04, feet: 0.17, toes: 0.35 },
  openHands: { ...both({ on: "out", x: 1.35, y: 0.02, off: 0.27, elbow: [0.4, -1, -0.8], point: [0.45, -0.1, 1] }), grip: [0.12, 0.12], chin: -0.05, tip: 0.06, toes: 0.2 },
  fistOnHeart: { R: { on: "front", x: 0.02, y: 0.62, off: 0.06, elbow: [1, -0.3, 0.1], point: [-1, 0.15, -0.1] }, L: { on: "hang", off: 0.02, elbow: [0.3, 0, -1], point: [-0.05, -1, 0.1] }, grip: [1, 1], chin: -0.14, bow: 0.07, look: 0.1, feet: 0.1, toes: 0.25 },
  thumbsInBelt: { ...both(inBelt), grip: [0.85, 0.85], chin: 0.08, tip: -0.13, bow: -0.09, feet: 0.1, toes: 0.4 },
  handToChin: { R: { on: "out", x: 0.14, y: 1.12, off: 0.15, elbow: [0.5, -1, 0.2] }, L: { on: "front", x: -0.25, y: 0.28, off: 0.07, elbow: [1, -0.7, 0.2] }, grip: [0.6, 0.4], chin: -0.12, look: 0.2, tip: 0.08, bow: 0.05, toes: 0.2 },
  datapadUnderArm: { L: { on: "side", y: 0.1, off: 0.065, elbow: [1, 0, -0.9], point: [-0.15, -0.35, 1] }, R: inBelt, grip: [0.85, 0.15], chin: -0.02, tip: 0.12, bow: 0.05, turn: -0.1, feet: 0.05, toes: 0.4 },
  cocky: { R: onHip, L: { on: "out", x: 0.62, y: 1.5, off: 0.12, elbow: [1, -0.3, 0.2], point: [-0.35, 0.95, 0] }, grip: [1, 0.25], chin: 0.1, look: -0.2, tip: 0.1, bow: -0.08, feet: 0.14, toes: 0.4 },
  toolInHand: { R: { on: "out", x: 1.2, y: 0.1, off: 0.26, elbow: [0.6, -1, -0.8], point: [0.1, -0.2, 1] }, L: onHip, grip: [1, 1], chin: -0.04, look: 0.15, feet: 0.13, toes: 0.3 },
};

/** How far a stance closes each hand; the hands are sculpted so (crew.ts). */
export const gripOf = (stance: Stance): [R: number, L: number] => POSES[stance].grip ?? [0.3, 0.3];

const q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4();
const Z = new THREE.Vector3(0, 0, 1);

/** The trunk's half-width, front and back at height y. */
function trunk(d: Dims, y: number) {
  const t = d.torso, rows = [t.hip, t.crest, t.waist, t.ribs, t.chest, t.armpit, t.shoulder].sort((a, b) => a.y - b.y);
  const up = Math.max(1, rows.findIndex((r) => r.y >= y)), hi = rows[y > rows.at(-1)!.y ? rows.length - 1 : up]!, lo = rows[Math.max(0, rows.indexOf(hi) - 1)]!;
  const k = hi.y === lo.y ? 1 : THREE.MathUtils.clamp((y - lo.y) / (hi.y - lo.y), 0, 1), mix = (n: "w" | "f" | "b") => lo[n] + (hi[n] - lo[n]) * k;
  return { w: mix("w"), f: mix("f"), b: mix("b") };
}

/** A hand's wrist on this body, from the chest's joint; `s` is 1 on their left. */
export function wristAt(d: Dims, hand: Hand, s: number): THREE.Vector3 {
  const c = d.joints.chest;
  if (hand.on === "hang") return new THREE.Vector3((Math.max(d.shoulderX, d.torso.hip.w + 0.04 * d.k) + hand.off * d.k) * s - c[0], d.shoulderY - (d.upper + d.fore) * 0.985 - c[1], 0.03 * d.k - c[2]);
  const y = d.torso.waist.y + (d.shoulderY - d.torso.waist.y) * (hand.y ?? 0), at = trunk(d, y), off = hand.off * d.k;
  let x = (hand.x ?? 0) * d.shoulderX, z = off;
  if (hand.on === "side") { x = Math.max(at.w, (hand.y ?? 0) < -0.3 ? d.shoulderX * 0.9 : 0) + off; z = 0.01 * d.k; }
  else if (hand.on !== "out") {
    // the trunk is rounder than a box: it falls away to its sides
    const round = Math.sqrt(1 - Math.min(0.96, Math.abs(x) / at.w) ** 2.3), mid = (at.f + at.b) / 2;
    z = hand.on === "front" ? mid + (at.f - mid) * round + off : mid + (at.b - mid) * round - off;
  } else z = Math.max(0, at.f * 0.4) + off;
  return new THREE.Vector3(x * s - c[0], y - c[1], z - c[2]);
}

/** Bends an arm (`share` of the way from how it is) so its wrist is at `to`, in the chest's own space. */
function reach(h: Human, d: Dims, n: "R" | "L", hand: Hand, share: number): void {
  const s = n === "L" ? 1 : -1, a = d.joints[`arm${n}`], c = d.joints.chest;
  const from = new THREE.Vector3(a[0] - c[0], a[1] - c[1], a[2] - c[2]), way = wristAt(d, hand, s).sub(from);
  const far = THREE.MathUtils.clamp(way.length(), Math.abs(d.upper - d.fore) + 0.02, (d.upper + d.fore) * 0.995);
  way.normalize();
  const pole = new THREE.Vector3(hand.elbow[0] * s, hand.elbow[1], hand.elbow[2]);
  pole.addScaledVector(way, -pole.dot(way)).normalize();
  const along = (d.upper ** 2 - d.fore ** 2 + far ** 2) / (2 * far), out = Math.sqrt(Math.max(0, d.upper ** 2 - along ** 2));
  const elbow = way.clone().multiplyScalar(along).addScaledVector(pole, out), fore = way.clone().multiplyScalar(far).sub(elbow).normalize();
  // both bones turn about the elbow's hinge; the shoulder takes half of that roll and the elbow the rest
  const down = elbow.clone().normalize().negate(), hinge = down.clone().negate().cross(fore).normalize().negate();
  const turned = (up: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(hinge, up, hinge.clone().cross(up)));
  const arm = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), down).slerp(turned(down), 0.5);
  h.bones[`arm${n}`].quaternion.slerp(arm, share);
  const lower = turned(fore.clone().negate()), wrist = new THREE.Quaternion();
  h.bones[`fore${n}`].quaternion.slerp(arm.clone().invert().multiply(lower), share);
  if (hand.point) {
    const to = new THREE.Vector3(hand.point[0] * s, hand.point[1], hand.point[2]).normalize();
    // no wrist folds past about 75 degrees
    wrist.slerp(q.setFromUnitVectors(fore, to), Math.min(1, 1.3 / Math.max(0.01, fore.angleTo(to))));
    wrist.multiply(lower).premultiply(lower.invert());
  }
  h.bones[`hand${n}`].quaternion.slerp(wrist, share);
}

/** Puts a posed body in its stance: `share` 1 standing still, 0 on the move. A long coat keeps the legs under it. */
export function hold(h: Human, d: Dims, stance: Stance, share: number, coat = false): void {
  if (share <= 0) return;
  const p = POSES[stance], b = h.bones;
  const { chin = 0, look = 0, tip = 0, bow = 0, turn = 0, toes = 0 } = p, feet = Math.min(p.feet ?? 0, coat ? 0 : 1);
  b.chest.rotation.x += bow * share; b.chest.rotation.y += turn * share;
  // the head stays on what it looks at, whatever the chest does under it
  b.head.rotation.x -= (chin + bow) * share; b.head.rotation.y += (look - turn) * share; b.head.rotation.z += tip * share;
  for (const [n, s] of [["R", -1], ["L", 1]] as const) {
    const out = feet * s * share;
    b[`thigh${n}`].quaternion.premultiply(q.setFromAxisAngle(Z, out));
    b[`foot${n}`].quaternion.premultiply(q.setFromEuler(e.set(0, toes * s * share * 0.6, -out)));
    const hand = p[n];
    if (hand) reach(h, d, n, hand, share);
  }
  b.hips.position.y -= (d.hipY - d.ankle) * (1 - Math.cos(feet * share));
}
