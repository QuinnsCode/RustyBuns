// A beast's body as round-ended rods, one along each bone and as thick as the skin on it, with which part of the body each
// belongs to (the trunk, one leg, one wing, a head, the tail). The game keeps a limb out of the body with them (beasts.ts), and
// the motion lab (scripts/motion.ts) measures with them how far one part sinks into another.
import * as THREE from "three";
import type { Beast, BeastRig } from "./beasts.ts";

type V3 = ArrayLike<number>;
/** A rod from joint `j` to joint `to` (the bone `j` turns), `r` thick at each end, in the model's own units. */
export interface Rod { j: number; to: number; r: number; part: number }
export interface Solid { rods: Rod[];
  /** Which part each joint is of: 0 the trunk, then one a limb. */
  part: Int16Array; names: string[];
  /** Pairs of parts that grow out of one another at the same joint: their first rods always touch. */
  root: Int16Array }

/** The parts: what more than one tip hangs from is trunk, and what only one tip hangs from is that tip's. */
export function partsOf(parents: ArrayLike<number>, sheet: Pick<BeastRig, "feet" | "wings" | "tips">, joints: V3) {
  const n = parents.length, under = new Uint8Array(n), part = new Int16Array(n), names = ["body"], root = new Int16Array(n);
  const isTip = new Uint8Array(n).fill(1);
  for (let j = 1; j < n; j++) isTip[parents[j]!] = 0;
  const tips = [...Array(n).keys()].filter((j) => isTip[j]);
  for (const t of tips) for (let j = t; j >= 0; j = parents[j]!) under[j]!++;
  const mid = sheet.feet.reduce((a, f) => a + joints[f * 3]!, 0) / (sheet.feet.length || 1);
  for (const t of tips) {
    const side = joints[t * 3 + 2]! < 0 ? "left" : "right";
    let line: number[] = [];
    for (let j = t; j > 0 && under[j] === 1; j = parents[j]!) line.push(j);
    if (!line.length) continue;
    const foot = line.some((j) => sheet.feet.includes(j)), wing = line.some((j) => sheet.wings.includes(j));
    // a short stub off the trunk is trunk (an ear, a chin)
    names.push(foot ? `${sheet.feet.length > 2 ? (joints[t * 3]! > mid ? "front " : "hind ") : ""}${side} leg` : wing ? `${side} wing` : joints[t * 3]! < joints[0]! && Math.abs(joints[t * 3 + 2]!) < 0.05 ? "tail" : `${names.length}: ${side} tip`);
    line = line.reverse();
    for (const j of line) { part[j] = names.length - 1; root[j] = parents[line[0]!]!; }
  }
  return { part, names, root };
}

/** How far `p` is from the segment a-b, and how far along it (0 to 1). */
export function near(px: number, py: number, pz: number, a: V3, b: V3, ai = 0, bi = 0): [number, number] {
  const ax = a[ai]!, ay = a[ai + 1]!, az = a[ai + 2]!, dx = b[bi]! - ax, dy = b[bi + 1]! - ay, dz = b[bi + 2]! - az, l = dx * dx + dy * dy + dz * dz;
  const t = l < 1e-12 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l));
  return [Math.hypot(px - ax - dx * t, py - ay - dy * t, pz - az - dz * t), t];
}

export interface Skin { position: V3; skinIndex: ArrayLike<number>; skinWeight: ArrayLike<number>; count: number }
/** The joint each of a skin's vertices moves with most. */
export function owners(s: Skin): Int16Array {
  const out = new Int16Array(s.count);
  for (let v = 0; v < s.count; v++) { let top = 0; for (let n = 1; n < 4; n++) if (s.skinWeight[v * 4 + n]! > s.skinWeight[v * 4 + top]!) top = n; out[v] = s.skinIndex[v * 4 + top]!; }
  return out;
}

export function solidOf(joints: V3, parents: ArrayLike<number>, sheet: Pick<BeastRig, "feet" | "wings" | "tips">, skin: Skin): Solid {
  const { part, names, root } = partsOf(parents, sheet, joints), own = owners(skin), rods: Rod[] = [], n = parents.length;
  const kids: number[][] = Array.from({ length: n }, () => []);
  for (let j = 1; j < n; j++) kids[parents[j]!]!.push(j);
  const far: number[][] = [];
  for (let j = 0; j < n; j++) for (const to of kids[j]!) { rods.push({ j, to, r: 0, part: part[to]! }); far.push([]); }
  const of: number[][] = Array.from({ length: n }, () => []);
  rods.forEach((r, i) => of[r.j]!.push(i));
  for (let v = 0; v < skin.count; v++) {
    const j = own[v]!, x = skin.position[v * 3]!, y = skin.position[v * 3 + 1]!, z = skin.position[v * 3 + 2]!;
    let best = -1, d = Infinity;
    for (const i of of[j]!) { const [e, t] = near(x, y, z, joints, joints, j * 3, rods[i]!.to * 3); if (t > 0.02 && t < 0.98 && e < d) { d = e; best = i; } }
    if (best >= 0) far[best]!.push(d);
  }
  // the middle of how far its skin stands off it: spikes and a mane don't make a body thick
  rods.forEach((r, i) => { const a = far[i]!.sort((p, q) => p - q); r.r = a.length > 7 ? a[Math.floor(a.length * 0.4)]! : 0; });
  return { rods, part, names, root };
}

