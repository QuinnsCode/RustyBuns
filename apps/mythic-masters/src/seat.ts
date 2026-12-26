// A face's features sit on the face. The sheets place an eye, a brow, a nostril or a tooth once and mirror it, but the head
// under them is not the same on both sides, so one of a pair sank in and the other hung in the air beside it.
import * as THREE from "three";
import type { Model } from "@rustybuns/rig/model";

const BODY = /^(hide|skin|fur|scale|face|feather|head|pale|cream|bark|stone|hood|suit|robe)$/;
/** An eye moves as one piece: its ball with the pupil, glint, lid and lashes on it. */
const EYE = /^(eye|white|iris|pupil|glint|lid|kohl|snake_eye|inner_eye)$/;
const FEATURE = /^(brow|nose|nostril|dark|tooth|teeth|fang|lip)$/;
/** How far out of the skin a feature's middle may stand and how far it may sink, of its own half size; under `LOOSE` of the body's height off, it is left as built. */
const OUT = 0.3, IN = 0.45, LOOSE = 0.004;
/** Bigger than this (of the body's height) it isn't a feature stuck on a face: a mouth's lining, a muzzle, a mask. */
const BIG = 0.16;

interface Piece { spots: { at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; i: number }[]; box: THREE.Box3; eye: boolean }

/** Splits a part into the pieces that aren't joined to one another. */
function piecesOf(g: THREE.BufferGeometry, eye: boolean): Piece[] {
  const at = g.getAttribute("position"), index = g.getIndex(), n = at.count, up = Int32Array.from({ length: n }, (_, i) => i), same = new Map<string, number>();
  const top = (i: number) => { while (up[i] !== i) { up[i] = up[up[i]!]!; i = up[i]!; } return i; };
  for (let i = 0; i < n; i++) { const k = `${at.getX(i).toFixed(4)},${at.getY(i).toFixed(4)},${at.getZ(i).toFixed(4)}`, was = same.get(k); if (was === undefined) same.set(k, i); else up[top(i)] = top(was); }
  const v = (i: number) => (index ? index.getX(i) : i);
  for (let i = 0; i + 2 < (index ? index.count : n); i += 3) { const a = top(v(i)); up[top(v(i + 1))] = a; up[top(v(i + 2))] = a; }
  const out = new Map<number, Piece>(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const k = top(i), piece = out.get(k) ?? { spots: [], box: new THREE.Box3(), eye };
    out.set(k, piece); piece.spots.push({ at, i }); piece.box.expandByPoint(p.fromBufferAttribute(at, i));
  }
  return [...out.values()];
}

/** Moves every loose or sunken eye, brow, nostril and tooth onto the skin nearest it. The model's own points are changed. Returns how many moved. */
export function seat(model: Model): number {
  const skin: THREE.Triangle[] = [], pieces: Piece[] = [], all = new THREE.Box3();
  const named = model.parts.flatMap((p) => (Array.isArray(p.material) ? [] : [{ g: p.geometry, name: p.material.name }]));
  for (const { g, name } of named) {
    if (EYE.test(name)) pieces.push(...piecesOf(g, true));
    else if (FEATURE.test(name)) pieces.push(...piecesOf(g, false));
  }
  for (const { g, name } of named) {
    if (!BODY.test(name)) continue;
    const at = g.getAttribute("position"), index = g.getIndex(), v = (i: number) => (index ? index.getX(i) : i);
    for (let i = 0; i + 2 < (index ? index.count : at.count); i += 3) { const t = new THREE.Triangle(); t.setFromAttributeAndIndices(at, v(i), v(i + 1), v(i + 2)); if (t.getArea() > 1e-10) skin.push(t); all.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c); }
  }
  if (!skin.length) return 0;
  const tall = all.max.y - all.min.y, mid = new THREE.Vector3(), size = new THREE.Vector3(), other = new THREE.Vector3();
  // what lies on an eyeball goes with the biggest piece it touches
  const eyes: Piece[] = [], rest: Piece[] = [];
  for (const p of pieces.sort((a, b) => b.box.getSize(size).length() - a.box.getSize(other).length())) {
    const on = p.eye && eyes.find((e) => e.box.distanceToPoint(p.box.getCenter(mid)) < 0.25 * e.box.getSize(size).length());
    if (on) on.spots.push(...p.spots); else (p.eye ? eyes : rest).push(p);
  }
  let moved = 0;
  const near = new THREE.Vector3(), best = new THREE.Vector3(), out = new THREE.Vector3(), n = new THREE.Vector3();
  for (const p of [...eyes, ...rest]) {
    p.box.getCenter(mid); p.box.getSize(size);
    if (Math.max(size.x, size.y, size.z) > BIG * tall) continue;
    let d = Infinity;
    for (const t of skin) { t.closestPointToPoint(mid, near); const e = near.distanceToSquared(mid); if (e < d - 1e-12) { d = e; best.copy(near); t.getNormal(n); } }
    d = Math.sqrt(d);
    out.copy(mid).sub(best);
    const outside = out.dot(n) >= 0, far = outside ? d : -d;
    if (d < 1e-6) continue; else out.multiplyScalar((outside ? 1 : -1) / d);
    // its half size along the way out of the skin: a flat brow lies on it, a ball sits in it
    const half = (Math.abs(out.x) * size.x + Math.abs(out.y) * size.y + Math.abs(out.z) * size.z) / 2;
    const by = far > OUT * half ? OUT * half - far : p.eye && far < -IN * half ? -IN * half - far : 0;
    if (Math.abs(by) < LOOSE * tall) continue;
    for (const { at, i } of p.spots) at.setXYZ(i, at.getX(i) + out.x * by, at.getY(i) + out.y * by, at.getZ(i) + out.z * by);
    moved++;
  }
  for (const { g, name } of named) if (EYE.test(name) || FEATURE.test(name)) { g.getAttribute("position").needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); }
  return moved;
}
