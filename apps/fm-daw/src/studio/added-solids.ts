// What a thing added to the room in 3D (addables.ts, drawn by added-3d.ts) takes up on the floor, so you walk round
// it, not through it (#7556). Pure: jam.ts `solids` reads it off the room roomWith (instrument.ts) builds. App screens
// stay walk-through: they only open a page.
import type { Added, AddableId } from "./addables.ts";
import type { Rect } from "./walk.ts";

/** One box under a model, in its own frame (front toward +z): width across, depth, and `x` across from its middle. */
type Foot = { w: number; d: number; x?: number };

/** Each catalog thing's footprint, near its model's size in added-3d.ts. A thing not in here stands on `ANY`. */
const FEET: Partial<Record<AddableId, readonly Foot[]>> = {
  "drum-machine": [{ w: 0.9, d: 0.6 }],
  sampler: [{ w: 0.9, d: 0.6 }],
  keys: [{ w: 1.2, d: 0.45 }],
  "bass-synth": [{ w: 0.7, d: 0.45 }],
  kit: [{ w: 1.6, d: 1.2 }],
  decks: [{ w: 1.5, d: 0.7 }],
  "speaker-stack": [{ w: 0.6, d: 0.7 }],
  "amp-pedals": [{ w: 1.2, d: 0.6 }],
  "synth-wall": [{ w: 1.0, d: 0.5 }],
  "mixing-desk": [{ w: 1.9, d: 0.8 }],
  monitors: [{ w: 0.45, d: 0.4, x: -0.7 }, { w: 0.45, d: 0.4, x: 0.7 }],
  mic: [{ w: 0.4, d: 0.4 }],
  "cameras-lights": [{ w: 0.8, d: 0.8, x: -0.5 }, { w: 0.4, d: 0.4, x: 0.6 }],
  "eurorack-wall": [{ w: 2.4, d: 0.4 }],
};
/** A thing with no footprint of its own yet (a new catalog entry): a box about a stand's size. */
const ANY: readonly Foot[] = [{ w: 0.8, d: 0.8 }];

/** A thing lifted this high has room to walk under it, metres. */
const HEADROOM = 1.9;

/** How wide a thing stands, metres: the step from it to a copy beside it (arrange-plan.ts). */
export const footWidth = (a: Added): number => Math.max(...((a.form === "3d" ? FEET[a.id] : undefined) ?? ANY).map((f) => 2 * Math.abs(f.x ?? 0) + f.w));

/** The floor the room's 3D things stand on, turned the way each faces. */
export function addedSolids(added: readonly Added[]): Rect[] {
  return added.filter((a) => a.form === "3d" && (a.y ?? 0) < HEADROOM).flatMap((a) => (FEET[a.id] ?? ANY).map((f) => {
    const x = f.x ?? 0;
    // the model's +x, turned by its yaw as three.js turns it (rotation.y)
    return { cx: a.at[0] + x * Math.cos(a.yaw), cz: a.at[1] - x * Math.sin(a.yaw), hw: f.w / 2, hd: f.d / 2, turn: a.yaw };
  }));
}
