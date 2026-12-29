// A titan in a film (src/world/titan-models/), told where to be by the second of a shot. Its body has a memory (springs, a
// gait, its breath on the air), so a shot begins by letting it settle out of sight, and a jump into the middle of one runs
// up to there.
import * as THREE from "three";
import { type Hoof, type Phase, type TitanId, titanModel } from "../world/titan-models/index.ts";
import type { Kit } from "./kit.ts";

export interface Walk {
  /** Metres it is sunk by, at second s: asleep, the ox is a hill with its feet in the ground. */
  sunk?: (s: number) => number;
  x: number; y: number; z: number; yaw: number;
  /** Metres a second, and what it is up to at second s (negative while it settles). */
  v: number; phase: (s: number) => Phase; settle: number; pace?: number; jaw?: (s: number) => number; tail?: (s: number) => number; face?: (s: number) => number;
  /** Which way the body lies behind it: radians it has turned for every metre it has come. */
  bend?: number;
  /** Metres it is ahead of that at second s, and a serpent's own shape (titan.ts `line`, `own`), `d` metres behind the nose. */
  ahead?: (s: number) => number; line?: (s: number, d: number) => number; own?: (s: number, d: number) => number;
  feet?: (s: number) => readonly Hoof[];
}

export function giant(kit: Kit, id: TitanId) {
  const model = titanModel(id), g = kit.prop(model.group, () => model.dispose());
  g.traverse((o) => { if (o instanceof THREE.Mesh && (o.name === "blue ox" || o.name === "pines")) o.castShadow = o.receiveShadow = true; });
  let on: Walk | null = null, at = 0;
  return { group: g, play(w: Walk, s: number) {
    const go = (dt: number, t: number) => model.update(dt, { speed: w.v, phase: w.phase(t), jaw: w.jaw?.(t) ?? 0, tail: w.tail?.(t) ?? 0, face: w.face?.(t) ?? 0, ...(w.line && { line: (d: number) => w.line?.(t, d) ?? 0, own: (d: number) => w.own?.(t, d) ?? 1 }), turn: 0, ...(w.feet && { feet: w.feet(t) }) });
    if (on !== w || s < at - 0.05) {
      if (w.bend) for (let i = 0; i < 90; i++) model.update(0.1, { speed: 30, phase: "hunt", jaw: 0, turn: 30 * w.bend });
      for (let i = 0; i < 90; i++) go(0.1, -1); for (let t = 0; t < w.settle; t += 0.1) go(0.1, 0); on = w; at = 0; }
    const pace = w.pace ?? 1;
    while (at < s) { const dt = Math.min(1 / 24, s - at); at += dt; go(dt * pace, at); }
    const way = w.v * s + (w.ahead?.(s) ?? 0); g.on([w.x + Math.cos(w.yaw) * way, w.y - (w.sunk?.(s) ?? 0), w.z + Math.sin(w.yaw) * way], -w.yaw);
  } };
}
