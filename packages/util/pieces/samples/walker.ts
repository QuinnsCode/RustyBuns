// The friend for the sample and its test: a walk with stops in it, and what reaches you over a bumpy connection.
import { mulberry32 } from "../../src/index.ts";
import type { Place } from "../../src/friend.ts";

/** An update every 200 ms, drawn 250 behind, as Mythic Masters has it. Times are milliseconds. */
export const NET = { every: 200, behind: 250, coast: 300 } as const;
/** Each lap they walk for the first share of it, then stand. */
const LAP = 8000, WALK = 0.75;

/** Where they really are: round a flat ring, standing still for the last quarter of each lap. */
export function really(t: number): Place & { moving: boolean } {
  const lap = Math.floor(t / LAP), part = (t % LAP) / LAP, a = (lap + Math.min(1, part / WALK)) * Math.PI * 2;
  return { x: Math.cos(a) * 6, z: Math.sin(a) * 2.4, yaw: Math.atan2(2.4 * Math.cos(a), -6 * Math.sin(a)), moving: part < WALK };
}

/** The updates for this long: each up to `late` ms late, in order, and one in ten lost. Seeded, so it is the same each time. */
export function updates(until: number, late = 60, seed = 9): (Place & { at: number; moving: boolean })[] {
  const rand = mulberry32(seed), out: (Place & { at: number; moving: boolean })[] = [];
  for (let t = 0, at = 0; t < until; t += NET.every) { at = Math.max(at, t + 40 + rand() * late); if (t === 0 || rand() > 0.1) out.push({ ...really(t), at }); }
  return out;
}
