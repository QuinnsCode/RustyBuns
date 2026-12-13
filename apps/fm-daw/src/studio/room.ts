// What a Qollab Studio room is: its size, its walls and floor, and the spots you sit at to play. A room is data
// (src/studio/rooms/*.ts), so a new studio is a new file, not new code. What its surfaces are made of sets how it
// sounds (sound.ts); the studio builder (builder.ts) edits one. Pure: no DOM, no three.js.
import type { Material } from "./sound.ts";
import { banks, heightMap, highest, type Bank, type GeneratorId, type Ground, type HeightMap, type Row, type SystemId, type Terrain, type TopsOn } from "@rustybuns/gear";
import type { PolyKind } from "@rustybuns/models/polysynth";
import type { SplatFrame } from "./splat-frame.ts";
import type { Added } from "./addables.ts";

/** What a spot is for. `keys`, `bass` and `drums` play a track; `desk` and `couch` are a seat to listen from; `dj` is a DJ booth (two decks and a mixer on a table); `piano` plays a track; `guitar`, `aux` (a line input) and `rack` (plugins) are sources you stand at (sources.ts). */
export type SpotKind = "keys" | "drums" | "bass" | "desk" | "booth" | "couch" | "dj" | "piano" | "guitar" | "aux" | "rack";

export interface Spot {
  /** Lowercase letters, digits and dashes: it goes on the wire as the seat someone is in. */
  id: string;
  kind: SpotKind;
  label: string;
  /** Where the seat is (x, z in metres, floor at y 0) and which way you face sitting there (yaw 0 looks down -z). */
  at: [number, number];
  yaw: number;
  /** The instrument or furniture in front of the seat, in its own frame: w across, d deep, h tall, centred `ahead` metres in front. */
  thing: { w: number; d: number; h: number; ahead: number; color: string };
  /** The FM DAW track it plays, by name (first match, any case); `drums` plays every drum track, one key each. */
  track?: string;
  /** A made instrument's seat (src/studio/instrument.ts) names its track by number instead. */
  ix?: number;
  /** A made instrument grows its model from this seed and voice (a classic family from `polysynth` in @rustybuns/models, gear-models.ts madeKind) instead of a box. */
  made?: { seed: number; voice: "fm" | "analog" };
}

/** A wall from (x0, z0) to (x1, z1), floor to ceiling. `glass` is a window you see through but can't walk through; `gaps` are doorways, metres along it. */
export interface Wall {
  from: [number, number]; to: [number, number]; glass?: boolean; gaps?: [number, number][];
  /** What it is made of, for the sound (drywall when left out; a glass wall is glass). */
  material?: Material;
  /** The booth it is one side of, when the builder put it up: a booth's walls move and come down together. */
  booth?: string;
}

/** The outside four walls are front (+z), back (-z), left (-x) and right (+x). */
export type Side = "front" | "back" | "left" | "right";
/** What the floor, ceiling and outside walls are made of. */
export interface Materials { floor: Material; ceiling: Material; walls: Record<Side, Material> }
/** A patch of something else on an outside wall: absorbers, a curtain. Its area comes off the wall's. */
export interface Panel { wall: Side; material: Material; m2: number }

