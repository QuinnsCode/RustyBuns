// A fleet too big to be actors: one hull many times over, far enough off that its silhouette and its lamps are all there
// is of it. Each ship lights up, goes dark or jumps at its own second.
import * as THREE from "three";
import { hullOf } from "../view/hull-glb.ts";
import { sheetModel } from "../view/ships.ts";
import type { Fire, Vec } from "./fx.ts";
import { bare } from "./nozzles.ts";
import { SHEETS } from "../view/sheets.ts";
import { fineShip } from "./fine.ts";
import { unitOf, lengthOf, sideOf } from "./hull.ts";
import { chance, type Rank } from "./staging.ts";

/** The second ship `i` of a rank jumps, lights its lamps, or loses them (never: Infinity). */
export const jumpsAt = (r: Rank, i: number) => (r.leaves ? r.leaves.from + (i / r.at.length) * r.leaves.over : Infinity);
const litAt = (r: Rank, i: number) => (r.lamps ? r.lamps.from + chance(i, 61) * r.lamps.over : Infinity);
export const diesOut = (r: Rank, i: number) => (r.out && chance(i, 62) < r.out.share ? r.out.from + chance(i, 63) * r.out.over : Infinity);
export const rankAt = (r: Rank, i: number, t: number): [number, number, number] => { const p = r.at[i]!, v = r.vel ?? [0, 0, 0]; return [p[0] + v[0] * t, p[1] + v[1] * t, p[2] + v[2] * t]; };

export class Ranks {
  readonly group = new THREE.Group();
  private parts: { mesh: THREE.InstancedMesh; base: THREE.Matrix4 }[] = [];
  private d = new THREE.Object3D();
  private m = new THREE.Matrix4();
  constructor(readonly rank: Rank, private fine: boolean) {}
  async load() {
    const { kind, at } = this.rank, film = await fineShip(kind, this.fine), hull = await hullOf(kind), lod = hull ? null : sheetModel(kind).children[0], from = hull?.far ?? (lod instanceof THREE.LOD ? lod.levels[1]?.object : undefined);
    if (!film && !from) return;
    const far = film?.deck ?? bare(from!, SHEETS[kind].length).level;
    far.updateMatrixWorld(true);
    far.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.Material)) return;
      const mesh = new THREE.InstancedMesh(o.geometry, o.material, at.length);
      mesh.frustumCulled = false; this.group.add(mesh); this.parts.push({ mesh, base: o.matrixWorld.clone() });
    });
  }
  at(t: number, fire: Fire) {
    const { rank: r, d } = this, k = unitOf(r.kind), long = lengthOf(r.kind), nose: Vec = [Math.cos(r.yaw), 0, -Math.sin(r.yaw)], tint = sideOf(r.kind) === "navy" ? 0xcfe2ff : 0xffb468, burn = sideOf(r.kind) === "navy" ? 0x7fc4ff : 0xff8a38;
    r.at.forEach((_, i) => {
      const p = rankAt(r, i, t), gone = t - jumpsAt(r, i), dead = diesOut(r, i);
      if (gone > 0) for (const n of [0, 1, 2] as const) p[n] += nose[n] * gone * gone * 9000;
      d.position.set(...p); d.rotation.set(0, r.yaw, 0); d.scale.setScalar(gone > 0.35 ? 0 : k); d.updateMatrix();
      for (const { mesh, base } of this.parts) mesh.setMatrixAt(i, this.m.multiplyMatrices(d.matrix, base));
      if (gone > 0.35) return;
      const lit = t > litAt(r, i) && t < dead ? Math.min(1, (t - litAt(r, i)) * 1.5) : 0;
      if (lit) for (const x of [-0.42, 0, 0.44]) fire.trail([p[0] + nose[0] * long * x, p[1] + long * 0.05, p[2] + nose[2] * long * x], [0.01, 0, 0], long * 0.016 * (r.lamps?.k ?? 1), tint, 5 * lit);
      const drive = (r.drive ? Math.min(1, Math.max(0, (t - r.drive.from - (r.at[i]![0] - r.at[0]![0]) * r.drive.wave) / 1.5)) * r.drive.k : 0) * (t < dead ? 1 : 0);
      if (drive) fire.trail([p[0] - nose[0] * long * 0.5, p[1], p[2] - nose[2] * long * 0.5], [-nose[0] * long * 0.45 * drive, 0, -nose[2] * long * 0.45 * drive], long * 0.05, burn, 3 * drive);
    });
    for (const { mesh } of this.parts) mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const { mesh } of this.parts) mesh.dispose(); }
}
