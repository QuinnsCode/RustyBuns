// Legs that bend. Auto-rig finds a leg by its thickness, so a short or stout one came out as one bone, or none of its own:
// it swung like a stick from the body (71 of 232 legs), or bent only at the ankle. Every leg here gets a hip and a knee of its
// own above the ankle before a Puppet is made of the beast, and the skin along it is shared out between them. The model's
// files stay as they are.
import type { RigResult } from "@rustybuns/rig";
import type { Beast, BeastRig } from "./beasts.ts";
import { firmFace } from "./skull.ts";

type P3 = [number, number, number];
/** Where down the leg (0 the hip, 1 the ankle) the knee goes, and over how much of it either side the skin goes from the thigh to the shin. */
const KNEE = 0.5, SOFT = 0.2;
/** How far (of the leg's length) a knee stands off the straight line from hip to ankle at least, so the solver bends it that way. */
const BENT = 0.07;
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** One leg to be jointed: the bone it hangs from (`on`), its ankle or toe (`last`), and where its hip and knee go. */
interface Leg { on: number; last: number; hip: P3; knee: P3; own: boolean; girth: number }

/** Every leg with fewer than two bones of its own above the ankle. */
function shortLegs(rig: RigResult, sheet: BeastRig, at: (v: number) => P3): Leg[] {
  const P = rig.parents, J = rig.joints, joint = (j: number): P3 => [J[j * 3]!, J[j * 3 + 1]!, J[j * 3 + 2]!];
  const hangs = new Int32Array(P.length);
  for (let j = 0; j < P.length; j++) if (!P.includes(j)) for (let q = j; q >= 0; q = P[q]!) hangs[q]!++;
  const mid = sheet.feet.reduce((a, f) => a + J[f * 3]!, 0) / sheet.feet.length, out: Leg[] = [];
  for (const foot of sheet.feet) {
    const a = P[foot]!, last = a > 0 && hangs[a] === 1 ? a : foot, on = P[last]!;
    if (on < 0) continue;
    const own = on > 0 && hangs[on] === 1;
    if (own && P[on]! >= 0 && hangs[P[on]!] === 1 && P[on]! > 0) continue;   // a hip and a knee already
    const end = joint(last), top = joint(on);
    // a leg with no bone of its own hangs from the body's middle: its hip goes straight up the leg from the ankle
    const hip: P3 = own ? top : [end[0] + (top[0] - end[0]) * 0.25, Math.max(top[1], end[1] + 0.12 * sheet.height), end[2] * 0.85];
    const span = Math.hypot(hip[0] - end[0], hip[1] - end[1], hip[2] - end[2]);
    if (span < 0.08 * sheet.height) continue;   // no room for a knee
    // the knee sits in the middle of the leg's own flesh, on the side it bends to: an elbow behind, a knee ahead
    const fore = sheet.feet.length === 4 && J[foot * 3]! > mid, dir = fore ? -1 : 1, sum: P3 = [0, 0, 0];
    const line: P3 = [hip[0] + (end[0] - hip[0]) * KNEE, hip[1] + (end[1] - hip[1]) * KNEE, hip[2] + (end[2] - hip[2]) * KNEE];
    let n = 0;
    const far: number[] = [];
    for (let v = 0; v < rig.skinIndex.length / 4; v++) {
      if (strongest(rig, v) !== on) continue;
      const p = at(v), r = Math.hypot(p[0] - line[0], p[2] - line[2]);
      if (Math.abs(p[1] - line[1]) > 0.12 * span || r > 0.45 * span || p[2] * end[2] < 0) continue;
      sum[0] += p[0]; sum[2] += p[2]; n++; far.push(r);
    }
    const knee: P3 = n > 5 ? [(sum[0] / n + line[0]) / 2, line[1], (sum[2] / n + line[2]) / 2] : line;
    if ((knee[0] - line[0]) * dir < BENT * span) knee[0] = line[0] + dir * BENT * span;
    far.sort((x, y) => x - y);
    out.push({ on, last, hip, knee, own, girth: Math.max(0.12 * span, far[Math.floor(far.length * 0.8)] ?? 0.25 * span) });
  }
  return out;
}
function strongest(rig: RigResult, v: number) {
  let top = 0;
  for (let n = 1; n < 4; n++) if (rig.skinWeight[v * 4 + n]! > rig.skinWeight[v * 4 + top]!) top = n;
  return rig.skinIndex[v * 4 + top]!;
}

