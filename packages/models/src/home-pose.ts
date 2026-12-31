// Settling a body into a thing: back on the cushion, feet on the floor, hands where its spot says they go. One function
// for every room and for the sheet, so a chair is sat in the same way everywhere.
import * as THREE from "three";
import type { Spot } from "./home-kit.ts";
import { seatOf, sit, type BoneName, type Human } from "./human.ts";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), X = V(1, 0, 0);
const where = (b: THREE.Object3D) => b.getWorldPosition(V());
const pitch = (b: THREE.Bone, a: number) => b.quaternion.setFromAxisAngle(X, a);

/** Turns a bone by a turn given in the world. */
function turn(b: THREE.Bone, q: THREE.Quaternion) {
  const up = b.parent!.getWorldQuaternion(new THREE.Quaternion());
  b.quaternion.premultiply(up.clone().invert().multiply(q).multiply(up)); b.updateWorldMatrix(false, true);
}
const aim = (b: THREE.Bone, end: THREE.Vector3, to: THREE.Vector3) => { const at = where(b); turn(b, new THREE.Quaternion().setFromUnitVectors(end.clone().sub(at).normalize(), to.clone().sub(at).normalize())); };

/** Bends a limb of two bones so its end is at `to`, the joint between them pushed toward `pole`. How far off it stops. */
function bend(h: Human, [top, mid, end]: readonly [BoneName, BoneName, BoneName], to: THREE.Vector3, pole: THREE.Vector3): number {
  const [a, b, c] = [h.bones[top], h.bones[mid], h.bones[end]], from = where(a), l1 = b.position.length(), l2 = c.position.length(), line = to.clone().sub(from);
  const far = line.length(), d = Math.min(Math.max(far, Math.abs(l1 - l2) + 0.01), (l1 + l2) * 0.995), dir = line.normalize(), along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  aim(a, where(b), from.clone().addScaledVector(dir, along).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - along * along))));
  aim(b, where(c), from.clone().addScaledVector(dir, d));
  return Math.abs(far - d);
}
/** A hand laid at `to`, fingers along `fingers`, palm toward `palm`. */
function lay(h: Human, s: "R" | "L", to: THREE.Vector3, fingers: THREE.Vector3, palm: THREE.Vector3, pole: THREE.Vector3): number {
  const hand = h.bones[`hand${s}`], fore = h.bones[`fore${s}`], off = bend(h, [`arm${s}`, `fore${s}`, `hand${s}`], to.clone().addScaledVector(fingers, -0.09 * (h.height / 1.75)).addScaledVector(palm, -0.025), pole);
  hand.quaternion.identity(); hand.updateWorldMatrix(false, true);
  const q = () => hand.getWorldQuaternion(new THREE.Quaternion()), tip = hand.position.clone().normalize(), inward = V(s === "R" ? 1 : -1);
  // the forearm takes half of the roll, as a real one does, and the wrist the rest
  for (const [bone, share] of [[fore, 0.5], [hand, 1]] as const) {
    if (bone === hand) turn(hand, new THREE.Quaternion().setFromUnitVectors(tip.clone().applyQuaternion(q()), fingers));
    const axis = tip.clone().applyQuaternion(q()).normalize(), now = inward.clone().applyQuaternion(q()).projectOnPlane(axis), want = palm.clone().projectOnPlane(axis);
    if (want.lengthSq() < 1e-4) continue;
    turn(bone, new THREE.Quaternion().setFromAxisAngle(axis, share * Math.atan2(now.clone().cross(want).dot(axis), now.dot(want))));
  }
  return off;
}

/** Settles a posed body (after `pose({ speed: 0 })`) into a thing's spot. Put `h.root` in the thing's own group: this
 *  places it there. `floor`: how high the floor is from the thing's foot (a shelf's is under it). The farthest any
 *  hand is left from its spot, in metres, is the answer. */