export interface StudioDef {
  id: string;
  name: string;
  /** The floor from -w/2 to w/2 across and -d/2 to d/2 deep; the ceiling `h` up. */
  size: { w: number; d: number; h: number };
  colors: { floor: string; walls: string; ceiling: string; trim: string };
  /** What it is made of and what hangs on its walls; a plain drywall room with a wooden floor when left out. */
  materials?: Materials;
  panels?: Panel[];
  /** A line on what made it, for a room after a famous kind of studio. */
  about?: string;
  /** Walls inside the room (the outside four come with the size). */
  walls: Wall[];
  spots: Spot[];
  /** Where you come in, and the way you face. */
  door: { at: [number, number]; yaw: number };
  /** What fills it besides the seats: shelves, lamps, racks, a piano. */
  props?: Prop[];
  /** Its gear wall (src/studio/gear-wall.ts): where the sesh's gear room stands in it. In the back right corner when left out. */
  gear?: GearPlace;
  /** Out under the sky instead of in a room (open-air.ts): no walls or ceiling drawn, the ground running to the horizon. */
  outdoor?: Outdoor;
  /** Indoors, the PA stacks you placed (the builder's PA tool) and their rig, as an open-air party's are. With none, a
   *  room with decks plays from a club stack either side of them (pa-room.ts paSpeakers). Out of doors `outdoor` holds them. */
  pa?: RoomPa;
  /** What stands at the bass seat: the big analog mono (the default) or the little silver bass-line `box` (gear-models.ts). */
  bass?: "mono" | "box";
  /** What stands at the keys seat (a seat named for its section, piano, strings or brass, takes that section's instead):
   *  one of polysynth's classic families (gear-models.ts keysKind). The seat's id picks one when left out. */
  keys?: PolyKind;
  /** A real venue as the room (#5933): a ShareSplat capture of the place, drawn round the seats (venue-splat.ts). Indoors
   *  its floor, ceiling and outside walls stand in for the drawn ones; the room's size still bounds where you walk. */
  venue?: Venue;
  /** A ready-made stage, one piece (the Stage Builder, #6053): its middle, the way its front faces (as a stack's), and
   *  its width and depth. Deck, roof, lights and booth are drawn by stage-model.ts; floorAt lifts you onto its deck. */
  stage?: StagePiece;
  /** More stages on the same grounds, after `stage` (#6622): each plays its own set through the stacks nearest it
   *  (pa-room.ts stagePa), and the tune-in symbol picks which one you hear. */
  stages?: StagePiece[];
  /** What the sesh has added to the room (addables.ts), as roomWith (instrument.ts) puts it in: the 3D things are
   *  solid to walk round (added-solids.ts), the app screens aren't. */
  added?: readonly Added[];
  /** Models brought in from a file (a GLB, glTF, STL or OBJ from Blender, SolidCraft or another tool; model-files.ts):
   *  each by the hash of its file, which this browser keeps in IndexedDB. Where the file isn't kept, a box its size stands in. */
  models?: ModelPiece[];
  /** Places the host named (marks.ts, #event-agents): where to stand and which way to face, for a person or an agent
   *  to go to by name. The seats, the stages, the crowd and the stacks are marks without being listed here. */
  marks?: HostMark[];
}

/** A model brought in from a file: the first 32 hex digits of its SHA-256, its name, where it stands and its size, metres. */
export interface ModelPiece { key: string; name: string; at: [number, number]; yaw: number; size: { w: number; d: number; h: number } }

/** A place the host named: an id to go to (`event_travel`), what it is called, where to stand and the way to face. */
export interface HostMark { id: string; label: string; at: [number, number]; yaw: number }
export interface StagePiece { at: [number, number]; yaw: number; w: number; d: number }
/** Every stage on the grounds, the main one first. */
export const stagesOf = (def: Pick<StudioDef, "stage" | "stages">): StagePiece[] => [...(def.stage ? [def.stage] : []), ...(def.stages ?? [])];
/** The sizes a stage comes in, metres: a pub corner to an arena's. */
export const STAGE_SIZE = { w: [4, 24], d: [3, 16] } as const;
/** How high a stage's deck stands: 0.4 m in a pub corner, 1.8 m in an arena. */
export const deckHeight = (st: Pick<StagePiece, "w">) => Math.round((0.4 + 1.4 * Math.max(0, Math.min(1, (st.w - 4) / 20))) * 10) / 10;
/** A point in the stage's own frame (x across, z toward its front) on the floor. */
export function onStage(st: StagePiece, x: number, z: number): [number, number] {
  const c = Math.cos(st.yaw), s = Math.sin(st.yaw);
  return [st.at[0] + x * c + z * s, st.at[1] - x * s + z * c];
}
export const stageCorners = (st: StagePiece): [number, number][] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([kx, kz]) => onStage(st, kx * st.w / 2, kz * st.d / 2));
/** Whether (x, z) is on the stage's footprint, or within `pad` metres of it. */
export function inStage(st: StagePiece, x: number, z: number, pad = 0): boolean {
  const dx = x - st.at[0], dz = z - st.at[1], c = Math.cos(st.yaw), s = Math.sin(st.yaw);
  return Math.abs(dx * c - dz * s) <= st.w / 2 + pad && Math.abs(dx * s + dz * c) <= st.d / 2 + pad;
}