/** Kept on the legs their files give them: a fish that stands on its fins, and a hare whose hop is set for legs hung from one joint. */
const AS_BUILT = new Set(["fur-bearing-trout", "jackalope"]);
/** The beast with a hip and a knee in every leg. The same beast back when none is missing. */
export function jointed(built: Beast): Beast {
  if (AS_BUILT.has(built.model.name)) return built;
  const beast = firmFace(built);
  const { rig, sheet, model } = beast, at0: Float32Array = new Float32Array(rig.skinIndex.length / 4 * 3);
  for (const { geometry, start, count } of model.parts) {
    const at = geometry.getAttribute("position");
    for (let i = 0; i < count; i++) { at0[(start + i) * 3] = at.getX(i); at0[(start + i) * 3 + 1] = at.getY(i); at0[(start + i) * 3 + 2] = at.getZ(i); }
  }
  const at = (v: number): P3 => [at0[v * 3]!, at0[v * 3 + 1]!, at0[v * 3 + 2]!];
  const legs = shortLegs(rig, sheet, at);
  if (!legs.length) return beast;

  // the joints again in an order that keeps a parent ahead of its children, each new pair just before the ankle it carries
  const J = rig.parents.length, now = new Int32Array(J), joints: number[] = [], parents: number[] = [], names: string[] = [], made = legs.map(() => ({ hip: 0, knee: 0 }));
  const add = (p: ArrayLike<number>, parent: number, name: string) => { joints.push(p[0]!, p[1]!, p[2]!); parents.push(parent); names.push(name); return parents.length - 1; };
  for (let j = 0; j < J; j++) {
    const i = legs.findIndex((l) => l.last === j), was = rig.parents[j]!, name = sheet.names?.[j] ?? "";
    let parent = was < 0 ? -1 : now[was]!;
    if (i >= 0) {
      const l = legs[i]!;
      made[i]!.hip = l.own ? parent : add(l.hip, parent, `${name}_hip`);
      parent = made[i]!.knee = add(l.knee, made[i]!.hip, `${name}_knee`);
    }
    now[j] = add(rig.joints.subarray(j * 3, j * 3 + 3), parent, name);
  }

  const skinIndex = new Uint16Array(rig.skinIndex.length), skinWeight = new Float32Array(rig.skinWeight.length);
  const share = new Map<number, number>();
  for (let v = 0; v < rig.skinIndex.length / 4; v++) {
    share.clear();
    const give = (j: number, w: number) => { if (w > 1e-4) share.set(j, (share.get(j) ?? 0) + w); }, p = at(v);
    for (let n = 0; n < 4; n++) {
      const j = rig.skinIndex[v * 4 + n]!, w = rig.skinWeight[v * 4 + n]!;
      if (!w) continue;
      // the leg this skin is nearest, of those on this bone
      let best = -1, off = Infinity, down = 0;
      legs.forEach((l, i) => {
        if (l.on !== j) return;
        const e = rig.joints.subarray(l.last * 3, l.last * 3 + 3), d = [e[0]! - l.hip[0], e[1]! - l.hip[1], e[2]! - l.hip[2]] as const, len = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        const t = ((p[0] - l.hip[0]) * d[0] + (p[1] - l.hip[1]) * d[1] + (p[2] - l.hip[2]) * d[2]) / len, c = Math.max(0, Math.min(1, t));
        const r = Math.hypot(p[0] - l.hip[0] - d[0] * c, p[1] - l.hip[1] - d[1] * c, p[2] - l.hip[2] - d[2] * c);
        if (r < off) { off = r; best = i; down = t; }
      });
      if (best < 0) { give(now[j]!, w); continue; }
      const l = legs[best]!, shin = smooth((down - KNEE + SOFT) / (2 * SOFT));
      // a leg with no bone of its own takes its skin off the body's: all of it down the leg, fading out up into the flank and across the belly
      const mine = l.own ? 1 : smooth((down + 0.05) / 0.45) * (1 - smooth((off / l.girth - 1.15) / 0.9));
      give(now[j]!, w * (1 - mine)); give(made[best]!.hip, w * mine * (1 - shin)); give(made[best]!.knee, w * mine * shin);
    }
    const top = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, [, w]) => a + w, 0) || 1;
    top.forEach(([j, w], n) => { skinIndex[v * 4 + n] = j; skinWeight[v * 4 + n] = w / sum; });
  }
  const to = (list: number[]) => list.map((j) => now[j]!);
  return {
    ...beast, knees: made.map((m) => m.knee), rig: { ...rig, joints: Float32Array.from(joints), parents: Int32Array.from(parents), skinIndex, skinWeight },
    sheet: { ...sheet, tips: to(sheet.tips), feet: to(sheet.feet), wings: to(sheet.wings), ...(sheet.names ? { names } : {}) },
  };
}
