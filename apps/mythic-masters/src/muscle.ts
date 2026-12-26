// Muscle under the skin: every bone of a limb carries a belly that thickens as the joint past it folds or as it takes weight,
// thins as the limb stretches out, and shakes when a foot lands or a blow does. One number a bone and one small push along the
// normal a vertex, so it costs a phone no draw and no texture.
import * as THREE from "three";
import type { Beast } from "./beasts.ts";
import { near, owners, solidFor } from "./solid.ts";

/** How far a full flex pushes the skin out (of how thick the limb is there), and how far a limb stretched straight draws in. */
const SWELL = 0.34, DRAWN = 0.1;
/** The flesh's spring: how stiff, and how little it is damped, so a landing leaves it shaking a moment. */
const SPRING = { k: 420, damp: 0.38 } as const;

const made = new WeakMap<Beast, Float32Array>();
/** For each vertex the bone whose muscle it lies on, and how far a full flex of it pushes the skin (model units). */
export function bellies(b: Beast): Float32Array {
  let out = made.get(b);
  if (out) return out;
  const { rig, model } = b, solid = solidFor(b), J = rig.joints, count = rig.skinIndex.length / 4;
  out = new Float32Array(count * 2);
  const own = owners({ position: [], skinIndex: rig.skinIndex, skinWeight: rig.skinWeight, count });
  // a limb's own bones, longest rod first where one forks, and thick enough to have muscle on them
  const rod = new Map<number, (typeof solid.rods)[number]>(), long = (r: (typeof solid.rods)[number]) => Math.hypot(...[0, 1, 2].map((k) => J[r.to * 3 + k]! - J[r.j * 3 + k]!));
  for (const r of solid.rods) if (r.r > 0 && r.part > 0 && solid.part[r.j]! > 0 && !/wing|tail/.test(solid.names[r.part]!)) { const was = rod.get(r.j); if (!was || long(r) > long(was)) rod.set(r.j, r); }
  for (const { geometry, start, count: n } of model.parts) {
    const at = geometry.getAttribute("position");
    for (let i = 0; i < n; i++) {
      const v = start + i;
      let push = 0;
      for (let k = 0; k < 4; k++) {
        const w = rig.skinWeight[v * 4 + k]!, r = rod.get(rig.skinIndex[v * 4 + k]!);
        if (!w || !r) continue;
        const [d, t] = near(at.getX(i), at.getY(i), at.getZ(i), J, J, r.j * 3, r.to * 3);
        // fullest a third of the way down, as a thigh or a forearm is, and nothing at either joint
        push += w * r.r * SWELL * Math.sin(Math.PI * Math.min(1, t) ** 0.7) ** 1.5 * Math.min(1, d / r.r);
      }
      out[v * 2] = own[v]!; out[v * 2 + 1] = push;
    }
  }
  made.set(b, out);
  return out;
}

export const muscleVertPars = (joints: number) => `attribute vec2 aMuscle;\nuniform float uFlex[ ${joints} ];\n`;
export const MUSCLE_VERT = "\n  transformed += normal * aMuscle.y * uFlex[ int( aMuscle.x + 0.5 ) ];";

/** How hard each bone's muscle is working now, as the shader reads it. */
export class Muscles {
  readonly flex: { value: Float32Array };
  private readonly speed: Float32Array;
  /** Each limb bone with the joint past it, and whether that limb stands on the ground. */
  private readonly limbs: { j: number; to: number; part: number }[] = [];
  private fell = 0;
  constructor(b: Beast) {
    const solid = solidFor(b), n = b.rig.parents.length;
    this.flex = { value: new Float32Array(n) }; this.speed = new Float32Array(n);
    const seen = new Set<number>();
    for (const r of solid.rods) if (r.part > 0 && r.r > 0 && !seen.has(r.j)) { seen.add(r.j); this.limbs.push({ j: r.j, to: r.to, part: r.part }); }
  }
  /** `load(part)`: how much of the body's weight that limb bears (0 to 1). `effort`: how hard the whole body strains (0 to 1).
   * `jolt`: a blow or a landing this frame, how hard. */
  step(dt: number, bones: readonly THREE.Bone[], load: (part: number) => number, effort: number, jolt: number) {
    const f = this.flex.value, by = Math.min(dt, 1 / 30), damp = 2 * SPRING.damp * Math.sqrt(SPRING.k), hit = Math.max(0, jolt - this.fell);
    this.fell = jolt;
    for (const { j, to, part } of this.limbs) {
      const fold = 2 * Math.acos(Math.min(1, Math.abs(bones[to]!.quaternion.w)));
      const want = Math.min(1.3, fold * 0.62 + load(part) * 0.3 + effort * 0.55) - DRAWN;
      this.speed[j]! += (SPRING.k * (want - f[j]!) - damp * this.speed[j]!) * by + hit * 9;
      f[j] = Math.max(-0.4, Math.min(1.6, f[j]! + this.speed[j]! * by));
    }
  }
}