/** A captured venue: the hosted splat, how big it is drawn (1 = as captured), where its middle sits and its turn, and
 *  its ground's heights as captured (@rustybuns/gear `groundMap`, read off the splat once it is in; placed the same way).
 *  `frame` says which way up the file is (splat-frame.ts): a ShareSplat capture when left out, or a splat room (#6772). */
export interface Venue { src: string; scale: number; at: [number, number, number]; yaw: number; frame?: SplatFrame; land?: HeightMap }

/**
 * An open-air party's rig, drawn by open-air.ts: the speaker stacks (each a horn bin, a mid-bass horn and a mid-high horn
 * on a sand dolly, its front facing yaw's way as a seat looks), a lighting truss with moving heads and lasers if the party
 * has one, the tall lantern poles, the generator off to one side, and a seed for the plants and rocks out in the dark.
 * The size is the ground you can walk.
 */
export type { SystemId };
/** The PA part of a rig, indoors or out: its stacks, which rig they are, and whether they play mono. */
export type RoomPa = Pick<Outdoor, "stacks" | "rig" | "mono" | "tops">;
export interface Outdoor {
  /** Each stack is one column of the rig's boxes, or its own `rows` of them (a premade's). Columns closer than STACK_CLUSTER_M stand as one block (a side of the
   *  floor); `splay` turns that column's top boxes a little off its yaw, so a side's two tops fan out across the floor; `pins`
   *  are a line array's pins, bottom box up (radians down from level, @rustybuns/gear LINE_PINS when left out). */
  stacks: { at: [number, number]; yaw: number; splay?: number; pins?: number[]; rows?: Row[] }[];
  /** The sub block in the middle, between the sides: the rig's sub box `wide` across and `high` up, its front facing yaw's way. */
  subs?: { at: [number, number]; yaw: number; wide: number; high: number };
  /** The DJ's booth monitors: a mid-high horn on a tripod stand at each end of the decks, aimed at the DJ. */
  monitors?: { at: [number, number]; yaw: number }[];
  /** Which rig the stacks are (@rustybuns/gear systems.ts): the horn stack when left out. `?rig=` on the page tries another. */
  rig?: SystemId;
  /** What the rig's tops sit on (the subs when left out): the sesh's `tops`, the owner's pick in Settings. `?tops=` on the page. */
  tops?: TopsOn;
  /** The stacks all play one mono sum of the set, as one point source, instead of each the side of the stereo set it stands on. */
  mono?: boolean;
  truss?: { at: [number, number]; yaw: number; w: number; h: number };
  /** Where the generator stands, and which set it is (@rustybuns/gear powerPlan picks the smallest that holds when left out). */
  generator?: { at: [number, number]; yaw: number; set?: GeneratorId };
  /** A fire pit in a ring of stones (open-air.ts `firePit`), lit, and heard crackling as you come near (night-air.ts). */
  fire?: { at: [number, number] };
  /** Camper vans parked round the edge (@rustybuns/models/van), nose the way `yaw` faces; `awning` rolls one out. */
  vans?: { at: [number, number]; yaw: number; awning?: boolean }[];
  /** Festoon lights: runs of warm bulbs on a sagging cable, each run a list of points (x, y, z) it's tied to; `posts`
   *  stands a wooden pole under every point but the ones tied to something already there (a van, a lantern pole). */
  festoons?: { points: [number, number, number][]; posts?: boolean[] }[];
  /** The tall carved wooden lantern poles: where each stands, and the way its crook (and the lantern on it) reaches. */
  lanternPoles?: { at: [number, number]; yaw: number }[];
  /** Lanterns anyone can pick up and carry (src/studio/lanterns.ts): where each one starts (x, y, z: y the top it stands on). */
  lanterns?: [number, number, number][];
  /** Knotted wool rugs laid on the sand (tapestry.ts `rugMesh`): middle, turn, long side and short side, metres. */
  rugs?: { at: [number, number]; yaw: number; w: number; d: number }[];
  /** Everyone carries a hand lantern of their own while they're on their feet, and puts it down to sit at a seat. */
  carry?: boolean;
  /** The night's air, C and % relative humidity (@rustybuns/gear field.ts MILD_FIELD when left out): it takes the highs
   *  with distance and sets the speed the delay marks are worked at. */
  air?: { tempC: number; humidity: number };
  /** What the crowd stands on (soil when left out): grass soaks up, tarmac and water hand back. */
  ground?: Ground;
  /** Banks and humps on the field (@rustybuns/gear `banks`): the land's heights. One between a stack and you cuts its highs. */
  banks?: Bank[];
  seed: number;
}

