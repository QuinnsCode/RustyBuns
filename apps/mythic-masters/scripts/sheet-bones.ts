// The skeleton a beast's sheet already draws (beasts/<id>.json `nodes` and `links`), as the rig's bones, for a sheet that
// says `"rig": { "from": "sheet" }`. The voxel rigger guesses a skeleton from the mesh's shape: on the hodag it gave each
// horn and spine a bone, hung the two front legs off different ones and found no neck, head or jaw. A sheet's nodes are
// where its author put the joints, and `l_` nodes have a mirrored twin, so both sides bend alike.
import type * as THREE from "three";
import { arr, num, obj, opt, raw, rec, str } from "@rustybuns/util/guard";
import type { Drawn, RigResult } from "@rustybuns/rig";
import type { Model } from "@rustybuns/rig/model";

const Triple = arr(num(-100, 100), 3, { min: 3 });
export const Drawing = obj({ root: str(40), nodes: rec(arr(num(-100, 100), 4, { min: 4 }), 400), links: arr(arr(str(40), 2, { min: 2 }), 800), offset: opt(Triple), scale: opt(raw), parts: opt(arr(raw, 400)) });
const FootPart = obj({ kind: str(40), at: opt(str(40)), len: opt(num(0, 10)) });
export type Drawing = ReturnType<typeof Drawing>;

const twin = (n: string) => (n.startsWith("l_") ? `r_${n.slice(2)}` : n);

/** The bones, in the rig's space (standing on y = 0, box diagonal 2), parents first. A foot node is the ankle: each gets a
 *  toe on the ground ahead of it, which the steps are planned for. */
export function sheetBones(s: Drawing, bounds: readonly number[]): Drawn & { names: string[]; feet: number[] } {
  if (s.scale !== undefined || s.offset !== undefined) throw new Error("a sheet with an offset or scale can't give its bones yet");
  const at = new Map<string, number[]>(), near = new Map<string, string[]>();
  for (const [n, v] of Object.entries(s.nodes)) { at.set(n, v); if (n.startsWith("l_")) at.set(twin(n), [v[0]!, v[1]!, -v[2]!, v[3]!]); }
  const link = (a: string, b: string) => { near.set(a, [...(near.get(a) ?? []), b]); near.set(b, [...(near.get(b) ?? []), a]); };
  for (const [a, b] of s.links) { link(a!, b!); if (a!.startsWith("l_") || b!.startsWith("l_")) link(twin(a!), twin(b!)); }
  const [x0, y0, z0, x1, y1, z1] = bounds as [number, number, number, number, number, number], k = 2 / Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  const fit = (v: readonly number[]) => [(v[0]! - (x0 + x1) / 2) * k, (v[1]! - y0) * k, (v[2]! - (z0 + z1) / 2) * k];
  const names: string[] = [], joints: number[] = [], parents: number[] = [], feet: number[] = [];
  const toes = new Map<string, number>();
  for (const p of s.parts ?? []) { const f = FootPart(p); if (f.kind === "foot" && f.at && at.get(f.at)![1]! - y0 < 0.25 * (y1 - y0)) { toes.set(f.at, f.len ?? 0.2); toes.set(twin(f.at), f.len ?? 0.2); } }
  const grow = (n: string, from: number, came: string | null) => {
    const v = at.get(n), j = names.length;
    if (!v) throw new Error(`the sheet links a node it doesn't have: ${n}`);
    if (names.includes(n)) throw new Error(`the sheet's links make a loop at ${n}`);
    names.push(n); parents.push(from); joints.push(...fit(v));
    const len = toes.get(n);
    if (len !== undefined) { names.push(`${n}_toe`); parents.push(j); feet.push(names.length - 1); joints.push(...fit([v[0]! + len * 0.6, y0, v[2]!])); }
    for (const o of near.get(n) ?? []) if (o !== came) grow(o, j, n);
  };
  grow(s.root, -1, null);
  if (names.length !== at.size + feet.length) throw new Error("the sheet has nodes its links never reach");
  return { joints, parents, names, feet };
}

/** Horns, teeth, claws, eyes and spines don't bend: every unconnected piece of a hard material takes one set of weights
 *  whole, the one where it meets the body, so it turns with the bone under it. */
export function rigid(model: Model, r: RigResult) {
  const HARD = /^(spike|claw|fang|eye|pupil|glint|horn|tooth|dark|mouth)$/;
  const P = model.positions, body: number[] = [];
  const named = (m: THREE.Material | THREE.Material[]) => (Array.isArray(m) ? m[0] : m)?.name ?? "";
  for (const p of model.parts) if (!HARD.test(named(p.material))) for (let i = p.start; i < p.start + p.count; i++) body.push(i);
  for (const p of model.parts) {
    if (!HARD.test(named(p.material))) continue;
    // corners that share a place are one corner (a hard edge splits them)
    const own = new Map<string, number>(), up = Array.from({ length: p.count }, (_, i) => i);
    const top = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]!]!; i = up[i]!; } return i; };
    for (let i = 0; i < p.count; i++) { const v = (p.start + i) * 3, key = `${P[v]!.toFixed(4)},${P[v + 1]!.toFixed(4)},${P[v + 2]!.toFixed(4)}`; const o = own.get(key); if (o === undefined) own.set(key, i); else up[top(i)] = top(o); }
    const ix = p.geometry.index!.array;
    for (let i = 0; i < ix.length; i += 3) { up[top(ix[i]!)] = top(ix[i + 1]!); up[top(ix[i + 1]!)] = top(ix[i + 2]!); }
    const pieces = new Map<number, number[]>();
    for (let i = 0; i < p.count; i++) { const t = top(i); pieces.set(t, [...(pieces.get(t) ?? []), p.start + i]); }
    for (const piece of pieces.values()) {
      let best = piece[0]!, far = Infinity;
      for (const v of piece) for (const b of body) { const d = (P[v * 3]! - P[b * 3]!) ** 2 + (P[v * 3 + 1]! - P[b * 3 + 1]!) ** 2 + (P[v * 3 + 2]! - P[b * 3 + 2]!) ** 2; if (d < far) { far = d; best = b; } }
      const idx = r.skinIndex.slice(best * 4, best * 4 + 4), wt = r.skinWeight.slice(best * 4, best * 4 + 4);
      for (const v of piece) { r.skinIndex.set(idx, v * 4); r.skinWeight.set(wt, v * 4); }
    }
  }
}

/** How far the skin itself goes: forward, along and across. A sheet's skeleton stops inside the snout and the toes, so its
 * joints would measure the body short (frames.ts `drawn`). */
export function skinReach(p: ArrayLike<number>): [number, number, number] {
  let front = 0, long = 0, wide = 0;
  for (let i = 0; i < p.length; i += 3) { front = Math.max(front, p[i]!); long = Math.max(long, Math.abs(p[i]!)); wide = Math.max(wide, Math.abs(p[i + 2]!)); }
  return [+front.toFixed(4), +long.toFixed(4), +wide.toFixed(4)];
}
