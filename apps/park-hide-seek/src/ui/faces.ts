// Two feelings for the people in the park: startled (found!) and happy (a wave to friends). A face is two morph targets
// over the model's own head, worked out from where its eyes and mouth are; the arms and the back do the rest, laid over
// whatever the walk has just posed. Costs nothing while a face is at rest.

import * as THREE from "three";
import type { Human } from "@rustybuns/models/human";
import { lerp } from "@rustybuns/util";

export type Mood = "startled" | "happy";
export const MOODS: Mood[] = ["startled", "happy"];

const bell = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));
const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** The `surface` numbers the model marks its points with: skin (the lips too) and hair (the brows too), then wet (the eyes, and the inside of the mouth). */
const SKIN = 1, HAIR = 2, WET = 3;
const made = new WeakMap<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, THREE.BufferAttribute[]>();

/** How far each point of this body moves for each mood, metres. Bodies of one shape share it. */
function morphs(geo: THREE.BufferGeometry): THREE.BufferAttribute[] {
  const pos = geo.getAttribute("position"), surface = geo.getAttribute("surface");
  const had = made.get(pos);
  if (had) return had;
  // The eyes are the wet points up top, one lot each side; the mouth's inside is the wet points well under them.
  let top = -Infinity;
  for (let i = 0; i < pos.count; i++) if (surface.getX(i) === WET) top = Math.max(top, pos.getY(i));
  const eye = new THREE.Box3(), mouth = new THREE.Box3(), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) if (surface.getX(i) === WET) { p.fromBufferAttribute(pos, i); if (p.y < top - 0.045) mouth.expandByPoint(p); else if (p.x > 0) eye.expandByPoint(p); }
  const out = MOODS.map(() => new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
  made.set(pos, out);
  if (mouth.isEmpty() || eye.isEmpty()) return out;
  const e = eye.getCenter(new THREE.Vector3()), r = (eye.max.y - eye.min.y) / 2, my = (mouth.min.y + mouth.max.y) / 2, half = mouth.max.x, front = mouth.max.z;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const kind = surface.getX(i), ax = Math.abs(p.x), side = Math.sign(p.x);
    if (p.y < my - 0.09 || p.z < front - 0.09) continue;
    if (kind === WET) { if (p.y < top - 0.045) for (const m of out) m.setZ(i, 0.011); continue; } // the dark of the mouth comes up to the lips
    if (kind !== SKIN && kind !== HAIR) continue;
    const u = ax / half, v = (p.y - my) / half, low = p.y < my;
    // How far a point goes with the jaw: all of it at the chin, none at the corners, and the neck stays.
    const gape = Math.sqrt(Math.max(0, 1 - u * u)), jaw = low ? lerp(gape, 1, smooth(0.1, 1.3, -v)) * smooth(3.2, 1.2, u) * smooth(-3.4, -2.2, v) * smooth(front - 0.09, front - 0.04, p.z) : 0;
    const lip = low ? 0 : gape * bell(v, 0.55), near = bell(v, 0.9) * smooth(2, 0.7, u);
    const corner = bell(u - 1, 0.55) * bell(v, 0.7), cheek = bell(u - 1.35, 0.6) * bell(v - 1, 0.7);
    // Round the eye, in balls: the lids open or squeeze; over it the brow rides up, skin and hair together.
    const ex = (ax - e.x) / r, ey = (p.y - e.y) / r, lid = bell(ex, 1.1) * bell(Math.abs(ey) - 0.45, 0.6), brow = bell(ex, 2.2) * bell(ey - 1.9, 1.1);
    out[0]!.setXYZ(i, -0.5 * p.x * near, -0.026 * jaw + 0.004 * lip + (ey > 0 ? 0.6 : -0.3) * r * lid + 0.012 * brow, 0.003 * near);
    out[1]!.setXYZ(i, side * 0.009 * corner, -0.026 * jaw + 0.004 * lip + 0.012 * corner + 0.004 * cheek + (ey > 0 ? -0.12 : 0.3) * r * lid + 0.003 * brow, 0.004 * cheek - 0.002 * corner);
  }
  return out;
}

/** Gives a figure its two faces. */
export function giveFace(body: Human) {
  const geo = body.mesh.geometry;
  geo.morphAttributes.position = morphs(geo);
  geo.morphTargetsRelative = true;
  body.mesh.updateMorphTargets();
}

const e1 = new THREE.Euler(), q1 = new THREE.Quaternion();
const toward = (bone: THREE.Bone, x: number, y: number, z: number, order: THREE.EulerOrder, k: number) => bone.quaternion.slerp(q1.setFromEuler(e1.set(x, y, z, order)), k);

/** Lays a mood over the pose the body is in: `k` 0 (nothing) to 1, `t` the seconds it has gone on; `both`, a happy one waves both arms. */
export function emote(body: Human, mood: Mood, k: number, t: number, both = false) {
  const face = body.mesh.morphTargetInfluences, b = body.bones;
  if (face) for (const [i, m] of MOODS.entries()) face[i] = m === mood ? k : 0;
  if (k <= 0) return;
  for (const [n, s] of [["R", -1], ["L", 1]] as const) {
    if (mood === "startled") {
      // Both hands fly up, open, either side of the face, and tremble.
      const shake = 0.03 * Math.sin(t * 38 + s);
      toward(b[`arm${n}`], -0.55 + shake, 0, s * 0.75, "ZXY", k); toward(b[`fore${n}`], -2.05 + shake, 0, 0, "YXZ", k); b[`fore${n}`].quaternion.multiply(q1.setFromEuler(e1.set(0, s * 1.3 * k, 0))); toward(b[`hand${n}`], -0.5, 0, s * 0.15, "XYZ", k);
    } else if (n === "R" || both) {
      // Out from the shoulder and up from the elbow, palm to you, the forearm rocking: a wave, or with both arms a cheer.
      const rock = 0.32 * Math.sin(t * 9 + (both ? s : 0));
      toward(b[`arm${n}`], -0.35, 0, s * 1.25, "ZXY", k); toward(b[`fore${n}`], 0, s * 1.4, s * (1.65 + rock), "ZYX", k); toward(b[`hand${n}`], 0, 0, 0, "XYZ", k);
    } else {
      toward(b.armL, 0.25, 0, 0.5, "ZXY", k); toward(b.foreL, -1.5, -0.9, 0, "YXZ", k);   // the other hand on the hip
    }
  }
  // Startled leans away from it; happy sways with the wave.
  if (mood === "startled") b.spine.quaternion.multiply(q1.setFromEuler(e1.set(-0.2 * k, 0, 0)));
  else { b.chest.quaternion.multiply(q1.setFromEuler(e1.set(-0.06 * k, 0, 0.05 * k * Math.sin(t * 4.5)))); b.head.quaternion.multiply(q1.setFromEuler(e1.set(-0.08 * k, 0, -0.1 * k))); }
}