/**
 * Where the sesh's gear room (src/room/room.ts: the rack on its back wall, the pedal wall on its left, the cab, the
 * guitar and the patch bay on the floor) stands in a studio: the middle of that 7 by 6 metre frame, and its turn.
 */
export interface GearPlace { at: [number, number]; yaw: number }

/** The spot's thing, as a box on the floor: its middle and half sizes, turned by the spot's yaw. */
export function thingBox(s: Spot): { cx: number; cz: number; hw: number; hd: number; turn: number } {
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  return { cx: s.at[0] + fx * s.thing.ahead, cz: s.at[1] + fz * s.thing.ahead, hw: s.thing.w / 2, hd: s.thing.d / 2, turn: s.yaw };
}

/** Where a seated player's palms go: metres ahead of the seat, and up off the floor. */
export interface Reach { ahead: number; up: number }
/** Where a player's palms go at the stage synth the page draws for a keys spot (main.ts thing(), its keys' top at
 *  thing.h and their near edge thing.d * 0.43 nearer than its middle): just over the near half of the white keys. */
export function keysReach(s: Spot): Reach | null {
  if (s.kind !== "keys" || s.made) return null;
  const t = s.thing;
  return { ahead: t.ahead - t.d * 0.43 + 0.07, up: t.h + 0.06 };
}

/** A wall as the solid pieces between its doorways, each a thin box. */
export function wallPieces(w: Wall, thick = 0.12): { cx: number; cz: number; hw: number; hd: number; turn: number }[] {
  const [x0, z0] = w.from, [x1, z1] = w.to, len = Math.hypot(x1 - x0, z1 - z0);
  const ux = (x1 - x0) / len, uz = (z1 - z0) / len, turn = -Math.atan2(uz, ux);
  const gaps = [...(w.gaps ?? [])].sort((a, b) => a[0] - b[0]);
  const runs: [number, number][] = [];
  let from = 0;
  for (const [a, b] of gaps) { if (a > from) runs.push([from, a]); from = Math.max(from, b); }
  if (from < len) runs.push([from, len]);
  return runs.map(([a, b]) => ({ cx: x0 + ux * (a + b) / 2, cz: z0 + uz * (a + b) / 2, hw: (b - a) / 2, hd: thick / 2, turn }));
}

/** How far a doorway's door stands open (radians from shut), and the widest opening one door fills (two past it). */
export const DOOR_OPEN = 1.25, DOOR_SINGLE = 1.2;
/** The doorways that get a door: 0.5 to 2.4 m wide. */
export const hasDoor = (gw: number) => gw >= 0.5 && gw <= 2.4;
/** A loading bay past that (up to 6 m): a roller shutter, rolled up into its drum over the opening, so it leaves no footprint. */
export const hasRoller = (gw: number) => gw > 2.4 && gw <= 6;
/** Every open door's leaf as a box on the floor (doors.ts draws them), so nobody walks through one. */
export function doorLeaves(def: StudioDef): { cx: number; cz: number; hw: number; hd: number; turn: number }[] {
  const out: { cx: number; cz: number; hw: number; hd: number; turn: number }[] = [];
  for (const w of def.walls) {
    const [x0, z0] = w.from, [x1, z1] = w.to, len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.01) continue;
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len, turn = -Math.atan2(uz, ux);
    // a point in the wall's frame (x along it from `ga`, z off its face) out into the room
    const at = (ga: number, x: number, z: number) => [x0 + ux * ga + Math.cos(turn) * x + Math.sin(turn) * z, z0 + uz * ga - Math.sin(turn) * x + Math.cos(turn) * z] as const;
    for (const [ga, gb] of w.gaps ?? []) {
      const gw = gb - ga;
      if (!hasDoor(gw)) continue;
      const leaves = gw > DOOR_SINGLE ? 2 : 1, lw = (gw - 0.1) / leaves;
      for (let k = 0; k < leaves; k++) {
        const sx = k === 1 ? -1 : 1, hx = k === 1 ? gw - 0.05 : 0.05, a = sx * DOOR_OPEN;
        // the leaf's middle: from its hinge, half its width along the swung leaf
        const mx = (sx * lw) / 2, mz = 0.025, lx = hx + Math.cos(a) * mx + Math.sin(a) * mz, lz = 0.06 - Math.sin(a) * mx + Math.cos(a) * mz;
        const [cx, cz] = at(ga, lx, lz);
        out.push({ cx, cz, hw: lw / 2, hd: 0.03, turn: turn + a });
      }
    }
  }
  return out;
}

