// The bearer in the canoe (tools-view.ts): knelt on its boards with the seat behind them, both hands on the paddle. The
// model has no clip for it, so its idle is posed by the bones every frame: the legs folded once and for all, and the arms
// reaching for wherever the paddle is.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";

/** Where the boat is and what the hands hold, in the boat's own space: +z its bow, +x its left, y 0 its rim. */
export interface Seat { boat: THREE.Object3D; /** The lower hand on the shaft (left), and the upper on the grip (right). */ low: THREE.Vector3; top: THREE.Vector3; /** 1 reaching forward, -1 drawn back. */ reach: number }

/** The figure's own origin in the boat: its hips come out just over the seat. */
export const KNELT = new THREE.Vector3(0, -0.84, -0.08);
/** The knees' and ankles' height on the boards, and how far a palm is past its wrist. */
const KNEE = -0.16, PALM = 0.08;
const BONES = ["Spine02", "neck", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"] as const;
type Name = (typeof BONES)[number];

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), mid = new THREE.Vector3(), out = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Quaternion(), boatQ = new THREE.Quaternion(), e = new THREE.Euler();

/** Turns `bone` by `by`, a turn in the world's axes. */
function turnBy(bone: THREE.Object3D, by: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(up);
  bone.quaternion.premultiply(up).premultiply(by).premultiply(up.invert());
  bone.updateWorldMatrix(false, true);
}
/** Swings `bone` so that `end`, further down it, lies toward `to`. */
function aim(bone: THREE.Object3D, end: THREE.Object3D, to: THREE.Vector3) {
  bone.getWorldPosition(c); end.getWorldPosition(d).sub(c).normalize(); c.subVectors(to, c).normalize();
  turnBy(bone, q.setFromUnitVectors(d, c));
}

export class Paddler {
  private readonly bone = {} as Record<Name, THREE.Object3D>;
  private readonly kept = new Map<THREE.Object3D, THREE.Quaternion>();
  private posed = false;

  private constructor(private readonly fig: THREE.Object3D) {}
  /** Null for a figure without the bones. */
  static of(fig: THREE.Object3D): Paddler | null {
    const p = new Paddler(fig);
    for (const n of BONES) { const o = fig.getObjectByName(n); if (!o) return null; p.bone[n] = o; p.kept.set(o, new THREE.Quaternion()); }
    return p;
  }
  /** Before the clips move on: the bones as the clips left them (a clip writes a bone only when its own value changes). */
  free() { if (this.posed) for (const [o, k] of this.kept) o.quaternion.copy(k); this.posed = false; }

  /** After the clips: knelt in `s`, hands on the paddle. */
  pose(s: Seat) {
    for (const [o, k] of this.kept) k.copy(o.quaternion);
    this.posed = true;
    const { bone, fig } = this, at = (x: number, y: number, z: number, v: THREE.Vector3) => s.boat.localToWorld(v.set(x, y, z));
    fig.updateWorldMatrix(true, true); s.boat.getWorldQuaternion(boatQ);
    /** A turn given in the boat's axes, in the world's. */
    const turned = (x: number, y: number) => new THREE.Quaternion().copy(boatQ).multiply(new THREE.Quaternion().setFromEuler(e.set(x, y, 0))).multiply(boatQ.clone().invert());
    turnBy(bone.Spine02, turned(0.18 + 0.12 * s.reach, -0.22 * s.reach));
    turnBy(bone.neck, turned(-0.12, 0.15 * s.reach));
    for (const [side, up1, low, foot, toe] of [[1, bone.LeftUpLeg, bone.LeftLeg, bone.LeftFoot, bone.LeftToeBase], [-1, bone.RightUpLeg, bone.RightLeg, bone.RightFoot, bone.RightToeBase]] as const) {
      aim(up1, low, at(side * 0.17, KNEE, 0.31, mid));
      aim(low, foot, at(side * 0.15, KNEE - 0.01, -0.4, mid));
      aim(foot, toe, at(side * 0.14, KNEE - 0.1, -1, mid));
    }
    this.arm(s, bone.LeftArm, bone.LeftForeArm, bone.LeftHand, s.low, 1);
    this.arm(s, bone.RightArm, bone.RightForeArm, bone.RightHand, s.top, -1);
  }

  /** Two bones to `grip` (in the boat), the elbow out to its own side and down. */
  private arm(s: Seat, upper: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, grip: THREE.Vector3, side: number) {
    upper.getWorldPosition(a); fore.getWorldPosition(b); hand.getWorldPosition(c);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c) + PALM, to = s.boat.localToWorld(new THREE.Vector3().copy(grip)), far = clamp(a.distanceTo(to), 0.05, (l1 + l2) * 0.995);
    const along = to.clone().sub(a).normalize(), cos = clamp((l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), -1, 1);
    out.set(side, -0.9, -0.5).applyQuaternion(boatQ); out.addScaledVector(along, -out.dot(along)).normalize();
    mid.copy(a).addScaledVector(along, l1 * cos).addScaledVector(out, l1 * Math.sqrt(1 - cos * cos));
    aim(upper, fore, mid); aim(fore, hand, to);
  }
}