const kept = new WeakMap<Beast, Solid>();
/** A beast's rods, worked out once and shared by every body made of it. */
export function solidFor(b: Beast): Solid {
  let s = kept.get(b);
  if (!s) {
    const count = b.rig.skinIndex.length / 4, position = new Float32Array(count * 3);
    for (const { geometry, start, count: n } of b.model.parts) { const at = geometry.getAttribute("position"); for (let i = 0; i < n; i++) { position[(start + i) * 3] = at.getX(i); position[(start + i) * 3 + 1] = at.getY(i); position[(start + i) * 3 + 2] = at.getZ(i); } }
    kept.set(b, s = solidOf(b.rig.joints, b.rig.parents, b.sheet, { position, skinIndex: b.rig.skinIndex, skinWeight: b.rig.skinWeight, count }));
  }
  return s;
}

/** Keeps a leg out of the rest of its body. Holds where every joint is now (`place`), and for each joint of each leg how near it
 * may come to each rod that isn't its own: as near as the two are thick, or as near as it was built. */
export class Clear {
  readonly at: Float64Array;
  private readonly turns: THREE.Quaternion[];
  private readonly q = new THREE.Quaternion(); private readonly v = new THREE.Vector3();
  private readonly room = new Map<number, Float32Array>();
  constructor(readonly solid: Solid, private readonly parents: ArrayLike<number>, joints: V3, legs: readonly (readonly number[])[]) {
    this.at = new Float64Array(parents.length * 3);
    this.turns = Array.from({ length: parents.length }, () => new THREE.Quaternion());
    for (const leg of legs) {
      const part = solid.part[leg[leg.length - 1]!]!, thick = Math.max(...solid.rods.filter((r) => r.part === part).map((r) => r.r), 0) * 0.6, root = solid.root[leg[leg.length - 1]!]!;
      for (const j of leg.slice(1)) this.room.set(j, Float32Array.from(solid.rods, (r) => {
        // the rods it hangs between are its own shoulder: they always touch
        if (r.part === part || r.r <= 0 || r.j === root || r.to === root) return 0;
        return Math.min(r.r + thick, near(joints[j * 3]!, joints[j * 3 + 1]!, joints[j * 3 + 2]!, joints, joints, r.j * 3, r.to * 3)[0]);
      }));
    }
  }
  /** Reads where the bones are, in the model's own space. */
  place(bones: readonly THREE.Bone[]) {
    const at = this.at, v = this.v;
    for (let j = 0; j < bones.length; j++) {
      const p = this.parents[j]!, b = bones[j]!, q = this.turns[j]!;
      if (p < 0) { b.position.toArray(at, j * 3); q.copy(b.quaternion); continue; }
      v.copy(b.position).applyQuaternion(this.turns[p]!); at[j * 3] = at[p * 3]! + v.x; at[j * 3 + 1] = at[p * 3 + 1]! + v.y; at[j * 3 + 2] = at[p * 3 + 2]! + v.z;
      q.copy(this.turns[p]!).multiply(b.quaternion);
    }
  }
  /** How far leg joint `j`, at `p`, has to move to be clear of the body: the push into `out`, its length back. `side`: the way out. */
  push(j: number, p: THREE.Vector3, side: number, level: boolean, out: THREE.Vector3): number {
    const room = this.room.get(j), at = this.at, { rods } = this.solid;
    let worst = 0;
    out.set(0, 0, 0);
    if (!room) return 0;
    for (let i = 0; i < rods.length; i++) {
      const need = room[i]!; if (!need) continue;
      const r = rods[i]!, [d, t] = near(p.x, p.y, p.z, at, at, r.j * 3, r.to * 3);
      if (need - d <= worst) continue;
      worst = need - d;
      out.set(p.x - at[r.j * 3]! - (at[r.to * 3]! - at[r.j * 3]!) * t, p.y - at[r.j * 3 + 1]! - (at[r.to * 3 + 1]! - at[r.j * 3 + 1]!) * t, p.z - at[r.j * 3 + 2]! - (at[r.to * 3 + 2]! - at[r.j * 3 + 2]!) * t).divideScalar(Math.max(d, 1e-6));
      out.z += side * 0.8; if (level || out.y > 0) out.y = 0;   // out from under it, never up into it
      out.normalize().multiplyScalar(worst);
    }
    return worst;
  }
  /** The lowest the body itself reaches (not its legs or its tail), under `up`: a way that is up, in the model's space, and how high a point is along it. */
  lowest(up: THREE.Vector3, skip: (part: number) => boolean) {
    let low = Infinity;
    for (const r of this.solid.rods) if (r.r > 0 && !skip(r.part)) for (const j of [r.j, r.to]) low = Math.min(low, this.at[j * 3]! * up.x + this.at[j * 3 + 1]! * up.y + this.at[j * 3 + 2]! * up.z - r.r);
    return low;
  }
}
