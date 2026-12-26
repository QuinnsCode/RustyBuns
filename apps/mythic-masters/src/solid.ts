// A beast's body as round-ended rods, one along each bone and as thick as the skin on it, with which part of the body each
// belongs to (the trunk, one leg, one wing, a head, the tail). The game keeps a limb out of the body with them (beasts.ts), and
// the motion lab (scripts/motion.ts) measures with them how far one part sinks into another.
import type { BeastRig } from "./beasts.ts";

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
