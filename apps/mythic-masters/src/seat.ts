// A face's features sit on the face. The sheets place an eye, a brow, a nostril or a tooth once and mirror it, but the head
// under them is not the same on both sides, so one of a pair sank in and the other hung in the air beside it.
import * as THREE from "three";
import type { Model } from "@rustybuns/rig/model";

const BODY = /^(hide|skin|fur|scale|face|feather|head|pale|cream|bark|stone|hood|suit|robe)$/;
/** An eye moves as one piece: its ball with the pupil, glint, lid and lashes on it. */
const EYE = /^(eye|white|iris|pupil|glint|lid|kohl|snake_eye|inner_eye)$/;
const FEATURE = /^(brow|nose|nostril|dark|tooth|teeth|fang|lip)$/;
/** Never a brow, however near the eye it grows. */
const GROWS = /horn|antler|ear|spike|beak|quill|cloud|flame|wing|tuft|whisker/;
/** How far out of the skin a feature's middle may stand and how far it may sink, of its own half size; under `LOOSE` of the body's height off, it is left as built. */
const OUT = 0.3, IN = 0.45, LOOSE = 0.004;
/** A brow is at most this many times as long as its eye, and belongs to one this near (of the body's height). Some are loose bits of the hide's own part. */
const BROW = 1.9, BY_EYE = 0.13;
/** Bigger than this (of the body's height) it isn't a feature stuck on a face: a mouth's lining, a muzzle, a mask. */
const BIG = 0.16;

interface Piece { spots: { at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; i: number }[]; box: THREE.Box3; eye: boolean; brow: boolean }

const longest = (v: THREE.Vector3) => Math.max(v.x, v.y, v.z);
/** Splits a part into the pieces that aren't joined to one another. */
function piecesOf(g: THREE.BufferGeometry, eye: boolean, brow = false): Piece[] {
  const at = g.getAttribute("position"), index = g.getIndex(), n = at.count, up = Int32Array.from({ length: n }, (_, i) => i), same = new Map<string, number>();
  const top = (i: number) => { while (up[i] !== i) { up[i] = up[up[i]!]!; i = up[i]!; } return i; };
  for (let i = 0; i < n; i++) { const k = `${at.getX(i).toFixed(4)},${at.getY(i).toFixed(4)},${at.getZ(i).toFixed(4)}`, was = same.get(k); if (was === undefined) same.set(k, i); else up[top(i)] = top(was); }
  const v = (i: number) => (index ? index.getX(i) : i);
  for (let i = 0; i + 2 < (index ? index.count : n); i += 3) { const a = top(v(i)); up[top(v(i + 1))] = a; up[top(v(i + 2))] = a; }
  const out = new Map<number, Piece>(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const k = top(i), piece = out.get(k) ?? { spots: [], box: new THREE.Box3(), eye, brow };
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
    else if (FEATURE.test(name)) pieces.push(...piecesOf(g, false, name === "brow"));
  }
  const body = named.filter(({ name }) => BODY.test(name)), hide = body.map(({ g }) => { g.computeBoundingBox(); all.union(g.boundingBox!); return piecesOf(g, false, true); });
  if (!body.length) return 0;
  const tall = all.max.y - all.min.y, mid = new THREE.Vector3(), size = new THREE.Vector3(), other = new THREE.Vector3(), near = new THREE.Vector3();
  // what lies on an eyeball goes with the biggest piece it touches
  const eyes: Piece[] = [], rest: Piece[] = [];
  for (const p of pieces.sort((a, b) => b.box.getSize(size).length() - a.box.getSize(other).length())) {
    const on = p.eye && eyes.find((e) => e.box.distanceToPoint(p.box.getCenter(mid)) < 0.25 * e.box.getSize(size).length());
    if (on) on.spots.push(...p.spots); else (p.eye ? eyes : rest).push(p);
  }
  // a small loose bit of hide beside an eye is its brow
  const loose = new Set<object>();
  body.forEach(({ g }, n) => {
    const own = new Set<number>();
    for (const p of hide[n]!) {
      p.box.getCenter(mid);
      if (p.spots.length < 3 || p.box.getSize(size).length() > BIG * tall * 1.5 || !eyes.some((e) => e.box.distanceToPoint(mid) < BY_EYE * tall * 0.5 && e.box.getCenter(other).y < mid.y)) continue;
      rest.push(p); loose.add(g); for (const { i } of p.spots) own.add(i);
    }
    const at = g.getAttribute("position"), index = g.getIndex(), v = (i: number) => (index ? index.getX(i) : i);
    for (let i = 0; i + 2 < (index ? index.count : at.count); i += 3) { if (own.has(v(i))) continue; const t = new THREE.Triangle(); t.setFromAttributeAndIndices(at, v(i), v(i + 1), v(i + 2)); if (t.getArea() > 1e-10) skin.push(t); }
  });
  if (!skin.length) return 0;
  // and so is one right over an eye that the sheet coloured as something else: a scute, a claw, a lock of mane
  for (const { g, name } of named) {
    if (EYE.test(name) || FEATURE.test(name) || BODY.test(name) || GROWS.test(name)) continue;
    for (const p of piecesOf(g, false, true)) {
      p.box.getCenter(mid);
      if (longest(p.box.getSize(size)) > BIG * tall || !eyes.some((e) => { const long = longest(e.box.getSize(near)); e.box.getCenter(other); return mid.y > other.y && mid.distanceTo(other) < 2.2 * long && Math.sign(mid.z) === Math.sign(other.z); })) continue;
      rest.push(p); loose.add(g);
    }
  }
  let moved = 0;
  const best = new THREE.Vector3(), out = new THREE.Vector3(), n = new THREE.Vector3();
  for (const p of [...eyes, ...rest]) {
    p.box.getCenter(mid); p.box.getSize(size);
    if (Math.max(size.x, size.y, size.z) > BIG * tall) continue;
    if (p.brow) {
      const by = eyes.map((e) => ({ far: e.box.getCenter(other).distanceTo(mid), long: longest(e.box.getSize(near)) })).sort((a, b) => a.far - b.far)[0], k = by && by.far < BY_EYE * tall ? Math.min(1, (BROW * by.long) / longest(size)) : 1;
      if (k < 1) { for (const { at, i } of p.spots) at.setXYZ(i, mid.x + (at.getX(i) - mid.x) * k, mid.y + (at.getY(i) - mid.y) * k, mid.z + (at.getZ(i) - mid.z) * k); size.multiplyScalar(k); moved++; }
    }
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
  for (const { g, name } of named) if (EYE.test(name) || FEATURE.test(name) || loose.has(g)) { g.getAttribute("position").needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); }
  return moved;
}
