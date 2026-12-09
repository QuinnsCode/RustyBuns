// Places to find on the open ground: something every minute or so of walking. Each playable region has about twenty,
// the same ones every time (they come from the ground and the region's number, never from chance):
//   tape      a VHS tape in a stump. Walk up and it plays through the director (src/director.ts); the journal keeps it.
//   fire      a campfire. Walk up to rest (and save) and it is lit; lit fires are where you can travel to.
//   landmark  a tower, a ruin, a marker. It is found by seeing it on screen, and then it is on the corner map.
//   board     a sighting board: a cryptid contract (src/world/hunts.ts). Two per region, in place of two landmarks.
//   cabin     an old cabin, in place of three landmarks down the trail: a shelter after dark, lit or not, where you can sleep (#3779).
//   cave      a cave mouth, in place of one landmark past the middle of the trail: the way down underground (caves.ts, #7564).
//   lodge     a secret society's lodge behind a small puzzle, in place of one early landmark, in a region with a society
//             (societies.ts, lodges.ts, #7566). Outside it looks like nothing much: a boarded cellar, a well.
// Placement: partly anchored on the trail (one per section, a little off its keeper's stone) and partly one per
// 600 m square of open ground from the region's hash. Never closer than MIN_GAP to one another, never on a stone.
// No three.js and no DOM: poi-view.ts draws them, the tests walk to them.
import { mulberry32 } from "@rustybuns/util";
import { hasTrail, SECTIONS, sections, type Journey } from "../journey.ts";
import { REGIONS, type Region } from "../regions.ts";
import { TAPES } from "./tapes.ts";
import { Story } from "../story/model.ts";
import story from "../../content/story.json";
import { GRID } from "./places.ts";
import { SOCIETIES } from "./societies.ts";
import { ARENA_R, arenaOf, CELL, dry, onIsland, ownerAt } from "./world.ts";
import type { Pack } from "../packs.ts";
import { bandAt, TRAILS, WORLD } from "./trail.ts";

export const MIN_GAP = 240;     // metres between any two places
export const SQUARE = 600;      // one place at least in each square this wide that has open ground (a minute's walk)
export const REACH = 4;         // walk this close to a tape or a fire to use it
export const SEE_R = 700;       // a landmark this close, on screen, is found
export const SHELTER_R = 24;    // a lit fire's light: after dark, no wild creature comes this close to it (#3773)
const NO_STONE = ARENA_R * 6;   // metres kept clear round a keeper's stone and the arena
const MARGIN = MIN_GAP / 2;     // hashed places stay this far inside their square, so neighbours are never too close

export type PoiKind = "tape" | "fire" | "landmark" | "board" | "cabin" | "cave" | "lodge";
export interface Poi {
  /** Stable: region, then where it stands. Saves keep these. */
  id: string;
  n: number;
  kind: PoiKind;
  name: string;
  x: number;
  z: number;
  /** The trail section (0-based) whose band it stands in. */
  k: number;
  /** A tape's number among its region's tapes. */
  tape?: number;
  /** A pack's own tape (poi.json), or a story beat's (content/story.json), played in place of the region's. */
  play?: Tape;
}

/** What a tape plays: lines in the director's voice, "Who: what". */
export interface Tape { title: string; lines: string[]; placeholder?: boolean }

