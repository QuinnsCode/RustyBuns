// The open world drawn: the supercontinent's ground cut into region pieces, the sea, an arena marker per
// North American region, a red beacon over the deadly south, mist along the borders still closed, you, and
// the map in the corner that fills in as you walk. A piece you can't enter yet lies low and grey, unformed;
// when its road opens it rises into its real relief. Walking is src/world/world.ts; this file turns keys
// into steps and steps into pictures.
import * as THREE from "three";
import { b64url } from "@rustybuns/util/bytes";
import { clamp, esc, lerp, smoothstep, vista } from "@rustybuns/util";
import { keyName } from "@rustybuns/game-controls";
import { actionOf, keymap } from "../binds.ts";
import { NO_STICK, push, type Stick } from "../controls.ts";
import { icon } from "../icons.ts";
import { NIGHT, tierOf } from "../tiers.ts";
import { PACE } from "../net/party.ts";
import { undertowView } from "./undertow-view.ts";
import type { Under } from "./undertow.ts";
import { deckOf, HALF as DECK_HALF, onRoad, planksOf, ROAD_PACE } from "./causeway.ts";
import { alongTrail, type Crumb, Walker3d } from "./walker3d.ts";
import { Bearer, HEIGHT, NO_ID, POOL_LIGHT } from "./bearer.ts";
import { body, creature, ROSTER, type Creature } from "../roster.ts";
import { stir, stirOf, type Released } from "../released.ts";
import { REGIONS, type Biome, type Region } from "../regions.ts";
import { SECTIONS, sections, type Journey, type Place } from "../journey.ts";
import { ARENA_R, arenaOf, COLS, dry, explore, explored, gateShut, setTravel, travelOf, pace, WADE_DEPTH, type Gait, FOG, FOG_H, FOG_W, isSeen, meet, NIGHT_MEET_R, newSeen, openRegions, opensRoadTo, OWNER, regionAt, onLake, ownerAt, riverAt, ROWS, sendHome, spawn, STEP, GROUND_N, scattered, surface, waterAt, wildsNear, heightAt, type Wild } from "./world.ts";
import { FEEL_ATTR, groundFeel, groundLook, groundWeights, HEAVE_ATTR, heaveOf, loadGround, moundNoise, WEIGHT_ATTRS, LAYER_COUNT, type Cover } from "./ground.ts";
import { BLOOD, HUNT_INK, INK, inkMap, type MapView, PAPER } from "./ink-map.ts";
import { landMarks } from "./land-view.ts";
import { byLine, onBoards, SHAY_N, upAt } from "./shay.ts";
import { highRoadsView } from "./highroad-view.ts";
import { inReach, LINES as TOP_LINES, lipOf, nearTop, SLIDE_V, slideAt } from "./highroad.ts";
import { alongRoad, ROADS, coldAt, fallsOf, ARCHES, inArch, inGreat, landscape, lookoutNear, type Lookout, LOOKOUTS, GIANTS, LAKES, FORMS, cloakOf, rockOf } from "./landform.ts";
import { clearSight, FLORA, flora, grove, scatterFar, scatterFlora, scatterTurf, TREELINE, turfAt as grassCover, TURF } from "./flora.ts";
import { litter as litterOf, scatterLitter } from "./litter.ts";
import { lifeView, type LifeEvent } from "./life.ts";
import { trailLifeView } from "./trail-life-view.ts";
import { titanView, type TitanHooks } from "./titan-view.ts";
import type { Phase } from "./titans.ts";
import { groundView } from "./ground-view.ts";
import { propsView } from "./props-view.ts";
import { against, inSight, KINDS as PROPS, propsOf, rooted } from "./props.ts";
import { DAWN_HOUR, DAY, daylight, hourAt, weather, wind, type Patch as Forage, type Weather } from "./nature.ts";
import type { Ambient } from "./ambience.ts";
import { fireSpot, inWalls, ISLE_N, isleLair, islePlaces, LAIR_R, marked, POIS, poiById, REACH, shelterAt, SHELTER_R, type Shelter } from "./poi.ts";
import { darkSounds, glow as lampGlow, lantern, LANTERN_OUT, lightsNear, nightOf, safePaths, safest, stalk, type Light, type Night } from "./night.ts";
import { floats, handed, has, HEARD, LAMP_MEET_R, LAP, radio, sightings, TOOLBOX } from "./tools.ts";
import { handLamp, toolsView } from "./tools-view.ts";
import { HUNTS, isleHunts, stageOf, waiting } from "./hunts.ts";
import { beside, DOORSTEP, line as townLine, onLot, outside, roomAt, roomNames, step as townStep, toLocal, toWorld, TOWNS, type Town } from "./towns.ts";
import { buildTown } from "./town-view.ts";
import { atCache, outsidePen, CAVES, metAt, MOUTH as CAVE_MOUTH, outside as caveOutside, pace as cavePace, step as caveStep, toWorld as caveToWorld, chamberAt, floors, landing, type Cave, type P3, caveOf, ropeOf, ROPED, BODY as CAVE_BODY } from "./caves.ts";
import { placeTag } from "./tag-place.ts";
import { buildCave, type CaveRoom, glowMap } from "./cave-view.ts";
import { HOLE_UP, holedStone, stony } from "./stony.ts";
import { again, beastsOf, LOCKS, newRun, pass, PASSED, play, skipTo, solve, type Lock, type Run } from "./locks.ts";
import { buildLock, type LockRoom } from "./lock-view.ts";
import { beside as lodgeBeside, DOORSTEP as LODGE_STEP, LODGES, lodgeNear, onLodge, open as openLodge, outside as lodgeOutside, press, reachAt, stageOf as lodgeStage, step as lodgeStep, talk, type Lodge } from "./lodges.ts";
import { buildLodge, lodgeFront } from "./lodge-view.ts";
import { beside as cityBeside, blocked, CITIES, cityAt, cityToLocal, cityToWorld, clearBack, GATE, heard, outside as cityOutside, overheard, passers, peopleOf, standY as cityY, step as cityStep, type City, type P3 as CityP3 } from "./cities.ts";
import { buildCity, cityGates, type CityRoom } from "./city-view.ts";
import { caveMouth, lairOf, POCKETS } from "../pockets.ts";
import { poiView, type PlaceHooks } from "./poi-view.ts";
import { volcanoes } from "../arena-sets.ts";
import { pinesView } from "./pines-view.ts";
import { cleared, inBuilding, neonHum, PINE_N } from "./pines.ts";
import { cellAt, cellsApart, createStream, type Box } from "./stream.ts";
import { GRID } from "./places.ts";
import { BAND, bandAt, WORLD, litStone, newTrek, onTrailDen, resumeAt, shortOf, trailhead, trailWilds, TRAILS, trek, type Trail, type TrekEvent } from "./trail.ts";
import { buildIsland, islandFrom, type World } from "./world.ts";
import { atSlip, isleGround, isleSlip, onDock, portSlip, REARM_R } from "./ferry.ts";
import { isleView, portView } from "./isle-view.ts";
import type { InnerLog, InnerWalk } from "./inner-walk.ts";
import { WORDS as INNER } from "./inner.ts";
import { lairLook, PACKS, type Pack } from "../packs.ts";
import type { CaseHooks } from "../case-desk.ts";
import type { Ring } from "../cases.ts";

const SAVE = "mythic-masters.world.beaten", SAVE_SEEN = "mythic-masters.world.seen", SAVE_VISITED = "mythic-masters.world.visited";
// The ground near you is drawn again, twice over: a near patch FINE metres a vertex with every octave of the fine
// detail (world.ts `surface`), FINE_N vertices across, following you in SNAP-metre jumps; and under it a mid patch
// MID metres a vertex and three kilometres across, with the big octaves' hills, so no 200 m facet of the coarse land
// is in sight. Each cuts a HOLE in what lies under it and fades its own detail out toward its edge from FADE0, so
// the three meet without a step.
// A third, far patch (FAR metres a vertex, eight kilometres across) carries the big hills out past the mid one, so a
// range stands on the horizon in its own shape; the coarse land tiles only show beyond that.
const FINE = 4, FINE_N = 129, HALF = ((FINE_N - 1) * FINE) / 2, SNAP = 64, HOLE = HALF - 24, FADE0 = HOLE - 60;
const MID = 24, MID_N = 129, MID_HALF = ((MID_N - 1) * MID) / 2, MID_SNAP = 384, MID_HOLE = MID_HALF - 140;
const FAR = 64, FAR_N = 129, FAR_HALF = ((FAR_N - 1) * FAR) / 2, FAR_SNAP = 1024, FAR_HOLE = FAR_HALF - 320, FAR_FADE0 = FAR_HOLE - 1000;
// And round your feet a fourth, the relief patch (RELIEF metres a vertex, 40 m across, built again every RELIEF_SNAP): the
// floor's mounds in its vertices, up to HEAVE metres high, so they stand in silhouette. It draws inside RELIEF_R (the near
// patch has a hole there) and its mounds sink back into the near patch's surface between RELIEF_FADE0 and RELIEF_R.
// They only rise (low ground stays on the near patch's level), so the grass and litter laid on that level never float.
const RELIEF = 0.5, RELIEF_N = 81, RELIEF_SNAP = 8, RELIEF_R = 15, RELIEF_FADE0 = 10, HEAVE = 0.32;
const BUILD_MS = 4;     // a walking patch rebuild's share of one frame
const TURF_SNAP = 16;   // the grass round your feet is laid again this often
const CALM_MS = 90_000; // a den you fought stays quiet this long
const SEA = 0x2f6a98, SAND = 0xc8b890, MUD = 0x6e5c42, DIRT = 0xa08a62, ROCK = 0x8a8580, SNOW = 0xf2f4f8, CLOSED = 0x5a5e66, PARCHMENT = 0xf1e7cf;
const ROCK_Y = 55, SNOW_Y = 72; // game metres: bare rock above the one, snow above the other (the Andes, the Alps, the Himalaya)
const PATH_W = 2.6;             // metres either side of a trail worn to dirt
const SUGAR_W = 4.4;           // metres either side of the Pine Barrens' sand road
const SUGAR = 0xe8dfc8;
/** The rivers' water, and the Pine Barrens' cedar water: tea-brown from the cedar swamps' tannins, dark and still. */
const WATER = 0x2a7ac8, WATER_GLOW = 0x08203c, CEDAR_WATER = 0x2c160a, CEDAR_GLOW = 0x0a0402, ESTUARY = 0x3e4634;
const PRECIP = 1600; // raindrops or flakes round the camera
const RISE = 2.8; // seconds a piece takes to rise when its road opens
const EASE_CAM = 0.9; // seconds the camera takes to climb to the shot of a rising piece, and to come back
// The follow camera by how fast you go (m/s): over your right shoulder at a walk, further back and higher at a run,
// and the old high shot only at a beast's speed. `side` is metres to your right; `look` is how high it aims.
const CAM_PACE = [
  { v: 0, back: 6, up: 2.6, look: 1.6, side: 1.5 },
  { v: PACE.walk, back: 6, up: 2.6, look: 1.6, side: 1.5 },
  { v: PACE.run, back: 8.5, up: 3.4, look: 1.5, side: 1.1 },
  { v: 12, back: 16, up: 8, look: 1.5, side: 0 },
] as const;
const CAM_EASE = 1.2; // per second: how quickly the camera follows a change of pace
/** Where the follow camera sits at speed `v`, between the rows of CAM_PACE. */
export function camAt(v: number): { back: number; up: number; look: number; side: number } {
  const i = Math.max(0, CAM_PACE.findLastIndex((r) => r.v <= v)), a = CAM_PACE[i]!, b = CAM_PACE[Math.min(i + 1, CAM_PACE.length - 1)]!;
  const k = b.v > a.v ? clamp((v - a.v) / (b.v - a.v), 0, 1) : 0;
  return { back: lerp(a.back, b.back, k), up: lerp(a.up, b.up, k), look: lerp(a.look, b.look, k), side: lerp(a.side, b.side, k) };
}
const TIER = { playable: "", "high-level": "High level: deadly wild creatures", "coming-soon": "Coming soon" } as const;
// The land's colour: a built region's arena ground, else its biome's.
const BIOME: Record<Biome, number> = { "pine-barrens": 0xc9b98a, forest: 0x4f6b3a, rainforest: 0x3f5f32, lake: 0x7a9a5a, desert: 0xd09a5f, swamp: 0x4a5a2f,
  plains: 0x8a9a4a, highlands: 0x7a7a50, valley: 0x9a8458, jungle: 0x3a6a2a, island: 0xc8c090, mountains: 0x8a8068, river: 0x6a8a48, coast: 0x6a8a58, savanna: 0xb0a058, tundra: 0xa8b0a0, steppe: 0xa8a068 };
const landOf = (g: Region) => g.skin?.ground ?? BIOME[g.biome];
/** The legends a region is known for; an unknown you haven't bound yet is "???" (`hide` takes a creature's name). */
const tales = (g: Region, hide: (name: string) => boolean = () => false) => g.folklore.filter((b) => !b.sacred).map((b) => (hide(b.name) ? "???" : b.name)).join(", ");
/** How many of the creatures region g is known for you've bound, of how many (the sacred beings are setting, not caught). */
export const boundOf = (g: Region, owns: (id: string) => boolean) => { const folk = g.folklore.filter((b) => !b.sacred); return { n: folk.filter((b) => owns(b.id)).length, of: folk.length }; };
const ease = (t: number) => t * t * (3 - 2 * t);

/** Who you fight; `hunt` is the sighting-board contract (src/world/hunts.ts) it closes, `title` what the witnesses call it. */
export interface Foe { id: string; level: number; hunt?: string; title?: string; /** The night's stalker had you (#4387): it strikes first. */ caught?: boolean; /** You tracked it to its ring (tracks.ts): its signs are a little easier. */ tracked?: boolean; /** The arena look it fights in, if not its region's (a pack's lair). */ at?: string }
/** Something that carries you, this frame: where on it you stand, which way it runs (0 is +x) and how much it climbs a metre. */
export interface Carried { x: number; y: number; z: number; yaw: number; rise: number }
export interface WorldHooks {
  /** Dusk on a journey's first night (night.ts): true once, so Gary walks it with you. */
  firstNight?(): boolean;
  /** Walked onto a region's arena: its mythic, once its trail is cleared. */
  arena(g: Region): void;
  /** A wild creature: one you walked into (`foe`), or the deadly south's ambush (none). */
  wild(g: Region, foe?: Foe): void;
  /** Whether the pen in region n's cave is open (../under-roads.ts). */
  penOpen?(n: number): boolean;
  /** Reached the stone of section k, the next to clear on region g's trail. */
  keeper(g: Region, k: number): void;
  /** How many of region n's sections are cleared. */
  cleared(n: number): number;
  /** Where you stand now, every few seconds and when a fight or the page's end takes you off the ground: for the save. */
  stood?(at: Place): void;
  /** Whether creature `id` is bound already (the name tag marks the new ones). */
  owns(id: string): boolean;
  /** Whether you have ever met one: its tag is "???" until its own scene names it, or you asked the Book for it by name. */
  knows?(id: string): boolean;
  /** The Book's warning on a wild one's tag at `level` when it stands over your lead (src/gap.ts), or "". */
  gapTag?(level: number): string;
  /** The cryptids you let go: the wild ones where each was released answer to it (src/released.ts). */
  released?(): readonly Released[];
  /** Stepped into region g, `fresh` the first time ever (src/director.ts sweeps round you then). */
  arrived?(g: Region, fresh: boolean): void;
  /** Walked into section k of region g's trail. */
  section?(g: Region, k: number): void;
  /** The places to find (src/world/poi.ts): what the journey remembers of them, and what happens at a tape, a fire, a landmark. */
  places?: PlaceHooks;
  /** Picked a patch of wild food (src/world/nature.ts). A line comes back for the toast. */
  forage?(p: Forage): string | void;
  /** Walked into a wild one at `den`, just before `wild` starts the fight: for a party to calm that den too (#3663). */
  met?(den: string, id: string, level: number): void;
  /** A flock you flushed or a patch you picked, for the party (src/world/life.ts). */
  life?(e: LifeEvent): void;
  /** A deer, a fox or a far shape on a trail ran from you on heading `h`, for the party (src/world/trail-life.ts, #7219). */
  stir?(id: string, h: number): void;
  /** What a town's staff have heard about the factions you have met (src/factions/engine.ts FACTION[f].rumours). */
  rumours?(): readonly string[];
  /** Secret society lodges (lodges.ts): what the journey keeps of them, and `saved` once a lodge opened or a member
   *  handed you its token. */
  lodges?: { log(): Pick<Journey, "lodges"> | null; saved(): void };
  /** The dungeon on the way to each lair (locks.ts): the journey that keeps which are beaten, `saved` once one is, and how
   *  loud its sounds are (0 to 1). Beaten, `arena` starts the fight behind it. */
  locks?: { log(): Journey | null; saved(): void; loud(): number };
  /** The tools of the road (tools.ts): the journey that keeps which you have, `saved` once you are handed one. */
  tools?: { log(): Journey | null; saved(): void; /** Puts a new light in the world without holding a frame up. */ light(l: THREE.Light, to: THREE.Object3D): void };
  /** The boat to pack p's island: the director's `crossing` or `leaving` lines as it sails (`then` swaps the view once
   *  they're done), or its `arrival` lines once you are off it. Without this hook the boat sails at once. */
  ferry?(p: Pack, lines: "crossing" | "arrival" | "leaving", then?: () => void): void;
  /** Walked into the mouth of pack p's lair on its island (pack.json `lair`): its fight, in the pocket's look. */
  lair?(p: Pack): void;
  /** The region's case (src/case-desk.ts): who tells you what, the signs on the trail, the search ring on the map. */
  cases?: CaseHooks;
  /** The titans (titan-view.ts): whether one may rise now, and what the Book makes of it afterwards. */
  titans?: TitanHooks;
  /** A line the Book has for you, for its Journal. */
  /** The Book has something to say: `quiet` only writes it down, the rest call you to it, harder each time. */
  book?(line: string, how?: "quiet" | "soft" | "word" | "dread"): void;
  /** The region's case (#8224): what a place (`city:<n>:<who>`) has to tell you at this hour, or null. */
  /** The Book's one objective (src/next.ts): its line under where you are, and the region (and section) the map's ink line points at. */
  next?(): { line: string; /** Only what to do, for the card in the corner. */ short?: string; n?: number; k?: number; at?: { x: number; z: number }; /** Something you are tracking (tracks.ts): it is somewhere in here. */ ring?: Ring } | null;
}