/** Set dressing: what fills a room besides its seats. Drawn by src/studio/props.ts; it doesn't change how the room sounds. */
export const PROP_KINDS = ["shelf", "lamp", "plant", "rug", "rack", "console", "monitor", "stairs", "balcony", "window", "piano", "micStand", "panel", "frames", "sampler", "table",
  // an office's clutter: a desk with its screen and papers, a cubicle's edge, books stacked on the floor, cables, what's left on a desk, a filing cabinet
  "officeDesk", "cubicle", "books", "cables", "clutter", "cabinet",
  // a TV sound stage: a riser you stand on, the lighting grid, bleachers, a camera on its pedestal, a floor wedge, a cyc, a painted flat, the host's desk
  "riser", "grid", "bleachers", "camera", "wedge", "cyc", "flat", "hostDesk",
  // the classics on a desk: a 16-step drum machine and a modular synth's case of patched modules
  "drumMachine", "modular",
  // out of doors: a camper van parked up, a fire pit
  "van", "firePit"] as const;
export type PropKind = (typeof PROP_KINDS)[number];
export interface Prop {
  kind: PropKind;
  /** Its middle on the floor (x, z in metres) and the way its front faces (yaw 0 faces -z, as a seat looks). */
  at: [number, number];
  yaw: number;
  /** w across, d deep, h tall, standing `y` metres up (a panel on a wall, a speaker on a console). */
  w: number; d: number; h: number; y?: number;
  color: string;
  /** What's on a shelf, in a rack or on a wall comes out of this seed. */
  seed?: number;
}
/** Dressing you walk round: anything standing on the floor except what's flat or thin. */
export const propBlocks = (p: Prop) => (p.y ?? 0) < 0.5 && !["rug", "panel", "frames", "window", "micStand", "lamp", "balcony", "cables", "clutter", "riser", "grid", "cyc"].includes(p.kind);
/** A prop's footprint, as a box on the floor turned by its yaw. */
export const propBox = (p: Prop) => ({ cx: p.at[0], cz: p.at[1], hw: p.w / 2, hd: p.d / 2, turn: p.yaw });
const lands = new WeakMap<readonly Bank[], { key: string; land: Terrain }>();
/** An open-air room's land: its banks as @rustybuns/gear's height map and a captured venue's ground, the higher where both are, the one the sound crosses (pa-room.ts roomField)
 *  and your feet stand on (floorAt). Kept per banks list while its banks stay where they are (the builder moves them
 *  in place), so a frame's many asks don't rebuild it. */
export function roomLand(def: StudioDef): Terrain | undefined {
  if (!def.outdoor) return undefined;
  const v = def.venue;
  return highest(bankLand(def.outdoor.banks), v?.land ? heightMap(v.land, v.at, v.yaw, v.scale) : undefined);
}
function bankLand(list: readonly Bank[] | undefined): Terrain | undefined {
  if (!list?.length) return undefined;
  const key = JSON.stringify(list), had = lands.get(list);
  if (had?.key === key) return had.land;
  const land = banks(list);
  lands.set(list, { key, land });
  return land;
}

/** How high the floor is here: a riser's deck under (x, z), or out of doors a bank's slope, lifts whoever stands or
 *  sits on it, and what they play. */
export function floorAt(def: StudioDef, x: number, z: number): number {
  let y = roomLand(def)?.(x, z) ?? 0;
  for (const st of stagesOf(def)) if (inStage(st, x, z)) y = Math.max(y, deckHeight(st));
  for (const p of def.props ?? []) {
    if (p.kind !== "riser") continue;
    const dx = x - p.at[0], dz = z - p.at[1], c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    // into the riser's own frame (three.js turns +x toward -z by yaw)
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) <= p.w / 2 && Math.abs(lz) <= p.d / 2) y = Math.max(y, (p.y ?? 0) + p.h);
  }
  return y;
}