// --- the tapes ---------------------------------------------------------------------------------------------------
// The Pine Barrens' tapes are here; the other seven regions' are in tapes.ts. A region with none plays a placeholder
// built from its own sections' facts (`tapeOf`).
const PINE: Tape[] = [
  { title: "Camper's log, Day 3", lines: [
    "Camper: Day three in the pines. The water is the colour of tea and I've stopped trusting it.",
    "Camper: Something walked round the tent last night. On two legs. Then on four. Then I stopped counting.",
    "Camper: If you find this, the sand gets into everything. Including the tape.",
  ] },
  { title: "Ranger's report, Wharton", lines: [
    "Ranger: Pinelands incident fourteen. A hiker reports hoofprints in the sand that go up to a tree and not away from it.",
    "Ranger: I checked the tree. It's a pitch pine. It's an ordinary pitch pine. I'd like that noted.",
    "Ranger: One million acres of forest, and I get this one. Report ends.",
  ] },
  { title: "Gary narrates", lines: [
    "Gary: Hello, we're in the Pine Barrens, which is the opposite of barren. It's very full. Of pine.",
    "Gary: That's cedar water. It's brown because of the tannins. It's not a swamp thing. It's a tree thing.",
    "Gary: ...Did the water just move? It's the wind. It's the wind. Cut. Don't cut. Cut.",
  ] },
  { title: "The bog-iron men", lines: [
    "Foreman: They dug iron out of the stream bottoms here. The streams make it themselves, rusting into the bog.",
    "Foreman: Furnaces burned the pines for charcoal to melt it. The woods grew back. The woods always grow back.",
    "Foreman: Funny thing about the old furnace hands. They never worked nights. Never said why.",
  ] },
  { title: "Fire tower, last entry", lines: [
    "Watcher: Up in the tower again. On a clear day you can see Philadelphia one way and Atlantic City the other.",
    "Watcher: Tonight there's a light between them. Low. It isn't a town. It moves when I move.",
    "Watcher: I'm coming down now. I'm coming down now. The ladder has a lot of rungs tonight.",
  ] },
  { title: "Nineteen-oh-nine", lines: [
    "Narrator: In one week of January 1909, hundreds of people said they heard it and saw the tracks.",
    "Narrator: Hoofprints went over rooftops. A trail stopped at a wall and began again on the other side of it.",
    "Narrator: Schools closed. Mills shut. Posses went out. The pines kept every secret they had.",
  ] },
];

/** A placeholder tape for a region without one written: its section's name and fact, in the usual voices. */
function placeholder(g: Region, k: number): Tape {
  const s = sections(g)[Math.min(k, SECTIONS - 2)]!;
  return { title: `${s.name}, unmarked tape`, placeholder: true, lines: [
    `You: Rolling. This is ${s.name}.`,
    `Narrator: ${s.lore}`,
    "Gary: Write that down. Somebody write that down.",
  ] };
}

const written = (g: Region): Tape[] => g.biome === "pine-barrens" ? PINE : TAPES[g.id] ?? [];

/** The tapes the story bible writes (content/story.json): each built beat with a `tape`, by "region:section", in the
 * bible's order. The unmarked tapes of that section play them, one each, in place of their placeholders. */
const TOLD = new Map<string, Tape[]>();
for (const a of Story(story).arcs) for (const b of a.beats) {
  const m = /^section:(\d+):(\d+)$/.exec(b.at);
  if (!b.tape || b.status !== "built" || !m) continue;
  let list = TOLD.get(`${m[1]}:${m[2]}`);
  if (!list) TOLD.set(`${m[1]}:${m[2]}`, list = []);
  list.push(b.tape);
}

/** The tape a tape place plays: a story beat's or a pack's, else the region's written one by number, else the
 * placeholder for its section. */
export function tapeOf(p: Poi): Tape {
  if (p.play) return p.play;
  const g = REGIONS[p.n - 1]!;
  return written(g)[p.tape ?? 0] ?? placeholder(g, p.k);
}

// --- placement -----------------------------------------------------------------------------------------------------
/** A lodge's name on the map, by what it looks like from outside. */
const FRONT_NAME = { cellar: "Boarded root cellar", blind: "Hunting blind", well: "Old well" } as const;
const KINDS: PoiKind[] = ["tape", "fire", "landmark", "fire", "tape", "landmark", "fire"];
const NOUNS = ["lookout", "old marker", "ruin", "overlook", "signpost", "standing stone"];
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

