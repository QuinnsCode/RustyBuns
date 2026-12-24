// The gear room page's own room, as data: a warehouse bay round the gear corner (frame.ts's rack and pedal wall), a
// lounge in it, and where each thing stands. Pure, so room.ts walks round the same footprints lounge.ts draws.
// x runs left to right, z from the back wall (the rack's brick) toward the roller door, y up, all in metres.
import type { Rect } from "../studio/walk.ts";
import { HALF_D, type Bounds } from "./frame.ts";
import type { LoungeModel } from "./lounge-models.ts";
import type { Ledge, PedalFamily } from "@rustybuns/models/pedals";

/** The bay: 12 m across, 9 m from the brick to the roller door. Its back wall is the rack's, so saved rooms stand where they did. */
export const BAY: Bounds = { x0: -6, x1: 6, z0: -HALF_D, z1: 6 };
/** The steel roof deck's underside; the trusses' bottom chords hang at TRUSS. */
export const ROOF = 4.6, TRUSS = 3.85;
/** Where the trusses span the bay (z), and the posts that hold them. */
export const TRUSSES = [-1.4, 1.6, 4.6];
export const POSTS: [number, number][] = [[-3.1, 1.6], [-3.1, 4.6]];

/** The pallet racking along the left wall, past the pedal room's corner: its bays (z ranges), depth and beam heights. */
export const RACKING = { x0: -6, x1: -4.95, bays: [[0.1, 2.6], [2.6, 5.1]] as [number, number][], beams: [0.14, 1.45, 2.75] };

/** The lounge rug and the zone round it. */
export const RUG = { at: [3.95, 2.6] as [number, number], w: 3.3, d: 3.0 };

/** The two desks you can sit at (desks.ts draws them), each its middle and its size (w, d before the turn): the computer
 *  against the right wall, and the CAD bench with its back to the racking. */
export const COMPUTER_AT: [number, number] = [5.6, -0.55], COMPUTER_SIZE: [number, number] = [1.5, 0.7];
export const BENCH_AT: [number, number] = [-3.55, 3.1], BENCH_SIZE: [number, number] = [1.9, 0.75];

/** A model from LOUNGE_MODELS standing somewhere: `yaw` turns its front (+z) about y; `on` stands it on another's top. */
export interface Piece { model: LoungeModel; at: [number, number]; yaw: number; on?: number; y?: number; foot?: [number, number] }

/** Everything Poly Haven brings, where it stands. `foot` (w, d before the turn) is what you walk round. */
export const PIECES: Piece[] = [
  { model: "sofa_02", at: [5.38, 2.6], yaw: -Math.PI / 2, foot: [1.8, 0.85] },
  { model: "industrial_coffee_table", at: [4.15, 2.6], yaw: Math.PI / 2, foot: [0.8, 1.3] },
  { model: "mid_century_lounge_chair", at: [2.75, 1.65], yaw: 1.0, foot: [0.95, 0.95] },
  { model: "modern_arm_chair_01", at: [2.75, 3.6], yaw: 2.2, foot: [0.85, 0.9] },
  { model: "side_table_01", at: [5.45, 1.25], yaw: -Math.PI / 2, foot: [0.56, 0.46] },
  { model: "potted_plant_02", at: [5.45, 4.25], yaw: 0.6, foot: [0.6, 0.6] },
  { model: "potted_plant_04", at: [4.0, 2.35], yaw: 0, on: 1 },
  { model: "wooden_bookshelf_worn", at: [3.35, -2.68], yaw: 0, foot: [1.4, 0.6] },
  { model: "worn_metal_rack", at: [4.85, -2.68], yaw: 0, foot: [0.95, 0.6] },
  { model: "vintage_suitcase", at: [5.15, 5.65], yaw: Math.PI, foot: [1.6, 0.3] },
  { model: "wooden_crate_02", at: [-4.4, 5.35], yaw: 0, foot: [0.55, 1.2] },
  { model: "boombox", at: [-4.4, 5.35], yaw: 0.3, on: 10 },
  { model: "metal_stool_02", at: [-4.3, -1.0], yaw: 0, foot: [0.45, 0.45] },
  { model: "metal_stool_02", at: [3.05, 0.25], yaw: 0, foot: [0.45, 0.45] },
  { model: "plastic_crate_01", at: [5.0, -2.1], yaw: 0.2, foot: [0.32, 0.42] },
  { model: "plastic_crate_01", at: [5.0, -2.1], yaw: -0.15, on: 14 },
  { model: "cardboard_box_01", at: [4.2, 5.5], yaw: 0.4, foot: [0.45, 0.55] },
  { model: "potted_plant_02", at: [2.85, 5.6], yaw: 2.1, foot: [0.6, 0.6] },
  { model: "potted_plant_02", at: [-3.5, 5.5], yaw: -0.9, foot: [0.6, 0.6] },
  { model: "potted_plant_04", at: [3.0, -2.68], yaw: 0.4, on: 7 },
];

