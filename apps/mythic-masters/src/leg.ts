// A leg bent by a formula: its knee folds until the ankle is as far from the hip as its spot is, then the hip swings the
// whole leg onto it. The same spot always gives the same leg, so a knee can't snap over to another answer between two frames,
// and it bends the way its animal's does. (The solver, packages/rig ik.ts, searches afresh each frame, and jumped.)
import * as THREE from "three";

/** One leg: its joints hip down (`bones`), each bone's way to the next at rest, and at each knee the axis it bends about, how far it is bent at rest and its hardest bend. */
export interface Fold { bones: number[]; way: THREE.Vector3[]; axis: THREE.Vector3[]; bent: number[];
  /** The straightest and the tightest it folds: past either, more fold no longer means nearer. */
  most: [number, number];
  /** How far its ankle is from its hip folded its tightest. */
  near: number }
const MOST = 2.5;
/** How far out to the side, or in under the body, a hip that swings fore and aft may carry its leg (radians). */
const OUT = 1.1;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** `at(j)` a joint's place at rest, `last` the ankle (or the toe of a leg without one), `front`: an elbow, which bends back. */
export function foldOf(chain: readonly number[], last: number, at: (j: number) => THREE.Vector3, front: boolean): Fold {
  const pts = [...chain, last].map(at), way = pts.slice(1).map((p, i) => p.clone().sub(pts[i]!)), axis: THREE.Vector3[] = [], bent: number[] = [];
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]!, b = way[i]!, n = new THREE.Vector3().crossVectors(a, b), sin = n.length() / (a.length() * b.length() || 1);
    // a knee that folds fore and aft folds straight, not a little to the side with it; a lizard's elbow stays its own way
    if (sin > 0.3 && Math.abs(n.z) < 0.5 * n.length()) { axis.push(n.normalize()); bent.push(a.angleTo(b)); continue; }
    const flat = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y), ought = (front ? 1 : -1) * (i % 2 ? 1 : -1), way0 = Math.abs(flat) > 0.3 ? Math.sign(flat) : ought;
    axis.push(new THREE.Vector3(0, 0, way0)); bent.push(flat * way0);
  }
  const f: Fold = { bones: [...chain], way, axis, bent, most: [0, 0], near: 0 };
  for (const [k, by] of [[0, -0.05], [1, 0.05]] as const) for (let t = 0, d = reachAt(f, 0); Math.abs(t) < MOST; t += by) { const e = reachAt(f, t + by); if (k ? e >= d : e <= d) break; d = e; f.most[k] = t + by; }
  f.near = reachAt(f, f.most[1]);
  return f;
}

const end = new THREE.Vector3(), turn = new THREE.Quaternion(), step = new THREE.Quaternion(), v = new THREE.Vector3(), aim = new THREE.Vector3();
const angleAt = (f: Fold, i: number, t: number) => Math.max(-f.bent[i]!, Math.min(MOST - f.bent[i]!, t));
/** Where the ankle is from the hip with every knee folded `t` past rest, the hip as built. */
function reachAt(f: Fold, t: number) {
  end.copy(f.way[0]!); turn.identity();
  for (let i = 0; i < f.axis.length; i++) { turn.multiply(step.setFromAxisAngle(f.axis[i]!, angleAt(f, i, t))); end.add(v.copy(f.way[i + 1]!).applyQuaternion(turn)); }
  return end.length();
}

/** Puts the ankle at `goal` (from the hip, in the frame the hip bone hangs in), or as near as the leg reaches: writes each joint's turn. */
export function bend(f: Fold, goal: THREE.Vector3, turns: (joint: number) => THREE.Quaternion) {
  const far = goal.length();
  if (f.axis.length) {
    let [lo, hi] = f.most;
    for (let n = 0; n < 16; n++) { const t = (lo + hi) / 2; if (reachAt(f, t) > far) lo = t; else hi = t; }
    const t = (lo + hi) / 2;
    reachAt(f, t);
    f.axis.forEach((a, i) => turns(f.bones[i + 1]!).setFromAxisAngle(a, angleAt(f, i, t)));
  } else end.copy(f.way[0]!);
  if (far < 1e-6) { turns(f.bones[0]!).identity(); return; }
  const hip = turns(f.bones[0]!);
  aim.copy(goal).multiplyScalar(end.length() / far);
  // a leg out to the side (a lizard's) swings round level, then up or down
  if (Math.abs(f.way.reduce((a, w) => a + w.z, 0)) > 0.8 * Math.abs(f.way.reduce((a, w) => a + w.y, 0))) {
    const side = Math.sign(end.z) || 1, round = Math.atan2(aim.x, Math.max(0.2 * far, side * aim.z)) - Math.atan2(end.x, side * end.z);
    hip.setFromAxisAngle(Y, side * round); end.applyQuaternion(hip);
    hip.premultiply(step.setFromUnitVectors(end.normalize(), aim.normalize()));
    return;
  }
  // one under the body swings fore and aft, then a little out: always down from the hip, so there is one answer
  const long = Math.hypot(end.x, end.y), swing = -Math.acos(Math.max(-1, Math.min(1, aim.x / long))) - Math.atan2(end.y, end.x), down = -Math.sqrt(Math.max(0, long * long - aim.x * aim.x));
  // near level fore or aft, "out to the side" means less and less: it eases off rather than spin
  const least = -0.4 * long, out = Math.atan2(end.z, -Math.min(down, least)) - Math.atan2(aim.z, -Math.min(aim.y, least));
  hip.setFromAxisAngle(X, Math.max(-OUT, Math.min(OUT, out))).multiply(step.setFromAxisAngle(Z, swing));
}