function place(g: Region): Poi[] {
  const tr = TRAILS.get(g.n);
  if (!tr) return [];
  const rnd = mulberry32(g.n * 7919 + 17);
  const mine: { x: number; z: number }[] = [];
  /** Open, dry ground of this region, in a section, away from every stone, and 120 m from the places so far. */
  const ok = (x: number, z: number) => ownerAt(x, z) === g.n && dry(WORLD, x, z, 0.8) && bandAt(x, z) > 0
    && tr.stones.every((s) => far(s, { x, z }) >= NO_STONE) && mine.every((q) => far(q, { x, z }) >= MIN_GAP);
  // Anchors: one near each section's stone, a little off the path, on the way out of the stone's own band.
  for (let k = 0; k < SECTIONS - 1; k++) {
    const s = tr.stones[k]!;
    const spots: { x: number; z: number }[] = [];
    for (let a = 0; a < 16; a++) for (const d of [NO_STONE + 6, NO_STONE + 30]) {
      const ang = rnd() * Math.PI * 2;
      spots.push({ x: s.x + Math.cos(ang) * d, z: s.z + Math.sin(ang) * d });
    }
    const spot = spots.find((q) => bandAt(q.x, q.z) === k + 1 && ok(q.x, q.z));
    if (spot) mine.push(spot);
  }
  // The rest: each square of open ground that has none yet gets one, from the hash of the square.
  const cols = Math.ceil((GRID.w * CELL) / SQUARE), rows = Math.ceil((GRID.h * CELL) / SQUARE);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x0 = c * SQUARE, z0 = r * SQUARE;
    if (mine.some((q) => q.x >= x0 && q.x < x0 + SQUARE && q.z >= z0 && q.z < z0 + SQUARE)) continue;
    const roll = mulberry32((g.n * 131 + c) * 977 + r * 7 + 3);
    const inner = SQUARE - 2 * MARGIN;
    for (let tries = 0; tries < 40; tries++) {
      const x = x0 + MARGIN + roll() * inner, z = z0 + MARGIN + roll() * inner;
      if (ok(x, z)) { mine.push({ x, z }); break; }
    }
  }
  // Order them along the trail (section, then north to south), and deal the kinds out.
  const placed = mine.map((q) => ({ ...q, k: bandAt(q.x, q.z) - 1 })).sort((a, b) => a.k - b.k || a.z - b.z || a.x - b.x);
  let tapes = 0;
  const told = new Map<number, number>(); // how many of each section's story tapes are dealt
  // Two landmarks become sighting boards: the first in the trail's early half, the first in its late half.
  const boards = new Set([1, 6].flatMap((from) => { const i = placed.findIndex((q, at) => q.k >= from && KINDS[at % KINDS.length] === "landmark"); return i < 0 ? [] : [i]; }));
  // Three more become cabins, early, middle and late on the trail: somewhere to sit out the dark between the fires.
  const cabins = new Set([2, 4, 6].flatMap((from) => { const i = placed.findIndex((q, at) => q.k >= from && !boards.has(at) && KINDS[at % KINDS.length] === "landmark"); return i < 0 ? [] : [i]; }));
  // One more, past the trail's middle, becomes a cave mouth (caves.ts, #7564): walk in and you go down underground.
  const cave = placed.findIndex((q, at) => q.k >= 3 && !boards.has(at) && !cabins.has(at) && KINDS[at % KINDS.length] === "landmark");
  // In a region with a secret society, one landmark past the first keeper becomes its lodge (lodges.ts, #7566).
  const society = SOCIETIES.find((s) => s.n === g.n);
  const lodge = society ? placed.findIndex((q, at) => q.k >= 1 && !boards.has(at) && !cabins.has(at) && at !== cave && KINDS[at % KINDS.length] === "landmark") : -1;
  return placed.map((q, i) => {
    const kind = boards.has(i) ? "board" : cabins.has(i) ? "cabin" : i === cave ? "cave" : i === lodge ? "lodge" : KINDS[i % KINDS.length]!, x = Math.round(q.x * 10) / 10, z = Math.round(q.z * 10) / 10, s = sections(g)[Math.min(q.k, SECTIONS - 2)]!;
    const noun = NOUNS[Math.floor(rnd() * NOUNS.length)]!;
    const p: Poi = { id: `${g.n}.${Math.round(x)}.${Math.round(z)}`, n: g.n, kind, x, z, k: q.k, name: "" };
    if (kind === "tape") {
      p.tape = tapes++;
      const i = told.get(q.k) ?? 0, beat = written(g)[p.tape] ? undefined : TOLD.get(`${g.n}:${q.k}`)?.[i];
      if (beat) { p.play = beat; told.set(q.k, i + 1); }
    }
    p.name = kind === "fire" ? `Campfire, ${s.name}` : kind === "cabin" ? `Old cabin, ${s.name}` : kind === "cave" ? `Cave mouth, ${s.name}` : kind === "lodge" ? `${FRONT_NAME[society!.front]}, ${s.name}` : kind === "board" ? `Sighting board, ${s.name}` : kind === "landmark" ? `${s.name} ${noun}` : tapeOf(p).title;
    return p;
  });
}