/** Factory pendants hung from the trusses (x, z): each a warm lamp. The first ones throw shadows on high. */
export const PENDANTS: [number, number][] = [[-0.1, 0.5], [4.0, 2.6], [-4.0, 1.2], [1.2, 4.6], [-2.2, -1.6]];
/** A floor lamp in the lounge's corner. */
export const FLOOR_LAMP: [number, number] = [5.5, 0.55];

/** Road cases of our own (w, h, d), standing on the floor (x, z) or on the racking's beams. */
export const CASES: { at: [number, number]; y?: number; size: [number, number, number]; yaw: number }[] = [
  { at: [-1.2, 5.35], size: [0.75, 0.62, 0.6], yaw: 0.05 },
  { at: [-1.2, 5.35], y: 0.62, size: [0.62, 0.5, 0.5], yaw: -0.1 },
  { at: [-2.15, 5.4], size: [1.2, 0.5, 0.55], yaw: 0 },
  { at: [-5.48, 1.0], y: 0.14, size: [1.2, 0.55, 0.75], yaw: Math.PI / 2 },
  { at: [-5.48, 2.0], y: 0.14, size: [0.6, 0.6, 0.6], yaw: Math.PI / 2 },
  { at: [-5.48, 3.5], y: 0.14, size: [1.4, 0.8, 0.8], yaw: Math.PI / 2 },
  { at: [-5.48, 4.4], y: 1.45, size: [0.7, 0.7, 0.7], yaw: Math.PI / 2 },
  { at: [-5.48, 0.9], y: 2.75, size: [0.9, 0.5, 0.6], yaw: Math.PI / 2 },
];
/** Cardboard boxes on the racking's upper beams (x, z, y, yaw). */
export const SHELF_BOXES: [number, number, number, number][] = [
  [-5.5, 0.4, 1.45, 0.1], [-5.45, 0.95, 1.45, -0.2], [-5.5, 1.5, 1.45, 1.6], [-5.5, 2.95, 1.45, 0.05], [-5.45, 3.5, 1.45, 0.3],
  [-5.5, 2.2, 2.75, -0.1], [-5.5, 3.3, 2.75, 1.5], [-5.45, 3.85, 2.75, 0], [-5.5, 4.5, 2.75, 0.2],
  [-5.5, 0.35, 0.14, 0.15], [-5.45, 4.7, 0.14, 0],
];

/**
 * The pedal room: white ledges floor to ceiling on the back brick and the left block, meeting in the back left corner,
 * a counter of big units against the left wall and guitars hung on the brick beside it (pedal-room.ts draws it). The
 * back run starts where the left run's ledges end; the left run runs from the corner toward the roller door. Each
 * ledge holds one family (`@rustybuns/models/pedals`); `card` is where the family's name card goes, near eye height.
 * The pedals here are for looking at: the ones you can pick up and play stand on the pedal wall (frame.ts PEDAL_WALL).
 */