export function settle(h: Human, s: Spot, floor = 0): number {
  const k = h.height / 1.75, yaw = s.yaw + Math.PI, { root, bones: b } = h, ankle = 0.09 * k;
  const fwd = V(0, 0, 1).applyAxisAngle(UP, yaw), left = V(1).applyAxisAngle(UP, yaw), at = V(...s.at), lean = s.lean ?? 0;
  const inRoom = (v: THREE.Vector3) => root.parent ? root.parent.localToWorld(v) : v;
  const legs = (to: (side: number) => THREE.Vector3, pole: THREE.Vector3, toe: number) => {
    for (const [n, side] of [["R", -1], ["L", 1]] as const) { bend(h, [`thigh${n}`, `shin${n}`, `foot${n}`], inRoom(to(side)), pole.clone().addScaledVector(left, side * 0.12)); const f = b[`foot${n}`]; f.quaternion.identity(); f.updateWorldMatrix(true, true); const q = f.getWorldQuaternion(new THREE.Quaternion()), flat = V(0, 0, 1).applyQuaternion(q); turn(f, new THREE.Quaternion().setFromUnitVectors(flat, fwd.clone().multiplyScalar(Math.cos(toe)).addScaledVector(UP, Math.sin(toe)).addScaledVector(left, side * 0.18).normalize())); }
  };
  root.rotation.set(0, yaw, 0); root.position.copy(at);
  if (s.does === "lie") {
    root.quaternion.setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2));
    b.hips.quaternion.identity(); pitch(b.spine, 0.02); pitch(b.chest, 0.04); pitch(b.neck, 0.22); pitch(b.head, 0.1);
    root.position.copy(at).addScaledVector(UP, 0.105 * k).addScaledVector(fwd, b.hips.position.y); root.updateWorldMatrix(true, true);
    const leg = b.shinR.position.length() + b.footR.position.length();
    legs((side) => at.clone().addScaledVector(fwd, leg * 0.985).addScaledVector(left, side * 0.13 * k).setY(at.y + 0.1 * k), UP, 1.05);
    for (const [n, side] of [["R", -1], ["L", 1]] as const) lay(h, n, inRoom(at.clone().addScaledVector(left, side * 0.3 * k).addScaledVector(fwd, 0.1).setY(at.y + 0.02)), fwd.clone().addScaledVector(left, side * 0.1).normalize(), UP.clone().negate(), left.clone().multiplyScalar(side).addScaledVector(UP, -0.4));
    return 0;
  }
  if (s.does !== "stand") {
    sit(h, false);
    // seatOf leaves the thighs 7.5 cm into the seat; from there it is up to what the seat is made of
    root.position.y = at.y - seatOf(h).seat + 0.075 * k - (s.sink ?? 0.012);
    pitch(b.spine, -lean * 0.65); pitch(b.chest, -lean * 0.35); pitch(b.neck, lean * 0.45); pitch(b.head, lean * 0.3); root.updateWorldMatrix(true, true);
    const [rest, out] = s.feet ?? (s.does === "recline" ? [at.y - floor, 0.8] : [0, b.shinR.position.length() * 0.93 + 0.05 * k]);
    legs((side) => at.clone().addScaledVector(fwd, out).addScaledVector(left, side * 0.12 * k).setY(floor + rest + (s.does === "recline" ? 0.06 : ankle)), UP.clone().addScaledVector(fwd, 0.6), s.does === "recline" ? 1.1 : 0);
  }
  root.updateWorldMatrix(true, true);
  const mine = new Map<"R" | "L", THREE.Vector3>();
  for (const p of s.hands ?? []) { const v = V(...p), x = v.clone().sub(at).dot(left), n = x < 0 ? "R" : "L"; mine.set(mine.has(n) ? (n === "R" ? "L" : "R") : n, v); }
  const busy = new Set(mine.keys());
  // a hand with nothing to hold lies on its own thigh
  const onThigh = () => { for (const n of ["R", "L"] as const) if (!mine.has(n)) { const v = where(b[`thigh${n}`]).lerp(where(b[`shin${n}`]), 0.72).addScaledVector(UP, 0.085 * k); mine.set(n, root.parent ? root.parent.worldToLocal(v) : v); } };
  if (s.does === "sit") onThigh();
  const down = fwd.clone().addScaledVector(UP, -0.3).normalize(), reach = (b.foreR.position.length() + b.handR.position.length()) * 0.97;
  // someone stood too far from it bends at the waist until the hands get there
  const need = () => Math.max(0, ...[...mine].map(([n, v]) => where(b[`arm${n}`]).distanceTo(inRoom(v.clone()).addScaledVector(down, -0.09 * k)) - reach));
  if (s.does === "stand") for (let a = 0.04; a <= 1.1 && need() > 0; a += 0.04) { pitch(b.spine, a * 0.6); pitch(b.chest, a * 0.4); pitch(b.neck, -a * 0.2); root.updateWorldMatrix(true, true); }
  // and for something low, at the knees too
  if (s.does === "stand") for (let d = 0.02; d <= 0.42 && need() > 0; d += 0.02) {
    root.position.y = at.y - d; root.updateWorldMatrix(true, true);
    legs((side) => at.clone().addScaledVector(left, side * 0.11 * k).setY(at.y + ankle), fwd.clone().addScaledVector(UP, 0.2), 0);
  }
  if (root.position.y < at.y - 0.01 && s.does === "stand") onThigh();
  let off = 0;
  for (const [n, v] of mine) { const miss = lay(h, n, inRoom(v.clone()), down, UP.clone().negate(), left.clone().multiplyScalar(n === "R" ? -0.7 : 0.7).addScaledVector(UP, -1).addScaledVector(fwd, -0.5)); if (busy.has(n)) off = Math.max(off, miss); }
  return off;
}