/** Every region's places, by region number. */
export const POIS = new Map<number, Poi[]>(REGIONS.filter(hasTrail).map((g) => [g.n, place(g)]));
export const ALL: Poi[] = [...POIS.values()].flat();
const BY_ID = new Map(ALL.map((p) => [p.id, p]));
export const poiById = (id: string) => BY_ID.get(id);

// --- a pack's island (src/packs.ts, #4406) ---------------------------------------------------------------------------
/** The region number an island's places carry. No continent region is 0, so the continent's views never draw them. */
export const ISLE_N = 0;
const ISLES = new Map<string, Poi[]>();
/** A pack's poi.json places on its island's own map (world.ts onIsland). Their ids are the pack's and their order in
 *  poi.json, and saves keep them: add new places at the end. */
export function islePlaces(pack: Pick<Pack, "id" | "places">): Poi[] {
  let out = ISLES.get(pack.id);
  if (!out) {
    let tapes = 0;
    out = pack.places.map((s, i) => ({ id: `${pack.id}.${i}`, n: ISLE_N, kind: s.kind, name: s.name, ...onIsland(s.at), k: 0, ...(s.tape ? { tape: tapes++, play: s.tape } : {}) }));
    ISLES.set(pack.id, out);
  }
  return out;
}
/** How near a pack's lair (its cave mouth) you walk before its fight starts. */
export const LAIR_R = 7;
/** Where a pack's lair opens on its island: the poi.json place its pack.json `lair` names. */
export const isleLair = (pack: Pick<Pack, "id" | "places" | "lair">) => islePlaces(pack).find((q) => q.name === pack.lair.place);

// --- walking up to them --------------------------------------------------------------------------------------------
/**
 * The tapes and fires you have just walked up to: those within REACH that `reached` didn't hold. `reached` is
 * the ones you are standing at, kept by the caller so a fire rests you once per visit, not once per step; a place
 * leaves it when you are more than twice REACH away. `near`: the places to look at, by default the region's you stand in.
 */
export function arrive(me: { x: number; z: number }, reached: Set<string>, near: readonly Poi[] = POIS.get(ownerAt(me.x, me.z)) ?? []): Poi[] {
  const out: Poi[] = [];
  for (const p of near) {
    if (p.kind === "landmark") continue;
    const d = far(me, p);
    if (d < REACH && !reached.has(p.id)) { reached.add(p.id); out.push(p); }
    else if (d > REACH * 2) reached.delete(p.id);
  }
  return out;
}

/** What the journey remembers of the places: tapes watched, fires lit, landmarks seen (place ids), contracts taken. */
export type Log = Pick<Journey, "found" | "fires" | "sights" | "hunts">;