export const PEDAL_ROOM = (() => {
  const shelf = 0.13, back = { x0: BAY.x0 + shelf, x1: -3.5, z: BAY.z0 }, left = { x: BAY.x0, z0: BAY.z0, z1: -0.02 };
  const counter = { z0: -1.25, z1: -0.05, depth: 0.55, top: 0.9 };
  const rows = [2.75, 2.54, 2.33, 2.12, 1.91, 1.7, 1.49, 1.28, 1.07, 0.86];
  const fam = (fs: PedalFamily[], cards: number[]): Ledge[] => rows.map((y, i) => ({ y, family: fs[i]!, card: cards.includes(i) }));
  // the left run's lower ledges stop short of the counter (its x runs from the roller door's end of the run to the corner)
  const clear = left.z1 - counter.z0 + 0.05;
  const backLedges: Ledge[] = [...fam(["drive", "drive", "drive", "drive", "fuzz", "fuzz", "fuzz", "modulation", "modulation", "modulation"], [3, 5, 7]), { y: 0.58, family: "drive", big: true }, { y: 0.3, family: "fuzz", big: true }];
  const leftLedges: Ledge[] = [
    ...fam(["delay", "delay", "delay", "reverb", "reverb", "reverb", "filter", "filter", "utility", "utility"], [2, 4, 6, 8]).map((l) => (l.y < 1 ? { ...l, from: clear } : l)),
    { y: 0.58, family: "filter", big: true, from: clear }, { y: 0.3, family: "delay", big: true, from: clear },
  ];
  const guitars: [number, number][] = [[-3.18, 3], [-2.74, 11], [-2.3, 5], [-1.86, 8]];
  return {
    back: { ...back, ledges: backLedges },
    left: { ...left, ledges: leftLedges },
    counter,
    /** Guitars hung on the brick between the shelves and the rack: each one's x, and the seed that paints it. */
    guitars,
    /** Where the room's name sign hangs, over the guitars. */
    sign: { x: -2.35, y: 2.62 },
    shelf,
  };
})();

export const PEDAL_ROOM_SOLIDS: Rect[] = [
  { cx: (PEDAL_ROOM.back.x0 + PEDAL_ROOM.back.x1) / 2, cz: BAY.z0 + PEDAL_ROOM.shelf / 2, hw: (PEDAL_ROOM.back.x1 - PEDAL_ROOM.back.x0) / 2, hd: PEDAL_ROOM.shelf / 2, turn: 0 },
  { cx: BAY.x0 + PEDAL_ROOM.shelf / 2, cz: (PEDAL_ROOM.left.z0 + PEDAL_ROOM.left.z1) / 2, hw: PEDAL_ROOM.shelf / 2, hd: (PEDAL_ROOM.left.z1 - PEDAL_ROOM.left.z0) / 2, turn: 0 },
  { cx: BAY.x0 + PEDAL_ROOM.counter.depth / 2, cz: (PEDAL_ROOM.counter.z0 + PEDAL_ROOM.counter.z1) / 2, hw: PEDAL_ROOM.counter.depth / 2, hd: (PEDAL_ROOM.counter.z1 - PEDAL_ROOM.counter.z0) / 2, turn: 0 },
];

const turned = (cx: number, cz: number, [w, d]: [number, number], yaw: number): Rect => ({ cx, cz, hw: w / 2, hd: d / 2, turn: yaw });

/** What you walk round in the bay, besides the gear corner: the racking, the posts, the furniture and the cases on the floor. */
export const BAY_SOLIDS: Rect[] = [
  { cx: (RACKING.x0 + RACKING.x1) / 2, cz: (RACKING.bays[0]![0] + RACKING.bays[RACKING.bays.length - 1]![1]) / 2, hw: (RACKING.x1 - RACKING.x0) / 2, hd: (RACKING.bays[RACKING.bays.length - 1]![1] - RACKING.bays[0]![0]) / 2, turn: 0 },
  ...POSTS.map(([cx, cz]) => ({ cx, cz, hw: 0.12, hd: 0.12, turn: 0 })),
  ...PIECES.flatMap((p) => (p.foot && p.on === undefined ? [turned(p.at[0], p.at[1], p.foot, p.yaw)] : [])),
  ...CASES.flatMap((c) => (c.y ? [] : [turned(c.at[0], c.at[1], [c.size[0], c.size[2]], c.yaw)])),
  ...PEDAL_ROOM_SOLIDS,
  turned(...COMPUTER_AT, COMPUTER_SIZE, -Math.PI / 2),
  turned(...BENCH_AT, BENCH_SIZE, Math.PI / 2),
];