export function worldView(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hooks: WorldHooks) {
  const w = landscape(WORLD);
  const group = new THREE.Group();
  /** An unknown you haven't bound yet: a shrouded shape, its name and level hidden (src/tiers.ts). */
  const shrouded = (id: string) => tierOf(id) === "unknown" && !hooks.owns(id);
  const hiddenName = (name: string) => ROSTER.some((c) => c.name === name && shrouded(c.id));
  group.visible = false;
  scene.add(group);
  let beaten = new Set<number>(), seen = newSeen(), seenDirty = false;
  try { const s: unknown = JSON.parse(localStorage.getItem(SAVE) ?? "[]"); if (Array.isArray(s)) beaten = new Set(s.filter((n): n is number => typeof n === "number")); } catch { /* a private window: start fresh */ }
  try {
    const b = atob((localStorage.getItem(SAVE_SEEN) ?? "").replace(/-/g, "+").replace(/_/g, "/"));
    if (b.length === seen.length) seen = Uint8Array.from(b, (ch) => ch.charCodeAt(0));
  } catch { /* nothing seen yet, or nowhere to keep it */ }
  /** False for a scratch run (a jump link): nothing it does is kept. */
  let keeps = true;
  const save = () => { if (keeps) try { localStorage.setItem(SAVE, JSON.stringify([...beaten])); } catch { /* nowhere to keep it */ } };
  const saveSeen = () => { if (keeps) try { localStorage.setItem(SAVE_SEEN, b64url(seen)); } catch { /* nowhere to keep it */ } seenDirty = false; };

  // --- the ground: each sample's colour formed and unformed, and how far its piece has risen ------------------
  const N = COLS * ROWS, formed = new Float32Array(N * 3), unformed = new Float32Array(N * 3);
  // The piece a sample's seam is with: the other region's number when the next sample east or south is
  // another region's, else 0. The seam is a thin dark line drawn in shape() once both pieces have risen;
  // baked into the colours it ran down the slope between a risen piece and two unformed ones as a dark streak.
  const seamWith = new Uint8Array(N);
  const c = new THREE.Color(), tint = new THREE.Color();
  /** Sample i's colours formed and unformed, from its height now (so again when its region's fine ground comes in). */
  function colourOf(i: number) {
    const k = i % COLS, r = Math.floor(i / COLS), y = w.y[i]!, n = OWNER[i]!, g = n ? REGIONS[n - 1] : undefined;
    c.setHex(y < 0 || !g ? SAND : landOf(g));
    if (y < 0) c.lerp(tint.setHex(0x3a4a50), clamp(-y / 3, 0, 0.7));
    if (y > ROCK_Y) c.lerp(tint.setHex(ROCK), clamp((y - ROCK_Y) / 10, 0, 1));
    if (y > SNOW_Y) c.lerp(tint.setHex(SNOW), clamp((y - SNOW_Y) / 6, 0, 1));
    const other = (j: number) => { const o = OWNER[j]!; return o !== 0 && o !== n ? o : 0; };
    if (n) seamWith[i] = (k + 1 < COLS ? other(i + 1) : 0) || (r + 1 < ROWS ? other(i + COLS) : 0);
    formed.set([c.r, c.g, c.b], i * 3);
    c.lerp(tint.setHex(CLOSED), g?.tier === "coming-soon" ? 0.72 : 0.5);
    unformed.set([c.r, c.g, c.b], i * 3);
  }
  for (let i = 0; i < N; i++) colourOf(i);
  /** 0 = unformed, 1 = risen, per region number; `want` is where it's heading. */
  const rise = new Float32Array(REGIONS.length + 1).fill(1), want = new Float32Array(REGIONS.length + 1).fill(1);
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), colAll = col;
  /** The ground's height at (x, z) as drawn, so a thing stands on a lowered piece rather than at its real height. */
  const drawnY = (x: number, z: number) => {
    const fx = clamp(x / STEP, 0, COLS - 1.001), fz = clamp(z / STEP, 0, ROWS - 1.001), c0 = Math.floor(fx), r0 = Math.floor(fz), i = r0 * COLS + c0;
    const yy = (j: number) => pos[j * 3 + 1]!;
    return lerp(lerp(yy(i), yy(i + 1), fx - c0), lerp(yy(i + COLS), yy(i + COLS + 1), fx - c0), fz - r0);
  };
  // How risen each sample stands, eased across a border over a few samples, so a risen piece meets an
  // unformed one in a slope rather than a cliff stepped along the sample grid. Sea doesn't count either way.
  const lift = new Float32Array(N), smoothTmp = new Float32Array(N), SMOOTH_R = 2;
  /** `of(region)` per land sample, box-averaged over the land within SMOOTH_R samples into `out`; sea reads 1. */
  function smoothed(of: ArrayLike<number>, out: Float32Array, r0 = 0, r1 = ROWS - 1) {
    for (let r = Math.max(0, r0 - SMOOTH_R); r <= Math.min(ROWS - 1, r1 + SMOOTH_R); r++) for (let k = 0; k < COLS; k++) {
      let s = 0, m = 0;
      for (let d = -SMOOTH_R; d <= SMOOTH_R; d++) { const kk = k + d, n = kk >= 0 && kk < COLS ? OWNER[r * COLS + kk]! : 0; if (n) { s += of[n]!; m++; } }
      smoothTmp[r * COLS + k] = m ? s / m : -1;
    }
    for (let r = r0; r <= r1; r++) for (let k = 0; k < COLS; k++) {
      let s = 0, m = 0;
      for (let d = -SMOOTH_R; d <= SMOOTH_R; d++) { const rr = r + d, v = rr >= 0 && rr < ROWS ? smoothTmp[rr * COLS + k]! : -1; if (v >= 0) { s += v; m++; } }
      out[r * COLS + k] = m ? s / m : 1;
    }
  }
  // The rows each region's piece spans: a rise only redraws the band of rows its pieces (and their slopes) cover.
  const span = new Map<number, [number, number]>();
  for (let i = 0; i < N; i++) {
    const n = OWNER[i]!, r = Math.floor(i / COLS), sp = span.get(n);
    if (!n) continue;
    if (!sp) span.set(n, [r, r]); else { sp[0] = Math.min(sp[0], r); sp[1] = Math.max(sp[1], r); }
  }
  /** Redraws rows r0..r1 of the ground (all of it by default) from how far each piece has risen. */
  function shape(r0 = 0, r1 = ROWS - 1, c0 = 0, c1 = COLS - 1) {
    smoothed(rise, lift, r0, r1);
    for (let i = r0 * COLS; i < (r1 + 1) * COLS; i++) {
      const n = OWNER[i]!, f = n ? ease(rise[n]!) : 1, y = w.y[i]!;
      // Unformed land is a low grey slab with a ghost of the relief it will have.
      const fl = n ? ease(lift[i]!) : f;
      pos[i * 3 + 1] = y > 0 ? lerp(0.35 + y * 0.1, y, fl) : y;
      // The seam with the next piece darkens as the lower of the two rises, so none runs down a slope.
      const o = seamWith[i]!, dark = o ? lerp(1, 0.62, Math.min(f, ease(rise[o]!))) : 1;
      for (let k = 0; k < 3; k++) col[i * 3 + k] = lerp(unformed[i * 3 + k]!, formed[i * 3 + k]!, fl) * dark;
    }
    near.dirty = mid.dirty = relief.dirty = true; near.build.r = mid.build.r = relief.build.r = 0; near.build.pass = mid.build.pass = relief.build.pass = 0;
    // No normals to compute: the land is flat-shaded, so its normals come from the triangles in the shader.
    for (const t of tiles) if (t.r0 <= r1 && t.r0 + PER >= r0 && t.c0 <= c1 && t.c0 + PER >= c0) t.dirty = true;
  }
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) { const i = r * COLS + k; pos[i * 3] = k * STEP; pos[i * 3 + 2] = r * STEP; }
  /** Cuts a round hole of radius r round `centre` out of a ground material: the layer above it draws there. */
  function cutHole(mat: THREE.MeshStandardMaterial, centre: { value: THREE.Vector2 }, r: number) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uHole = centre;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vGround;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position.xz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vGround;\nuniform vec2 uHole;")
        .replace("void main() {", `void main() {\n  if (distance(vGround, uHole) < ${r.toFixed(1)}) discard;`);
    };
    mat.side = THREE.DoubleSide; // the skirts under a tile's edge hide the cracks between detail levels
    // three caches programs by onBeforeCompile's text, the same for every radius here: give each its own program.
    mat.customProgramCacheKey = () => `hole${r.toFixed(1)}`;
  }
  /** A patch's next build, laid into its own arrays a few rows a frame (heights first, then what each vertex is made of) so
   * the drawn patch, patchY and the hole above stay on the old one until it is done. */
  interface Build { at: { x: number; z: number }; pass: 0 | 1; r: number; pos: Float32Array; col: Float32Array; wts: Uint8Array; feel: Uint8Array; wpos: Float32Array | null; heave: Uint8Array | null }
  /** `at` is where the drawn patch stands, `next` where it is being built (they differ while `dirty`). `heave`, on the
   * relief patch only, is each vertex's mound noise and how much of it the vertex carries (HEAVE_ATTR). */
  interface Patch { n: number; sp: number; half: number; at: { x: number; z: number }; next: { x: number; z: number }; pos: Float32Array; col: Float32Array; wts: Uint8Array; feel: Uint8Array; geo: THREE.BufferGeometry; mesh: THREE.Mesh; dirty: boolean; build: Build; centre: { value: THREE.Vector2 }; water: THREE.Mesh | null; heave: Uint8Array | null }
  const ripple = { value: 0 }, teaU = { value: 0 }, zenith = { value: new THREE.Color() };
  const groundTex = loadGround();
  /** The rivers' water: the sea's colour, a little clearer, with a slow ripple over it (cedar water in the Pine Barrens,
   *  `cedarWater`). */
  const waters: THREE.MeshStandardMaterial[] = [];
  /** The sky lying in a flat water, as fragment code: `at` is the varying with the place in the world, `much` how strongly it takes the sky. */
  const skyIn = (at: string, much: string) => `#ifdef USE_FOG
        // Small waves lean the surface about, so the sky in it breaks into streaks; far off they are too fine to draw.
        float calm = 1.0 / (1.0 + length(vViewPosition) * 0.02), wx = ${at}.x, wz = ${at}.z, wt = uRipple;
        vec2 lean = (vec2(sin(wx * 1.3 + wz * 0.5 + wt * 1.1), sin(wz * 1.6 - wx * 0.4 - wt * 1.3)) + 0.6 * vec2(sin(wx * 3.1 - wz * 2.3 - wt * 2.1), sin(wz * 3.7 + wx * 2.6 + wt * 1.9))) * 0.075 * calm;
        vec3 up = normalize((viewMatrix * vec4(lean.x, 1.0, lean.y, 0.0)).xyz);
        float fr = (0.06 + 0.94 * pow(clamp(1.0 - abs(dot(up, normalize(vViewPosition))), 0.0, 1.0), 2.6)) * ${much};
        // the haze along the far edge, the sky overhead nearer you, and the lit face of each wave
        vec3 held = mix(uZenith, fogColor * vec3(0.92, 1.0, 1.08), smoothstep(0.35, 0.95, fr)) * (1.0 + 2.2 * (lean.x + lean.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, held, fr * 0.85);
        gl_FragColor.a = mix(gl_FragColor.a, 1.0, fr);
        #endif`;
  function waterMaterial(under?: Patch, holeR = 0) {
    const mat = new THREE.MeshStandardMaterial({ color: WATER, emissive: WATER_GLOW, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.7, depthWrite: false });
    waters.push(mat);
    if (under) cutHole(mat, under.centre, holeR);
    const was = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      was.call(mat, sh, r);
      sh.uniforms.uRipple = ripple;
      sh.uniforms.uTea = teaU; sh.uniforms.uZenith = zenith;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uRipple;\nvarying vec3 vFallAt;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFallAt = position;\ntransformed.y += 0.05 * sin(uRipple * 1.8 + position.x * 0.9 + position.z * 0.7);");
      // Cedar water is black-brown looking down and holds the sky across it, the way a still tannin stream does: a cheap
      // Fresnel toward the sky's colour, and more opaque where it takes the sky, so it reads as water, not a muddy ditch.
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uTea;\nuniform float uRipple;\nuniform vec3 uZenith;\nvarying vec3 vFallAt;")
        .replace("#include <dithering_fragment>", `#include <dithering_fragment>
        ${skyIn("vFallAt", "(0.6 + 0.4 * uTea) * (1.0 - fall)")}`)
        // Where the water stands on end it is a fall: white, in ropes that run down it.
        .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 face = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        float fall = smoothstep(0.05, 0.16, 1.0 - abs(dot(face, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))));
        float rope = 0.8 + 0.2 * sin(vFallAt.x * 2.1 + vFallAt.z * 2.7 + 1.5 * sin(vFallAt.y * 0.7 + uRipple * 9.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.95) * rope, fall);
        diffuseColor.a = mix(diffuseColor.a, 0.94, fall);`)
        // The water has no normals for the sun to fall on: a fall takes the haze's light, so it is white by day and dim at night.
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        #ifdef USE_FOG
        totalEmissiveRadiance = mix(totalEmissiveRadiance, fogColor * rope, fall);
        #endif`);
    };
    mat.side = THREE.DoubleSide;
    mat.customProgramCacheKey = () => `water-hole${holeR.toFixed(1)}`;
    return mat;
  }
  /** A square of n × n vertices sp metres apart that follows you; `under` (with its hole's radius) is the patch it draws
   * over. With `rivers`, a second mesh of the same grid carries the water where a river runs. */
  function makePatch(n: number, sp: number, under?: Patch, holeR = 0, rivers = false, keep = 0): Patch {
    const grid = () => {
      const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), idx = new Uint32Array((n - 1) * (n - 1) * 6);
      for (let r = 0, j = 0; r < n - 1; r++) for (let k = 0; k < n - 1; k++) { const a = r * n + k, b = a + 1, d = a + n, e = d + 1; idx.set([a, d, b, b, d, e], j); j += 6; }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
      return { geo, pos, col };
    };
    const { geo, pos, col } = grid();
    // what each vertex is made of (src/world/ground.ts), eight weights in two attributes, and smooth normals for the texture to lean on
    const wts = new Uint8Array(n * n * LAYER_COUNT);
    WEIGHT_ATTRS.forEach((a, k) => geo.setAttribute(a, new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(wts, LAYER_COUNT), 4, k * 4, true)));
    // and how cracked, rippled, damp and shaded it is
    const feel = new Uint8Array(n * n * 4);
    geo.setAttribute(FEEL_ATTR, new THREE.BufferAttribute(feel, 4, true));
    geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * n * 3), 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), centre = { value: new THREE.Vector2(-1e9, -1e9) };
    const heave = keep ? new Uint8Array(n * n * 2) : null;
    if (heave) geo.setAttribute(HEAVE_ATTR, new THREE.BufferAttribute(heave, 2, true));
    groundLook(mat, groundTex, under ? { centre: under.centre, r: holeR } : undefined, keep ? { centre, r: keep } : undefined);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.receiveShadow = true;
    let water: THREE.Mesh | null = null;
    // the water is cut only where the patch above has water of its own (the relief patch has none: the near one's runs over it)
    if (rivers) { water = new THREE.Mesh(grid().geo, waterMaterial(under?.water ? under : undefined, holeR)); water.frustumCulled = false; water.renderOrder = 1; }
    const build: Build = { at: { x: NaN, z: NaN }, pass: 0, r: 0, pos: new Float32Array(pos.length), col: new Float32Array(col.length), wts: new Uint8Array(wts.length), feel: new Uint8Array(feel.length), wpos: water ? new Float32Array(pos.length) : null, heave: heave ? new Uint8Array(heave.length) : null };
    return { n, sp, half: ((n - 1) * sp) / 2, at: { x: -1e9, z: -1e9 }, next: { x: -1e9, z: -1e9 }, pos, col, wts, feel, geo, mesh, dirty: true, build, centre, water, heave };
  }
  const relief = makePatch(RELIEF_N, RELIEF, undefined, 0, false, RELIEF_R + 0.3);
  const near = makePatch(FINE_N, FINE, relief, RELIEF_R, true), mid = makePatch(MID_N, MID, near, HOLE, true), far = makePatch(FAR_N, FAR, mid, MID_HOLE);
  const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  cutHole(landMat, far.centre, FAR_HOLE);

  // --- the land as a mesh per region cell, at three levels of detail ----------------------------------------------
  // A cell is PER samples a side. Near you (within one cell: the nine regions whose fine ground is loaded) it is
  // drawn at every sample (33 a side), two cells out at every 2nd (17), beyond that at every 4th (9, which are the
  // coarse samples themselves), and past two cells not at all (the fog has taken it by then). Each tile reads the shared pos / col arrays that
  // shape() keeps, so a rising piece and an arriving file both redraw only the tiles they touch. A skirt hangs
  // from each tile's edge, so a fine tile next to a coarse one shows no crack.
  const PER = GROUND_N - 1, STRIDE = [1, 2, 4], SKIRT = 12, SHOW_R = 2;
  const land = new THREE.Group();
  const perimeter = (n: number) => {
    const out: number[] = [];
    for (let k = 0; k < n; k++) out.push(k);
    for (let r = 1; r < n; r++) out.push(r * n + n - 1);
    for (let k = n - 2; k >= 0; k--) out.push((n - 1) * n + k);
    for (let r = n - 2; r >= 1; r--) out.push(r * n);
    return out;
  };
  const tileIndex = STRIDE.map((st) => {
    const n = PER / st + 1, m = 4 * (n - 1), pr = perimeter(n), idx: number[] = [];
    for (let r = 0; r < n - 1; r++) for (let k = 0; k < n - 1; k++) { const a = r * n + k, b = a + 1, d = a + n, e = d + 1; idx.push(a, d, b, b, d, e); }
    for (let j = 0; j < m; j++) { const a = pr[j]!, b = pr[(j + 1) % m]!, sa = n * n + j, sb = n * n + (j + 1) % m; idx.push(a, sa, b, b, sa, sb); }
    return new THREE.BufferAttribute(new Uint16Array(idx), 1);
  });
  const tilePerimeter = STRIDE.map((st) => perimeter(PER / st + 1));
  interface Tile { r0: number; c0: number; cx: number; cz: number; mesh: THREE.Mesh; lod: number; dirty: boolean; shown: boolean }
  const tiles: Tile[] = [];
  for (let cz = 0; cz < GRID.h; cz++) for (let cx = 0; cx < GRID.w; cx++) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), landMat);
    mesh.receiveShadow = true; mesh.visible = false;
    land.add(mesh);
    tiles.push({ r0: cz * PER, c0: cx * PER, cx, cz, mesh, lod: -1, dirty: true, shown: false });
  }
  // The landform at each sample, kept once asked for: it never changes.
  const forms = new Float32Array(N).fill(NaN);
  const formAt = (i: number) => { let h = forms[i]!; if (Number.isNaN(h)) forms[i] = h = w.land?.rise(pos[i * 3]!, pos[i * 3 + 2]!) ?? 0; return h; };
  function drawTile(t: Tile, lod: number) {
    const st = STRIDE[lod]!, n = PER / st + 1, per = tilePerimeter[lod]!, V = n * n + per.length;
    let g = t.mesh.geometry;
    if (t.lod !== lod) {
      g.dispose();
      g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(V * 3), 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(V * 3), 3));
      g.setIndex(tileIndex[lod]!);
      t.mesh.geometry = g; t.lod = lod;
    }
    const P = g.attributes.position as THREE.BufferAttribute, C = g.attributes.color as THREE.BufferAttribute;
    const put = (v: number, src: number, drop: number) => {
      P.setXYZ(v, pos[src * 3]!, pos[src * 3 + 1]! + formAt(src) * ease(lift[src]!) - drop, pos[src * 3 + 2]!);
      C.setXYZ(v, col[src * 3]!, col[src * 3 + 1]!, col[src * 3 + 2]!);
    };
    const at = (v: number) => (t.r0 + Math.floor(v / n) * st) * COLS + t.c0 + (v % n) * st;
    for (let v = 0; v < n * n; v++) put(v, at(v), 0);
    per.forEach((v, j) => put(n * n + j, at(v), SKIRT));
    P.needsUpdate = C.needsUpdate = true;
    g.computeBoundingSphere();
    t.dirty = false;
  }
  /** Picks every tile's detail from how many cells it is from yours, and redraws the ones that changed. */
  function drawLand() {
    const me_ = cellAt(me.x, me.z), reach = shot ? 5 : SHOW_R;
    for (const t of tiles) {
      const d = cellsApart([t.cx, t.cz], me_), lod = d <= 1 ? 0 : d === 2 ? 1 : 2, on = d <= reach;
      t.mesh.visible = on;
      if (on && (t.dirty || t.lod !== lod)) drawTile(t, lod);
    }
  }
  /** Land tiles that are drawn right now, by detail level (the probe reads it). */
  const landStats = () => { const by = [0, 0, 0]; for (const t of tiles) if (t.mesh.visible && t.lod >= 0) by[t.lod]!++; return by; };

  // --- the ground under your feet, near and mid, and what grows on it --------------------------------------------
  let floraDirty = true, farDirty = true, turfAt = { x: NaN, z: NaN }, turfBusy = false, litterAt = { x: NaN, z: NaN }, litterBusy = false;
  /** A per-sample field (lift, a colour channel) read between samples. */
  const between = (f: ArrayLike<number>, x: number, z: number, stride = 1, o = 0) => {
    const fx = clamp(x / STEP, 0, COLS - 1.001), fz = clamp(z / STEP, 0, ROWS - 1.001), c0 = Math.floor(fx), r0 = Math.floor(fz), i = r0 * COLS + c0;
    const v = (j: number) => f[j * stride + o]!;
    return lerp(lerp(v(i), v(i + 1), fx - c0), lerp(v(i + COLS), v(i + COLS + 1), fx - c0), fz - r0);
  };
  const lf = (x: number, z: number) => ease(between(lift, x, z));
  /** How much of a patch's own detail shows at (x, z): all of it inside fade0 of its centre, none at its hole's edge. */
  const fadeOf = (p: Patch, x: number, z: number, fade0: number, hole: number) => 1 - clamp((Math.hypot(x - p.at.x, z - p.at.z) - fade0) / (hole - fade0), 0, 1);
  // A coarse grid's corners, kept once worked out: many vertices of the finer patch share each.
  const corners = new Map<number, number>();
  const corner = (sp: number, c: number, r: number) => {
    const key = ((r + 8) * 8192 + c + 8) * 256 + sp;
    let h = corners.get(key);
    if (h === undefined) { if (corners.size > 60_000) corners.clear(); corners.set(key, h = w.land?.rise(c * sp, r * sp) ?? 0); }
    return h;
  };
  /** The landform at (x, z), `k` of it its true shape and the rest as a grid `sp` metres apart draws it: a patch turns to
   * the shape of the coarser one round it toward its edge, so a cliff that crosses the edge has no gap in it. */
  const riseOn = (sp: number, x: number, z: number, k: number): number => {
    const L = w.land;
    if (!L) return 0;
    if (k >= 1) return L.rise(x, z);
    const c = Math.floor(x / sp), r = Math.floor(z / sp), u = x / sp - c, v = z / sp - r;
    const g = lerp(lerp(corner(sp, c, r), corner(sp, c + 1, r), u), lerp(corner(sp, c, r + 1), corner(sp, c + 1, r + 1), u), v);
    return k <= 0 ? g : lerp(g, L.rise(x, z), k);
  };
  /** The ground as the far patch draws it: the big octaves' hills, fading toward its edge, lowered with an unformed piece. */
  const farY = (x: number, z: number) => { const l = lf(x, z), y = surface(w, x, z, drawnY(x, z), l * fadeOf(far, x, z, FAR_FADE0, FAR_HOLE), 0, l, 0, riseOn(STEP, x, z, fadeOf(far, x, z, FAR_FADE0, FAR_HOLE))), k = w.land?.lakeAt(x, z); return onLake(k, x, z) ? Math.max(y, k.level) : y; };
  /** The ground as the mid patch draws it: the far patch's hills, and the rivers cut. */
  const midY = (x: number, z: number) => { const l = lf(x, z); return surface(w, x, z, drawnY(x, z), l * fadeOf(far, x, z, FAR_FADE0, FAR_HOLE), 0, l, l, riseOn(FAR, x, z, fadeOf(mid, x, z, MID_HOLE - 200, MID_HOLE))); };
  /** The ground as the near patch draws it: the mid patch's, with the texture underfoot, that fading toward its edge. */
  const fineY = (x: number, z: number) => { const l = lf(x, z); return surface(w, x, z, drawnY(x, z), l * fadeOf(far, x, z, FAR_FADE0, FAR_HOLE), l * fadeOf(near, x, z, FADE0, HOLE), l, l, riseOn(MID, x, z, fadeOf(near, x, z, FADE0, HOLE))); };
  const waterLevel = (x: number, z: number) => waterAt(w, x, z);
  /** heightAt, but of the land as far as it has risen: near a region still shut it is drawn lower than it will be. */
  const risenY = (x: number, z: number) => { const l = lf(x, z); return l >= 1 ? heightAt(w, x, z) : surface(w, x, z, drawnY(x, z), l, l, l, l); };
  /** The land's height at (x, z) without its texture: how high a far thing stands. */
  const landY = (x: number, z: number) => drawnY(x, z) + lf(x, z) * riseOn(STEP, x, z, 1);
  /** The height of patch p's drawn surface at (x, z), read off its vertices; undefined outside it. */
  function patchY(p: Patch, x: number, z: number): number | undefined {
    const fx = (x - (p.at.x - p.half)) / p.sp, fz = (z - (p.at.z - p.half)) / p.sp;
    if (!(fx >= 0 && fz >= 0 && fx < p.n - 1 && fz < p.n - 1)) return undefined;
    const c0 = Math.floor(fx), r0 = Math.floor(fz), i = r0 * p.n + c0, yy = (j: number) => p.pos[j * 3 + 1]!;
    return lerp(lerp(yy(i), yy(i + 1), fx - c0), lerp(yy(i + p.n), yy(i + p.n + 1), fx - c0), fz - r0);
  }
  /** The drawn ground wherever you ask: the near patch's, the mid patch's, else the coarse land's. */
  const groundY = (x: number, z: number) => patchY(relief, x, z) ?? patchY(near, x, z) ?? patchY(mid, x, z) ?? patchY(far, x, z) ?? landY(x, z);
  /** How much of the relief patch's own surface shows at (x, z) when it stands at `at`: 1 inside RELIEF_FADE0, 0 at RELIEF_R. */
  const reliefIn = (at: { x: number; z: number }, x: number, z: number) => 1 - clamp((Math.hypot(x - at.x, z - at.z) - RELIEF_FADE0) / (RELIEF_R - RELIEF_FADE0), 0, 1);
  /** The ground as the relief patch lays it before its mounds: the near patch's surface, the true one inside (the near
   * patch's 4 m triangles cut its corners) and the near patch's own toward the edge, so the two meet without a step. */
  const reliefY = (x: number, z: number) => { const y = fineY(x, z), yn = patchY(near, x, z); return yn === undefined ? y : lerp(yn, y, reliefIn(relief.next, x, z)); };
  /** Where a foot lands: on the relief patch's mounds round you, else the fine ground. */
  const onFloor = (x: number, z: number) => patchY(relief, x, z) ?? fineY(x, z);
  const dryFloor = (x: number, z: number) => Math.max(onFloor(x, z), -0.6);
  /** Metres from (x, z) to region n's trail, when it has one. */
  function trailDist(n: number, x: number, z: number): number {
    const t = TRAILS.get(n);
    if (!t) return Infinity;
    let best = Infinity;
    for (let i = 0; i + 1 < t.pts.length; i++) {
      const a = t.pts[i]!, b = t.pts[i + 1]!, dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1;
      const u = clamp(((x - a.x) * dx + (z - a.z) * dz) / L, 0, 1), d = Math.hypot(x - a.x - dx * u, z - a.z - dz * u);
      if (d < best) best = d;
    }
    return best;
  }
  const rockC = new THREE.Color(ROCK), snowC = new THREE.Color(SNOW), sandC = new THREE.Color(SAND), mudC = new THREE.Color(MUD), dirtC = new THREE.Color(DIRT), sugarC = new THREE.Color(SUGAR), vc = new THREE.Color(), turfC = new THREE.Color();
  /** Lays patch p's vertices on `yFn` and colours them: the land's colour, greener where its grass grows and sand at the
   * sea, mud along a river, the trail worn to dirt, hollows a shade darker and knolls lighter, steep faces turning to
   * rock (in bands, like strata), the high ground to snow, and a little grain so no two vertices match. Its water
   * mesh, when it has one, is laid at the river's surface where one runs and tucked under the ground elsewhere.
   * Works on p.next for up to `budget` ms (rows at a time) and answers true once the patch has moved there; a walk spreads a
   * rebuild over frames this way, while a jump (the first build, a travel) passes Infinity and builds it at once. */
  function buildPatch(p: Patch, yFn: (x: number, z: number) => number, budget = Infinity): boolean {
    const b = p.build, t0 = performance.now();
    if (b.at.x !== p.next.x || b.at.z !== p.next.z) { b.at = { ...p.next }; b.pass = 0; b.r = 0; }
    const n = p.n, x0 = b.at.x - p.half, z0 = b.at.z - p.half, pos = b.pos, col = b.col, wts = b.wts, feel = b.feel, cover: Cover = { litter: 0, grass: 0, sand: 0, mud: 0, path: 0, rock: 0, snow: 0 }, wv = new Float32Array(LAYER_COUNT), fv = new Float32Array(4);
    for (; b.pass === 0; b.r === n - 1 ? (b.pass = 1, b.r = 0) : b.r++) {
      for (let k = 0, r = b.r; k < n; k++) {
        const i = r * n + k, x = x0 + k * p.sp, z = z0 + r * p.sp;
        pos[i * 3] = x; pos[i * 3 + 1] = yFn(x, z); pos[i * 3 + 2] = z;
      }
      if (performance.now() - t0 > budget) { b.r === n - 1 ? (b.pass = 1, b.r = 0) : b.r++; return false; }
    }
    for (; b.r < n; b.r++) {
      if (b.r > 0 && performance.now() - t0 > budget) return false;
      for (let k = 0, r = b.r; k < n; k++) {
      const i = r * n + k, x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!, base = drawnY(x, z);
      const yy = (j: number) => pos[j * 3 + 1]!;
      const dx = (k > 0 && k < n - 1 ? yy(i + 1) - yy(i - 1) : 0) / (2 * p.sp), dz = (r > 0 && r < n - 1 ? yy(i + n) - yy(i - n) : 0) / (2 * p.sp), slope = Math.max(Math.abs(dx), Math.abs(dz));
      const shade = clamp(1 + (y - base) * 0.05, 0.84, 1.14) * (0.95 + 0.1 * (((k * 73856093) ^ (r * 19349663)) % 97) / 97);
      vc.setRGB(between(colAll, x, z, 3, 0) * shade, between(colAll, x, z, 3, 1) * shade, between(colAll, x, z, 3, 2) * shade);
      // Water only where the piece has fully risen: an unformed piece lies under its rivers.
      const g = regionAt(x, z), lake = w.land?.lakeAt(x, z), out = onLake(lake, x, z), river = p.water ? (out ? 1 : riverAt(x, z)) : 0, wl = river > 0 && lf(x, z) > 0.999 ? waterLevel(x, z) : 0, cold = coldAt(x, z, y);
      cover.litter = cover.grass = cover.sand = cover.mud = cover.path = cover.rock = cover.snow = 0;
      // the groves (where scatterFlora stands its trees thickest) drop their needles or leaves and shade the ground
      const canopy = g && y > 0.3 && cold < TREELINE ? clamp((grove(x, z) - 0.45) / 0.3, 0, 1) * FLORA[g.biome].density : 0;
      cover.litter = canopy;
      if (g && y > 0.3 && cold < TREELINE + 6) { cover.grass = Math.min(1, 0.8 * grassCover(g.biome, x, z)); vc.lerp(turfC.setHex(TURF[g.biome].colour).multiplyScalar(0.8), 0.55 * grassCover(g.biome, x, z)); }
      const cloak = g && cloakOf(g.n);
      if (cloak && y > 8) { const a = clamp((y - 8) / 16, 0, 1); cover.grass = Math.max(cover.grass, a); vc.lerp(turfC.setHex(cloak), a * 0.85); }
      if (y < 1.5) { const a = clamp((1.5 - y) / 1.5, 0, 1); cover.sand = Math.min(1, a * 0.95); vc.lerp(sandC, a * 0.7); }
      if (river > 0 && y - wl < 1.2) { const a = clamp((1.2 - (y - wl)) / 1.2, 0, 1); cover.mud = Math.min(1, a * 0.95); vc.lerp(mudC, a * 0.75); }
      // In the Pine Barrens the trail is a sugar-sand road: white, soft and wider, the pines close on both sides (pines.ts).
      if (g && p.sp <= FINE) {
        const sugar = g.n === PINE_N, half = sugar ? SUGAR_W : PATH_W, d = trailDist(g.n, x, z);
        if (d < half) { const a = clamp((half - d) / 1.4, 0, 1); if (sugar) { cover.sand = Math.max(cover.sand, a); cover.path = a * 0.35; vc.lerp(sugarC, a * 0.9); } else { cover.path = Math.min(1, a); vc.lerp(dirtC, a * 0.8); } }
      }
      if (g && p.sp <= FINE && alongRoad(g.n, x, z, 2.4)) { cover.path = 0.9; cover.grass = 0; vc.lerp(dirtC, 0.7); } // worn by whoever climbs it
      if (g && p.sp <= FINE) grounds.stain(x, z, vc); // whose land it is (ground-of.ts, #8262)
      if (y > 0.3) {
        const rock = clamp((slope - 0.45) / 0.5, 0, 1) + clamp((cold - ROCK_Y + 6) / 12, 0, 1);
        if (rock > 0) { cover.rock = Math.min(1, rock); vc.lerp(rockC.setHex(rockOf(g?.n ?? 0, ROCK)), Math.min(1, rock)).multiplyScalar(1 - 0.14 * Math.min(1, rock) * Math.sin(y * 1.9 + x * 0.013 + z * 0.007)); }
        if (cold > SNOW_Y - 8) { cover.snow = clamp((cold - SNOW_Y + 8) / 10, 0, 1) * (1 - clamp((slope - 0.6) / 0.6, 0, 1)); vc.lerp(snowC, cover.snow); }
      }
      if (out && !p.water) vc.setHex(SEA); // too far off for water of its own
      groundWeights(g?.biome, cover, wv);
      for (let k = 0; k < LAYER_COUNT; k++) wts[i * LAYER_COUNT + k] = Math.round(wv[k]! * 255);
      groundFeel(g?.biome, canopy, fv);
      for (let k = 0; k < 4; k++) feel[i * 4 + k] = Math.round(fv[k]! * 255);
      if (b.heave) {
        // the mounds: they rise out of the upper part of the noise only, by what the floor is made of, flattened along a
        // trail and on a river's mud and in standing water's damp, and gone at the patch's edge
        const h = moundNoise(x * 0.55 + 13.1, z * 0.55 + 2.7), m = clamp((h - 0.38) / 0.62, 0, 1), inside = reliefIn(b.at, x, z);
        const up = HEAVE * heaveOf(wv) * m * m * (3 - 2 * m) * inside * (1 - 0.85 * cover.path) * (1 - cover.mud) * (1 - 0.6 * fv[2]!);
        pos[i * 3 + 1] = y + up;
        b.heave[i * 2] = Math.round(h * 255); b.heave[i * 2 + 1] = Math.round(inside * 255);
      }
      col[i * 3] = vc.r; col[i * 3 + 1] = vc.g; col[i * 3 + 2] = vc.b;
      if (b.wpos) { const wp = b.wpos; wp[i * 3] = x; wp[i * 3 + 2] = z; wp[i * 3 + 1] = river > 0 && wl > 0 && wl > y - 0.4 ? wl + 0.02 : y - 30; }
      }
    }
    // Done: on to the drawn patch at once.
    p.pos.set(pos); p.col.set(col); p.wts.set(wts); p.feel.set(feel);
    if (p.heave && b.heave) { p.heave.set(b.heave); p.geo.attributes[HEAVE_ATTR]!.needsUpdate = true; }
    if (p.water && b.wpos) ((p.water.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array).set(b.wpos);
    p.at = { ...b.at }; b.at = { x: NaN, z: NaN };
    p.geo.computeVertexNormals();
    for (const a of [p.geo.attributes.position!, p.geo.attributes.color!, p.geo.attributes.gw0!, p.geo.attributes[FEEL_ATTR]!]) a.needsUpdate = true;
    if (p.water) { p.water.geometry.attributes.position!.needsUpdate = true; p.water.geometry.computeBoundingSphere(); }
    p.centre.value.set(p.at.x, p.at.z);
    p.dirty = false;
    return true;
  }
  let peace = false;
  const plants = flora(() => { floraDirty = farDirty = true; });
  const litter = litterOf();
  const grounds = groundView(group, camera, hooks.cleared, () => (isle ? [] : hooks.cases?.marks?.(me.region) ?? [])); // each keeper's and mythic's own land round its den (#8262)
  /** Open ground whose piece has fully risen, where things may grow: not on a town's lot. */
  const grows = (x: number, z: number) => { const g = regionAt(x, z), open = openRegions(beaten); return g && open.has(g.n) && rise[g.n] === 1 && !onLot(x, z) && !onLodge(x, z) && !alongRoad(g.n, x, z, 3, 10) && !(g.n === SHAY_N && byLine(x, z)) && !cityAt(x, z, 5) && !rooted(x, z) && !(g.n === PINE_N && (cleared(x, z) || trailDist(PINE_N, x, z) < SUGAR_W - 1.2)) ? g : undefined; };
  /** Plants only grow on a piece that has fully risen. */
  function regrow() {
    scatterFlora(plants, near.at.x, near.at.z, HOLE - 10, (x, z) => (grounds.taken(x, z) || inSight(x, z) ? undefined : grows(x, z)), (x, z) => patchY(near, x, z) ?? fineY(x, z), w, waterLevel);
    plants.near.set(near.at.x, near.at.z, HOLE - 10);
    floraDirty = false;
    turfAt = { x: NaN, z: NaN };
  }
  /** The far forest, out to the mid patch's edge; the near plants hide its cards where they grow. */
  function regrowFar() {
    if (!scatterFar(plants, mid.at.x, mid.at.z, 0, MID_HOLE, (x, z) => (inSight(x, z) ? undefined : grows(x, z)), (x, z) => patchY(mid, x, z) ?? midY(x, z), waterLevel, BUILD_MS)) return;
    farDirty = false;
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(w.width * 3, w.depth * 3), new THREE.MeshStandardMaterial({ color: SEA, roughness: 0.25, transparent: true, opacity: 0.82 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(w.width / 2, 0, w.depth / 2);
  sea.material.onBeforeCompile = (sh) => {
    sh.uniforms.uRipple = ripple; sh.uniforms.uZenith = zenith;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeaAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSeaAt = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uRipple;\nuniform vec3 uZenith;\nvarying vec3 vSeaAt;").replace("#include <dithering_fragment>", `#include <dithering_fragment>
        ${skyIn("vSeaAt", "1.0")}`);
  };
  const sun = new THREE.DirectionalLight(0xffffff, 2), hemi = new THREE.HemisphereLight(0xbcd6ea, 0x5f7a4c, 1.1);
  sun.position.set(-200, 300, -100);
  const life = lifeView(group, w);
  const trailLife = trailLifeView(group, camera); // deer, foxes, far shapes, campfires, trucks and litter along the trails (#7207)
  const under = undertowView(group, waterLevel, () => hooks.titans?.shake() ?? 1); // what comes up beside the planks (#8259)
  const props = propsView(group, groundY); // six things only each region has, near, middle and far (#8268)
  // The sky: a dome round you, the zenith's colour down to the haze at the horizon, with the sun (or moon) drawn on it.
  const skyU = { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uGlow: { value: 1 },
    /** The clouds: how far they have drifted (their own units), how much of the sky they fill, and how dark it is (0 day, 1 night). */
    uDrift: { value: 0 }, uCover: { value: 0.4 }, uNight: { value: 0 }, uLow: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: "varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uSunColor; uniform float uGlow; uniform float uDrift; uniform float uCover; uniform float uNight; uniform float uLow;
      float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float puff(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
      void main() { float h = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(uHorizon, uZenith, pow(h, 0.42));
        // a low sun sets its own side of the sky alight, red at the bottom, and leaves the far side blue
        float side = clamp(0.5 + 0.5 * dot(normalize(vDir.xz + 1e-4), normalize(uSun.xz + 1e-4)), 0.0, 1.0), band = exp(-h * 5.0);
        c = mix(c, mix(uZenith * 1.6, uHorizon, side), uLow * band * 0.7); c += vec3(0.95, 0.3, 0.06) * uLow * band * pow(side, 3.0) * 0.8;
        float d = max(dot(vDir, uSun), 0.0); c += uSunColor * (smoothstep(0.9985, 0.9995, d) * 1.2 + pow(d, 18.0) * 0.35 * uGlow);
        // Clouds on a flat layer overhead, so they thin and crowd toward the horizon: bright on the side the sun is on,
        // their own shadow under the thick of them. Stars where there are none.
        if (vDir.y > 0.015) {
          vec2 p = vDir.xz / (vDir.y + 0.12) * 1.15 + vec2(uDrift, uDrift * 0.35);
          float warp = 0.6 * puff(p * 0.7), edge = 0.69 - 0.42 * uCover, n = puff(p + warp), k = smoothstep(edge, edge + 0.2, n);
          float toSun = puff(p + uSun.xz * 0.16 + warp), lit = clamp(0.62 + (n - toSun) * 2.4, 0.0, 1.0), thick = smoothstep(edge + 0.1, edge + 0.42, n);
          vec3 shade = mix(uHorizon, uZenith, 0.35) * 0.82, top = mix(uHorizon, vec3(1.0), 0.55 * (1.0 - uNight)) + uSunColor * (0.10 + 0.5 * pow(d, 6.0)) * uGlow;
          vec3 cloud = mix(shade, top, lit * (1.0 - 0.45 * thick * (0.4 + uCover)));
          float up = smoothstep(0.015, 0.16, vDir.y);
          vec3 a = abs(vDir); // stars on the faces of a cube round you, so they stay round down to the horizon
          vec2 q = (a.y > max(a.x, a.z) ? vDir.xz / a.y : a.x > a.z ? vDir.yz / a.x + 5.0 : vDir.xy / a.z + 9.0) * 75.0, cell = floor(q); float r = h2(cell);
          c += vec3(0.8, 0.88, 1.0) * uNight * (1.0 - k) * up * step(0.985, r) * smoothstep(0.32, 0.0, length(fract(q) - 0.5)) * (0.35 + 0.65 * h2(cell + 7.0));
          c = mix(c, cloud, k * up * 0.92);
        }
        gl_FragColor = vec4(c, 1.0); }` }));
  sky.frustumCulled = false; sky.renderOrder = -1;
  // The weather (src/world/nature.ts): rain or snow falling round the camera in a wrapping box; the clouds are drawn on the sky.
  const precip = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.7, 0.035), new THREE.MeshBasicMaterial({ color: 0xc8dcee, transparent: true, opacity: 0.55 }), PRECIP);
  precip.count = 0; precip.frustumCulled = false;
  const phash = (i: number, s: number) => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pv = new THREE.Vector3(), ps = new THREE.Vector3();
  /** Lays the drops (or flakes) and moves the clouds for this frame's weather and wind. */
  function drawWeather(W: Weather, gust: number, dt: number) {
    const fall = Math.max(W.rain, W.snow), snow = W.snow > W.rain, BOX = 36;
    precip.count = Math.floor(PRECIP * fall);
    (precip.material as THREE.MeshBasicMaterial).color.setHex(snow ? 0xffffff : 0xc8dcee);
    const speed = snow ? 2.2 : 14, lean = gust * (snow ? 0.6 : 0.25);
    pq.setFromEuler(new THREE.Euler(0, 0, lean));
    for (let i = 0; i < precip.count; i++) {
      const ox = phash(i, 1) * BOX - BOX / 2, oz = phash(i, 2) * BOX - BOX / 2, y = ((phash(i, 3) * BOX - clock * speed * (0.8 + 0.4 * phash(i, 4))) % BOX + BOX) % BOX;
      const sway = snow ? Math.sin(clock * 1.5 + i) * 0.8 : 0;
      precip.setMatrixAt(i, pm.compose(pv.set(camera.position.x + ox + sway + y * lean, camera.position.y - BOX / 2 + y, camera.position.z + oz), pq, snow ? ps.set(2.2, 0.14, 2.2) : ps.set(1, 1, 1)));
    }
    precip.instanceMatrix.needsUpdate = true;
    // Clouds drift downwind; more of the sky is theirs as it rains.
    skyU.uDrift.value = (skyU.uDrift.value + dt * (0.0025 + 0.012 * gust)) % 1000; skyU.uCover.value = 0.4 + 0.6 * fall; skyU.uNight.value = L.night;
  }
  group.add(land, relief.mesh, near.mesh, near.water!, mid.mesh, mid.water!, far.mesh, plants.group, litter.group, sea, sun, sun.target, hemi, sky, precip);
  let dayOff = 0, L = daylight(0), W = weather(0, "forest"), forced: Weather | null = null;
  const ROOM = 0.35; // main.ts's room environment, which lights everything a little: dimmed with the day here
  /** Seconds into the day: the clock, moved by `setHour`. */
  const tod = () => clock + dayOff;
  /** The day's light (src/world/nature.ts): the sun by day and the moon by night, the sky and the haze in their colours,
   * and the weather: rain and mist draw the haze in, the sky goes grey. */
  function lightUp(t: number) {
    L = daylight(t); W = forced ?? weather(t, regionN(me.region).biome);
    const dir = L.sun[1] > 0.08 ? L.sun : [-L.sun[0] * 0.6, 0.55, -L.sun[2] * 0.6];
    const dull = Math.max(W.rain, W.snow) * 0.7, grey = (L.sky[0] + L.sky[1] + L.sky[2]) / 3;
    L.sky = L.sky.map((v) => lerp(v, grey * 0.8, dull)) as typeof L.sky; L.fog = L.fog.map((v) => lerp(v, grey * 0.85, dull)) as typeof L.fog;
    L.sunlight *= 1 - dull * 0.6;
    const haze = 1 - 0.55 * W.mist - 0.6 * Math.max(W.rain, W.snow);
    L.fogNear *= haze; L.fogFar *= haze;
    grounds.light(L);
    scene.environmentIntensity = ROOM * (0.08 + 0.92 * (1 - L.night)) * (1 - dull * 0.5);
    sun.position.set(me.x + dir[0]! * 600, dir[1]! * 600, me.z + dir[2]! * 600); sun.target.position.set(me.x, 0, me.z);
    sun.color.setRGB(...L.sunColor); sun.intensity = L.sunlight;
    hemi.intensity = L.ambient; hemi.color.setRGB(...L.sky); zenith.value.copy(hemi.color);
    if (scene.background instanceof THREE.Color) scene.background.setRGB(...L.sky);
    sky.position.set(camera.position.x, camera.position.y, camera.position.z); sky.scale.setScalar(camera.far * 0.8);
    skyU.uZenith.value.setRGB(...L.zenith).lerp(skyU.uHorizon.value, dull); skyU.uLow.value = L.low * (1 - dull); skyU.uHorizon.value.setRGB(...L.fog); skyU.uSunColor.value.setRGB(...L.sunColor);
    // the sun is drawn till it has set, though the light has gone over to the moon by then
    const [ux, uy, uz] = L.sun[1] > -0.05 ? L.sun : dir; skyU.uSun.value.set(ux!, uy!, uz!); skyU.uGlow.value = 1 - L.night * 0.8;
    if (scene.fog instanceof THREE.Fog) { scene.fog.color.setRGB(...L.fog); scene.fog.near = L.fogNear; scene.fog.far = L.fogFar; }
    return L;
  }

  // --- markers: an arena ring and beacon per playable region, a red beacon over each high-level one --------
  // A region whose mythic fights in a lair (src/pockets.ts) has the lair's cave mouth over its ring, open toward the
  // trail's last stretch, so walking into the ring is walking into the cave.
  const beacons = new Map<number, { mat: THREE.MeshBasicMaterial; parts: THREE.Object3D[] }>();
  /** Stands a region's beam (and ring) on the arena's ground as it is now. */
  function placeBeacon(g: Region, parts: THREE.Object3D[]) {
    const a = arenaOf(g), y = heightAt(w, a.x, a.z);
    parts[0]!.position.set(a.x, y + 30, a.z);
    parts[1]?.position.set(a.x, y + 0.2, a.z);
    parts[2]?.position.set(a.x, y - 0.3, a.z);
  }
  let glow: THREE.CanvasTexture | null = null;
  const rimGlow = () => glow ??= (() => { // RingGeometry's UVs are planar, so the fade is a radial gradient: 0 at the inner edge, full at the rim
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d")!, gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0.6, "rgba(255,255,255,0)"); gr.addColorStop(0.88, "rgba(255,255,255,0.3)"); gr.addColorStop(0.95, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,1)");
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  for (const g of REGIONS) if (g.tier !== "coming-soon") {
    const a = arenaOf(g), mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(g.tier === "high-level" ? 3 : 1.2, g.tier === "high-level" ? 3 : 1.2, 60, 16, 1, true), mat);
    const parts: THREE.Object3D[] = [beam];
    if (g.tier === "playable") {
      // a flat ring: a hard edge only at the rim, fading softly inward, not a solid tube
      const ringMat = new THREE.MeshBasicMaterial({ map: rimGlow(), transparent: true, opacity: mat.opacity, depthWrite: false, side: THREE.DoubleSide });
      ringMat.color = mat.color; // follows the beacon's colour as the region opens or is beaten
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 4.25, 64), ringMat);
      ring.rotation.x = -Math.PI / 2;
      parts.push(ring);
      const lair = lairOf(g.id), t = TRAILS.get(g.n), from = t?.pts.at(-2);
      if (lair) parts.push(caveMouth(POCKETS[lair]!, from ? Math.atan2(from.z - a.z, from.x - a.x) : 0));
    }
    placeBeacon(g, parts);
    group.add(...parts);
    beacons.set(g.n, { mat, parts });
  }

  // --- mist along every border between open ground and a piece you can't enter yet ------------------------------
  // Marching squares over the smoothed open mask, crossing where it passes ½, so the curtain follows the same
  // smooth curve as the slope a risen piece makes down to an unformed one, not the sample grid's steps.
  const mist = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  group.add(mist);
  function drawMist(open: ReadonlySet<number>) {
    const v: number[] = [], vc: number[] = [], amber = new THREE.Color(0xffb347), grey = new THREE.Color(0xc4c8d0);
    const openness = new Float32Array(REGIONS.length + 1), field = new Float32Array(N);
    for (const n of open) openness[n] = 1;
    smoothed(openness, field);
    const isOpen = (i: number) => field[i]! >= 0.5;
    const shut = (i: number) => OWNER[i] !== 0 && !open.has(OWNER[i]!);
    for (let r = 0; r < ROWS - 1; r++) for (let k = 0; k < COLS - 1; k++) {
      const a = r * COLS + k, b = a + 1, d = a + COLS, e = d + 1;
      // The square's four edges as [from, to] corners; a curtain crosses an edge between open and shut land.
      const hits: [number, number, number][] = [];
      for (const [p, q] of [[a, b], [b, e], [d, e], [a, d]] as const) {
        if (isOpen(p) === isOpen(q)) continue;
        const closed = isOpen(p) ? q : p;
        if (OWNER[closed] === 0) continue; // the coast, not a border
        const n = shut(closed) ? OWNER[closed]! : [a, b, d, e].map((j) => OWNER[j]!).find((o) => o && !open.has(o));
        if (!n) continue;
        const t = clamp((0.5 - field[p]!) / (field[q]! - field[p]!), 0, 1);
        hits.push([lerp(p % COLS, q % COLS, t) * STEP, lerp(Math.floor(p / COLS), Math.floor(q / COLS), t) * STEP, n]);
      }
      for (let h = 0; h + 1 < hits.length; h += 2) {
        const [x0, z0, n] = hits[h]!, [x1, z1] = hits[h + 1]!, y0 = Math.max(0, landY(x0, z0)), y1 = Math.max(0, landY(x1, z1));
        const tone = REGIONS[n - 1]!.tier === "coming-soon" ? grey : amber;
        v.push(x0, y0 - 1, z0, x1, y1 - 1, z1, x1, y1 + 10, z1, x0, y0 - 1, z0, x1, y1 + 10, z1, x0, y0 + 10, z0);
        for (const alpha of [0.32, 0.32, 0, 0.32, 0, 0]) vc.push(tone.r, tone.g, tone.b, alpha);
      }
    }
    mist.geometry.dispose();
    mist.geometry = new THREE.BufferGeometry();
    mist.geometry.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    mist.geometry.setAttribute("color", new THREE.Float32BufferAttribute(vc, 4));
  }

  // --- trails: the switchback, a stone per section, the keeper on the next one, bog-light across the gate ---------------
  const trailBits = new Map<number, { path: THREE.Line; stones: THREE.Object3D[]; lights: THREE.MeshBasicMaterial[] }>();
  // a keeper's place: a standing stone with a hole worn through it, the light in the hole, facing along the trail
  const stoneGeo = holedStone(), stoneMat = stony(new THREE.MeshStandardMaterial({ color: 0x8d877b, roughness: 0.95, flatShading: true })), lightGeo = new THREE.SphereGeometry(0.2, 14, 10);
  // Where the trail meets water it goes over on planks (causeway.ts), and they hold you up.
  const plankGeo = new THREE.BoxGeometry(0.74, 0.12, DECK_HALF * 2), plankMat = new THREE.MeshStandardMaterial({ color: 0x8a7252, roughness: 0.95 }), decks = new Map<number, { mesh: THREE.InstancedMesh | null; at: ReturnType<typeof deckOf> }>();
  const deckY = (x: number, z: number) => decks.get(me.region)?.at(x, z);
  function placeDeck(t: Trail) {
    const planks = planksOf(t, (x, z) => heightAt(w, x, z), waterLevel), old = decks.get(t.n)?.mesh;
    old?.removeFromParent(); old?.dispose();
    const mesh = planks.length ? new THREE.InstancedMesh(plankGeo, plankMat, planks.length) : null, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), shade = new THREE.Color();
    if (mesh) {
      planks.forEach((p, i) => {
        const odd = Math.sin(i * 12.9898) * 43758.5453, r = odd - Math.floor(odd); // no two laid quite alike
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y - 0.06, p.z), q.setFromEuler(e.set((r - 0.5) * 0.03, -p.yaw + (r - 0.5) * 0.08, 0)), new THREE.Vector3(1, 1, 0.92 + r * 0.16)));
        mesh.setColorAt(i, shade.setScalar(0.78 + r * 0.4));
      });
      mesh.receiveShadow = true; mesh.visible = old?.visible ?? false; mesh.computeBoundingSphere(); group.add(mesh);
    }
    decks.set(t.n, { mesh, at: deckOf(planks) });
  }
  // The side path up each region's hill (highroad.ts). You have a height of your own there: a bridge can be over your head or
  // under your feet, and you fall when you jump off one.
  const highs = highRoadsView(group, risenY, (n) => rockOf(n, 0x8a8580));
  let youY = NaN, fallV = 0, fellFrom = 0, slideV = 0;
  /** What carries you (the Shay's flatcar): where you stand on it, which way it runs and how steeply. */
  let aboard: Carried | null = null;
  /** You and your line-up are drawn in this: the world's own frame on foot, the flatcar's when it carries you, so that to
   *  their legs nothing is moving and they stand. */
  const footing = new THREE.Group(); group.add(footing);
  /** Sets a frame like that on the flatcar at `on`, or back in the world. */
  const setFoot = (f: THREE.Group, on: Carried | null) => { if (on) { f.position.set(on.x, on.y, on.z); f.rotation.set(0, -on.yaw, Math.atan(on.rise), "YZX"); } else { f.position.set(0, 0, 0); f.rotation.set(0, 0, 0); } };
  /** Beast `i` of a line-up on the flatcar, in its frame: by turns down the two sides of the boards. */
  const onDeck = (w: Walker3d, i: number, dt: number) => w.update(-1.9 - i * 1.15, 0, i % 2 ? -0.75 : 0.75, 0, dt);
  const hereRoad = (x = me.x, z = me.z) => { const r = ROADS.get(me.region); return inReach(r, x, z) ? r : undefined; };
  /** The planks of the high road at (x, z) that somebody at height `from` can step on to. */
  const highY = (x: number, z: number, from = youY) => highs.deckY(me.region, x, z, Number.isNaN(from) ? Infinity : from + 1.1);
  /** A rail: from planks well off the ground you can't walk off the side, except at the end of the one you jump from. */
  const railed = (x: number, z: number) => {
    const r = hereRoad(), on = r && highY(me.x, me.z), lip = r && lipOf(r);
    if (!r || on === undefined || youY > on + 0.6 || on - onFloor(me.x, me.z) < 1.2) return false;
    return !(lip && Math.hypot(lip.x - me.x, lip.z - me.z) < 2.4) && youY - footY(x, z) > 1.3;
  };
  // --- the tools of the road (tools.ts): handed over, then used without a key ---------------------------------------
  const kitView = toolsView(group, (x, z) => groundY(x, z), (x, z) => waterLevel(x, z) > groundY(x, z), (l, to) => { if (hooks.tools) hooks.tools.light(l, to); else to.add(l); });
  let afloat = false, markSaid = false;
  const holds = (t: Parameters<typeof has>[1]) => has(hooks.tools?.log() ?? null, t);
  /** Deep, slow water is under you and the canoe is yours; never on planks or on the high road, where you have a height of your own. */
  function float() {
    if (aboard || !holds("canoe") || hereRoad()) { afloat = false; return; }
    const l = waterLevel(me.x, me.z), ax = me.x + Math.cos(facing) * 2, az = me.z + Math.sin(facing) * 2, next = waterLevel(ax, az);
    afloat = floats(afloat, l - footY(me.x, me.z, NaN), next > fineY(ax, az) ? Math.abs(next - l) : 0);
  }
  /** Dens as the cryptids you released in each region leave them: hunted empty, or lifted (released.ts). */
  function stirring() {
    const freed = hooks.released?.() ?? [], stirs = new Map<number, ReturnType<typeof stirOf>>(), kindOf = (id: string) => creature(id).archetype;
    return (c: Wild) => {
      if (!freed.length) return c;
      let s = stirs.get(c.region);
      if (!s) stirs.set(c.region, s = stirOf(freed, c.region, kindOf));
      return stir(c, s, kindOf);
    };
  }
  const set = radio();
  /** What Sparrow's people could have seen: wild ones round you, on ground you can walk to in a straight line, dry and past no shut section. */
  function seenNear() {
    const open = openRegions(beaten), stirred = stirring(), date = new Date();
    const free = (x: number, z: number) => { const n = ownerAt(x, z); return open.has(n) && dry(w, x, z) && (!TRAILS.has(n) || hooks.cleared(n) >= SECTIONS || bandAt(x, z) <= hooks.cleared(n) + 1); };
    const laps = LAP.map((s) => [...wildsNear(w, me.x, me.z, clock + s, open, HEARD.far + 30, date, dark), ...trailWilds(me.x, me.z, clock + s, HEARD.far + 30).filter((c) => open.has(c.region))].map((c) => stirred(onTrailDen(c))));
    return sightings(laps, me).filter((s) => { const n = Math.ceil(Math.hypot(s.x - me.x, s.z - me.z) / 12); for (let i = 1; i <= n; i++) if (!free(lerp(me.x, s.x, i / n), lerp(me.z, s.z, i / n))) return false; return !calm.has(s.den); });
  }
  function listen(dt: number) {
    const s = set.step(dt, { x: me.x, z: me.z, region: me.region, dark, free: !shot && toastEl.hidden && mapSize() !== "big" && !titans.on && dread < 0.15, owns: (id) => hooks.owns(id), near: seenNear });
    if (!s) return;
    const dx = s.x - me.x, dz = s.z - me.z, lines = TOOLBOX.rumours, line = lines[rumour++ % lines.length]!;
    bubble(line.replace("{far}", String(Math.round(Math.hypot(dx, dz) / 50) * 50)).replace("{way}", COMPASS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8]!), "them", youAt);
  }
  let rumour = Math.floor(Math.random() * TOOLBOX.rumours.length);
  const unsaid: string[] = [];
  /** Once a frame: a tool you have earned is yours, you say so when nothing else is being said, and yours are drawn. */
  function carry(dt: number, y: number) {
    const j = hooks.tools?.log(), t = j ? handed(j) : undefined;
    if (t) { hooks.tools?.saved(); hooks.book?.(t.won, "quiet"); unsaid.push(t.won); drawWhere(); }
    if (unsaid.length && !shot && toastEl.hidden) outLoud(unsaid.shift()!);
    if (holds("radio")) listen(dt);
    kitView.update(dt, { x: me.x, y, z: me.z, facing, speed, lamp: holds("lamp"), night: L.night, way: wayBack, afloat });
    const now = kitView.state();
    if (now.marks > 2 && !markSaid && !unsaid.length && toastEl.hidden) { markSaid = true; find(TOOLBOX.marks); }
    hud.classList.toggle("lamp-lit", now.lit); hud.classList.toggle("afloat", now.afloat);
  }
  /** Your height this frame: on what you stand on, or falling to it. */
  function standAt(dt: number): number {
    if (aboard) { fallV = 0; return (youY = aboard.y); }
    if (afloat) { fallV = 0; return (youY = waterLevel(me.x, me.z) + titans.tide); }
    const r = hereRoad();
    if (snap || !r || Number.isNaN(youY)) { fallV = 0; return (youY = footY(me.x, me.z, NaN)); }
    const foot = footY(me.x, me.z), step = Math.min(dt, 0.05);
    if (fallV > 0 || youY - foot > 0.9) {
      if (!fallV) fellFrom = youY;
      fallV += 22 * step; youY -= fallV * step; follow.y -= fallV * step; // the camera comes down with you
      if (youY > foot) return youY;
      const wet = !!r.pool && onLake(r.pool, me.x, me.z);
      if (fellFrom - foot > 5) highs.splash(me.x, wet ? waterLevel(me.x, me.z) : foot, me.z, wet);
      fallV = 0;
      return (youY = foot);
    }
    return (youY = lerp(youY, foot, 1 - Math.exp(-16 * step))); // steps are climbed, not jumped
  }
  /** The trail's dashes and stones on the ground as it is now. */
  function placeTrail(t: Trail, bits: { path: THREE.Line; stones: THREE.Object3D[] }) {
    placeDeck(t); highs.place(t.n);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i + 1 < t.pts.length; i++) {
      const a = t.pts[i]!, b = t.pts[i + 1]!, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3));
      for (let j = 0; j < n; j++) { const x = lerp(a.x, b.x, j / n), z = lerp(a.z, b.z, j / n); pts.push(new THREE.Vector3(x, Math.max(0, heightAt(w, x, z), decks.get(t.n)?.at(x, z) ?? 0) + 0.2, z)); }
    }
    bits.path.geometry.dispose();
    bits.path.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    bits.path.computeLineDistances();
    bits.stones.forEach((o, i) => { const st = t.stones[i >> 1]!, y = Math.max(0, heightAt(w, st.x, st.z)); o.position.set(st.x, y + (i & 1 ? HOLE_UP : 0), st.z); });
  }
  for (const t of TRAILS.values()) {
    const path = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: PARCHMENT, dashSize: 1.6, gapSize: 1.1, transparent: true, opacity: 0.85 }));
    const stones: THREE.Object3D[] = [], lights: THREE.MeshBasicMaterial[] = [];
    for (let k = 0; k < t.stones.length - 1; k++) {
      const stone = new THREE.Mesh(stoneGeo, stoneMat), light = new THREE.MeshBasicMaterial({ color: 0x8a8f99 });
      stone.castShadow = stone.receiveShadow = true;
      const at = t.stones[k]!, from = t.pts.reduce((a, p) => { const d = Math.hypot(p.x - at.x, p.z - at.z); return d > 4 && d < Math.hypot(a.x - at.x, a.z - at.z) ? p : a; }, { x: at.x + 1e6, z: at.z });
      stone.rotation.set(0.05 * Math.sin(k * 7), Math.atan2(at.x - from.x, at.z - from.z), 0.06 * Math.sin(k * 5 + 1));
      const orb = new THREE.Mesh(lightGeo, light), halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color: 0xffb347, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(3); orb.add(halo);
      stones.push(stone, orb); lights.push(light);
    }
    placeTrail(t, { path, stones });
    group.add(path, ...stones);
    trailBits.set(t.n, { path, stones, lights });
  }
  let keeper: { b: Walker3d; x: number; z: number } | null = null;
  const gates = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  group.add(gates);
  /** Stones lit by how far each trail goes, the next keeper standing on its stone, a curtain of bog-light at each gate. */
  function drawTrails(open: ReadonlySet<number>) {
    for (const [n, bits] of trailBits) {
      const on = open.has(n), done = hooks.cleared(n);
      bits.path.visible = on;
      const deck = decks.get(n)?.mesh;
      if (deck) deck.visible = on;
      for (const o of bits.stones) o.visible = on;
      bits.lights.forEach((m, k) => { m.color.setHex(k < done ? 0x6ad37a : k === done ? 0xffb347 : 0x5a5e66).multiplyScalar(k === done ? 3 : 1); bits.stones[k * 2 + 1]!.children[0]!.visible = k === done; });
    }
    keeper?.b.dispose();
    keeper = null;
    const g = regionN(me.region), t = TRAILS.get(g.n), k = t ? hooks.cleared(g.n) : SECTIONS;
    if (t && k < SECTIONS - 1) {
      const sec = sections(g)[k]!, st = t.stones[k]!;
      const kc = creature(sec.keeper);
      keeper = { b: new Walker3d(kc, group, false, shrouded(kc.id)), x: st.x + 2.2, z: st.z };
      keeper.b.lod(2, 3);
    }
    // The gates: marching squares between a sample you may walk and one past the next keeper, in the same region.
    const v: number[] = [], vc: number[] = [], bog = new THREE.Color(0x7dffb0);
    const shut = (i: number) => { const n = OWNER[i]!; return open.has(n) && TRAILS.has(n) && hooks.cleared(n) < SECTIONS && BAND[i]! > hooks.cleared(n) + 1; };
    for (let r = 0; r < ROWS - 1; r++) for (let k2 = 0; k2 < COLS - 1; k2++) {
      const a = r * COLS + k2, b = a + 1, d = a + COLS, e = d + 1, hits: [number, number][] = [];
      for (const [p, q] of [[a, b], [b, e], [d, e], [a, d]] as const)
        if (OWNER[p] === OWNER[q] && shut(p) !== shut(q)) hits.push([lerp(p % COLS, q % COLS, 0.5) * STEP, lerp(Math.floor(p / COLS), Math.floor(q / COLS), 0.5) * STEP]);
      for (let h = 0; h + 1 < hits.length; h += 2) {
        const [x0, z0] = hits[h]!, [x1, z1] = hits[h + 1]!, y0 = Math.max(0, heightAt(w, x0, z0)), y1 = Math.max(0, heightAt(w, x1, z1));
        v.push(x0, y0 - 1, z0, x1, y1 - 1, z1, x1, y1 + 6, z1, x0, y0 - 1, z0, x1, y1 + 6, z1, x0, y0 + 6, z0);
        for (const alpha of [0.4, 0.4, 0, 0.4, 0, 0]) vc.push(bog.r, bog.g, bog.b, alpha);
      }
    }
    gates.geometry.dispose();
    gates.geometry = new THREE.BufferGeometry();
    gates.geometry.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    gates.geometry.setAttribute("color", new THREE.Float32BufferAttribute(vc, 4));
  }

  // --- wild creatures roaming the open regions (world.ts `wildsNear`): walk into one and it fights ------------------
  // On a trail, a den holds one of its section's own wild ones at the section's level, so each stretch has its cryptids.
  // Each walks in its own beast (walker3d.ts); a flyer roams on the wing. An unknown you haven't bound is shrouded.
  const eyeDir = new THREE.Vector3();
  /** How many frames a beast at (x, z) goes between poses: `near` of them close by, more far off, and most behind the
   * camera (its legs are most of its cost, and it is drawn blending from pose to pose). `eyeDir` is where the camera looks. */
  const poseEvery = (x: number, z: number, near: number) => {
    const dx = x - camera.position.x, dz = z - camera.position.z, off = Math.hypot(dx, dz);
    return dx * eyeDir.x + dz * eyeDir.z < -3 ? 10 : off < 30 ? near : off < 70 ? near + 2 : 10;
  };
  const roamers = new Map<string, { b: Walker3d; c: Wild }>(), calm = new Map<string, number>();
  let fought: string | null = null, noise: string | null = null; // the den whose fight you are in; the one you are just back from
  let clock = 0, nearest: Wild | null = null;
  // After dark (#3773) the night ones come out, and out in the open the wilds come at you from further off. A lit
  // campfire, a cabin or the arena's ring is shelter (poi.ts shelterAt): none comes into it; they circle at its edge,
  // watching, until the sun is up. Alone, you can sleep there till dawn (`sleep`); a party shares one clock, so it rests
  // there together and its room moves the clock on (`restful`, `woke`, #4383).
  let dark = false, shelter: Shelter | undefined;
  const EDGE = SHELTER_R + 5;
  /** In the open on the continent: not on an island, in a town, down a cave or in a lodge. */
  const inTheOpen = () => !isle && !inside && !down && !lodge && !below;
  const restful = () => L.night >= 0.15 && !!shelterAt(hooks.places?.log() ?? null, me);
  const woke = () => { dread = 0; stalker = null; stalkerDen = null; };
  function keepOut(c: Wild): Wild {
    if (!shelter) return c;
    const dx = c.x - shelter.x, dz = c.z - shelter.z, d = Math.hypot(dx, dz);
    if (d >= EDGE) return c;
    const a = d > 0.01 ? Math.atan2(dz, dx) : 0;
    return { ...c, x: shelter.x + Math.cos(a) * EDGE, z: shelter.z + Math.sin(a) * EDGE, heading: a + Math.PI };
  }
  const tagEl = document.querySelector<HTMLElement>("#worldHud .tag")!;
  // --- the safe paths at night (night.ts): solar lights come up along a few paths between tonight's safe houses ------
  // Off the paths something stalks you: `dread` builds to 1 in ten to thirty seconds, the stalker closing in from its
  // den as it does, and at 1 it has you. Back on a path, at a house or by a lit fire, it fades. On a boss night (#4384)
  // the dark rolls down each path and the caps flicker before it: each cap's colour is its light's `glow`.
  // A titan up near you (titan-view.ts): everything else in the wild has run, so nothing stalks or meets you while it is.
  /** Each pack's port: its pier, and the slip at the end where its boat waits. */
  const ports = PACKS.filter((p) => p.tier !== "coming-soon").map((p) => { const slip = portSlip(w, p), view = portView(slip); group.add(view.group); return { p, slip, view }; });
  // Every door it can't follow you through, a port's boat among them. Where you stand while inside is all a friend's page knows, so it must be by one of these.
  const wayIn: readonly { x: number; z: number }[] = [...[...CAVES.values(), ...TOWNS.values(), ...CITIES.values()].map((c) => c.door), ...ports.map((p) => p.slip), ...[...LOCKS.keys()].map((n) => arenaOf(REGIONS[n - 1]!))];
  const titans = titanView(group, w, document.querySelector<HTMLElement>("#worldHud")!, hooks.titans, () => wayIn, plants);
  let company: readonly Friend[] = [], shared = false;
  /** A walk alone starts its clock at nought each time, so the real date says whose night it is; a party's clock already agrees. */
  const DAY0 = Math.floor(Date.now() / 86_400_000);
  const walkTitans = (dt: number, indoors = false) => {
    for (const line of titans.update(dt, { me, id: bearer?.id ?? "", region: me.region, t: tod(), day0: shared ? 0 : DAY0, company, log: hooks.places?.log() ?? null, indoors,
      flush: () => life.flushAll(me),
      home: (fire) => { if (!fire || !fastTravel(fire)) toLit(); snap = true; look(); drawWhere(); toastEl.hidden = true; } })) toast(line, 5200);
  };
  const LAMPS = 700, capMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), capOn = new THREE.Color(0xffd49a), capC = new THREE.Color();
  const lamp = [new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 5), new THREE.MeshLambertMaterial({ color: 0x2b2b2b }), LAMPS),
    new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 6, 4), capMat, LAMPS)] as const;
  for (const m of lamp) { m.count = 0; m.frustumCulled = false; group.add(m); }
  let tonight: Night | null = null, lampsAt = { x: NaN, z: NaN, key: "" }, dread = 0, safeD = 0, wayBack: { x: number; z: number } | null = null, stalkerDen: string | null = null, stalker: Wild | null = null;
  const lm = new THREE.Matrix4();
  let lights: Light[] = [];
  function drawLamps() {
    const on = clamp((L.night - 0.15) / 0.35, 0, 1);
    for (const m of lamp) m.visible = !!tonight && on > 0.01;
    if (!tonight || on <= 0.01) return;
    capMat.opacity = on;
    const key = `${tonight.n}:${tonight.night}`, moved = key !== lampsAt.key || Math.hypot(me.x - lampsAt.x, me.z - lampsAt.z) >= 30;
    if (moved) {
      lampsAt = { x: me.x, z: me.z, key };
      lights = lightsNear(tonight, me.x, me.z, 260).slice(0, LAMPS);
      lights.forEach(([x, z], i) => {
        const y = standY(x, z);
        lamp[0].setMatrixAt(i, lm.makeTranslation(x, y + 0.25, z)); lamp[1].setMatrixAt(i, lm.makeTranslation(x, y + 0.56, z));
      });
      for (const m of lamp) { m.count = lights.length; m.instanceMatrix.needsUpdate = true; }
    }
    if (!moved && !tonight.boss) return;
    const nt = tonight, t = tod();
    lights.forEach(([, , p, s], i) => lamp[1].setColorAt(i, capC.copy(capOn).multiplyScalar(lampGlow(nt, nt.paths[p]!, s, t))));
    if (lamp[1].instanceColor) lamp[1].instanceColor.needsUpdate = true;
  }
  /** The one stalking you: kept while the dread lasts, chosen from the dens nearby (a night one first). */
  function stalkerNear(open: ReadonlySet<number>): Wild | null {
    const near = wildsNear(w, me.x, me.z, clock, open, 350, new Date(), true).filter((c) => !calm.has(c.den));
    const same = stalkerDen && near.find((c) => c.den === stalkerDen);
    if (same) return same;
    const by = (c: Wild) => Math.hypot(c.x - me.x, c.z - me.z) - (NIGHT.has(c.id) ? 1000 : 0);
    const pick = near.sort((a, b) => by(a) - by(b))[0] ?? null;
    stalkerDen = pick?.den ?? null;
    return pick;
  }
  /** Where the stalker is as the dread builds: from where it roams, in to your heels at 1. */
  function closeIn(c: Wild): Wild {
    const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz) || 1, r = lerp(d, 1.5, dread);
    return { ...c, x: me.x + (dx / d) * r, z: me.z + (dz / d) * r, heading: Math.atan2(-dz, -dx) };
  }

  // --- Gary, the first night: he walks it with you, sees something he's never got a look at, and goes off the path ----
  const GARY: [number, string][] = [
    [0, "Gary: Lights are coming on. Stay between them and nothing touches you."],
    [5, "Gary: Off the path, they find you. Ten seconds out in the dark. Maybe thirty near the lights."],
    [11, "Gary: Hang on. Is that a {it}? I've never got a proper look at one."],
    [16, "Gary: Two minutes. Stay on the lights. I'll be right back."],
  ];
  /** `out`: seconds since his lantern began to go out (lantern() in night.ts), once he's taken. */
  let gary: { b: Bearer; t: number; x: number; z: number; said: number; to?: { x: number; z: number }; it: string; out?: number } | null = null;
  // His lantern, held up at his chest: a warm bead and a glow round it, unfogged and drawn through the brush (light gets
  // through), so you watch it bob off into the dark.
  const { group: garyLamp, dim: dimGary } = handLamp();
  garyLamp.visible = false;
  group.add(garyLamp);
  let shrieks = 0; // how many times something has shrieked in the dark (ambience.ts plays each new one)
  function walkGary(dt: number, open: ReadonlySet<number>) {
    garyLamp.visible = !!gary;
    if (!gary) return;
    const g = gary;
    g.t += dt;
    if (g.out !== undefined) {
      // Taken: the lantern sputters where it fell, then the dark has him.
      g.out += dt;
      dimGary(lantern(g.out));
      if (g.out >= LANTERN_OUT) { g.b.dispose(); gary = null; garyLamp.visible = false; dimGary(1); }
      return;
    }
    while (g.said < GARY.length && g.t >= GARY[g.said]![0]) theirs(GARY[g.said++]![1].replace("{it}", g.it), { x: g.x, y: standY(g.x, g.z), z: g.z });
    if (g.t >= 17 && !g.to) { const c = stalkerNear(open), a = c ? Math.atan2(c.z - g.z, c.x - g.x) : facing + Math.PI / 2; g.to = { x: g.x + Math.cos(a) * 90, z: g.z + Math.sin(a) * 90 }; }
    // Beside you until he sees it; then off into the dark at a jog.
    const tx = g.to ? g.to.x : me.x + Math.cos(facing + Math.PI / 2) * 3, tz = g.to ? g.to.z : me.z + Math.sin(facing + Math.PI / 2) * 3;
    const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz), step = Math.min(d, dt * (g.to ? 3.5 : 7));
    if (d > 0.05) { g.x += (dx / d) * step; g.z += (dz / d) * step; }
    const head = d > 0.05 ? Math.atan2(dz, dx) : facing;
    g.b.update(g.x, standY(g.x, g.z), g.z, head);
    garyLamp.position.set(g.x - Math.sin(head) * 0.35, standY(g.x, g.z) + HEIGHT * 0.62 + Math.abs(Math.sin(g.t * 5)) * 0.04, g.z + Math.cos(head) * 0.35);
    if (g.to && (Math.hypot(g.x - me.x, g.z - me.z) > 55 || g.t > 40)) {
      g.out = 0; shrieks++;
      toast(`${icon("triangle-alert")} A shriek out in the dark. Gary's lantern goes out. Run: back to the lights.`);
      if (safeD > 0) dread = Math.max(dread, 0.5);
    }
  }

  /** The dark's sounds (night.ts darkSounds): how near the nearest of the six night ones roams. */
  function darkNow() {
    let d = Infinity;
    for (const { c } of roamers.values()) if (NIGHT.has(c.id)) d = Math.min(d, Math.hypot(c.x - me.x, c.z - me.z));
    const s = darkSounds(dark, !!shelter, safeD, dread, d);
    return { heart: Math.max(s.heart, titans.fear), near: Math.max(s.near, titans.growl, under.near) };
  }

  const shelterLine = (h: Shelter) => h.id.startsWith("arena:") ? `${icon("shield")} The arena's ring keeps them off. They wait outside it.`
    : poiById(h.id)?.kind === "cabin" ? `${icon("house")} The cabin door bars from inside. They wait at the treeline.`
    : `${icon("flame")} The fire's light keeps them off. They wait at its edge.`;
  function roam(dt: number, open: ReadonlySet<number>) {
    clock += dt;
    const wasDark = dark, wasSheltered = !!shelter;
    dark = L.night >= 0.5;
    shelter = dark ? shelterAt(hooks.places?.log() ?? null, me) : undefined;
    tonight = L.night > 0.15 ? safePaths(me.region, nightOf(tod())) : null;
    const lit = dark && tonight && !shelter ? safest(tonight, me.x, me.z, tod()) : null;
    safeD = lit?.d ?? 0; wayBack = safeD > 0 ? lit : null;
    const was = dread;
    dread = dark && !peace && !shot && !titans.on ? stalk(dread, dt, safeD) : 0;
    if (!dread) stalkerDen = null;
    stalker = dread > 0 ? stalkerNear(open) : null;
    if (was < 0.15 && dread >= 0.15) mine("Something is following me. Back to the lights.");
    if (dark && !wasDark) {
      if (!titans.on && hooks.firstNight?.()) {
        const it = stalkerNear(open);
        gary = { b: new Bearer("gary", group, standY, null), t: 0, x: me.x + 2, z: me.z, said: 0, it: it ? creature(it.id).name : "Jersey Devil" };
      } else if (tonight?.boss) toast(`${icon("zap")} The lights are failing tonight. The dark rolls down the paths: when they flicker, run for the next house.`);
      else if (!shelter) toast(`${icon("moon")} Night falls. Stay on the lit paths, or by a fire.`);
    } else if (shelter && !wasSheltered) toast(shelterLine(shelter));
    walkGary(dt, open);
    drawLamps();
    for (const [den, until] of calm) if (performance.now() > until) calm.delete(den);
    // A contract's creature waits at its lair once every sign is read, turning slowly where it stands.
    const stirred = stirring();
    const lairs = waiting(hooks.places?.log() ?? null, open).filter((h) => Math.hypot(h.lair.x - me.x, h.lair.z - me.z) < 160)
      .map((h): Wild => ({ den: `hunt:${h.id}`, id: h.creature, region: h.n, level: h.level, x: h.lair.x, z: h.lair.z, heading: clock * 0.2 }));
    const found: Wild[] = [], take = (c: Wild) => { const s = stirred(onTrailDen(c)); if (s.id) found.push(s); };
    for (const c of wildsNear(w, me.x, me.z, clock, open, 160, new Date(), dark)) take(c);
    for (const c of trailWilds(me.x, me.z, clock, 160)) if (open.has(c.region)) take(c);
    const wilds = [...found, ...lairs, ...(stalker ? [stalker] : [])].map(keepOut), keep = new Set<string>();
    // The stalker, wherever it came from, is drawn closing in (once, though a den may be listed twice).
    const seenDen = new Set<string>();
    for (let i = wilds.length - 1; i >= 0; i--) { const c = wilds[i]!; if (seenDen.has(c.den)) wilds.splice(i, 1); else { seenDen.add(c.den); if (stalker && c.den === stalker.den) wilds[i] = closeIn(c); } }
    // Back from a wild fight, wherever that left you (a loss puts you at the last stone): the noise sends everything near
    // off, the stalker too, and the quiet starts now, not when the fight did (#8259).
    if (noise !== null) { woke(); for (const den of scattered(me, wilds, noise)) calm.set(den, performance.now() + CALM_MS); }
    noise = null;
    nearest = null;
    camera.getWorldDirection(eyeDir);
    for (const c of wilds) {
      keep.add(c.den);
      let r = roamers.get(c.den);
      if (r && r.c.id !== c.id) { r.b.dispose(); r = undefined; }
      if (!r) { const cr = creature(c.id); r = { b: new Walker3d(cr, group, cr.archetype === "flyer", shrouded(c.id)), c }; roamers.set(c.den, r); }
      r.c = c; r.b.visible = !calm.has(c.den); r.b.update(c.x, onFloor, c.z, c.heading, dt);
      const d = Math.hypot(c.x - me.x, c.z - me.z);
      r.b.lod(poseEvery(c.x, c.z, 2), 3); // legs are most of a frame's sums (IK): solved every few frames, fewer the further off
      r.b.far(d); // far off, a lower-detail copy of its beast
      if (!calm.has(c.den) && (!nearest || Math.hypot(c.x - me.x, c.z - me.z) < Math.hypot(nearest.x - me.x, nearest.z - me.z))) nearest = c;
    }
    for (const [den, r] of roamers) if (!keep.has(den)) { r.b.dispose(); roamers.delete(den); }
  }
  function drawTag() {
    const c = nearest, d = c ? Math.hypot(c.x - me.x, c.z - me.z) : Infinity;
    const p = c && d < 40 && !shot ? new THREE.Vector3(c.x, onFloor(c.x, c.z) + body(creature(c.id)).height + (creature(c.id).archetype === "flyer" ? 3.2 : 1.2), c.z).project(camera) : null;
    if (!c || !p || p.z >= 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) { tagEl.hidden = true; return; }
    const t = tierOf(c.id), unmet = !(hooks.knows?.(c.id) ?? true), hide = shrouded(c.id) || unmet;
    tagEl.className = `tag t-${t}`;
    const hunt = c.den.startsWith("hunt:") ? HUNTS.get(c.den.slice(5)) : undefined;
    tagEl.innerHTML = `<b>${NIGHT.has(c.id) && !hide ? icon("moon") : ""}${hunt ? esc(hunt.title) : hide ? "???" : esc(creature(c.id).name)}</b><small>${hide ? `${icon("circle-help")}unknown${unmet ? ` · Lv ${c.level}` : ""}` : `${t} · Lv ${c.level}${hooks.owns(c.id) ? "" : ` · ${icon("sparkle")}new`}`}</small>${(() => { const w = hide ? "" : hooks.gapTag?.(c.level) ?? ""; return w ? `<em class="gap">${esc(w)}</em>` : ""; })()}`;
    tagEl.hidden = false;
    placeTag(tagEl, p);
  }

  function refresh(animate = false) {
    const open = openRegions(beaten);
    for (const g of REGIONS) {
      want[g.n] = open.has(g.n) ? 1 : 0;
      if (!animate) rise[g.n] = want[g.n]!;
    }
    shape();
    drawMist(open);
    drawTrails(open);
    for (const [n, { mat, parts }] of beacons) {
      mat.color.setHex(regionN(n).tier === "high-level" ? 0xff4a3a : beaten.has(n) ? 0x6ad37a : open.has(n) ? 0xffb347 : 0x8a8f99);
      for (const o of parts) o.visible = open.has(n) || regionN(n).tier === "high-level";
    }
    floraDirty = true;
  }
  const regionN = (n: number) => REGIONS[n - 1]!;

  // --- fine ground streamed in round you (src/world/stream.ts) --------------------------------------------------------
  // The world starts from the coarse ground bundled with the page; a region's file comes in when you are within a
  // region of it, and its heights, colours, beacon, trail and the mist along its borders follow once per frame.
  const touched = new Map<number, Box>();
  const stream = createStream(w, async (n) => {
    try { const r = await fetch(`/ground/${n}.bin`); return r.ok ? new Uint8Array(await r.arrayBuffer()) : undefined; } catch { return undefined; }
  }, (n, box) => {
    const was = touched.get(n);
    touched.set(n, was ? [Math.min(was[0], box[0]), Math.max(was[1], box[1]), Math.min(was[2], box[2]), Math.max(was[3], box[3])] : box);
  });
  /** Redraws what the ground changed under: colours, tiles, the markers that stand on it, the mist. */
  function groundMoved() {
    let r0 = ROWS, r1 = -1, c0 = COLS, c1 = -1;
    for (const [n, [a, b, c_, d]] of touched) {
      for (let r = a; r <= b; r++) for (let k = c_; k <= d; k++) colourOf(r * COLS + k);
      r0 = Math.min(r0, a); r1 = Math.max(r1, b); c0 = Math.min(c0, c_); c1 = Math.max(c1, d);
      const bits = trailBits.get(n), t = TRAILS.get(n), bk = beacons.get(n);
      if (bits && t) placeTrail(t, bits);
      if (bk) placeBeacon(regionN(n), bk.parts);
    }
    touched.clear();
    shape(r0, r1, c0, c1);
    drawMist(openRegions(beaten));
    floraDirty = true;
  }

  // --- you ---------------------------------------------------------------------------------------------------
  const me = spawn(1), trekAt = newTrek(me);
  // You are a shadowy figure carrying the Book, on your own humming ground leaving a trail of prints (bearer.ts, #3774, #3786); your whole line-up walks
  // behind you, each a few steps back along where you went.
  let followers: Walker3d[] = [], crumbs: Crumb[] = [];
  /** Where a figure stands and lays its patch: the ground as drawn near you. */
  const footingY = (x: number, z: number) => (aboard ? 0 : standY(x, z));
  const standY = (x: number, z: number) => Math.max(patchY(relief, x, z) ?? patchY(near, x, z) ?? fineY(x, z), -0.6);
  let bearer: Bearer | null = null;
  /** The colour your ground hums in (world/hues.ts), as main.ts works it out from your pick and the room's. */
  let colour = 0;
  /** On a trail you haven't finished, past its open sections (a fresh journey, or sent home to the arena): back to the next keeper. */
  function onTrail() {
    const done = hooks.cleared(me.region), b = bandAt(me.x, me.z);
    if (!TRAILS.has(me.region) || done >= SECTIONS || b <= done + 1) return;
    const p = trailhead(me.region, done);
    if (p) { me.x = p.x; me.z = p.z; }
    trekAt.band = bandAt(me.x, me.z); trekAt.armed = false; crumbs = [];
  }
  /** After a lost fight, facing the way on: a few steps short of the keeper or mythic `by` that beat you, or beside the
   *  last stone you lit. */
  function toLit(by?: { n: number; k: number }) {
    sendHome(me);
    const p = by ? shortOf(by.n, by.k) : litStone(me.region, hooks.cleared(me.region));
    if (!p) return;
    me.x = p.x; me.z = p.z; trekAt.band = bandAt(p.x, p.z); trekAt.armed = false; crumbs = []; faceRoad(); stood();
  }
  let standBy = 0; // when to say it again
  /** Tells the save where you stand, when that is ground to come back to (not a pier, nor an island's own map). */
  function stood() {
    standBy = performance.now() + 5000;
    if (setOff && !isle && regionAt(me.x, me.z)?.n === me.region) hooks.stood?.({ n: me.region, x: Math.round(me.x), z: Math.round(me.z) });
  }
  /** Looks along the trail toward the next keeper, so forward is the way to go: when you first set out, and when you travel. */
  function faceRoad() {
    const t = TRAILS.get(me.region), stone = t?.stones[Math.min(hooks.cleared(me.region), SECTIONS - 1)]; if (!t || !stone) return;
    const near = (p: { x: number; z: number }) => t.pts.reduce((best, q, i) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(t.pts[best]!.x - p.x, t.pts[best]!.z - p.z) ? i : best), 0), from = near(me), to = near(stone), way = Math.sign(to - from) || 1;
    let i = from; while (i !== to && Math.abs(t.at[i]! - t.at[from]!) < 40) i += way;
    const ahead = i === from ? stone : t.pts[i]!, dx = ahead.x - me.x, dz = ahead.z - me.z;
    if (Math.hypot(dx, dz) < 1) return;
    yaw = Math.atan2(dx, -dz); facing = Math.atan2(dz, dx); snap = true;
  }
  let setOff = false; // the first look down the road is yours; after that the camera is where you left it
  let gait: Gait = "walk"; const told = new Set<Gait>(); // how you crossed the ground last frame; which carries were toasted
  let lead: Creature | null = null, yaw = 0, facing = 0, snap = true; // snap: put the camera straight there, no glide
  let shownOnce = false;
  // Pieces whose road opened while you were away (in the arena that opened it): shown rising when you're back.
  let toReveal: Region[] = [];
  // The camera's shot of them: high above, looking down at them and you, then gliding back to follow you.
  let shot: { t: number; end: number; at: THREE.Vector3; look: THREE.Vector3; back: number } | null = null;
  let eye: { back: number; up: number; look: number } | null = null;
  let glancing = false; // looking behind you, the look-back key held
  let speed = 0, camV = 0; // how fast you went last frame; the pace the camera has eased to
  const follow = new THREE.Vector3(), followLook = new THREE.Vector3();
  function startShot(rs: Region[]) {
    const pts = [...rs.map(arenaOf), { x: me.x, z: me.z }];
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cz = pts.reduce((a, p) => a + p.z, 0) / pts.length;
    const span = Math.max(2500, ...pts.map((p) => Math.hypot(p.x - cx, p.z - cz)));
    const look = new THREE.Vector3(cx, heightAt(w, cx, cz), cz);
    // From the south, and from your side of them, so you stay in frame.
    const away = new THREE.Vector2(me.x - cx, me.z - cz + span * 0.3).normalize();
    // A tall phone screen sees less sideways: stand further back until the pieces fit across it.
    const back = (span * 1.1) / Math.sqrt(Math.min(1, camera.aspect));
    shot = { t: 0, end: RISE + EASE_CAM * 2 + 0.4, look, back, at: new THREE.Vector3(cx + away.x * back, look.y + back, cz + away.y * back) };
    toast(`${icon("mountain")} ${rs.map((g) => esc(g.name)).join(", ")} ${rs.length > 1 ? "rise" : "rises"} out of the mist.`);
  }

  // --- the HUD: where you are, a toast, the map ------------------------------------------------------------------
  // The map is the ground seen from above at one pixel per two samples: pieces in their colours, a parchment
  // fog over open land you haven't walked near yet, and unformed grey where the roads are still closed.
  const hud = document.querySelector<HTMLElement>("#worldHud")!, where = hud.querySelector<HTMLElement>(".where")!, toastEl = hud.querySelector<HTMLElement>(".toast")!;
  // The closed piece you face within a few cells: its name and what opens it, floating over its mist.
  const dreadEl = hud.querySelector<HTMLElement>(".dread")!;
  const roadEl = hud.querySelector<HTMLElement>(".road")!, LOOK = 90;
  let roadFor = 0;
  function faced() {
    const open = openRegions(beaten), dx = Math.cos(facing), dz = Math.sin(facing);
    for (let d = 6; d <= LOOK; d += 6) {
      const x = me.x + dx * d, z = me.z + dz * d, g = regionAt(x, z);
      if (!g) return null;
      if (!open.has(g.n)) return { g, x, z };
    }
    return null;
  }
  function drawRoad() {
    const f = shot || hud.classList.contains("big-map") ? null : faced();
    const p = f && new THREE.Vector3(f.x, Math.max(0, landY(f.x, f.z)) + 7, f.z).project(camera);
    if (!f || !p || p.z >= 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) { roadEl.hidden = true; roadFor = 0; return; }
    if (roadFor !== f.g.n) { roadFor = f.g.n; roadEl.innerHTML = `<b>${icon("lock")}${esc(f.g.name)}</b><small>${esc(whatOpens(f.g))}</small>`; }
    roadEl.hidden = false;
    placeTag(roadEl, p);
  }
  // Three sizes (#worldHud's class): the scrap in the corner, `mid-map` a bigger one with the places named, `big-map` the whole page.
  const map = hud.querySelector<HTMLCanvasElement>("canvas")!, placeEl = hud.querySelector<HTMLElement>(".place")!, tools = hud.querySelector<HTMLElement>(".map-tools")!;
  const ctx = map.getContext("2d"), ink = inkMap();
  tools.innerHTML = ([["x", "Close the map"], ["plus", "Zoom in"], ["minus", "Zoom out"], ["navigation", "Find me"]] as const).map(([k, t]) => `<button type="button" data-map="${k}" title="${t}" aria-label="${t}">${icon(k)}</button>`).join("");
  // where you have walked, one pixel a fog cell
  const walked = document.createElement("canvas"); walked.width = FOG_W; walked.height = FOG_H;
  const wctx = walked.getContext("2d"), wimg = wctx?.createImageData(FOG_W, FOG_H);
  let walkedStale = true;
  // A toast's 3.5 s run only while the world does: the Book talking over it, a pause or a fight holds it (#4145).
  let toastUntil = 0, ranAt = 0, mapAt = 0;
  function toast(html: string, ms = 3500) { toastEl.innerHTML = html; toastEl.hidden = false; toastUntil = (ranAt = performance.now()) + ms; toastEl.className = "toast"; toastEl.style.cssText = ""; speaker = null; }
  const youAt = () => { if (isle) { const s = isle; return { x: s.at.x, y: isleY(s, s.at.x, s.at.z), z: s.at.z }; } if (inside) { const p = toWorld(inside.t, inside.at); return { x: p.x, y: inside.y, z: p.z }; } if (city) { const p = cityToWorld(city.c, city.at); return { x: p.x, y: city.y + city.at.y, z: p.z }; } const y = (afloat || hereRoad()) && youY ? youY : fineY(me.x, me.z); return { x: me.x, y: Number.isFinite(y) ? y : drawnY(me.x, me.z), z: me.z }; };
  // Who is talking. You think out loud and people answer you, both in a bubble over the head it comes from; the Book
  // never does: what it has to say goes in its own pages (`hooks.book`). A plain strip is left for news of the world.
  type Spot3 = { x: number; y: number; z: number };
  let speaker: (() => Spot3) | null = null;
  const mouth = new THREE.Vector3();
  const bubble = (line: string, by: "you" | "them", from: () => Spot3, ms = readMs(line)) => { toast(`<span>${esc(line)}</span>`, ms); toastEl.classList.add("bubble", by); speaker = from; hangBubble(); };
  const mine = (line: string, ms?: number) => bubble(line, "you", youAt, ms);
  const theirs = (line: string, at: Spot3, ms?: number) => bubble(line, "them", () => at, ms);
  /** You say what you see, its first sentence; what the Book makes of it goes in its Journal. */
  const outLoud = (line: string) => mine(/^.*?[.?!](?=\s|$)/.exec(line)?.[0] ?? line);
  const find = (line: string) => { outLoud(line); hooks.book?.(line, "quiet"); };
  /** Keeps the bubble over its speaker's head, on the screen and off the Book's guide card (#8520), with its tail on them. */
  function hangBubble() {
    if (!speaker || toastEl.hidden) return;
    toastEl.style.visibility = mapSize() === "big" ? "hidden" : ""; // nobody's head is on the whole-page map, and it would cover it
    const p = speaker(); mouth.set(p.x, p.y + HEIGHT + 0.25, p.z).project(camera);
    const hw = toastEl.offsetWidth / 2, x = ((mouth.x + 1) / 2) * innerWidth, y = ((1 - mouth.y) / 2) * innerHeight, seen = mouth.z < 1;
    const h = toastEl.offsetHeight, right = Math.max(hw + 10, innerWidth - hw - 10); // its box is `h` tall and ends 14 px over `top`, for the tail (tome.css)
    let at = clamp(seen ? x : innerWidth / 2, hw + 10, right), top = clamp(seen ? y : innerHeight * 0.4, h + 22, innerHeight * 0.7);
    const card = document.querySelector(".mm-guide:not([hidden])")?.getBoundingClientRect();
    if (card && at - hw < card.right + 10 && at + hw > card.left - 10 && top - 14 - h < card.bottom + 10 && top - 14 > card.top - 10) {
      // beside the card where there is room (a desk), else just under it (a phone)
      if (card.right + 10 + hw <= right) at = card.right + 10 + hw; else top = card.bottom + 10 + h + 14;
    }
    toastEl.style.left = `${at}px`; toastEl.style.top = `${top}px`;
    toastEl.style.setProperty("--tail", `${clamp(x - at, 22 - hw, hw - 22)}px`);
  }
  /** How long a line stays up: long enough to read it twice. */
  const readMs = (line: string) => clamp(line.length * 60, 3500, 14_000);
  const places = poiView(group, camera, onFloor, hooks.places, (p) => p.kind === "cave" ? enterCave(p.id) : enterTown(p.id), undefined, () => hooks.cases?.signs(me.region, dark) ?? []);
  const pines = pinesView(group, groundY), marks = landMarks(group, fineY, plants);
  // The Valley of Mexico's own skyline: its two volcanoes far off to the south-east, wherever in the basin you stand.
  const peaks = new THREE.Group(), volcano = new THREE.Group(), smoke = volcanoes(volcano, 18);
  peaks.scale.set(64, 46, 64); peaks.rotation.y = -Math.PI / 4; peaks.visible = false; group.add(peaks.add(volcano));
  // The rivers turn the colour of tea, and less clear, over a few seconds as you come into the Pine Barrens, and back as
  // you leave; the inlets and the bay go a dark olive, where the cedar rivers run out into them.
  const seaMat = sea.material, seaC = new THREE.Color(SEA), estC = new THREE.Color(ESTUARY), sc = new THREE.Color();
  const waterC = new THREE.Color(WATER), glowC = new THREE.Color(WATER_GLOW), teaC = new THREE.Color(CEDAR_WATER), teaGlowC = new THREE.Color(CEDAR_GLOW), wc = new THREE.Color(), gc = new THREE.Color();
  let tea = me.region === PINE_N ? 1 : 0, teaDrawn = -1;
  function cedarWater(on: boolean, dt: number) {
    tea = clamp(tea + (on ? dt : -dt) / 3, 0, 1);
    if (Math.abs(tea - teaDrawn) < 0.01) return;
    teaDrawn = tea;
    wc.lerpColors(waterC, teaC, tea); gc.lerpColors(glowC, teaGlowC, tea);
    for (const m of waters) { m.color.copy(wc); m.emissive.copy(gc); m.opacity = 0.7 + 0.2 * tea; m.roughness = 0.3 + 0.45 * tea; m.envMapIntensity = 1 - 0.7 * tea; }
    teaU.value = tea;
    seaMat.color.copy(sc.lerpColors(seaC, estC, tea));
  }

  // --- towns (towns.ts): a sighting board's door walks you into the town's pocket, its own small scene: its region's three rooms,
  // (town-kits.ts: a gas station, a diner and a motel in the Pine Barrens), where the board and the people are. The open world is put away while you are in;
  // your line-up waits at the door. Out of the front door, you stand on the street again.
  interface Inside { t: Town; at: { x: number; z: number }; facing: number; y: number; room: ReturnType<typeof buildTown>; you: Bearer; near: string | null }
  let inside: Inside | null = null;
  /** How many times you have walked into each town, by its id: the staff pass on a rumour every second visit. */
  const visits = new Map<string, number>();
  /** Walks into town `id` (its board's place id) at the front door. False if there is no such town or you are in one. */
  function enterTown(id: string): boolean {
    const t = TOWNS.get(id);
    if (!t || inside || !group.visible) return false;
    visits.set(id, (visits.get(id) ?? 0) + 1);
    const room = buildTown(t), y = Math.max(0, groundY(t.door.x, t.door.z));
    room.group.position.set(t.door.x, y, t.door.z); room.group.rotation.y = t.yaw;
    scene.add(room.group);
    inside = { t, at: { ...DOORSTEP }, facing: -Math.PI / 2, y, room, you: new Bearer(bearer?.id ?? NO_ID, room.group, () => 0, colour), near: null };
    group.visible = false;
    scene.background = new THREE.Color(0x0c1220); scene.fog = new THREE.Fog(0x0c1220, 18, 60);
    scene.environmentIntensity = ROOM * 0.4;
    yaw = -t.yaw; snap = true; // looking in, away from the door
    toast(`${icon("house")} ${esc(t.name)}: ${esc(roomNames(t))}.`);
    return true;
  }
  /** Puts the town away, wherever you stand on the open ground (still the door, unless something moved you). */
  function dropTown() {
    dropCity();
    const s = inside;
    if (!s) return;
    inside = null;
    scene.remove(s.room.group); s.you.dispose(); s.room.dispose();
    outdoors();
  }
  /** The open world shown again, in its own sky. */
  function outdoors() {
    scene.background = new THREE.Color(0xa8c8e8); scene.fog = new THREE.Fog(0xa8c8e8, 700, 9000);
    scene.environmentIntensity = ROOM;
    group.visible = true; snap = true;
  }
  /** Out of the front door: a few steps out on the street, facing away from it; the door doesn't take you in again
   *  until you have walked off and come back. */
  function leaveTown() {
    const s = inside, p = s && poiById(s.t.id);
    if (!s) return;
    dropTown();
    if (p) places.stand(p);
    const out = toWorld(s.t, { x: 0, z: 3 });
    me.x = out.x; me.z = out.z;
    facing = Math.atan2(Math.cos(s.t.yaw), Math.sin(s.t.yaw)); yaw = Math.PI - s.t.yaw;
  }
  /** One frame in town: the same keys walk you round the rooms, the board is read and the people talk as you come up to
   * them, and the camera stays a few metres behind you, whichever wall that takes it through. */
  function walkInside(s: Inside, dt: number, keys: ReadonlySet<string>, stick: Stick, turn: number) {
    const on = (k: string) => keys.has(k), t = s.t;
    yaw += ((on("turnRight") ? 1 : 0) - (on("turnLeft") ? 1 : 0)) * 1.8 * dt + turn;
    const { fx, sx } = push(keys, stick), mx = Math.sin(yaw) * fx + Math.cos(yaw) * sx, mz = -Math.cos(yaw) * fx + Math.sin(yaw) * sx;
    if (mx || mz) {
      // the keys walk relative to the camera, which turns with the town: into the town's own metres
      const c = Math.cos(t.yaw), sn = Math.sin(t.yaw), lx = mx * c - mz * sn, lz = mx * sn + mz * c, v = (on("dash") ? 3.5 : PACE.walk) * Math.min(dt, 0.05);
      s.at = townStep(t, s.at, lx * v, lz * v); s.facing = Math.atan2(lz, lx);
      if (outside(s.at)) { leaveTown(); return; }
    }
    clock += dt;
    const by = beside(t, s.at), key = by ? ("board" in by ? "board" : by.person.id) : null, log = hooks.places?.log() ?? null;
    if (key !== s.near) {
      s.near = key;
      const p = poiById(t.id);
      if (by && "board" in by && p) { const said = hooks.places?.reach(p, !marked(log, p)); if (said) mine(said); }
      else if (by && "person" in by) {
        const told = hooks.cases?.ask(`town:${t.n}:${t.hunt.k}:${by.person.id}`, dark);
        const w = toWorld(t, by.person.at);
        theirs(told || townLine(t, by.person, stageOf(log, t.id), hooks.rumours?.() ?? [], (visits.get(t.id) ?? 1) - 1), { x: w.x, y: s.y, z: w.z });
      }
    }
    if (toastUntil && performance.now() > toastUntil) { toastEl.hidden = true; toastUntil = 0; }
    s.you.update(s.at.x, 0, s.at.z, s.facing);
    s.room.tick(clock, dt, s.at);
    const here = toWorld(t, s.at), back = eye?.back ?? 4.6;
    // the walls and ceiling only show from inside (town-view.ts), so the camera goes out through them, as in a doll's house:
    // held inside, at the door it sat 0.7 m from your back and saw your legs (#8225)
    const kept = { x: here.x - Math.sin(yaw) * back, z: here.z + Math.cos(yaw) * back };
    follow.lerp(new THREE.Vector3(kept.x, s.y + (eye?.up ?? 2.4), kept.z), snap ? 1 : clamp(dt * 6, 0, 1)); snap = false;
    camera.position.copy(follow);
    s.room.clearSight({ ...toLocal(t, follow), y: follow.y - s.y }, s.at);
    camera.lookAt(followLook.set(here.x, s.y + (eye?.look ?? 1.3), here.z));
    camera.updateMatrixWorld();
  }
  // --- cities (cities.ts, city-view.ts, #8225): a gate beside each region's trail walks you into its city, a scene of its own
  // under the open world's own sky and hour: the sun, the sky and the sky's glow come in with you and go back when you leave.
  interface InCity { c: City; at: CityP3; facing: number; y: number; room: CityRoom; you: Bearer; near: string | null; passed: number | null; met: Set<string> }
  let city: InCity | null = null, heardTurn = 0, cityArmed = true, streetHeard: ReturnType<CityRoom["update"]> | null = null;
  const cityFronts = cityGates(group, groundY);
  /** Whom you have talked to in each city, by day and by night: the light over their head goes out. */
  const talked = new Map<string, Set<string>>();
  const talkedIn = (n: number) => { const key = `${n}:${dark}`; let s = talked.get(key); if (!s) talked.set(key, (s = new Set())); return s; };
  /** Walks into region n's city at its gate. False if it has none or you are somewhere inside. */
  function enterCity(n: number): boolean {
    const c = CITIES.get(n);
    if (!c || city || inside || !group.visible) return false;
    const y = Math.max(0, groundY(c.door.x, c.door.z)), room = buildCity(c);
    room.group.position.set(c.door.x, y, c.door.z); room.group.rotation.y = c.yaw;
    scene.add(room.group, sun, sun.target, hemi, sky);
    Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 350, far: 850 }); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06; sun.castShadow = true;
    city = { c, at: { ...GATE }, facing: -Math.PI / 2, y, room, you: new Bearer(bearer?.id ?? NO_ID, room.group, (x, z) => (city && cityY(c.plan, x, z, city.at.y)) ?? city?.at.y ?? 0, colour), near: null, passed: null, met: talkedIn(n) };
    group.visible = false;
    me.x = c.door.x; me.z = c.door.z; // from the ring's far side or the map: a friend sees you at the gate
    yaw = -c.yaw; snap = true;
    toast(`${icon("landmark")} ${esc(c.name)}. ${esc(c.about)}`, 5000);
    return true;
  }
  function dropCity() {
    const s = city;
    if (!s) return;
    city = null; streetHeard = null; sun.castShadow = false;
    scene.remove(s.room.group); s.you.dispose(); s.room.dispose();
    group.add(sun, sun.target, hemi, sky);
    outdoors();
  }
  /** Out of the gate, facing the trail; it does not take you back in until you have stepped away. */
  function leaveCity() {
    const s = city;
    if (!s) return;
    dropCity();
    const out = cityToWorld(s.c, { x: 0, z: 5 });
    me.x = out.x; me.z = out.z; cityArmed = false;
    facing = Math.atan2(Math.cos(s.c.yaw), Math.sin(s.c.yaw)); yaw = Math.PI - s.c.yaw;
  }
  /** Each frame on the open ground: the cities near you drawn, and the ring you walk into. */
  function cityFrame() {
    cityFronts.update(me.x, me.z, (n) => openRegions(beaten).has(n) && rise[n] === 1, L.night);
    const c = cityAt(me.x, me.z, 1.5);
    if (!c) { if (!cityAt(me.x, me.z, 5)) cityArmed = true; return; }
    if (cityArmed && !shot) enterCity(c.n);
  }
  function walkCity(s: InCity, dt: number, keys: ReadonlySet<string>, stick: Stick, turn: number) {
    const on = (k: string) => keys.has(k), c = s.c, p = c.plan;
    yaw += ((on("turnRight") ? 1 : 0) - (on("turnLeft") ? 1 : 0)) * 1.8 * dt + turn;
    const { fx, sx } = push(keys, stick), mx = Math.sin(yaw) * fx + Math.cos(yaw) * sx, mz = -Math.cos(yaw) * fx + Math.sin(yaw) * sx, co = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    if (mx || mz) {
      const lx = mx * co - mz * sn, lz = mx * sn + mz * co, v = (on("dash") ? PACE.run : 2.2) * Math.min(dt, 0.05);
      s.at = cityStep(p, s.at, lx * v, lz * v); s.facing = Math.atan2(lz, lx);
      if (cityOutside(s.at)) { leaveCity(); return; }
    }
    clock += dt;
    lightUp(tod());
    hemi.intensity *= lerp(1, 2.1, L.night); // a street at night has light coming off every wall of it
    dark = L.night >= 0.5; s.met = talkedIn(c.n);
    const mid = cityToWorld(c, { x: 0, z: -45 });
    sun.position.x += mid.x - me.x; sun.position.z += mid.z - me.z; sun.position.y += s.y; sun.target.position.set(mid.x, s.y, mid.z); sun.target.updateMatrixWorld();
    if (scene.fog instanceof THREE.Fog) { scene.fog.near = lerp(90, 40, L.night); scene.fog.far = lerp(620, 330, L.night); }
    const who = cityBeside(c.n, s.at, dark), key = who ? `${who.id}:${dark}` : null, near = who ? undefined : passers(c, clock, dark).find((q) => Math.hypot(q.x - s.at.x, q.z - s.at.z) < 1.9 && Math.abs(q.y - s.at.y) < 1);
    if (key !== s.near) {
      s.near = key;
      if (who) { s.met.add(who.id); const said = heard(c.n, who.id, dark, hooks.cases?.ask); const q = who.at[dark ? "night" : "day"], w = cityToWorld(c, q); theirs(said, { x: w.x, y: s.y + q.y, z: w.z }); }
    }
    if ((near?.id ?? null) !== s.passed) { s.passed = near?.id ?? null; if (near && toastEl.hidden) { const w = cityToWorld(c, near); theirs(overheard(c.n, heardTurn++, dark), { x: w.x, y: s.y + near.y, z: w.z }); } }
    if (toastUntil && performance.now() > toastUntil) { toastEl.hidden = true; toastUntil = 0; }
    s.you.update(s.at.x, s.at.y, s.at.z, s.facing);
    // the camera: behind you, in close where a wall is, never inside one
    const bx = -Math.sin(yaw), bz = Math.cos(yaw), up = eye?.up ?? 2.7, want = eye?.back ?? 6.2, back = eye ? want : clearBack(p, s.at, bx * co - bz * sn, bx * sn + bz * co, want, up);
    const here = cityToWorld(c, s.at), top = s.y + s.at.y;
    follow.lerp(new THREE.Vector3(here.x + bx * back, top + lerp(2.1, up, clamp(back / want, 0, 1)), here.z + bz * back), snap ? 1 : clamp(dt * 7, 0, 1)); snap = false;
    camera.position.copy(follow);
    camera.lookAt(followLook.set(here.x, top + (eye?.look ?? 1.6), here.z));
    camera.updateMatrixWorld();
    const cl = { ...cityToLocal(c, camera.position), y: camera.position.y - s.y };
    s.room.clearSight(cl, s.at);
    streetHeard = s.room.update(clock, dt, L.night, dark, s.at, cl, s.met);
  }
  // --- caves (caves.ts, cave-view.ts, #7564): a cave mouth walks you down into its own scene, as a town's door does.
  // Walk into a wild one at the bottom and its fight starts; you come back out at the mouth.
  interface Down { c: Cave; /** Its pen is open. */ open: boolean; at: P3; facing: number; y: number; room: CaveRoom; you: Bearer }
  let down: Down | null = null, roped = false; // roped: the rope at the back of the show cave has been remarked on
  /** Walks into cave `id` (its mouth's place id) at the mouth. False if there is no such cave or you are somewhere inside. */
  function enterCave(id: string): boolean {
    const c = CAVES.get(id);
    if (!c || down || inside || !group.visible) return false;
    const open = hooks.penOpen?.(c.n) ?? false, room = buildCave(c, shrouded, open), y = Math.max(0, groundY(c.door.x, c.door.z));
    room.group.position.set(c.door.x, y, c.door.z); room.group.rotation.y = c.yaw;
    if (marked(hooks.places?.log() ?? null, c.cache.tape)) room.took();
    scene.add(room.group);
    const mouth = poiById(id);
    if (mouth) hooks.places?.down?.(mouth);
    if (c.n === ROPED) void import("./inner-view.ts").then((m) => { const r = m.ropeAcross(), at = ropeOf(c); r.position.set(at.x, landing(c, at.x, at.z + 1, c.chambers.at(-1)!.y) ?? c.chambers.at(-1)!.y, at.z); room.group.add(r); });
    hud.classList.add("in-cave");
    down = { c, open, at: { ...CAVE_MOUTH }, facing: -Math.PI / 2, y, room, you: new Bearer(bearer?.id ?? NO_ID, room.group, (x, z) => { const h = down?.at.y ?? 0; return landing(c, x, z, h) ?? h; }, colour) };
    group.visible = false; roadEl.hidden = true;
    scene.background = new THREE.Color(c.theme.fog.color); scene.fog = new THREE.Fog(c.theme.fog.color, c.theme.fog.near, c.theme.fog.far);
    scene.environmentIntensity = ROOM * 0.2;
    yaw = -c.yaw; snap = true;
    toast(`${icon("mountain")} ${esc(c.name)}. Mind the drop.`);
    return true;
  }
  function dropCave() { const s = down; if (!s) return; down = null; hud.classList.remove("in-cave"); scene.remove(s.room.group); s.you.dispose(); s.room.dispose(); outdoors(); }
  /** Out of the mouth, a few steps onto the open ground, facing away from it. */
  function leaveCave() {
    const s = down, p = s && poiById(s.c.id);
    if (!s) return;
    dropCave();
    if (p) places.stand(p);
    const out = caveToWorld(s.c, { x: 0, z: 3 });
    me.x = out.x; me.z = out.z;
    facing = Math.atan2(Math.cos(s.c.yaw), Math.sin(s.c.yaw)); yaw = Math.PI - s.c.yaw;
  }
  function walkCave(s: Down, dt: number, keys: ReadonlySet<string>, stick: Stick, turn: number) {
    const on = (k: string) => keys.has(k), c = s.c;
    yaw += ((on("turnRight") ? 1 : 0) - (on("turnLeft") ? 1 : 0)) * 1.8 * dt + turn;
    const { fx, sx } = push(keys, stick), mx = Math.sin(yaw) * fx + Math.cos(yaw) * sx, mz = -Math.cos(yaw) * fx + Math.sin(yaw) * sx;
    if (mx || mz) {
      const co = Math.cos(c.yaw), sn = Math.sin(c.yaw), lx = mx * co - mz * sn, lz = mx * sn + mz * co, v = (on("dash") ? 3.5 : PACE.walk) * cavePace(c, s.at) * Math.min(dt, 0.05);
      const was = s.at; s.at = caveStep(c, was, lx * v, lz * v); s.facing = Math.atan2(lz, lx);
      if (!s.open) s.at = outsidePen(c, s.at);
      if (caveOutside(s.at)) { leaveCave(); return; }
      if (c.n === ROPED && s.at.z < ropeOf(c).z + CAVE_BODY) s.at = was; // nobody walks through the rope
    }
    clock += dt;
    const met = metAt(c, s.at), g = REGIONS[c.n - 1];
    if (met && g) { hooks.wild(g, { id: met.id, level: met.level }); return; }
    if (c.n === ROPED) {
      const r = ropeOf(c), off = Math.hypot(r.x - s.at.x, r.z - s.at.z);
      if (off < 1.7 && marked(hooks.places?.log() ?? null, c.cache.tape)) { enterInner(); return; }
      if (off < 2.6 && !roped) { roped = true; toast(esc(INNER.rope), readMs(INNER.rope)); }
    }
    if (atCache(c, s.at)) { const p = c.cache.tape, first = !marked(hooks.places?.log() ?? null, p), said = first && hooks.places?.reach(p, true); if (said) { toast(`${icon("clapperboard")}${esc(said)}`); s.room.took(); } else { const told = hooks.cases?.ask(`cave:${c.n}`, dark); if (told) toast(`${icon("clapperboard")}${esc(told)}`, readMs(told)); } }
    if (toastUntil && performance.now() > toastUntil) { toastEl.hidden = true; toastUntil = 0; }
    s.you.update(s.at.x, s.at.y, s.at.z, s.facing);
    s.room.tick(clock, dt, s.at, daylight(tod())); // the hour goes on outside: its light, and the bats, come and go by it
    const here = caveToWorld(c, s.at);
    // out on the ledge and down in the great room you look up into it
    const hall = c.chambers.find((h) => h.great), vast = hall ? clamp((hall.r + 5 - Math.hypot(s.at.x - hall.x, s.at.z - hall.z)) / 5, 0, 1) : 0;
    underCam(here.x, s.y + s.at.y, here.z, dt, s.room.group, vast);
  }
  // --- the world under the world (inner.ts, #8482): behind the rope at the back of region 8's cave, once its tape is found.
  // Its code comes when you first go in.
  let below: InnerWalk | null = null, goingUnder = false, innerVisits: InnerLog | null = null; // innerVisits: what your visits left behind
  /** Goes under the rope. False if you are somewhere it can't be reached from (a debug handle may call it from the open). */
  function enterInner(): boolean {
    if (below || goingUnder || inside || city || delve || lodge || isle || !(group.visible || down)) return false;
    goingUnder = true;
    void import("./inner-walk.ts").then((m) => {
      goingUnder = false;
      if (below || !(group.visible || down)) return;
      const g = REGIONS[7]!, mouth = caveOf(8);
      if (!down && mouth) { me.x = mouth.door.x; me.z = mouth.door.z; me.region = g.n; }
      dropCave();
      below = m.walkInner({
        scene, camera, you: bearer?.id ?? null, colour, shroud: shrouded, hour: () => hourAt(tod()),
        say: (line) => toast(esc(line), readMs(line)), met: (id, level) => hooks.wild(g, { id, level }), leave: leaveInner,
        thanked: () => { const said = hooks.places?.reach({ id: "8:inner", n: 8, kind: "tape", name: INNER.tape.title, x: me.x, z: me.z, k: 0, play: INNER.tape }, true); if (said) toast(`${icon("clapperboard")}${esc(said)}`); },
      }, innerVisits ??= m.innerLog());
      group.visible = false; roadEl.hidden = true; hud.classList.add("delving"); scene.background = new THREE.Color(0x05080a); scene.fog = new THREE.FogExp2(0x16262a, 0.0042); scene.environmentIntensity = ROOM * 0.12; yaw = 0; snap = true;
    });
    return true;
  }
  function dropInner() { const s = below; if (!s) return; below = null; s.dispose(); hud.classList.remove("delving"); outdoors(); }
  /** Back out past the rope: into the show cave's mouth on the open ground. */
  function leaveInner() {
    dropInner(); toast(esc(INNER.leave), readMs(INNER.leave));
    const c = caveOf(8), out = c && caveToWorld(c, { x: 0, z: 3 }), p = c && poiById(c.id);
    if (p) places.stand(p); // the cave doesn't take you in again until you have walked off and come back
    if (out) { me.x = out.x; me.z = out.z; facing = Math.atan2(Math.cos(c.yaw), Math.sin(c.yaw)); yaw = Math.PI - c.yaw; }
  }
  /** The camera underground: close behind you at (x, y, z), under the rock, and closer still when a beam or a wall of
   *  `room` would stand between you and it. */
  const sightline = new THREE.Raycaster(), sightTo = new THREE.Vector3();
  function underCam(x: number, y: number, z: number, dt: number, room: THREE.Object3D, vast = 0) {
    const full = eye?.back ?? 4.8 + vast * 0.6, up = eye?.up ?? 2.4 - vast * 0.5;
    sightline.ray.origin.set(x, y + 1.5, z);
    sightTo.set(-Math.sin(yaw) * full, up - 1.5, Math.cos(yaw) * full); sightline.far = sightTo.length(); sightline.near = 0.35; sightline.ray.direction.copy(sightTo).normalize(); sightline.camera = camera;
    const wall = sightline.intersectObject(room, true).find((h) => h.object instanceof THREE.Mesh && h.object.visible && !(Array.isArray(h.object.material) ? h.object.material[0] : h.object.material)?.transparent);
    const near = wall ? Math.max(0.24, wall.distance / sightline.far - 0.07) : 1, back = full * near; // in along its own line, so it never comes up through a low roof
    follow.lerp(new THREE.Vector3(x - Math.sin(yaw) * back, y + 1.5 + (up - 1.5) * near, z + Math.cos(yaw) * back), snap ? 1 : clamp(dt * 6, 0, 1)); snap = false;
    camera.position.copy(follow);
    camera.lookAt(followLook.set(x, y + (eye?.look ?? 1.3 + vast * 1.3), z));
    camera.updateMatrixWorld();
  }
  // --- the dungeon on the way to a lair (locks.ts, lock-view.ts, #8228): walking into a lair whose way is still shut goes
  // down into it. Its last door is the lair's: through it the fight starts, and from then on the lair is open.
  interface Delve { l: Lock; run: Run; door: { x: number; z: number }; yaw: number; y: number; facing: number; room: LockRoom; you: Bearer }
  let delve: Delve | null = null;
  /** The runs you walked out of: the dungeon stands as you left it until the page closes. */
  const runs = new Map<number, Run>();
  /** Said back on the open ground after the fight the dungeon's door led to. */
  let opened = false;
  const helpers = () => beastsOf(followers.map((f) => f.c));
  /** Goes down into region n's dungeon at its mouth. False if it has none or you are somewhere inside. */
  function enterLock(n: number): boolean {
    const l = LOCKS.get(n), g = REGIONS[n - 1];
    if (!l || !g || delve || down || inside || lodge || isle || !group.visible) return false;
    const a = arenaOf(g), from = TRAILS.get(n)?.pts.at(-2), way = from ? Math.atan2(from.x - a.x, from.z - a.z) : 0;
    const run = runs.get(n) ?? newRun(l), room = buildLock(l, () => hooks.locks?.loud() ?? 0), y = Math.max(0, groundY(a.x, a.z)), f = l.rock.theme.fog;
    const back = runs.has(n);
    again(run); runs.set(n, run);
    room.group.position.set(a.x, y, a.z); room.group.rotation.y = way; scene.add(room.group);
    delve = { l, run, door: a, yaw: way, y, facing: -Math.PI / 2, room, you: new Bearer(bearer?.id ?? NO_ID, room.group, (x, z) => Math.max(landing(l.rock, x, z, run.at.y) ?? run.at.y, room.stand(run.at)), colour) };
    group.visible = false; roadEl.hidden = true; hud.classList.add("delving");
    scene.background = new THREE.Color(f.color); scene.fog = new THREE.Fog(f.color, f.near, f.far); scene.environmentIntensity = ROOM * 0.2;
    yaw = -way; snap = true;
    toast(`${icon("lock")} ${esc(l.name)}. ${back ? "Just as you left it." : "The lair is at the far end."}`);
    return true;
  }
  function dropLock() { const s = delve; if (!s) return; delve = null; scene.remove(s.room.group); s.you.dispose(); s.room.dispose(); hud.classList.remove("delving"); outdoors(); }
  /** Back out of its mouth, down the trail far enough that walking up again takes you in. */
  function leaveLock() {
    const s = delve;
    if (!s) return;
    dropLock();
    const out = caveToWorld(s, { x: 0, z: ARENA_R * 2 + 1 });
    me.x = out.x; me.z = out.z; me.armed = true;
    facing = Math.atan2(Math.cos(s.yaw), Math.sin(s.yaw)); yaw = Math.PI - s.yaw;
  }
  function walkLock(s: Delve, dt: number, keys: ReadonlySet<string>, stick: Stick, turn: number) {
    const on = (k: string) => keys.has(k), { l, run } = s, beasts = helpers();
    yaw += ((on("turnRight") ? 1 : 0) - (on("turnLeft") ? 1 : 0)) * 1.8 * dt + turn;
    const { fx, sx } = push(keys, stick), mx = Math.sin(yaw) * fx + Math.cos(yaw) * sx, mz = -Math.cos(yaw) * fx + Math.sin(yaw) * sx;
    const co = Math.cos(s.yaw), sn = Math.sin(s.yaw), lx = mx * co - mz * sn, lz = mx * sn + mz * co, step = Math.min(dt, 0.05);
    const v = (on("dash") ? 3.5 : PACE.walk) * (s.room.depth(run.at) > 0.6 && !beasts.has("swimmer") ? 0.7 : 1) * step;
    if (mx || mz) s.facing = Math.atan2(lz, lx);
    clock += dt;
    for (const e of play(l, run, beasts, step, lx * v, lz * v)) {
      s.room.show(e, run);
      if (e.kind === "out") { leaveLock(); return; }
      if (e.kind === "through") {
        const j = hooks.locks?.log(), g = REGIONS[l.n - 1]!;
        if (j) { pass(j, l.n); hooks.locks?.saved(); }
        runs.delete(l.n); opened = true;
        dropLock(); hooks.arena(g);
        return;
      }
      if (e.kind === "room") { const r = l.words.rooms[e.room]!; toast(`<span><b>${esc(r.name)}</b>${e.omen ? `<br>${esc(e.omen)}` : ""}</span>`, lockReadMs(e.omen)); }
      else if (e.kind === "loop" || e.kind === "shut") toast(`${icon(e.kind === "loop" ? "footprints" : "lock")}${esc(e.text)}`, lockReadMs(e.text));
      else if (e.kind === "hint") toast(`${icon("book-open")}${esc(e.text)}`, lockReadMs(e.text));
      else if (e.kind === "use") toast(`${icon(e.device.look === "sign" ? "binoculars" : "sparkle")}<span><b>${esc(l.words.devices[e.device.word]!.name)}</b><br>${esc(e.text)}</span>`, lockReadMs(e.text));
    }
    if (toastUntil && performance.now() > toastUntil) { toastEl.hidden = true; toastUntil = 0; }
    const y = s.room.stand(run.at), here = caveToWorld(s, run.at);
    s.you.update(run.at.x, y, run.at.z, s.facing);
    s.room.tick(clock, dt, run, beasts);
    underCam(here.x, s.y + y, here.z, dt, s.room.group);
  }
  /** How long a dungeon's line stays up: long enough to read it. */
  const lockReadMs = (line: string) => clamp(line.length * 60, 3500, 12_000);
  // --- the boat to a pack's island (ferry.ts, isle-view.ts, #4405): a port town with a pier in the pack's port region.
  // Walk out along the pier to the boat and it takes you over (hooks.ferry plays the director's lines first): the continent is put
  // away and the island shown in its place, as a town's rooms are, and you land by its first fire. Its own slip takes
  // you back to the port town. Your line-up waits on the pier.
  type Port = (typeof ports)[number];
  /** Whether (x, z) is on a port town's pier (walk() lets you out along it over the sea), and where its deck's top is. */
  const onPier = (x: number, z: number) => ports.some((p) => onDock(p.slip, x, z));
  const pierY = (x: number, z: number) => { for (const p of ports) { const y = p.view.deck(x, z); if (y !== undefined) return y; } return undefined; };
  /** Where you and your line-up stand on the continent: the ground, or a pier's deck over it. */
  const footY = (x: number, z: number, from = youY) => { const p = ROADS.get(me.region)?.pool; return Math.max(onFloor(x, z), pierY(x, z) ?? -0.6, deckY(x, z) ?? -0.6, highY(x, z, from) ?? -0.6, onLake(p, x, z) ? p.level - 1.1 : -0.6); }; // over your depth you float
  interface Isle { port: Port; w: World; slip: ReturnType<typeof isleSlip>; view: ReturnType<typeof isleView>; places: ReturnType<typeof poiView>; at: { x: number; z: number }; you: Bearer; armed: boolean; lair?: { x: number; z: number; armed: boolean } }
  const ISLE_OPEN: ReadonlySet<number> = new Set([ISLE_N]);
  let isle: Isle | null = null, sailing = false, portArmed = true;
  const charts = new Map<string, Promise<World | undefined>>();
  /** The pack's island World, its ground fetched once (public/packs/<id>/ground.bin); undefined if it didn't come in. */
  function chart(p: Pack) {
    let c = charts.get(p.id);
    if (!c) {
      c = fetch(`/packs/${p.id}/ground.bin`).then(async (r) => { const h = r.ok ? islandFrom(new Uint8Array(await r.arrayBuffer())) : undefined; return h && buildIsland(h); }).catch(() => undefined);
      charts.set(p.id, c);
    }
    return c;
  }
  /** Boards the boat at `port`'s pier ("out") or back from its island ("back"). False if a boat is already under way,
   *  or you aren't on that side of the water. */
  function sail(port: Port, leg: "out" | "back"): boolean {
    if (sailing || inside || (leg === "out") !== !isle) return false;
    sailing = true;
    const ground = leg === "out" ? chart(port.p) : null;
    const go = async () => {
      if (leg === "back") { leaveIsle(); sailing = false; return; }
      const iw = await ground;
      sailing = false;
      if (!iw) { charts.delete(port.p.id); toast(`${icon("waves")} The boat isn't sailing: the island's chart didn't come in.`); return; }
      landIsle(port, iw);
      hooks.ferry?.(port.p, "arrival");
    };
    if (hooks.ferry) hooks.ferry(port.p, leg === "out" ? "crossing" : "leaving", () => void go()); else void go();
    return true;
  }
  /** Off the boat on the island, by its first fire, looking at it. */
  function landIsle(port: Port, iw: World) {
    const slip = isleSlip(iw, port.p), view = isleView(iw, slip), all = islePlaces(port.p);
    // Its places walk up as the continent's do: a tape plays and goes in the journal, a fire rests you, its board gives
    // its contract, whose signs lead to the lair (hooks.places).
    const places = poiView(view.group, camera, (x, z) => heightAt(iw, x, z), hooks.places, undefined, { all, near: () => all, region: () => ISLE_N, hunts: isleHunts(port.p) });
    // Its lair: the pocket's cave mouth on its place, open toward the slip; walk into it and its fight starts (hooks.lair).
    const den = isleLair(port.p), pocket = POCKETS[lairLook(port.p)];
    if (den && pocket) {
      const mouth = caveMouth(pocket, Math.atan2(slip.z - den.z, slip.x - den.x));
      mouth.position.set(den.x, heightAt(iw, den.x, den.z), den.z); view.group.add(mouth);
    }
    scene.add(view.group);
    isle = { port, w: iw, slip, view, places, at: { ...slip.land }, you: new Bearer(bearer?.id ?? NO_ID, view.group, (x, z) => heightAt(iw, x, z), colour), armed: true, lair: den && { x: den.x, z: den.z, armed: true } };
    yaw = Math.atan2(-slip.out.x, slip.out.z); facing = Math.atan2(-slip.out.z, -slip.out.x);
    onIsle(isle);
    toast(`${icon("waves")} ${esc(port.p.name)}`);
  }
  /** The island shown in the continent's place, in its own sky: on landing, and back from its lair's fight. */
  function onIsle(s: Isle) {
    group.visible = false; s.view.group.visible = true; snap = true;
    scene.background = new THREE.Color(0xc4ccd6); scene.fog = new THREE.Fog(0xc4ccd6, 300, 5000);
    where.innerHTML = `<b>${esc(s.port.p.name)}</b><small>${icon("waves")}The boat back waits at the slip</small>`; map.hidden = true;
  }
  /** Back off the boat on the port town's pier, facing inland. */
  function leaveIsle() {
    const s = isle;
    if (!s) return;
    isle = null;
    s.you.dispose(); s.view.dispose(); map.hidden = false;
    outdoors();
    const { land, out } = s.port.slip, g = regionAt(land.x, land.z)!;
    me.x = land.x; me.z = land.z; me.region = g.n; trekAt.band = bandAt(land.x, land.z); trekAt.armed = true; portArmed = false;
    yaw = Math.atan2(-out.x, out.z); facing = Math.atan2(-out.z, -out.x);
    look(); drawWhere(); drawMap();
  }
  /** The ground you stand on on the island: its own, or the dock's deck over the water. */
  const isleY = (s: Isle, x: number, z: number) => Math.max(heightAt(s.w, x, z), onDock(s.slip, x, z) ? 1.05 : -0.6);
  /** One frame on the island: the same keys walk you over it, the sea and the steep shore stop you, and the boat at its
   *  slip takes you back once you've walked off it and come again. */
  function walkIsle(s: Isle, dt: number, keys: ReadonlySet<string>, stick: Stick, turn: number) {
    const on = (k: string) => keys.has(k);
    yaw += ((on("turnRight") ? 1 : 0) - (on("turnLeft") ? 1 : 0)) * 1.8 * dt + turn;
    const { fx, sx } = sailing ? { fx: 0, sx: 0 } : push(keys, stick), mx = Math.sin(yaw) * fx + Math.cos(yaw) * sx, mz = -Math.cos(yaw) * fx + Math.sin(yaw) * sx;
    speed = 0;
    if (mx || mz) {
      const v = (on("dash") ? PACE.run : PACE.walk) * Math.min(1, Math.hypot(mx, mz));
      speed = v; facing = Math.atan2(mz, mx);
      const step = v * Math.min(dt, 0.1), x = s.at.x + mx * step, z = s.at.z + mz * step;
      if (isleGround(s.w, s.slip, x, s.at.z)) s.at.x = x;
      if (isleGround(s.w, s.slip, s.at.x, z)) s.at.z = z;
    }
    if (atSlip(s.slip, s.at.x, s.at.z)) { if (s.armed) { s.armed = false; sail(s.port, "back"); } }
    else if (Math.hypot(s.at.x - s.slip.x, s.at.z - s.slip.z) > REARM_R) s.armed = true;
    // The lair takes you in once per visit: back from its fight you stand in its mouth, and walk off before it does again.
    const den = s.lair, toDen = den ? Math.hypot(s.at.x - den.x, s.at.z - den.z) : Infinity;
    if (den && toDen < LAIR_R && den.armed && !sailing) { den.armed = false; hooks.lair?.(s.port.p); return; }
    if (den && toDen > REARM_R) den.armed = true;
    clock += dt;
    if (toastUntil && performance.now() > toastUntil) { toastEl.hidden = true; toastUntil = 0; }
    s.view.tick(s.at.x, s.at.z);
    for (const t of s.places.update(dt, s.at, ISLE_OPEN, sailing)) toast(t);
    const y = isleY(s, s.at.x, s.at.z);
    s.you.update(s.at.x, y, s.at.z, facing);
    camV = snap ? speed : lerp(camV, speed, clamp(dt * CAM_EASE, 0, 1));
    const at = camAt(camV), e = eye ?? at, cam = new THREE.Vector3(s.at.x - Math.sin(yaw) * e.back, y + e.up, s.at.z + Math.cos(yaw) * e.back);
    cam.y = Math.max(cam.y, heightAt(s.w, cam.x, cam.z) + 1.2);
    follow.lerp(cam, snap ? 1 : clamp(dt * 5, 0, 1)); snap = false;
    camera.position.copy(follow);
    camera.lookAt(followLook.set(s.at.x, y + e.look, s.at.z));
    camera.updateMatrixWorld();
  }
  /** Each frame on the continent: the port towns near you set on the ground, and the boat at a pier's end takes you aboard. */
  function nearPorts() {
    let by: Port | undefined;
    for (const p of ports) {
      const d = Math.hypot(me.x - p.slip.x, me.z - p.slip.z);
      if (d < 1500) p.view.place(groundY);
      if (d < REARM_R) by = p;
    }
    if (!by) portArmed = true;
    else if (portArmed && atSlip(by.slip, me.x, me.z)) { portArmed = false; sail(by, "out"); }
  }

  /** Travel to a lit campfire (from the big map, or an agent): you stand beside it and it doesn't rest you again until you walk off. */
  function fastTravel(id: string) {
    const j = hooks.places?.log(), p = j && poiById(id), spot = j && fireSpot(j, id);
    if (!p || !spot || !openRegions(beaten).has(spot.n)) return false;
    dropTown(); dropLodge(); leaveIsle();
    me.x = spot.x; me.z = spot.z; me.region = spot.n; trekAt.band = bandAt(spot.x, spot.z); trekAt.armed = true; snap = true;
    places.stand(p); look(); drawWhere(); drawMap();
    const line = hooks.places?.travelled?.(p);
    toast(`${icon("flame")} ${esc(line || p.name)}`);
    return true;
  }
  /** The Book's objective, and how far off it is when it is a place away from the trail. */
  function goal(brief = false): string | undefined {
    const nx = hooks.next?.();
    const line = (brief && nx?.short) || nx?.line;
    if (!nx?.at) return line;
    const dx = nx.at.x - me.x, dz = nx.at.z - me.z, d = Math.hypot(dx, dz);
    return d < 50 ? line : `${line} ${d < 1000 ? `${Math.round(d / 50) * 50} m` : `${(d / 1000).toFixed(1)} km`} ${COMPASS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8]}.`;
  }
  let goalShown: string | undefined;
  const mapKey = hud.querySelector<HTMLElement>(".map-key")!;
  function drawWhere() {
    goalShown = goal(); const brief = goal(true);
    const g = regionN(me.region), tier = TIER[g.tier], pct = Math.round(explored(seen, g.n) * 100);
    const t = TRAILS.get(g.n), done = hooks.cleared(g.n), b = trekAt.band;
    const sec = t && b ? `<small class="sec">${icon("flag")}${b}/${SECTIONS} ${esc(sections(g)[b - 1]!.name)}${done >= SECTIONS ? "" : ` · ${done} cleared`}</small>` : "";
    where.innerHTML = `<b>${esc(g.name)}</b>${tier ? `<span class="tier ${g.tier}">${icon("triangle-alert")}${tier}</span>` : beaten.has(g.n) ? `<span class="tier won">arena won</span>` : ""}${goalShown ? `<small class="next">${esc(goalShown)}</small>` : ""}${brief && brief !== goalShown ? `<small class="brief">${esc(brief)}</small>` : ""}${sec}<small class="seen">${icon("footprints")}${pct}% explored${TOOLBOX.tools.filter((q) => holds(q.id)).map((q) => `<i class="tool ${q.id}">${icon(q.icon, q.name)}</i>`).join("")}</small>`;
    mapKey.textContent = keymap.get("map").map(keyName).join(" ");
  }
  type MapSize = "small" | "mid" | "big";
  const mapSize = (): MapSize => (hud.classList.contains("big-map") ? "big" : hud.classList.contains("mid-map") ? "mid" : "small");
  /** The whole page's own view: where it looks and how close, kept while you drag and zoom. */
  let page: MapView = { x: 0, z: 0, m: 30 };
  const farOut = () => Math.max(w.width / innerWidth, w.depth / innerHeight);
  function lookAt(v: MapView) {
    const m = clamp(v.m, 8, farOut()), hw = (innerWidth * m) / 2, hh = (innerHeight * m) / 2;
    page = { m, x: hw * 2 >= w.width ? w.width / 2 : clamp(v.x, hw, w.width - hw), z: hh * 2 >= w.depth ? w.depth / 2 : clamp(v.z, hh, w.depth - hh) };
  }
  function setMap(size: MapSize) {
    if (size === "big") lookAt({ x: me.x, z: me.z, m: 28 });
    hud.classList.toggle("mid-map", size === "mid"); hud.classList.toggle("big-map", size === "big");
    drawMap();
  }
  /** Where the Book sends you: its place, its region's stone, or the arena. */
  const bound = () => { const nx = hooks.next?.(); return nx?.n === undefined ? null : nx.at ?? (nx.k === undefined ? undefined : TRAILS.get(nx.n)?.stones[nx.k]) ?? arenaOf(regionN(nx.n)); };
  /** The two near maps hold you and where you are bound, as close as that allows; past 3.5 km it is you in the middle. */
  function nearView(wide: number, high: number): MapView {
    const to = bound(), gone = to ? Math.hypot(to.x - me.x, to.z - me.z) : Infinity, both = !!to && gone < 2600;
    const across = both ? clamp(Math.max(Math.abs(to.x - me.x) * 1.7, (Math.abs(to.z - me.z) * 1.9 * wide) / high), 900, 5200) : 1300;
    return { x: both ? (me.x + to.x) / 2 : me.x, z: both ? (me.z + to.z) / 2 : me.z, m: across / wide };
  }
  let shownView: MapView = { x: 0, z: 0, m: 1 };
  /** The faction people's marks on the map (MapPin), set from outside twice a second. */
  let pins: readonly MapPin[] = [];
  function drawMap() {
    const wide = map.clientWidth, high = map.clientHeight, size = mapSize();
    if (!ctx || !wide || !high) return;
    const dpr = Math.min(2, devicePixelRatio || 1), open = openRegions(beaten);
    if (map.width !== Math.round(wide * dpr) || map.height !== Math.round(high * dpr)) { map.width = Math.round(wide * dpr); map.height = Math.round(high * dpr); }
    if (walkedStale && wctx && wimg) {
      for (let i = 0; i < FOG_W * FOG_H; i++) { const o = i * 4; wimg.data[o] = 138; wimg.data[o + 1] = 100; wimg.data[o + 2] = 32; wimg.data[o + 3] = isSeen(seen, i) ? 110 : 0; }
      wctx.putImageData(wimg, 0, 0); walkedStale = false;
    }
    const v = shownView = size === "big" ? page : nearView(wide, high), nx = hooks.next?.(), to = bound();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, wide, high);
    ink.draw(ctx, wide, high, v, { region: me.region, open, walked, size: { w: w.width, h: w.depth } }, size === "big");
    // the marks were drawn for a map of one pixel to 400 m: the same strokes, moved under this view and made its size
    const S = size === "small" ? 1.5 : 2, k = 1 / v.m / S;
    ctx.save(); ctx.translate(wide / 2 - v.x / v.m, high / 2 - v.z / v.m); ctx.scale(S, S);
    for (const g of REGIONS) if (g.tier === "high-level" && open.has(g.n) || beaten.has(g.n)) {
      const a = arenaOf(g);
      ctx.fillStyle = beaten.has(g.n) ? "#3d5634" : BLOOD;
      ctx.beginPath(); ctx.arc(a.x * k, a.z * k, 2, 0, Math.PI * 2); ctx.fill();
    }
    // the case's search ring: dashed while answers are left, solid round the lair once it is solved
    for (const n of open) {
      const c = hooks.cases?.ring(n);
      if (!c) continue;
      ctx.strokeStyle = c.sure ? BLOOD : INK; ctx.lineWidth = 1.2; ctx.setLineDash(c.sure ? [] : [4, 3]);
      ctx.beginPath(); ctx.arc(c.x * k, c.z * k, Math.max(c.r * k, 6), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    // what you are tracking: a ring in the hunt's green, smaller with every sign
    if (nx?.ring) for (const [lw, c] of [[3.4, PAPER], [1.8, HUNT_INK]] as const) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(nx.ring.x * k, nx.ring.z * k, Math.max(nx.ring.r * k, 6), 0, Math.PI * 2); ctx.stroke(); }
    // the stone to walk to next in each region still to win: a red ring, dark round the outside so it shows on any ground
    for (const n of open) {
      const p = beaten.has(n) ? undefined : TRAILS.get(n)?.stones[hooks.cleared(n)];
      if (p) { ctx.fillStyle = BLOOD; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x * k, p.z * k, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    }
    // a lair's cave mouth, once you've seen its ground: a dark arch over a black throat
    for (const g of REGIONS) if (g.tier === "playable" && open.has(g.n) && !beaten.has(g.n) && lairOf(g.id)) {
      const a = arenaOf(g);
      if (!isSeen(seen, Math.floor(a.z / FOG) * FOG_W + Math.floor(a.x / FOG))) continue;
      const x = a.x * k, y = a.z * k;
      ctx.fillStyle = "#5a4a3a"; ctx.beginPath(); ctx.arc(x, y + 1.5, 3.5, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#0a0806"; ctx.beginPath(); ctx.arc(x, y + 1.5, 1.8, Math.PI, 0); ctx.closePath(); ctx.fill();
    }
    // the cities: a small gold house by the trail
    for (const q of CITIES.values()) if (open.has(q.n)) { const x = q.door.x * k, y = q.door.z * k; ctx.fillStyle = "#8a6420"; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 4, y + 3.5); ctx.lineTo(x - 4, y - 1); ctx.lineTo(x, y - 5); ctx.lineTo(x + 4, y - 1); ctx.lineTo(x + 4, y + 3.5); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    places.marks(ctx, k, open, (x, z) => isSeen(seen, Math.floor(z / FOG) * FOG_W + Math.floor(x / FOG)));
    // the faction people (src/world/posts.ts): a diamond where a quest step waits, a dot for a post, in their coat's colour
    // what the radio said (tools.ts): a dot with waves going out of it, held at the edge of a small map that does not reach it
    ctx.lineCap = "round";
    for (const s of set.pins()) {
      const hw = (wide / 2 - 14) * v.m, hh = (high / 2 - 14) * v.m, x = clamp(s.x, v.x - hw, v.x + hw) * k, y = clamp(s.z, v.z - hh, v.z + hh) * k;
      for (const [c, lw] of [[PAPER, 3.4], ["#1f5673", 1.6]] as const) {
        ctx.fillStyle = ctx.strokeStyle = c; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(x, y, c === PAPER ? 3.2 : 2.2, 0, Math.PI * 2); ctx.fill();
        for (const r of [5, 8]) for (const a of [0, Math.PI]) { ctx.beginPath(); ctx.arc(x, y, r, a - 0.75, a + 0.75); ctx.stroke(); }
      }
    }
    ctx.lineCap = "butt";
    ctx.strokeStyle = "#1a1612"; ctx.lineWidth = 0.4;
    for (const pin of pins) {
      const x = pin.x * k, y = pin.z * k, r = pin.quest ? 3.2 : 1.8;
      if (pin.omen) {
        ctx.strokeStyle = pin.colour; ctx.lineWidth = 1.8;
        for (const lag of [0, 0.5]) { const t = (performance.now() / 2400 + lag) % 1; ctx.globalAlpha = 1 - t * 0.8; ctx.beginPath(); ctx.arc(x, y, 3 + t * 9, 0, Math.PI * 2); ctx.stroke(); }
        ctx.globalAlpha = 1; ctx.fillStyle = pin.colour; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#1a1612"; ctx.lineWidth = 0.4;
        continue;
      }
      ctx.fillStyle = pin.colour; ctx.globalAlpha = pin.dim ? 0.5 : 1;
      ctx.beginPath();
      if (pin.hint) { ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.strokeStyle = pin.colour; ctx.lineWidth = 1.4; ctx.stroke(); ctx.strokeStyle = "#1a1612"; ctx.lineWidth = 0.4; continue; }
      if (pin.quest) { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.75, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.75, y); ctx.closePath(); }
      else ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // the Book's objective (src/next.ts): a faint dashed ink line from you to its stone, or to its region's arena
    if (goal() !== goalShown) drawWhere(); // a clue heard moves the goal on where you stand
    if (to) {
      ctx.save();
      // off this map: a red point at its edge, the way to go
      const tx = (to.x - v.x) / v.m, ty = (to.z - v.z) / v.m, out = Math.max(Math.abs(tx) / (wide / 2 - 10), Math.abs(ty) / (high / 2 - 10));
      if (size !== "big" && out > 1) {
        ctx.translate(v.x * k + tx / out / S, v.z * k + ty / out / S); ctx.rotate(Math.atan2(ty, tx));
        ctx.fillStyle = BLOOD; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-3, 3.6); ctx.lineTo(-3, -3.6); ctx.closePath(); ctx.fill();
        ctx.rotate(-Math.atan2(ty, tx)); ctx.translate(-(v.x * k + tx / out / S), -(v.z * k + ty / out / S));
      }
      // the place a case needs next (a mine, a town, a sign): the Book says it is ringed, so the ring has to show
      if (nx?.at) for (const [w, c] of [[2.6, PAPER], [1.4, BLOOD]] as const) { ctx.globalAlpha = 1; ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(to.x * k, to.z * k, 7, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    }
    ctx.save(); ctx.translate(me.x * k, me.z * k); ctx.rotate(facing);
    ctx.fillStyle = BLOOD; ctx.strokeStyle = PAPER; ctx.lineWidth = 2.4; ctx.lineJoin = "round"; ctx.scale(1.15, 1.15);
    ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-3, 3.5); ctx.lineTo(-1.5, 0); ctx.lineTo(-3, -3.5); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore(); ctx.restore();
    if (size === "mid") { const g = regionN(me.region), at = TRAILS.get(g.n)?.stones[hooks.cleared(g.n)], s = sections(g)[hooks.cleared(g.n)]; ink.names(ctx, wide, high, v, at && s ? { at, name: s.name } : null); }
  }
  const worldAt = (e: MouseEvent) => { const b = map.getBoundingClientRect(); return { x: shownView.x + (e.clientX - b.left - b.width / 2) * shownView.m, z: shownView.z + (e.clientY - b.top - b.height / 2) * shownView.m }; };
  const pointAt = (e: MouseEvent) => { const p = worldAt(e); return regionAt(p.x, p.z); };
  /** Why a region is closed and what opens it, plain text; "" when it's open. */
  function whatOpens(g: Region) {
    if (openRegions(beaten).has(g.n)) return "";
    if (g.tier === "coming-soon") return "coming soon";
    const gate = gateShut(g, beaten);
    if (gate) return gate.why;
    const near = opensRoadTo(g, beaten, me.region);
    return `win ${near ? `${near.name}'s` : "a neighbouring"} arena to open the road`;
  }
  /** A tap on region n takes you there: one you have won, or the open one ahead, whose first stone is miles from the last
   *  lair (the first is nearly 12 km, #8259). Not the one you are walking: its trail is for walking. */
  const goesTo = (n: number) => beaten.has(n) || (n !== me.region && openRegions(beaten).has(n) && TRAILS.has(n));
  map.addEventListener("mousemove", (e) => {
    if (mapSize() !== "big") { map.title = ""; return; }
    const g = pointAt(e), shut = g && whatOpens(g);
    map.title = !g ? "Open sea" : shut ? `${g.n}. ${g.name}: ${shut}` : `${g.n}. ${g.name}${goesTo(g.n) ? `: click to travel to ${beaten.has(g.n) ? "its arena" : "your stone there"}` : ""}`;
  });
  // The whole page: drag moves it, the wheel, two fingers and the buttons zoom, about where you point.
  const zoom = (k: number, px = innerWidth / 2, py = innerHeight / 2) => {
    const m = clamp(page.m / k, 8, farOut()), dx = px - innerWidth / 2, dy = py - innerHeight / 2;
    lookAt({ m, x: page.x + dx * (page.m - m), z: page.z + dy * (page.m - m) }); redraw();
  };
  let drawing = 0;
  const redraw = () => { drawing ||= requestAnimationFrame(() => { drawing = 0; drawMap(); }); };
  const fingers = new Map<number, { x: number; y: number }>();
  let dragged = 0;
  map.addEventListener("pointerdown", (e) => { if (!fingers.size) dragged = 0; if (mapSize() !== "big") return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); map.setPointerCapture(e.pointerId); });
  map.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const spread = () => { const [a, b] = [...fingers.values()]; return a && b ? { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null; };
    const before = spread(), dx = e.clientX - was.x, dy = e.clientY - was.y;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragged += Math.abs(dx) + Math.abs(dy);
    const after = spread();
    if (before && after && before.d > 0) zoom(after.d / before.d, after.x, after.y);
    lookAt({ ...page, x: page.x - (dx / fingers.size) * page.m, z: page.z - (dy / fingers.size) * page.m }); redraw();
  });
  for (const up of ["pointerup", "pointercancel"] as const) map.addEventListener(up, (e) => { fingers.delete(e.pointerId); });
  map.addEventListener("wheel", (e) => { if (mapSize() !== "big") return; e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.002), e.clientX, e.clientY); }, { passive: false });
  tools.addEventListener("click", (e) => {
    const k = (e.target as Element).closest<HTMLElement>("[data-map]")?.dataset.map;
    if (k === "x") setMap("small"); else if (k === "plus") zoom(1.5); else if (k === "minus") zoom(1 / 1.5); else if (k) { lookAt({ x: me.x, z: me.z, m: 20 }); redraw(); }
  });
  addEventListener("pointerdown", (e) => { if (mapSize() === "mid" && !placeEl.contains(e.target as Node)) setMap("small"); });
  addEventListener("resize", () => { if (mapSize() === "big") lookAt(page); });
  // One press makes the map bigger, the next fills the page. There a won region travels to its arena and a closed one
  // says what opens it; a drag is never a press.
  map.addEventListener("click", (e) => {
    const size = mapSize();
    if (size !== "big") { setMap(size === "small" ? "mid" : "big"); return; }
    if (dragged > 6) return;
    // a finger's width of map round a fire or a city, whatever that is in metres
    const { x: wx, z: wz } = worldAt(e), near = 16 * page.m;
    const fire = places.fireAt(wx, wz, near);
    if (fire && fastTravel(fire.id)) { setMap("small"); return; }
    // a city whose first stone is behind you: its people are who the region's case is asked of
    const town = [...CITIES.values()].find((q) => openRegions(beaten).has(q.n) && hooks.cleared(q.n) > 0 && Math.hypot(q.door.x - wx, q.door.z - wz) < near);
    if (town && enterCity(town.n)) { me.region = town.n; setMap("small"); return; }
    const g = pointAt(e), shut = g && whatOpens(g);
    if (g && shut) { toast(`${icon("lock")} ${esc(g.name)}: ${esc(shut)}.`); return; }
    if (g && goesTo(g.n)) { travel(g.n); setMap("small"); }
  });
  window.addEventListener("keydown", (e: KeyboardEvent) => { if ((group.visible || inside) && !e.repeat && actionOf(e.code) === "map") setMap(({ small: "mid", mid: "big", big: "small" } as const)[mapSize()]); });
  addEventListener("keydown", (e: KeyboardEvent) => { if (e.code !== "Escape" || mapSize() === "small" || hud.hidden) return; e.preventDefault(); e.stopImmediatePropagation(); setMap("small"); }, true);

  // Crossing into a region: its name across the top for a moment, and "Discovered" the first time you're in it.
  const arriveEl = hud.querySelector<HTMLElement>(".arrive")!;
  let arrived = { n: 0, at: -Infinity }, arriveTimer = 0, visited = new Set<number>();
  try { const s: unknown = JSON.parse(localStorage.getItem(SAVE_VISITED) ?? "[]"); if (Array.isArray(s)) visited = new Set(s.filter((n): n is number => typeof n === "number")); } catch { /* none yet */ }
  const saveVisited = () => { if (keeps) try { localStorage.setItem(SAVE_VISITED, JSON.stringify([...visited])); } catch { /* nowhere to keep it */ } };
  function arrive(g: Region) {
    const now = performance.now();
    if (g.n === arrived.n && now - arrived.at < 10_000) return; // stepping back and forth over one border
    arrived = { n: g.n, at: now };
    const fresh = !visited.has(g.n);
    if (fresh) { visited.add(g.n); saveVisited(); }
    const bound = boundOf(g, hooks.owns);
    arriveEl.innerHTML = `<small>${fresh ? `<span class="new">${icon("sparkle")}Discovered</span>` : esc(g.block)}</small><b>${esc(g.name)}</b>${tales(g, hiddenName) ? `<span>${esc(tales(g, hiddenName))}</span>` : ""}${bound.of ? `<small class="bound">${icon("book-open")}${bound.n} of ${bound.of} bound</small>` : ""}`;
    arriveEl.hidden = false;
    // Restart the fade even if the last card is still up.
    arriveEl.style.animation = "none"; void arriveEl.offsetWidth; arriveEl.style.animation = "";
    clearTimeout(arriveTimer); arriveTimer = window.setTimeout(() => { arriveEl.hidden = true; }, 3300);
    hooks.arrived?.(g, fresh);
  }

  function say(e: TrekEvent) {
    if (e.kind === "section") { drawWhere(); toast(`${icon("flag")} ${e.k + 1} of ${SECTIONS} · ${esc(sections(e.region)[e.k]!.name)}`); hooks.section?.(e.region, e.k); }
    if (e.kind === "keeper") hooks.keeper(e.region, e.k);
    if (e.kind === "blocked" && e.why === "gate" && e.region && performance.now() > toastUntil) {
      const next = sections(e.region)[hooks.cleared(e.region.n)]!;
      toast(`${icon("lock")} Bog-light bars the way. Beat or bind the keeper at ${esc(next.name)} to go on.`);
      return;
    }
    if (e.kind === "enter") { drawTrails(openRegions(beaten)); drawWhere(); arrive(e.region); if (e.region.tier === "high-level") toast(`${icon("triangle-alert")} A wall of strong wild creatures lives in ${esc(e.region.name)}. Turn back until you're ready.`); }
    if (e.kind === "blocked" && performance.now() > toastUntil) toast(e.region ? `${icon("lock")} ${esc(e.region.name)}: ${esc(whatOpens(e.region))}.` : "Open sea. The supercontinent ends here.");
    if (e.kind === "arena") hooks.arena(e.region);
    if (e.kind === "wild") hooks.wild(e.region);
  }
  function wear(c: Creature | null) {
    lead = c;
    bearer ??= new Bearer(NO_ID, footing, footingY, colour);
  }
  // --- secret society lodges (lodges.ts, lodge-view.ts, #7566): beside a landmark, something that looks like nothing
  // much, and the pieces of its puzzle round it. Walk up to the pieces in the order its sign shows and it opens; its door
  // then walks you into its room, as a town's does, where the members talk and the first hands you its token.
  const fronts = new Map([...LODGES.values()].map((l) => { const f = lodgeFront(l); group.add(f.group); return [l.id, f] as const; }));
  /** The pieces used in order so far at each shut lodge, by society id (lost on a reload: start again). */
  const pressed = new Map<string, string[]>();
  /** What you stood at last on the open ground ("id:door", "id:piece"): a thing happens once as you walk up to it. */
  let lodgeAt: string | null = null;
  const litNow = (l: Lodge) => fronts.get(l.id)?.lit(lodgeStage(hooks.lodges?.log() ?? null, l.id) ? "all" : pressed.get(l.id) ?? []);
  for (const l of LODGES.values()) litNow(l);
  /** Each frame on the open ground: the lodge near you stood on the ground, and what you walk up to there. */
  function lodgeFrame() {
    const l = lodgeNear(me.x, me.z, 400);
    for (const [id, f] of fronts) f.group.visible = id === l?.id;
    if (!l) { lodgeAt = null; return; }
    fronts.get(l.id)?.place(onFloor);
    const j = hooks.lodges?.log() ?? null, r = reachAt(l, j, me), key = r && ("door" in r ? `${l.id}:door` : `${l.id}:${r.piece.id}`);
    if (key === lodgeAt) return;
    lodgeAt = key;
    if (!r) return;
    if ("door" in r) {
      if (lodgeStage(j, l.id)) enterLodge(l.id);
      else toast(`${icon("lock")}${esc(l.s.disguise.name)}. ${esc(l.s.sign)}`, 6000);
      return;
    }
    const got = press(l.s, pressed.get(l.id) ?? [], r.piece.id);
    pressed.set(l.id, got.done);
    if (got.open && j) { openLodge(j, l.id); hooks.lodges?.saved(); }
    litNow(l);
    toast(`${icon(got.open ? "sparkle" : "circle-small")}${esc(got.said)}`, got.open ? 6000 : 3500);
  }
  interface InLodge { l: Lodge; at: { x: number; z: number }; facing: number; y: number; room: ReturnType<typeof buildLodge>; you: Bearer; near: string | null }
  let lodge: InLodge | null = null;
  /** Walks into lodge `id` (its society's id) at its door. False if there is none, it is still shut, or you are somewhere in. */
  function enterLodge(id: string): boolean {
    const l = LODGES.get(id);
    if (!l || lodge || inside || !group.visible || !lodgeStage(hooks.lodges?.log() ?? null, id)) return false;
    const room = buildLodge(l), y = Math.max(0, groundY(l.door.x, l.door.z));
    room.group.position.set(l.door.x, y, l.door.z); room.group.rotation.y = l.yaw;
    scene.add(room.group);
    lodge = { l, at: { ...LODGE_STEP }, facing: -Math.PI / 2, y, room, you: new Bearer(bearer?.id ?? NO_ID, room.group, () => 0, colour), near: null };
    group.visible = false;
    scene.background = new THREE.Color(0x0c0a08); scene.fog = new THREE.Fog(0x0c0a08, 14, 40);
    scene.environmentIntensity = ROOM * 0.3;
    yaw = -l.yaw; snap = true;
    toast(`${icon("house")} ${esc(l.s.name)}.`);
    return true;
  }
  function dropLodge() { const s = lodge; if (!s) return; lodge = null; scene.remove(s.room.group); s.you.dispose(); s.room.dispose(); outdoors(); }
  /** Out of its door, a few steps onto the open ground, facing away from it. */
  function leaveLodge() {
    const s = lodge;
    if (!s) return;
    dropLodge();
    const out = toWorld(s.l, { x: 0, z: 3 });
    me.x = out.x; me.z = out.z; lodgeAt = `${s.l.id}:door`;
    facing = Math.atan2(Math.cos(s.l.yaw), Math.sin(s.l.yaw)); yaw = Math.PI - s.l.yaw;
  }
  function walkLodge(s: InLodge, dt: number, keys: ReadonlySet<string>, stick: Stick, turn: number) {
    const on = (k: string) => keys.has(k), l = s.l;
    yaw += ((on("turnRight") ? 1 : 0) - (on("turnLeft") ? 1 : 0)) * 1.8 * dt + turn;
    const { fx, sx } = push(keys, stick), mx = Math.sin(yaw) * fx + Math.cos(yaw) * sx, mz = -Math.cos(yaw) * fx + Math.sin(yaw) * sx;
    if (mx || mz) {
      const c = Math.cos(l.yaw), sn = Math.sin(l.yaw), lx = mx * c - mz * sn, lz = mx * sn + mz * c, v = (on("dash") ? 3.5 : PACE.walk) * Math.min(dt, 0.05);
      s.at = lodgeStep(l, s.at, lx * v, lz * v); s.facing = Math.atan2(lz, lx);
      if (lodgeOutside(s.at)) { leaveLodge(); return; }
    }
    clock += dt;
    const m = lodgeBeside(l, s.at), j = hooks.lodges?.log() ?? null;
    if ((m?.id ?? null) !== s.near) {
      s.near = m?.id ?? null;
      if (m && j) { const said = talk(j, l, m); if (said.token) hooks.lodges?.saved(); const w = toWorld(l, m.at); theirs(said.said, { x: w.x, y: s.y, z: w.z }); }
    }
    if (toastUntil && performance.now() > toastUntil) { toastEl.hidden = true; toastUntil = 0; }
    s.you.update(s.at.x, 0, s.at.z, s.facing);
    s.room.tick(clock, dt, s.at);
    const here = toWorld(l, s.at), back = Math.min(eye?.back ?? 4.6, 3.6);
    const kept = { x: here.x - Math.sin(yaw) * back, z: here.z + Math.cos(yaw) * back };
    follow.lerp(new THREE.Vector3(kept.x, s.y + Math.min(eye?.up ?? 2.4, 2.2), kept.z), snap ? 1 : clamp(dt * 6, 0, 1)); snap = false;
    camera.position.copy(follow);
    camera.lookAt(followLook.set(here.x, s.y + (eye?.look ?? 1.3), here.z));
    camera.updateMatrixWorld();
  }
  /** Brings a camera spot in toward you, over the hill first and then nearer, until no ground stands between you and it. */
  function offHill(cam: THREE.Vector3, y: number, sunk: number) {
    const ey = y + 1.7, n = 10, x = cam.x, z = cam.z, y0 = cam.y;
    let far = 0, up = 0;
    for (const lift of [0, 1.2, 2.6]) {
      let k = 1;
      while (k <= n && lerp(ey, y0 + lift, k / n) > risenY(lerp(me.x, x, k / n), lerp(me.z, z, k / n)) - sunk + 0.5) k++;
      if (k - 1 > far) { far = k - 1; up = lift; }
      if (far === n) break;
    }
    const u = Math.max(0.3, far / n);
    cam.set(lerp(me.x, x, u), lerp(ey, y0 + up, u), lerp(me.z, z, u));
  }
  let stoodAt: string | null = null; // the lookout you are on top of
  function look() {
    if (explore(seen, me.x, me.z)) { seenDirty = walkedStale = true; drawWhere(); }
    const l = lookoutNear(me.x, me.z);
    if (l?.id !== stoodAt && l) overlook(l);
    stoodAt = l?.id ?? null;
  }
  /** Up on a lookout: the map clears for a mile round, and you are told which way the trail goes on. */
  let topSaid = 0; // until when the Book's line at a top holds the toast
  let topped = 0; // the region whose high road you are at the top of
  const toldTops = new Set<number>();
  function atTop(dt: number, open: ReadonlySet<number>) {
    const r = hereRoad(), up = r && !isle && nearTop(r, me.x, me.z) && !fallV && youY - risenY(r.path[0]!.x, r.path[0]!.z) > 20 ? r : undefined, k = Math.min(hooks.cleared(me.region), SECTIONS - 1);
    highs.update(dt, me, open, up ? TRAILS.get(up.n)!.stones[k]! : null);
    if (up && topped !== up.n && !titans.on) { overlook({ n: up.n, name: up.name, x: up.top.x, z: up.top.z }, ""); if (!toldTops.has(up.n)) hooks.book?.(TOP_LINES.get(up.n)!); topSaid = performance.now() + 6000; toldTops.add(up.n); }
    if (up || !r || Math.hypot(me.x - r.top.x, me.z - r.top.z) > 40) topped = up?.n ?? 0;
  }
  function overlook(l: Pick<Lookout, "n" | "name" | "x" | "z">, says = "") {
    if (explore(seen, l.x, l.z, 1500)) { seenDirty = walkedStale = true; drawWhere(); }
    const next = TRAILS.get(l.n)!.stones[Math.min(hooks.cleared(l.n), SECTIONS - 1)]!, far = Math.hypot(next.x - l.x, next.z - l.z);
    const way = COMPASS[((Math.round(Math.atan2(next.x - l.x, l.z - next.z) / (Math.PI / 4)) % 8) + 8) % 8]!;
    toast(`${says}${icon("map")} From ${l.name}: the trail goes on to the ${way}, ${far > 950 ? `${(far / 1000).toFixed(1)} km` : `${Math.round(far / 10) * 10} m`} off.`, says ? 10_000 : 6000);
  }
  function travel(n: number) { if (!openRegions(beaten).has(n)) return; dropTown(); dropLodge(); leaveIsle(); Object.assign(me, spawn(n)); onTrail(); faceRoad(); snap = true; look(); drawWhere(); drawMap(); arrive(regionN(n)); }

  const groundAt = (x: number, z: number) => { if (isle) return heightAt(isle.w, x, z); const y = fineY(x, z); return Number.isFinite(y) ? y : landY(x, z); };

  // Friends walking the same region (#3663, src/net/online.ts): each one a figure with the Book like you, told apart by
  // the colour and figure of the ground humming under them, their line-up behind and their name over them.
  // A frame's cost, not a hitch: a party of six is fifteen beasts, so a friend who arrives is built one a frame (FRIENDS_A_FRAME),
  // and the loop allocates nothing: a generation stamp marks who is still here, one vector projects the tags, and a tag's
  // markup is written when its name changes rather than every frame.
  type Shown = { b: Bearer; lead: string; tag: HTMLElement; name: string | null; team: Walker3d[]; crumbs: Crumb[]; seen: number; /** Theirs, as `footing` is yours. */ foot: THREE.Group; on: Carried | null };
  const friends = new Map<string, Shown>();
  const FRIENDS_A_FRAME = 1;
  const tagAt = new THREE.Vector3();
  let friendGen = 0;
  /** The line-up walking behind a friend is their lead and then the rest. */
  const sameTeam = (team: readonly Walker3d[], f: Friend) => team.length === f.follow.length + 1 && team[0]!.c.id === f.lead && f.follow.every((id, i) => team[i + 1]!.c.id === id);
  const drop = (o: Shown) => { o.b.dispose(); o.team.forEach((t) => t.dispose()); o.foot.removeFromParent(); o.tag.remove(); };
  function drawFriends(list: readonly Friend[], dt: number) {
    const gen = ++friendGen;
    camera.getWorldDirection(eyeDir);
    let built = 0;
    for (const f of list) {
      if (!group.visible) break;
      let o = friends.get(f.id);
      if (o && (o.lead !== f.lead || !sameTeam(o.team, f))) { drop(o); friends.delete(f.id); o = undefined; }
      if (!o) {
        if (built++ >= FRIENDS_A_FRAME) continue;
        const tag = document.createElement("div");
        tag.className = "tag t-friend";
        tag.hidden = true;
        tagEl.after(tag);
        const foot = new THREE.Group(); group.add(foot);
        const team = [f.lead, ...f.follow].map((id) => { const cf = creature(id); return new Walker3d(cf, foot, cf.archetype === "flyer"); });
        // the IK is most of a beast's frame (#3709's flame graph): a friend's line-up poses every few frames, staggered, with
        // half the iterations, and is drawn blending from pose to pose
        for (const w of team) w.lod(4, 3, true);
        const made: Shown = { b: new Bearer(f.id, foot, (x, z) => (made.on ? 0 : standY(x, z)), f.colour), lead: f.lead, tag, name: null, team, crumbs: [], seen: 0, foot, on: null };
        friends.set(f.id, (o = made));
      }
      o.seen = gen;
      o.b.colour = f.colour;
      // on the Shay: stood on its boards where they are up the line, not on the ground under it
      const s = f.train && me.region === SHAY_N ? upAt(f.x, f.z) : undefined, was = o.on;
      o.on = s === undefined ? null : onBoards(s, groundAt);
      if (o.on || was) setFoot(o.foot, o.on);
      const up = (x: number, z: number) => Math.max(dryFloor(x, z), highs.deckY(ownerAt(x, z), x, z) ?? -0.6), ground = o.on ? o.on.y : Math.max(standY(f.x, f.z), up(f.x, f.z));
      if (o.on) o.b.update(0, 0, 0, 0); else o.b.update(f.x, ground, f.z, f.yaw);
      // Their line-up walks their trail behind them, the way yours walks yours.
      const crumbs = o.crumbs, last = crumbs[0];
      if (!last || Math.hypot(last.x - f.x, last.z - f.z) > 0.8) {
        // the oldest crumb is moved to the front rather than a new one made
        const c = crumbs.length >= 20 ? crumbs.pop()! : { x: 0, z: 0, yaw: 0 };
        c.x = f.x; c.z = f.z; c.yaw = f.yaw; crumbs.unshift(c);
      }
      for (let i = 0; i < o.team.length; i++) {
        if (o.on) { o.team[i]!.lod(poseEvery(f.x, f.z, 4), 3, true); onDeck(o.team[i]!, i, dt); continue; }
        const at = alongTrail(crumbs, f.x, f.z, f.yaw, i + 1);
        o.team[i]!.lod(poseEvery(at.x, at.z, 4), 3, true);
        o.team[i]!.update(at.x, up, at.z, at.yaw, dt);
      }
      const near = !shot && Math.hypot(f.x - me.x, f.z - me.z) < 120;
      if (near) tagAt.set(f.x, ground + HEIGHT + 0.5, f.z).project(camera);
      const show = near && tagAt.z < 1 && Math.abs(tagAt.x) <= 1 && Math.abs(tagAt.y) <= 1;
      if (o.tag.hidden === show) o.tag.hidden = !show;
      if (show) {
        if (o.name !== f.name) { o.name = f.name; o.tag.innerHTML = `<b>${icon("users")}${esc(f.name || "Friend")}</b>`; }
        placeTag(o.tag, tagAt);
      }
    }
    for (const [id, o] of friends) if (o.seen !== gen) { drop(o); friends.delete(id); }
  }

  return {
    /** Where you stand and as what, for walking together (src/net/online.ts): the region, metres, facing (0 is +x) and your lead. */
    pose: () => ({ region: me.region, x: me.x, z: me.z, yaw: facing, lead: lead?.id ?? "", follow: followers.slice(1).map((f) => f.c.id), train: aboard !== null }),
    /** How far off the nearest wild one roams, in metres (Infinity with none): the Book keeps quiet when a fight is close (src/chatter.ts). */
    foe: () => (titans.on ? 0 : nearest ? Math.hypot(nearest.x - me.x, nearest.z - me.z) : Infinity),
    /** Your public id in the room (src/net/online.ts), as your friends' pages know you. */
    seat(id: string) { if (bearer && bearer.id !== id) { bearer.dispose(); bearer = new Bearer(id, footing, footingY, colour); } },
    /** The colour your ground hums in, one of the 64 (world/hues.ts). */
    hue(n: number) { colour = n; if (bearer) bearer.colour = n; },
    /** Draw the friends in this region where they are now (an empty list clears them); call it once a frame after `update`. */
    friends(list: readonly Friend[], dt: number) { company = list; drawFriends(list, dt); },
    /** You are carried: call it every frame before `update`. Null puts you down, at `off` when it is given, looking at `see`. */
    ride(on: Carried | null, off?: { x: number; z: number }, see?: { x: number; z: number }) {
      if (on) {
        yaw = aboard ? yaw + Math.atan2(Math.sin(on.yaw - aboard.yaw), Math.cos(on.yaw - aboard.yaw)) : on.yaw + Math.PI / 2; // the view turns with it, and starts out looking ahead
        for (const e of trek(me, trekAt, on.x - me.x, on.z - me.z, beaten, hooks.cleared)) say(e);
        me.x = on.x; me.z = on.z; facing = on.yaw;
        setFoot(footing, on);
      } else if (aboard) {
        setFoot(footing, null); crumbs = [];
        if (off) { me.x = off.x; me.z = off.z; trekAt.band = bandAt(off.x, off.z); youY = NaN; }
        if (off && see) { facing = Math.atan2(see.z - off.z, see.x - off.x); yaw = facing + Math.PI / 2; snap = true; }
      }
      aboard = on;
    },
    /** The faction people to mark on the corner map and the big one: a diamond for a quest step, a dot for a post. */
    pins(list: readonly MapPin[]) { pins = list; },
    /** The room's clock in seconds (src/net/party.ts worldClock), before `update`: the wilds circle their dens, the sun and
     *  the weather turn on it, so a party sees one world. */
    share(t: number) { clock = t; shared = true; life.share(t); },
    /** A friend flushed a flock or picked a patch (src/net/online.ts). */
    lifeHeard: (e: LifeEvent, at?: number) => life.hear(e, at),
    stirHeard: (id: string, h: number) => trailLife.hear(id, h),
    /** What a friend who just arrived should know: patches picked, flocks up or landed somewhere new, dens busy. */
    seen: () => ({ ...life.recent(), busy: calm.entries().filter(([, until]) => until > performance.now()).map(([den]) => den).toArray().slice(-12) }),
    /** What a friend who was here first knew: flocks that landed somewhere new, dens they are busy at (quiet here too). */
    seenHeard(s: { roost: readonly { id: string; x: number; z: number }[]; busy: readonly string[] }) {
      life.roosted(s.roost);
      for (const den of s.busy) if (!den.startsWith("hunt:") && !/^(keeper|mythic):/.test(den)) calm.set(den, performance.now() + CALM_MS);
    },
    /** A friend walked into the wild one at `den`: it is busy with them, quiet here too, and the toast says who. A lair
     *  stays where it is: the hunt's creature is there for each of you to fight. */
    friendMet(den: string, who: string, id: string) {
      const lair = den.startsWith("hunt:"), stone = /^(keeper|mythic):/.test(den);
      if (!lair && !stone) calm.set(den, performance.now() + CALM_MS);
      toast(`${icon("users")} ${esc(who || "A friend")} is fighting ${esc(shrouded(id) ? "something" : creature(id).name)}${lair ? " at its lair. Go and help" : den.startsWith("mythic:") ? " in the cave. Go and help" : stone ? " at the lit stone" : ""}.`);
    },
    /** Every bird near you goes up at once: something is coming. */
    startle: () => life.flushAll(me),
    /** A line in the world's toast: the party's (src/net/online.ts), the Book's; `ms` keeps a long one up longer. */
    note: (html: string, ms?: number) => toast(html, ms),
    /** A saved place, before the first `show`: you stand there, every door, fire and keeper there waits until you have
     *  walked off, and what roamed near is scattered. False when it can't be stood on; true once you are out already. */
    resume(at: Place | undefined): boolean {
      if (setOff) return true;
      const p = at && resumeAt(at, openRegions(beaten), hooks.cleared(at.n));
      if (!at || !p) return false;
      Object.assign(me, { x: p.x, z: p.z, region: at.n, armed: false }, regionN(at.n).tier === "playable" ? { home: at.n } : {});
      trekAt.band = bandAt(p.x, p.z); trekAt.armed = false; cityArmed = portArmed = false; crumbs = [];
      for (const q of POIS.get(at.n) ?? []) if (Math.hypot(q.x - p.x, q.z - p.z) < REACH * 2) places.stand(q);
      fought = "";
      return true;
    },
    stood,
    /** Walk as the line-up's lead, the rest of it following; an empty line-up is you alone (a new game's Tape 1). */
    show(party: Creature[]) {
      noise = fought;
      fought = null;
      setTravel(party);
      wear(party[0] ?? null);
      for (const f of followers) f.dispose();
      // your line-up poses every frame (it is right under the camera), with half the IK iterations (#3709's flame graph)
      followers = party.map((p) => { const w = new Walker3d(creature(p.id), footing); w.lod(2, 3); return w; });
      onTrail();
      if (party.length && !setOff) { setOff = true; faceRoad(); }
      scene.background = new THREE.Color(0xa8c8e8); scene.fog = new THREE.Fog(0xa8c8e8, 700, 9000);
      camera.far = 40000; camera.updateProjectionMatrix();
      group.visible = true; hud.hidden = false; snap = true;
      if (innerVisits?.back) enterInner(); // a fight down there ends down there
      // The first time in, everything is already where it stands; after that, a piece that opened rises.
      refresh(shownOnce); shownOnce = true; look(); drawWhere(); arrive(regionN(me.region));
      if (isle) onIsle(isle); // back from the island's lair: still on the island
      if (opened) { opened = false; toast(`${icon("sparkle")} ${esc(PASSED)}`, lockReadMs(PASSED)); }
    },
    // A fight keeps you on the island (its view put away until show); the boat, travel or a reset take you off it.
    hide() { stood(); dropTown(); dropCave(); dropInner(); dropLodge(); dropLock(); if (isle) isle.view.group.visible = false; group.visible = false; hud.hidden = true; scene.environmentIntensity = ROOM; },
    /** A region is rising out of the mist, or about to: the camera is up over it, not with you. */
    get revealing() { return shot !== null || toReveal.length > 0; },
    get shown() { return group.visible || inside !== null || city !== null || down !== null || delve !== null || lodge !== null || isle !== null || below !== null; },
    /** Walks into town `id` (a sighting board's place id) as its door does; false if you are in one already. */
    enterTown,
    /** Out of the town's front door onto the street. */
    leaveTown,
    /** Stand at (x, z) in the town you are in, in its own metres (the door at 0, 0, the street toward +z): what is there
     *  (the board, someone's line) happens the next frame. For an agent; false outside a town or on no floor. */
    standInside(x: number, z: number) { if (!inside) return false; inside.at = { x, z }; snap = true; return true; },
    /** Walks into cave `id` (a cave mouth's place id) as its mouth does; out of its mouth again; stand at (x, z) in it (its
     *  own metres, the mouth at 0, 0, the open ground toward +z) on the highest floor there, for an agent. */
    /** Into region n's city at its gate, and out of it (#8225). */
    enterCity, leaveCity,
    /** Stand at (x, z) in the city you are in, at the floor nearest height y, or beside one of its six ("doctor"): for an agent. */
    standCity(x: number | string, z = 0, y = 0) {
      if (!city) return false;
      const p = city.c.plan;
      if (typeof x === "string") {
        const w = peopleOf(city.c.n).find((q) => q.id === x)?.at[dark ? "night" : "day"];
        if (!w) return false;
        // a clear spot an arm's length off, to look at them from
        for (const r of [1.8, 1.4]) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, sx = w.x + Math.sin(a) * r, sz = w.z + Math.cos(a) * r, sy = cityY(p, sx, sz, w.y); if (sy !== null && !blocked(p, sx, sy, sz) && clearBack(p, { x: sx, y: sy, z: sz }, Math.sin(a), Math.cos(a), 4, 2.5) >= 4) { city.at = { x: sx, y: sy, z: sz }; yaw = -a - city.c.yaw; city.facing = Math.atan2(-Math.cos(a), -Math.sin(a)); snap = true; return true; } }
        return false;
      }
      const at = [y, 0, 2, 5, 8, 10, 15].map((h) => cityY(p, x, z, h)).find((h) => h !== null);
      if (at === undefined || at === null) return false;
      city.at = { x, y: at, z }; snap = true; return true;
    },
    /** Turn the camera in a city: radians from looking in at the gate. */
    faceCity(a: number) { if (city) { yaw = a - city.c.yaw; snap = true; } },
    enterCave, leaveCave,
    /** The world under the world (inner-walk.ts): in, out, stood at (x, z) looking along `heading` (0 is into it), and how it stands. */
    inner: { enter: enterInner, leave: () => { if (below) leaveInner(); }, stand: (x: number, z: number, heading = 0) => { const ok = below?.stand(x, z) ?? false; if (ok) yaw = heading; return ok; }, state: () => below?.state() ?? null, hour: (h: number) => { dayOff = ((h - DAWN_HOUR) / 24) * DAY - clock; } },
    standCave(x: number, z: number) { if (!down) return false; const f = floors(down.c, x, z); if (!f.length) return false; down.at = { x, z, y: Math.max(...f) }; snap = true; return true; },
    /** The cave you are down: its layout, where you stand in the world's metres, and where a spot of its own is (`y` its floor there). */
    cave() {
      if (!down) return null;
      const { c, y, at } = down;
      return { c, me: caveToWorld(c, at), spot: (p: { x: number; z: number; yaw: number }) => ({ ...caveToWorld(c, p), y: y + (landing(c, p.x, p.z, c.chambers.at(-1)!.y + 1) ?? c.chambers.at(-1)!.y), yaw: p.yaw + c.yaw }) };
    },
    /** Turns the camera toward (x, z) in the cave, in its own metres. */
    faceCave(x: number, z: number) { if (!down) return; const a = caveToWorld(down.c, down.at), b = caveToWorld(down.c, { x, z }); yaw = Math.atan2(b.x - a.x, -(b.z - a.z)); snap = true; },
    /** Into region n's dungeon as its lair's mouth does, and out again. For an agent: stand at (x, z) in it, or in room `k`
     *  with the dungeon as its shortest way would leave it there. */
    enterLock, leaveLock,
    standLock(x: number, z: number) { if (!delve) return false; const f = floors(delve.l.rock, x, z); if (!f.length) return false; delve.run.at = { x, z, y: Math.max(...f) }; snap = true; return true; },
    /** Turns the camera toward (x, z) in the dungeon, in its own metres. */
    faceLock(x: number, z: number) { if (!delve) return; const a = caveToWorld(delve, delve.run.at), b = caveToWorld(delve, { x, z }); yaw = Math.atan2(b.x - a.x, -(b.z - a.z)); snap = true; },
    lockRoom(k: number) { snap = true; return !!delve && skipTo(delve.l, delve.run, helpers(), k); },
    /** Walks into a society's lodge (lodges.ts) as its door does, once its puzzle has opened it; out of its door; stand at
     *  (x, z) in its room (its own metres, the door at 0, 0, the open ground toward +z). For an agent. */
    enterLodge, leaveLodge,
    standLodge(x: number, z: number) { if (!lodge) return false; lodge.at = { x, z }; snap = true; return true; },
    /** Every lodge: where its door and pieces stand in the world, the order its sign gives, and how far this journey has
     *  come with it (0 shut, 1 open, 2 token handed over), with the pieces used so far while it is shut. */
    lodges: () => [...LODGES.values()].map((l) => ({ id: l.id, n: l.n, name: l.s.name, door: l.door, mark: l.mark, stage: lodgeStage(hooks.lodges?.log() ?? null, l.id), pressed: pressed.get(l.id) ?? [], order: l.s.order,
      pieces: l.s.pieces.map((p) => ({ id: p.id, name: p.name, ...toWorld(l, p.at) })) })),
    /** One frame: `keys` are the action ids held (binds.ts). Forward / back / left / right or a stick walks (relative to
     *  the camera, a light push walks slowly), dash runs, turnLeft / turnRight turn the camera, `turn` (radians, from a
     *  right stick or a drag) turns it too, and the map action opens the big map. */
    update(dt: number, keys: ReadonlySet<string>, stick: Stick = NO_STICK, turn = 0) {
      const tick = performance.now();
      if (toastUntil && tick - ranAt > 250) toastUntil += tick - ranAt;
      ranAt = tick;
      hangBubble();
      POOL_LIGHT.value = lerp(1, 0.4, L.night);
      if (!group.visible) tagEl.hidden = true; // indoors: a roamer's name outside doesn't follow you in
      if (isle || inside || city || down || delve || lodge) walkTitans(dt, true); // what is out there goes on without you
      if (isle) { walkIsle(isle, dt, keys, stick, turn); return; }
      if (below) {
        const on = (k: string) => keys.has(k); yaw += ((on("turnRight") ? 1 : 0) - (on("turnLeft") ? 1 : 0)) * 1.8 * dt + turn; clock += dt;
        if (toastUntil && performance.now() > toastUntil) { toastEl.hidden = true; toastUntil = 0; }
        const { fx, sx } = push(keys, stick); below.tick(dt, yaw, fx, sx, on("dash") ? 5.5 : PACE.walk); return;
      }
      if (inside) { walkInside(inside, dt, keys, stick, turn); return; }
      if (city) { walkCity(city, dt, keys, stick, turn); return; }
      if (down) { walkCave(down, dt, keys, stick, turn); return; }
      if (delve) { walkLock(delve, dt, keys, stick, turn); return; }
      if (lodge) { walkLodge(lodge, dt, keys, stick, turn); return; }
      const on = (k: string) => keys.has(k);
      const behind = on("lookBack") || titans.glance;
      if (behind !== glancing) { glancing = behind; snap = true; } // a glance, not a swing: you keep running the way you were
      yaw += ((on("turnRight") ? 1 : 0) - (on("turnLeft") ? 1 : 0)) * 1.8 * dt + turn;
      const { fx: fx0, sx: sx0 } = push(keys, stick);
      // Any move skips the shot of a rising piece; you don't walk blind while it plays.
      if (shot && (fx0 || sx0) && shot.t < shot.end - EASE_CAM) shot.t = shot.end - EASE_CAM;
      const held = shot || sailing || aboard || titans.taken, fx = held ? 0 : fx0, sx = held ? 0 : sx0;
      speed = 0;
      float();
      // yaw 0 looks north (-z).
      const mx = Math.sin(yaw) * fx + Math.cos(yaw) * sx, mz = -Math.cos(yaw) * fx + Math.sin(yaw) * sx;
      // Water slows you to a wade, unless you have the canoe or a swimmer in the line-up carries you; a flier glides you down a slope.
      if (mx || mz) {
        facing = Math.atan2(mz, mx);
        const m = Math.hypot(mx, mz), falling = fallV > 0, ahead = falling ? 0 : footY(me.x + (mx / m) * 2, me.z + (mz / m) * 2) - footY(me.x, me.z);
        const road = hereRoad(), down = road && !falling && youY - onFloor(me.x, me.z) < 0.6 ? slideAt(road, me.x, me.z) : undefined, sliding = !!down && (mx * down.x + mz * down.z) / m > 0.5;
        slideV = sliding ? Math.min(SLIDE_V, Math.max(slideV, PACE.walk) + 9 * dt) : 0;
        const p = pace(on("dash") ? PACE.run * (!afloat && onRoad(TRAILS.get(me.region), me.x, me.z) ? ROAD_PACE : 1) : PACE.walk, falling ? 0 : waterLevel(me.x, me.z) - footY(me.x, me.z), dark && safeD === 0 ? Math.min(ahead / 2, 0.5) : ahead / 2, afloat); // a lit path has steps cut in it: nobody scrambles on one
        if (p.gait !== gait && (p.gait === "swim" || p.gait === "glide") && !told.has(p.gait)) {
          told.add(p.gait);
          const who = followers.map((f) => f.c).find((c) => travelOf(c).includes(p.gait === "swim" ? "swimmer" : "flier"));
          mine(p.gait === "swim" ? `${who?.name ?? "Your swimmer"} carries me over the water.` : `${who?.name ?? "Your flier"} glides me down the slope.`);
        }
        gait = p.gait; speed = p.v * Math.min(1, Math.hypot(mx, mz));
        const v = Math.max(p.v, slideV) * dt;
        // along a rail, not stopped by it
        let sx1 = mx * v, sz1 = mz * v;
        if (road && railed(me.x + sx1, me.z + sz1)) { const a = highs.yawAt(road.n, me.x, youY, me.z), k = sx1 * Math.cos(a) + sz1 * Math.sin(a); if (!railed(me.x + Math.cos(a) * k, me.z + Math.sin(a) * k)) { sx1 = Math.cos(a) * k; sz1 = Math.sin(a) * k; } }
        for (const e of trek(me, trekAt, sx1, sz1, beaten, hooks.cleared, (x, z) => inWalls(x, z) || inBuilding(x, z) || inArch(x, z) || inGreat(x, z) || railed(x, z) || (!(dark && safeD === 0) && against(x, z, me)), onPier)) say(e); // a lit night path is never blocked
        look();
        const last = crumbs[0];
        if (!last || Math.hypot(last.x - me.x, last.z - me.z) > 0.8) { crumbs.unshift({ x: me.x, z: me.z, yaw: facing }); crumbs.length = Math.min(crumbs.length, 40); }
      }
      // A piece whose road just opened rises out of the grey.
      if (toReveal.length) { startShot(toReveal); toReveal = []; }
      let r0 = ROWS, r1 = -1;
      for (let k = 1; k < rise.length; k++) if (rise[k] !== want[k]) {
        rise[k] = clamp(rise[k]! + Math.sign(want[k]! - rise[k]!) * dt / RISE, 0, 1);
        const sp = span.get(k);
        if (sp) { r0 = Math.min(r0, sp[0] - SMOOTH_R * 2); r1 = Math.max(r1, sp[1] + SMOOTH_R * 2); }
      }
      stream.update(me.x, me.z);
      if (touched.size) groundMoved();
      if (r1 >= 0) { shape(Math.max(0, r0), Math.min(ROWS - 1, r1)); if (!rise.some((v, k) => v !== want[k])) { floraDirty = true; for (const n of TRAILS.keys()) highs.place(n); } }
      drawLand();
      // The ground patches follow you in jumps (one is rebuilt a frame, the nearest first), and are planted again
      // when they move or a piece finishes rising.
      const moved = (p: Patch, snapTo: number) => { const x1 = Math.round(me.x / snapTo) * snapTo, z1 = Math.round(me.z / snapTo) * snapTo; if (x1 === p.next.x && z1 === p.next.z) return false; p.next = { x: x1, z: z1 }; p.dirty = true; return true; };
      if (moved(far, FAR_SNAP)) farDirty = true;
      if (moved(mid, MID_SNAP)) farDirty = true;
      if (moved(near, SNAP)) floraDirty = true;
      moved(relief, RELIEF_SNAP);
      // A step of the walk builds a few ms a frame; a jump (more than half a patch: the first build, a travel) at once, and
      // so does the ground under a rising piece, which shape() changes every frame of its shot.
      const budget = (p: Patch) => r1 >= 0 || Math.hypot(p.next.x - p.at.x, p.next.z - p.at.z) > p.half ? Infinity : BUILD_MS;
      // the relief patch meets the near one's surface at its edge, so once the near one lands it is laid again
      const nearLanded = () => { relief.dirty = true; relief.build.at = { x: NaN, z: NaN }; return true; };
      // A finer patch's heights fade in by where the wider ones stand, so one laid before a wider one has jumped to you (a
      // travel) is metres off: a stream hung in the air over ground 4 m too low. The wider one's landing lays them again.
      const wide = (p: Patch, yFn: (x: number, z: number) => number, finer: Patch[]) => {
        const jumped = Math.hypot(p.next.x - p.at.x, p.next.z - p.at.z) > p.half / 2, done = buildPatch(p, yFn, budget(p));
        if (done && jumped) { for (const q of finer) { q.dirty = true; q.build.at = { x: NaN, z: NaN }; } floraDirty = true; }
        return done;
      };
      const built = near.dirty ? buildPatch(near, fineY, budget(near)) && nearLanded() : relief.dirty ? buildPatch(relief, reliefY, budget(relief)) : mid.dirty ? wide(mid, midY, [near]) : far.dirty ? wide(far, farY, [mid, near]) : false;
      // Planting waits a frame after a patch lands, so the two never share one.
      const planting = !built && ((floraDirty && !near.dirty) || (farDirty && !mid.dirty));
      if (!built && floraDirty && !near.dirty) regrow();
      else if (!built && farDirty && !mid.dirty) regrowFar();
      const tx1 = Math.round(me.x / TURF_SNAP) * TURF_SNAP, tz1 = Math.round(me.z / TURF_SNAP) * TURF_SNAP;
      // The grass round your feet is laid again a few ms a frame, on a frame no patch or planting has.
      if (!near.dirty && !mid.dirty && !far.dirty && !planting && (turfBusy || tx1 !== turfAt.x || tz1 !== turfAt.z)) {
        turfAt = { x: tx1, z: tz1 };
        turfBusy = !scatterTurf(plants, tx1, tz1, (x, z) => (grounds.bare(x, z) ? undefined : grows(x, z)), (x, z) => patchY(near, x, z) ?? fineY(x, z), waterLevel, BUILD_MS);
      } else if (!near.dirty && !mid.dirty && !far.dirty && !planting && (litterBusy || litterAt.x !== turfAt.x || litterAt.z !== turfAt.z)) {
        // then the litter, on the next frame the grass leaves free
        litterAt = { ...turfAt };
        litterBusy = !scatterLitter(litter, turfAt.x, turfAt.z, grows, (x, z) => patchY(near, x, z) ?? fineY(x, z), waterLevel, BUILD_MS);
      }
      const open = openRegions(beaten);
      roam(dt, open);
      lightUp(tod());
      const gust = wind(clock);
      plants.tick(clock, gust); ripple.value = clock;
      drawWeather(W, gust, dt);
      for (const p of life.update(dt, me, open, groundY, shot !== null, L.night, grounds.quiet)) mine(hooks.forage?.(p) ?? p.name);
      if (hooks.life) for (const e of life.drain()) hooks.life(e); // walking together: the party sees the same birds and bushes
      for (const f of trailLife.update(dt, me, open, groundY, shot !== null)) find(f);
      if (hooks.stir) for (const s of trailLife.drain()) hooks.stir(s.id, s.h);
      walkTitans(dt);
      sea.position.y = titans.tide;
      for (const p of [near, mid, far]) if (p.water) p.water.position.y = titans.tide;
      for (const s of grounds.update(dt, me, open, L.night, groundY, `${near.at.x},${near.at.z},${mid.at.x},${mid.at.z}`, `${relief.at.x},${relief.at.z}`, shot !== null)) mine(s);
      if (grounds.changed) { near.dirty = relief.dirty = floraDirty = true; }
      { const line = under.update(dt, me, me.region, !isle && deckY(me.x, me.z) !== undefined, shot !== null || titans.on); if (line) hooks.book?.(line, "word"); }
      for (const line of props.update(dt, me, open, L.night, shot !== null)) { find(line); if (keeps) props.save(); }
      const caught = dread >= 1 && stalker ? roamers.get(stalker.den)?.c : undefined;
      if (dread >= 1) { dread = 0; stalkerDen = null; }
      const safe = dark && !!tonight && safeD === 0; // on a lit path, at a house or by a fire: nothing touches you
      const met = aboard ? undefined : caught ?? (!shot && !peace && !safe && !(youY - onFloor(me.x, me.z) > 3) && !titans.on && meet(me, [...roamers.values()].map((r) => r.c), new Set(calm.keys()), dark && !shelter ? (holds("lamp") ? LAMP_MEET_R : NIGHT_MEET_R) : undefined));
      dreadEl.style.opacity = Math.min(1, Math.max(dread * 1.6, titans.fear * 0.55)).toFixed(3);
      if (met) {
        calm.set(met.den, performance.now() + CALM_MS);
        fought = met.den;
        hooks.met?.(met.den, met.id, met.level);
        const hunt = met.den.startsWith("hunt:") ? HUNTS.get(met.den.slice(5)) : undefined;
        hooks.wild(regionN(met.region), { id: met.id, level: met.level, ...(hunt ? { hunt: hunt.id, title: hunt.title } : {}), ...(met === caught ? { caught: true } : {}) });
      }
      if (toastUntil && performance.now() > toastUntil) { toastEl.hidden = true; toastUntil = 0; }
      const y = standAt(dt);
      atTop(dt, open);
      carry(dt, y);
      if (bearer) { bearer.sit(kitView.seat()); if (aboard) bearer.update(0, 0, 0, 0); else bearer.update(me.x, y, me.z, facing); }
      // the line behind you is fixed by where you first stood: read off your heading, it would swing round with your first step
      if (!crumbs.length) crumbs.push({ x: me.x, z: me.z, yaw: facing });
      followers.forEach((f, i) => {
        if (aboard) { onDeck(f, i, dt); return; }
        // on something else's land they hang back, and turn to look where it lives
        const at = alongTrail(crumbs, me.x, me.z, facing, (i + 1) * (1 + 0.67 * grounds.wary) + (afloat ? 2.8 : 0)); // clear of the stern
        // to the left and right of your heels by turns, never straight behind you: that is where the camera stands
        const wide = (i % 2 ? 1 : -1) * (1.25 + 0.15 * i) * smoothstep((Math.hypot(at.x - me.x, at.z - me.z) - 0.4) / 2.6); at.x -= Math.sin(at.yaw) * wide; at.z += Math.cos(at.yaw) * wide;
        // behind the canoe they swim, heads up
        const deep = body(f.c).height * 0.6;
        f.update(at.x, (x, z) => afloat ? Math.max(footY(x, z, youY + 3), waterLevel(x, z) - deep) : footY(x, z, youY + 3), at.z, grounds.turn(at.x, at.z, at.yaw, !speed), dt);
      });
      if (keeper) keeper.b.update(keeper.x, Math.max(0, onFloor(keeper.x, keeper.z)), keeper.z, Math.PI / 2, dt);
      const gaze = titans.gaze;
      if (gaze) plants.you.set(gaze.x, gaze.y, gaze.z); else plants.you.set(me.x, y + 1, me.z);
      clearSight(gaze ? 16 : undefined);
      camV = snap ? speed : lerp(camV, speed, clamp(dt * CAM_EASE, 0, 1));
      // A tall phone screen sees less sideways: stand further back, higher (over the line-up behind you) and nearer your shoulder.
      const narrow = Math.sqrt(Math.min(1, camera.aspect)), at = camAt(camV);
      const e = eye ? { ...eye, side: 0 } : { ...at, back: at.back / narrow, up: at.up / narrow, side: at.side * narrow };
      if (fallV > 0 && !eye) { e.back = 3.6; e.up = 2.8; } // near, so what you jumped off is behind it
      const heading = yaw, seen = titans.toward(me), sight = heading + (glancing ? Math.PI : 0);
      const awe = titans.awe * (seen === null ? 0 : clamp(Math.cos(seen - (sight - Math.PI / 2)) * 1.5, 0, 1)); // only while it is in front of you: running from it, you need the ground
      if (!eye && awe > 0) { e.look = lerp(e.look, 1.5 + e.back * 0.32, awe); e.up = lerp(e.up, 1.5, awe); } // low and tipped back, so the height of it fits
      const rx = Math.cos(sight) * e.side, rz = Math.sin(sight) * e.side;
      const cam = new THREE.Vector3(me.x - Math.sin(sight) * e.back + rx, y + e.up, me.z + Math.cos(sight) * e.back + rz);
      const hill = !eye && hereRoad() !== undefined;
      // just after you travel the land is still coming up: the camera goes by the ground you stand on, not by where it will be
      const sunk = hill ? Math.max(0, risenY(me.x, me.z) - y) : 0;
      if (hill) offHill(cam, y, sunk);
      cam.y = Math.max(cam.y, risenY(cam.x, cam.z) - sunk + (eye ? 0.4 : 1.2));
      follow.lerp(cam, snap ? 1 : clamp(dt * (fallV > 0 ? 12 : 5), 0, 1)); snap = false;
      if (hill) { offHill(follow, y, sunk); follow.y = Math.max(follow.y, risenY(follow.x, follow.z) - sunk + 0.8); }
      followLook.set(me.x + rx * 0.5, y + e.look, me.z + rz * 0.5);
      if (shot) {
        shot.t += dt;
        const k = ease(clamp(Math.min(shot.t, shot.end - shot.t) / EASE_CAM, 0, 1));
        camera.position.lerpVectors(follow, shot.at, k);
        camera.lookAt(new THREE.Vector3().lerpVectors(followLook, shot.look, k));
        if (scene.fog instanceof THREE.Fog) { scene.fog.near = lerp(L.fogNear, shot.back * 1.6, k); scene.fog.far = lerp(L.fogFar, shot.back * 3.2, k); }
        if (shot.t >= shot.end) shot = null;
      } else {
        camera.position.copy(follow);
        camera.lookAt(followLook);
        titans.camera(camera, dt, me);
        under.camera(camera);
      }
      camera.updateMatrixWorld();
      drawRoad(); drawTag(); nearPorts();
      for (const t of places.update(dt, me, open, shot !== null)) if (performance.now() > topSaid) toast(t);
      if (!shot) { const told = hooks.cases?.at(me.region, me.x, me.z, dark); if (told) mine(told); }
      lodgeFrame(); cityFrame();
      marks.update(me);
      pines.update(me, dt);
      peaks.visible = me.region === 9 && !isle;
      if (peaks.visible) { peaks.position.set(camera.position.x, 0, camera.position.z); smoke(clock); }
      cedarWater(me.region === PINE_N, dt);
      if (performance.now() > mapAt) { mapAt = performance.now() + 250; drawMap(); if (seenDirty) saveSeen(); if (performance.now() > standBy) stood(); }
    },
    beat(n: number, show = true) {
      const before = openRegions(beaten);
      beaten.add(n); save();
      const fresh = REGIONS.filter((g) => !before.has(g.n) && openRegions(beaten).has(g.n));
      refresh(true);
      if (show) toReveal.push(...fresh);
    },
    /** Back from a fight. Lost: on your last arena's doorstep. */
    afterFight(won: boolean, by?: { n: number; k: number }) { if (!won) toLit(by); snap = true; drawTrails(openRegions(beaten)); drawWhere(); drawMap(); },
    /** A titan is up near you: no scene, talk or arrival cuts in. */
    get hunted() { return titans.on; },
    /** The titans (titan-view.ts). `summon(id)` brings one up near you now, whatever the hour: an agent's, the palette's
     *  and the owner's event button's one door (false with no sea near for a swimmer). `stage(id)` is a spot in its own
     *  region to meet it from, `skipTo(phase)` hurries it along and `clear()` sends it off. */
    titans: { summon: (id: string) => !isle && !inside && !down && !lodge && titans.summon(id, me), stage: titans.stage, skipTo: (p: Phase) => titans.skipTo(p), hear: titans.hear, clear: titans.clear, state: titans.state },
    /** A section's keeper was beaten or bound: its gate lifts, the next stone lights. */
    cleared() { drawTrails(openRegions(beaten)); drawWhere(); },
    travel,
    fastTravel,
    /** The regions open to you, in order: the only ones the room believes a jump into. */
    opened: () => [...openRegions(beaten)].sort((a, b) => a - b),
    /** Region n's places (default: where you are): tapes, campfires and landmarks, and whether each is found, lit or seen. */
    places: (n = me.region) => places.state(n),
    /** Region n's sighting-board contracts (default: where you are): each one's board, creature, stage, next sign and lair. */
    hunts: (n = me.region) => places.hunts(n),
    /** Where you stand, on the ground. */
    here: youAt,
    /** Region n's high road (default: where you are), for a probe to walk: its line, its slide and its jump, bottom to top. */
    highroad: (n = me.region) => { const r = ROADS.get(n), at = (l: readonly { x: number; z: number }[]) => l.map((p) => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1) })); return r && { n, name: r.name, path: at(r.path), slide: at(r.slide), leap: at(r.leap), sees: r.site.sees, seen: { x: r.site.at[0], z: r.site.at[1] }, x: +me.x.toFixed(2), z: +me.z.toFixed(2), you: +youY.toFixed(2), falling: fallV > 0, camera: camera.position.toArray(), clear: camera.position.y - risenY(camera.position.x, camera.position.z) }; },
    /** The ground's height at (x, z), the drawn one where it is near. */
    groundAt,
    /** The land worth a look from where you stand (the highest rise in your eye, @rustybuns/util vista): the director aims its reveals there. */
    vista: () => isle ? vista((x, z) => heightAt(isle!.w, x, z), { ...isle.at, y: Math.max(0, heightAt(isle.w, isle.at.x, isle.at.z)) }) : vista((x, z) => heightAt(w, x, z), { x: me.x, y: Math.max(0, fineY(me.x, me.z)), z: me.z }),
    /** A scratch run from here on (a jump link): what it opens and walks is not kept. */
    scratch() { keeps = false; },
    /** Takes the boat now, wherever you stand, for an agent's harness: out to the first open pack's island, or back
     *  from the one you are on. False if no boat sails (no pack is open) or one is already under way. */
    ferry() { const port = isle?.port ?? ports[0]; return !!port && sail(port, isle ? "back" : "out"); },
    /** Stand at (x, z) on the island you are on, for an agent's harness: false off it, or in the sea. */
    standIsle(x: number, z: number) { if (!isle || !isleGround(isle.w, isle.slip, x, z)) return false; isle.at = { x, z }; snap = true; return true; },
    /** Stand at (x, z) at once, for an agent's harness: the stone of a section, beside a roamer. */
    teleport(x: number, z: number) { const pier = ports.find((p) => onDock(p.slip, x, z)), g = regionAt(x, z) ?? (pier && REGIONS[pier.p.land.port - 1]); if (!g || !openRegions(beaten).has(g.n)) return false; dropTown(); dropLodge(); leaveIsle(); me.x = x; me.z = z; me.region = g.n; trekAt.band = bandAt(x, z); trekAt.armed = true; snap = true; look(); drawWhere(); return true; },
    /** The things only region n has (props.ts): each one, where it stands, and whether it is near, middle or far off the trail. */
    props: (n = me.region) => propsOf(n).map((p) => ({ id: p.id, kind: p.kind.id, class: p.kind.class, range: p.range, x: +p.x.toFixed(1), z: +p.z.toFixed(1) })),
    /** Stand on the trail's side of the first `kind` (fire-tower, heron, ...), `back` metres off its edge, facing it: for an agent. False when its region is shut. */
    /** Sets off what is under the planks here: "shade", "back" or "knock". */
    under: (kind: Under) => under.force(kind, me, me.region),
    toProp(kind: string, back = 6): boolean {
      const k = PROPS.find((p) => p.id === kind), p = k && propsOf(k.n).find((q) => q.kind === k);
      if (!p) return false;
      const l = Math.hypot(p.from.x - p.x, p.from.z - p.z) || 1, d = Math.min(l, back + Math.max(...p.kind.foot));
      if (!this.teleport(p.x + ((p.from.x - p.x) / l) * d, p.z + ((p.from.z - p.z) / l) * d)) return false;
      this.face(p.x, p.z);
      return true;
    },
    /** Turns the camera to look from where you stand toward (x, z): shots of a landmark. */
    face(x: number, z: number) { yaw = Math.atan2(x - me.x, me.z - z); snap = true; },
    /** The same, as a player turns: a little each frame, the camera following. */
    steer(x: number, z: number) { const by = Math.atan2(x - me.x, me.z - z) - yaw; yaw += clamp(Math.atan2(Math.sin(by), Math.cos(by)), -0.12, 0.12); },
    /** Region n's land (default: where you are), for a probe to stand in front of: its landform's name, the huge far thing
     * (`giant`), the lookouts, lakes, arches and waterfalls, and how high the form stands under you. */
    landform: (n = me.region) => { const g = GIANTS.get(n), at = (p: { x: number; z: number }) => ({ x: Math.round(p.x), z: Math.round(p.z) }); return { n, name: FORMS[n]?.name, rise: +(w.land?.rise(me.x, me.z) ?? 0).toFixed(1), giant: g && at(g), lookouts: LOOKOUTS.filter((l) => l.n === n).map((l) => ({ id: l.id, ...at(l) })), lakes: LAKES.filter((l) => regionAt(l.x, l.z)?.n === n).map((l) => ({ ...at(l), r: Math.round(l.r) })), arches: ARCHES.filter((a) => regionAt(a.x, a.z)?.n === n).map(at), falls: fallsOf(n).slice(0, 5).map((p) => ({ ...at(p), drop: Math.round(p.drop) })) }; },
    trails: () => [...TRAILS.values()].map((t) => ({ n: t.n, stones: t.stones.map((p) => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1) })) })),
    reset() { setOff = false; innerVisits = null; beaten.clear(); save(); seen = newSeen(); saveSeen(); visited.clear(); saveVisited(); arrived.n = 0; toReveal = []; shot = null; calm.clear(); life.reset(); trailLife.reset(); titans.clear(); grounds.reset(); props.reset(); under.reset(); dayOff = 0; travel(1); refresh(); },
    /** Shows or hides one drawn layer, for an agent telling them apart: "near", "mid", "far" (the ground patches), "nearWater", "midWater", "land", "plants", "precip", "sky", "sea", "volcano" (the Valley of Mexico's two). */
    layer(name: string, on: boolean) {
      const o: Record<string, THREE.Object3D | null> = { relief: relief.mesh, near: near.mesh, mid: mid.mesh, far: far.mesh, nearWater: near.water, midWater: mid.water, land, plants: plants.group, precip, sky, sea, volcano };
      const t = o[name]; if (t) t.visible = on; return !!t;
    },
    /** Holds the weather (rain, snow and mist each 0 to 1), or lets it run again with null: for an agent's screenshot in the rain. */
    setWeather(w: Weather | null) { forced = w; },
    /** Puts the camera `back` metres behind you, `up` above the ground, looking `look` metres up from your feet (null: the walking camera). For an agent's ground-level screenshot. */
    eye(e: { back: number; up: number; look: number } | null) { eye = e; snap = true; },
    /** Is it night, and you in a shelter (a lit fire, a cabin): somewhere to sleep? */
    restful,
    /** The night is over: nothing stalks you any more. */
    woke,
    /** Sleeps till dawn (half past six) when `restful`: true if you slept. The caller keeps it to a walk alone, since a
     *  party's clock is the room's (#3779): a party rests together and its room moves the clock on (#4383). */
    sleep(): boolean {
      if (!restful()) return false;
      dayOff += ((((DAWN_HOUR - 1.5 - hourAt(tod())) % 24) + 24) % 24 / 24) * DAY;
      woke();
      return true;
    },
    /** Sits out the hours until `hour` comes round (alone only: a party's clock is the room's). */
    waitFor(hour: number) { dayOff += ((((hour - hourAt(tod())) % 24) + 24) % 24 / 24) * DAY; L = daylight(tod()); }, // the light too: a story asks if it is dark before the next update
    /** Sets the hour of the day (0 to 24), for an agent's screenshot of dusk or the fireflies. */
    setHour(h: number) { dayOff = ((h - DAWN_HOUR) / 24) * DAY - clock; },
    /** While on, walking into a wild one starts no fight (they still roam): for a measured walk, scripts/walk-budget.ts. */
    peace(on: boolean) { peace = on; },
    /** Every creature walking now: whose it is, where its body is, its heading and speed, and how far (m) its planted feet stand off the ground. */
    walkers: () => [...followers.map((b) => ({ den: "", b })), ...[...roamers].map(([den, { b }]) => ({ den, b }))].map(({ den, b }) => ({ den, id: b.c.id, loaded: b.loaded, ...b.at, off: b.off(den ? onFloor : footY) })),
    /** Your friends as drawn: whether the Shay is carrying them, the height of its boards and how far over the ground that is, and where their line-up is. */
    company: () => [...friends].map(([id, o]) => ({ id, aboard: o.on !== null, y: o.on?.y ?? 0, over: o.on ? o.on.y - groundAt(o.on.x, o.on.z) : 0, team: o.team.map((w) => { const p = o.foot.localToWorld(new THREE.Vector3(w.at.x, w.at.y, w.at.z)); return { x: p.x, y: p.y, z: p.z }; }) })),
    /** What is round you, for the soundscape (src/world/ambience.ts). */
    ambient: (): Ambient => ({ wind: wind(clock), rain: W.rain + W.snow * 0.2, night: L.night, birds: life.birds, air: set.air, flush: streetHeard ? streetHeard.flap : life.flushed, ...(streetHeard && { clack: streetHeard.clack, radio: streetHeard.radio }), startle: trailLife.startled || props.startled, fire: trailLife.fire, shrieks, stomp: titans.stomp, water: clamp(riverAt(me.x, me.z) * 2.5, 0, 1), pines: me.region === PINE_N ? 1 : 0, hum: me.region === PINE_N ? neonHum(me.x, me.z) : 0, hour: L.hour, ...(inTheOpen() ? { land: grounds.sound() } : {}), ...darkNow() }),
    /** The Book's line for whose land you just walked into, or out of (ground-of.ts); null when there is nothing new. */
    told: () => (inTheOpen() ? grounds.told() : null),
    /** Stands you `metres` short of den `id` (`ground:<n>:<k>`, k from 0) on the way in, looking at it: an agent's way to any ring. False if its region is shut. */
    ground(id: string, metres = 100) { const s = grounds.spot(id, metres); if (!s || !this.teleport(s.at.x, s.at.z)) return false; this.face(s.den.x, s.den.z); return true; },
    state: () => {
      const g = regionN(me.region), open = openRegions(beaten);
      return { region: g.n, name: g.name, tier: g.tier, x: +me.x.toFixed(1), z: +me.z.toFixed(1), explored: +explored(seen, g.n).toFixed(3),
        rising: REGIONS.filter((r) => rise[r.n] !== want[r.n]).map((r) => r.n), shot: shot !== null,
        beaten: [...beaten].sort((a, b) => a - b), open: [...open].sort((a, b) => a - b),
        ground: { loaded: stream.loaded(), tiles: landStats(), patches: { relief: relief.at, near: near.at, mid: mid.at, far: far.at, dirty: [near.dirty, mid.dirty, far.dirty, relief.dirty], lift: +lf(me.x, me.z).toFixed(3), water: +waterLevel(me.x, me.z).toFixed(2), ground: +fineY(me.x, me.z).toFixed(2), drawn: +groundY(me.x, me.z).toFixed(2) } }, section: trekAt.band, wilds: [...roamers.values()].map(({ c }) => ({ id: c.id, level: c.level, x: +c.x.toFixed(1), z: +c.z.toFixed(1) })),
        bearer: bearer && { id: bearer.id, colour: bearer.colour, trail: bearer.stones, gait: bearer.gait }, friends: [...friends].map(([id, o]) => ({ id, colour: o.b.colour, trail: o.b.stones, team: o.team.map((t) => t.c.id) })),
        plants: plants.spots, far: plants.far, tufts: plants.tufts, litter: litter.pieces, motes: life.motes, wading: waterLevel(me.x, me.z) - fineY(me.x, me.z) > WADE_DEPTH, gait, depth: +(waterLevel(me.x, me.z) - fineY(me.x, me.z)).toFixed(2), tools: { has: hooks.tools?.log()?.tools ?? [], ...kitView.state(), way: wayBack, heard: set.pins(), air: { ...set.air } },
        night: tonight && { night: tonight.night, houses: tonight.houses.map((h) => h.id), paths: tonight.paths.length, boss: tonight.boss, safe: +safeD.toFixed(1), dread: +dread.toFixed(2), stalker: stalker?.id ?? null, lamps: lamp[0].count, sounds: darkNow(), gary: gary && { t: +gary.t.toFixed(1), x: +gary.x.toFixed(1), z: +gary.z.toFixed(1), off: !!gary.to, lantern: +lantern(gary.out ?? -1).toFixed(2) } },
        day: { hour: +L.hour.toFixed(2), dark, shelter: shelter?.id ?? null, wind: +wind(clock).toFixed(2), rain: +W.rain.toFixed(2), snow: +W.snow.toFixed(2), mist: +W.mist.toFixed(2) }, life: life.state(), trailLife: trailLife.state(), land: grounds.state(), props: props.state(me, open), under: under.state(), places: places.state(g.n), pines: pines.state(), hunts: places.hunts(g.n),
        lodge: lodge && { id: lodge.l.id, name: lodge.l.s.name, x: +lodge.at.x.toFixed(2), z: +lodge.at.z.toFixed(2), near: lodge.near, members: lodge.l.s.members.map((m) => ({ id: m.id, who: m.who, ...m.at })) },
        town: inside && { id: inside.t.id, name: inside.t.name, x: +inside.at.x.toFixed(2), z: +inside.at.z.toFixed(2), room: roomAt(inside.t, inside.at)?.id ?? null, near: inside.near, board: inside.t.kit.board.read, people: inside.t.people.map((p) => ({ id: p.id, who: p.who, ...p.at })) },
        cities: [...CITIES.values()].flatMap((c) => open.has(c.n) ? [{ n: c.n, name: c.name, x: c.door.x, z: c.door.z, yaw: +c.yaw.toFixed(2) }] : []),
        city: city && { n: city.c.n, name: city.c.name, x: +city.at.x.toFixed(2), y: +city.at.y.toFixed(2), z: +city.at.z.toFixed(2), dark, near: city.near, met: [...city.met], said: toastEl.hidden ? null : toastEl.textContent, out: city.room.people(), street: city.room.street(), people: peopleOf(city.c.n).map((q) => ({ id: q.id, who: q.who, ...q.at[dark ? "night" : "day"] })) },
        cave: down && { id: down.c.id, name: down.c.name, x: +down.at.x.toFixed(2), z: +down.at.z.toFixed(2), y: +down.at.y.toFixed(2), chamber: chamberAt(down.c, down.at), deepest: down.c.chambers.length - 1, chambers: down.c.chambers.map((h) => ({ x: +h.x.toFixed(1), z: +h.z.toFixed(1), y: +h.y.toFixed(1), r: +h.r.toFixed(1) })), wilds: down.c.wilds, cache: down.c.cache.at },
        lock: delve && { n: delve.l.n, name: delve.l.name, room: delve.run.room, rooms: delve.l.rock.chambers.map((c) => ({ x: c.x, z: c.z, r: c.r })), x: +delve.run.at.x.toFixed(2), z: +delve.run.at.z.toFixed(2), y: +delve.run.at.y.toFixed(2), state: delve.run.s, near: delve.run.near, beasts: [...helpers()], door: delve.l.door,
          devices: delve.l.devices.map((d) => ({ id: d.id, room: d.room, x: d.at.x, z: d.at.z })), way: solve(delve.l, helpers(), Math.max(0, delve.run.room), delve.run.s)?.map((m) => m.kind === "walk" ? { walk: m.to, by: (m.way.b === m.to ? m.way.tunnel.pts : [...m.way.tunnel.pts].reverse()).map((p) => ({ x: p.x, z: p.z })) } : m.kind === "use" ? { use: m.device.id, x: m.device.at.x, z: m.device.at.z } : { wait: true }) ?? null },
        sailing, ports: ports.map((p) => ({ id: p.p.id, x: p.slip.x, z: p.slip.z, d: +Math.hypot(me.x - p.slip.x, me.z - p.slip.z).toFixed(1) })),
        isle: isle && { id: isle.port.p.id, x: +isle.at.x.toFixed(1), z: +isle.at.z.toFixed(1), y: +isleY(isle, isle.at.x, isle.at.z).toFixed(2), slip: { x: +isle.slip.x.toFixed(1), z: +isle.slip.z.toFixed(1) }, fire: isle.slip.fire, toSlip: +Math.hypot(isle.at.x - isle.slip.x, isle.at.z - isle.slip.z).toFixed(1), places: islePlaces(isle.port.p).map((p) => ({ id: p.id, kind: p.kind, name: p.name, x: +p.x.toFixed(1), z: +p.z.toFixed(1), done: marked(hooks.places?.log() ?? null, p) })) } };
    },
  };
}
/** A friend as the world draws them (src/net/party.ts Ghost, placed for this frame). */
/** A mark on the map: where, in what colour, a quest step's (bigger) or a post's, dimmed while it rests. */
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] as const;
export interface MapPin { x: number; z: number; colour: string; quest?: boolean; dim?: boolean; /** a believer's hint after the convention: a ring */ hint?: boolean; /** a legend is on its way there (src/legend.ts): red rings going out */ omen?: boolean }
export interface Friend { id: string; name: string; lead: string; follow: readonly string[]; x: number; z: number; yaw: number; colour: number; /** The Shay is carrying them. */ train?: boolean }
export type WorldView = ReturnType<typeof worldView>;