/** Marks a tape found. True the first time. */
export function findTape(j: Log, p: Poi): boolean { return add(j.found, p.id); }
/** Lights a fire (or rests at it again). True the first time. */
export function lightFire(j: Log, p: Poi): boolean { return add(j.fires, p.id); }
/** Marks a landmark seen. True the first time. */
export function sight(j: Log, p: Poi): boolean { return add(j.sights, p.id); }
function add(list: string[], id: string) { if (list.includes(id)) return false; list.push(id); return true; }

/** The tapes found in region n, in the order of the region's tapes. */
export const tapesFound = (j: Log, n: number): Poi[] => (POIS.get(n) ?? []).filter((p) => p.kind === "tape" && j.found.includes(p.id));

/** The tapes found on a pack's island, in poi.json's order: the journal's page for it. */
export const isleTapesFound = (j: Log, pack: Pick<Pack, "id" | "places">): Poi[] => islePlaces(pack).filter((p) => p.kind === "tape" && j.found.includes(p.id));

/** Where you land when you travel to a lit fire: a few metres beside it; undefined when it isn't a lit fire. */
export function fireSpot(j: Log, id: string): { x: number; z: number; n: number } | undefined {
  const p = BY_ID.get(id);
  return p && p.kind === "fire" && j.fires.includes(id) ? { x: p.x + 2, z: p.z, n: p.n } : undefined;
}

/** A small number from a string: the same every time, different from one id to the next. */
export const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
/** Which way a place faces, from its id: the turn poi-view gives it, and a town its door (towns.ts). */
export const yawOf = (id: string) => (hash(id) % 628) / 100;

/** A cabin's walls, metres: CABIN.w along its own x, CABIN.d along its own z (the door's side is +z), CABIN.h high. */
export const CABIN = { w: 5, d: 4, h: 2.6 };
const BODY = 0.4; // metres: how close you come to a wall
/** Inside a cabin's walls (or closer to them than your body allows) at (x, z)? Its door bars from inside, so walls are walls. */
export function inWalls(x: number, z: number): boolean {
  for (const p of POIS.get(ownerAt(x, z)) ?? []) {
    if (p.kind !== "cabin") continue;
    const dx = x - p.x, dz = z - p.z;
    if (dx * dx + dz * dz > 16) continue; // the far corner is 3.2 m out, and a body's width past it
    // Back into the cabin's own frame: poi-view turns it by yawOf about +y.
    const a = yawOf(p.id), c = Math.cos(a), s = Math.sin(a), lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < CABIN.w / 2 + BODY && Math.abs(lz) < CABIN.d / 2 + BODY) return true;
  }
  return false;
}

/** Somewhere the night can't come: a lit fire's light, a cabin, or the ring round a region's arena. */
export interface Shelter { id: string; x: number; z: number }
/** The shelter you stand in, if any: a lit campfire's light, a cabin (lit or not), or the arena's ring (#3779). */
export function shelterAt(j: Log | null, me: { x: number; z: number }): Shelter | undefined {
  if (!j) return undefined;
  const n = ownerAt(me.x, me.z), g = REGIONS.find((r) => r.n === n);
  for (const p of POIS.get(n) ?? []) if (far(me, p) < SHELTER_R && (p.kind === "cabin" || (p.kind === "fire" && j.fires.includes(p.id)))) return p;
  const a = g && g.tier === "playable" ? arenaOf(g) : undefined;
  return a && far(me, a) < SHELTER_R ? { id: `arena:${n}`, x: a.x, z: a.z } : undefined;
}

/** The places in view of the map: found tapes, lit fires, seen landmarks and taken contracts marked bright; the rest dim. */
export const marked = (j: Log | null, p: Poi): boolean =>
  !!j && (p.kind === "board" ? j.hunts?.[p.id] !== undefined : (p.kind === "tape" ? j.found : p.kind === "fire" ? j.fires : j.sights).includes(p.id));
