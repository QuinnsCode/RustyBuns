// How far every eye sees: hulls and craft, in the theater's fog (theater.ts) and on the ground (ground.ts).
import * as dm from "@rustybuns/util/dmath";
import type { Role, ShipKind } from "../names.ts";
import type { Veil } from "./world.ts";

/** How far each hull sees, and how deep into the veils (0: open space only, 1: into rifts, 2: into the shear). */
export const SENSOR: Record<ShipKind, { range: number; tier: number }> = {
  dreadnought: { range: 2200, tier: 0 }, destroyer: { range: 1800, tier: 0 }, frigate: { range: 1500, tier: 0 }, sensor: { range: 3400, tier: 2 },
  corvette: { range: 2000, tier: 0 }, cruiser: { range: 1600, tier: 0 }, carrier: { range: 1500, tier: 0 }, station: { range: 2200, tier: 0 },
  bulwark: { range: 1600, tier: 0 }, minelayer: { range: 1300, tier: 0 }, tender: { range: 1200, tier: 0 },
};
export const CRAFT_SENSOR: Record<Role, { range: number; tier: number }> = {
  interceptor: { range: 700, tier: 0 }, bomber: { range: 600, tier: 0 }, escort: { range: 700, tier: 0 }, scout: { range: 1700, tier: 1 },
};
/** Inside this, anything is seen: no veil hides a hull you could hit with a thrown spanner. */
export const POINT_BLANK = 320;

/** How deep the veils are at a point: 0 in open space. The Theater, a battle's anomalies and the Chase's star all ask it. */
export function veilDepth(f: { veils: Veil[] }, x: number, z: number) {
  let d = 0;
  for (const v of f.veils) if (dm.hypot(x - v.x, z - v.z) < v.r) d = Math.max(d, v.depth);
  return d;
}
