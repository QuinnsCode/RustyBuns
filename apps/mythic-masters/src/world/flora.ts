// What grows on the open world, near you and far: trees, scrub, ferns, flowers and rocks for each biome from
// Skate Tech Park's scenery set (its Blender-built pines, oaks, aspens, sequoias, palms, joshua trees, saguaros,
// sage, ferns, flowers, stumps and rocks; none of its park kit), plus grass, mushrooms, fallen logs and reeds
// made here. Each kind is one instanced mesh; the spots come from a hash of a 5 m grid, so the same ground
// always grows the same plants, and only the patch around you is planted. Past that, the forest goes on as
// flat cards, two crossed silhouettes a tree, out to a kilometre and more. Every plant leans in the wind, and
// no two are quite the same colour.
//
// Each playable biome also grows four native plants made in Blender from a spec (`flora/<id>.json`, `bun run flora`):
// pitch pine and pitcher plants in the Pine Barrens, bald cypress and palmetto on the bayou, and so on. Those come as
// a near model with every leaf and a far one with fewer, bigger leaves, swapped at the budget's `lod` (PLANT_BUDGET), and they keep their own
// smooth normals (leaves facing out of the crown) instead of the scenery set's facets.
//
// Where things grow follows the ground: nothing on the beach but reeds at the water's edge, no trees above the
// treeline and nothing but rock higher still, rock on the steep faces, glades in every forest where the trees
// stand back and the flowers come in, and the woods themselves in groves with open ground between.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Biome, Region } from "../regions.ts";
import { sceneryKinds } from "@rustybuns/models/scenery";
import { clamp01, mulberry32 } from "@rustybuns/util";
import { riverLine, type World } from "./world.ts";
import { crag, stony } from "./stony.ts";
import { coldAt, inView } from "./landform.ts";
import { canalside } from "./props.ts";
import type { Quality } from "@rustybuns/util/quality";
import { Culled } from "./cull.ts";
import { gltfOf } from "../baked.ts";
import { flat } from "@rustybuns/rig/model";
// Shared with Skate Tech Park rather than copied: Vite serves it from there and bundles it into this app.
import sceneryUrl from "../../../skate-tech-park/public/models/scenery-mid.glb?url";

/** The scenery set's kinds, then the ones made here. */
const SCENERY = ["pine", "aspen", "oak", "sequoia", "palm", "joshua", "saguaro", "snag", "sage", "bush", "fern", "flower", "stump", "rock"] as const;
const MADE = ["grass", "mushroom", "log", "reed", "boulder", "roots"] as const;
/** The native plants grown in Blender, four a biome (the mountains, islands, coasts and highlands since 2026-11-22): public/models/flora/<id>.glb from flora/<id>.json. */
export const GROWN = [
  "pitch-pine", "white-cedar", "blueberry", "pitcher-plant", // Pine Barrens
  "hemlock", "sugar-maple", "paper-birch", "rhododendron", // the eastern forests
  "red-cedar", "bigleaf-maple", "sword-fern", "skunk-cabbage", // the Pacific rainforest
  "white-pine", "tamarack", "red-osier", "cattail", // the Great Lakes
  "prickly-pear", "barrel-cactus", "ocotillo", "agave", // the Southwest desert
  "bald-cypress", "live-oak", "palmetto", "cypress-knees", // the bayou
  "eastern-redcedar", "sumac", "coneflower", "bluestem", // the Ozarks and the plains
  "norway-spruce", "golden-larch", "mountain-pine", "alpenrose", // the mountains, the Alps to the Himalaya
  "coconut-palm", "pandanus", "hibiscus", "ti-plant", // the islands
  "stone-pine", "gorse", "harakeke", "marram", // the coasts
  "scots-pine", "rowan", "heather", "bracken", // the highlands
  "ahuehuete", "ahuejote", // the Valley of Mexico: its great cypress, and the willow of its canals
  "kapok", "cohune-palm", "heliconia", "elephant-ear", // the jungle, the Maya lowlands and the Amazon
] as const;
export const KINDS = [...SCENERY, ...MADE, ...GROWN] as const;
export type Grown = (typeof GROWN)[number];
export const isGrown = (k: Kind): k is Grown => (GROWN as readonly string[]).includes(k);
/** The plants of the regions still to open (the mountains, islands, coasts, highlands and jungle): fetched once the world stands,
 * so the first walkable frame waits only for the plants it can show. */
export const LATER: readonly Grown[] = ["norway-spruce", "golden-larch", "mountain-pine", "alpenrose", "coconut-palm", "pandanus", "hibiscus", "ti-plant", "stone-pine", "gorse", "harakeke", "marram", "scots-pine", "rowan", "heather", "bracken", "ahuehuete", "ahuejote", "kapok", "cohune-palm", "heliconia", "elephant-ear"];
const FIRST: readonly Grown[] = GROWN.filter((k) => !LATER.includes(k));
export type Kind = (typeof KINDS)[number];
export const TALL: ReadonlySet<Kind> = new Set(["pine", "aspen", "oak", "sequoia", "palm", "joshua", "saguaro", "snag", "pitch-pine", "white-cedar", "hemlock",
  "sugar-maple", "paper-birch", "red-cedar", "bigleaf-maple", "white-pine", "tamarack", "bald-cypress", "live-oak", "eastern-redcedar",
  "norway-spruce", "golden-larch", "coconut-palm", "pandanus", "stone-pine", "scots-pine", "rowan", "ahuehuete", "ahuejote", "kapok", "cohune-palm"]);
/** Trees whose far card is a spire (the rest are round). */
const SPIRE: ReadonlySet<Kind> = new Set(["pine", "sequoia", "snag", "white-cedar", "hemlock", "red-cedar", "tamarack", "eastern-redcedar", "norway-spruce", "golden-larch", "ahuejote"]);
/** Trees whose far card is an umbrella: a shallow crown on a tall bare trunk. */
const UMBRELLA: ReadonlySet<Kind> = new Set(["kapok"]);
/** Plants of the water's edge: like reeds, they grow there and nowhere else. */
const WET: ReadonlySet<Kind> = new Set(["reed", "pitcher-plant", "skunk-cabbage", "cattail", "cypress-knees"]);
/** Trees that grow only along the water, within STREAMSIDE metres of a river or a canal (elsewhere the biome's first kind stands). */
const BANKS: ReadonlySet<Kind> = new Set(["white-cedar", "ahuejote"]);
const STREAMSIDE = 14;
/** A river within STREAMSIDE metres of (x, z), looking four ways, or one of Xochimilco's canals. */
export const streamside = (waterAt: (x: number, z: number) => number, x: number, z: number) =>
  canalside(x, z) || [0, 1, 2, 3].some((i) => waterAt(x + Math.cos(i * Math.PI / 2) * STREAMSIDE, z + Math.sin(i * Math.PI / 2) * STREAMSIDE) > 0);
/** Trees that grow crooked, leaning a little off true (the radians at most, each way). */
const CROOKED: Partial<Record<Kind, number>> = { "pitch-pine": 0.3 };
/** How wide a kind stands for its height, beside the usual spread: a pitch pine on poor sand is squat and spreading, not a
 * pole with a tuft on top, and an Atlantic white cedar is a narrow dark spire, not a round crown. */
const GIRTH: Partial<Record<Kind, number>> = { "pitch-pine": 1.4, "white-cedar": 0.55 };
/** Share of the trees along a stream that are its bank kind: the Pine Barrens' streams run through cedar swamp. */
const SWAMP = 0.9;
/** Share of the spots along a stream that the groves would leave empty where the bank kind stands anyway, so the cedars
 * crowd the water as a wall, not a row of strays. */
const WALL = 0.85;
const CAP = 3200;      // instances a kind can show at once, near
const FAR_CAP = 9000;  // far cards a kind can show at once
const GRID = 5;        // metres between candidate spots, near
const FAR_GRID = 13;   // metres between candidate spots, far
export const TREELINE = 46; // game metres: no tree stands higher
export const BARE = 60;     // game metres: nothing but rock and snow above this
export const SNOWLINE = 38; // game metres: trees above this carry snow
const WATER_EDGE = 1.2;     // metres above the water: reeds grow this close to it and little else
const TURF_R = 70;          // metres round you the grass is drawn thick
const TURF_GRID = 1.15;     // metres between grass tufts, there
const TURF_FAR = 190;       // metres round you the grass goes on, thinner, in bigger tufts
const TURF_FAR_GRID = 2.6;  // metres between those tufts
/** The two rings of grass: the thick one round your feet, then the sparse one out to TURF_FAR (each tuft wider and taller,
 * so from a walking camera the ground stays green to the trees, not to a line 70 m off). Rings overlap a few metres. */
const TURF_RINGS = [{ grid: TURF_GRID, r0: 0, r1: TURF_R, salt: 31, size: 1 }, { grid: TURF_FAR_GRID, r0: TURF_R - 6, r1: TURF_FAR, salt: 61, size: 1.7 }] as const;
/** Tufts the grass mesh can hold: each ring's candidate spots, about 4 in 5 of which are ever grass. */
const TURF_CAP = TURF_RINGS.reduce((n, g) => n + Math.ceil((Math.PI * (g.r1 ** 2 - g.r0 ** 2)) / g.grid ** 2 * 0.8), 0);

/** What a quality tier (@rustybuns/util/quality) plants: `reach`, metres round the near patch's centre the plants stand in
 * (past it the tall kinds go on as far cards and the small ones aren't drawn), and `lod`, metres past which a grown plant
 * is drawn with its far model. A phone on low plants a ring half as wide, a quarter of the plants (#3664). */
export const PLANT_BUDGET: Record<Quality, { reach: number; lod: number }> = {
  low: { reach: 110, lod: 35 }, mid: { reach: 1e6, lod: 60 }, high: { reach: 1e6, lod: 60 },
};
/** Metres added to `lod` for a kind whose leaves come right down beside the camera. `lod` runs from the middle of the near
 * patch, and you can be 45 m from that before it moves: without this a palm at your shoulder is its far model. */
const LOD_MORE: Partial<Record<Kind, number>> = { "cohune-palm": 45 };
let budget = PLANT_BUDGET.high;
const reachU = { value: budget.reach };
/** Plants by tier from now on: main.ts sets it once, from the page's quality. */
export function setPlantBudget(q: Quality) { budget = PLANT_BUDGET[q]; reachU.value = budget.reach; }
/** The plant budget the tier set last. */
export const plantBudget = () => budget;
/** Metres the camera moves, and how far it turns (the cosine), before the plants in view are picked again; each plant's
 * bounding sphere is grown by CULL_MARGIN so one picked a few frames ago still covers what is on screen. */
const CULL_MOVE = 2, CULL_TURN = Math.cos((1.5 * Math.PI) / 180), CULL_MARGIN = 4;
/** Per biome: how thickly it grows (0-1), and each kind's share with its height range in metres. */
export type Plant = [kind: Kind, share: number, min: number, max: number];
const B = (density: number, ...kinds: Plant[]) => ({ density, kinds });
export const FLORA: Record<Biome, { density: number; kinds: Plant[] }> = {
  "pine-barrens": B(0.78, ["pitch-pine", 0.41, 3, 8], ["white-cedar", 0.1, 9, 15], ["blueberry", 0.2, 1, 2], ["sword-fern", 0.08, 0.6, 1.1], ["pitcher-plant", 0.04, 0.3, 0.6], ["snag", 0.08, 3, 8], ["flower", 0.04, 0.3, 0.6], ["mushroom", 0.03, 0.12, 0.3], ["log", 0.04, 2.5, 5], ["reed", 0.02, 1.2, 2]),
  forest: B(0.7, ["hemlock", 0.2, 12, 22], ["sugar-maple", 0.2, 12, 20], ["paper-birch", 0.12, 9, 16], ["rhododendron", 0.14, 2, 4], ["bigleaf-maple", 0.05, 8, 15], ["sword-fern", 0.12, 0.6, 1.2], ["stump", 0.02, 0.4, 0.8], ["rock", 0.05, 0.5, 1.6], ["mushroom", 0.05, 0.12, 0.35], ["log", 0.05, 3, 6]),
  rainforest: B(0.85, ["red-cedar", 0.26, 22, 40], ["bigleaf-maple", 0.14, 14, 22], ["sword-fern", 0.37, 0.8, 2], ["skunk-cabbage", 0.05, 0.5, 1], ["stump", 0.03, 0.5, 1], ["rock", 0.03, 0.6, 1.8], ["mushroom", 0.06, 0.15, 0.4], ["log", 0.06, 4, 9]),
  lake: B(0.5, ["white-pine", 0.22, 14, 26], ["tamarack", 0.12, 9, 15], ["red-osier", 0.16, 1.5, 2.6], ["cattail", 0.12, 1.6, 2.6], ["paper-birch", 0.08, 9, 15], ["flower", 0.12, 0.3, 0.6], ["rock", 0.1, 0.5, 1.6], ["reed", 0.06, 1.4, 2.4]),
  desert: B(0.22, ["prickly-pear", 0.18, 0.8, 1.6], ["barrel-cactus", 0.08, 0.6, 1.3], ["ocotillo", 0.07, 3, 5.5], ["agave", 0.14, 0.6, 1.2], ["saguaro", 0.06, 4, 9], ["joshua", 0.06, 3, 6], ["sage", 0.2, 0.5, 1.1], ["rock", 0.15, 0.4, 2.2], ["snag", 0.02, 2, 4], ["boulder", 0.03, 2.5, 6]),
  swamp: B(0.65, ["bald-cypress", 0.22, 14, 24], ["live-oak", 0.07, 9, 14], ["palmetto", 0.22, 1, 2], ["cypress-knees", 0.06, 0.4, 0.9], ["snag", 0.08, 5, 10], ["sword-fern", 0.1, 0.8, 1.6], ["flower", 0.04, 0.3, 0.6], ["reed", 0.12, 1.6, 2.6], ["mushroom", 0.02, 0.15, 0.4], ["log", 0.04, 3, 6]),
  plains: B(0.3, ["eastern-redcedar", 0.1, 5, 11], ["sumac", 0.1, 2, 4], ["coneflower", 0.26, 0.6, 1.1], ["bluestem", 0.22, 1.1, 2], ["flower", 0.12, 0.3, 0.6], ["sage", 0.1, 0.4, 0.9], ["sugar-maple", 0.04, 8, 14], ["rock", 0.06, 0.4, 1.2]),
  highlands: B(0.45, ["scots-pine", 0.14, 10, 20], ["rowan", 0.06, 5, 9], ["heather", 0.3, 0.3, 0.6], ["bracken", 0.14, 0.7, 1.3], ["rock", 0.21, 0.5, 2.5], ["flower", 0.06, 0.3, 0.5], ["snag", 0.04, 3, 6], ["boulder", 0.05, 2.5, 7]),
  // the high basin: maguey and prickly pear on the dry slopes, ahuehuetes (Mexico's own cypress), willows along the canals, tule reeds by the water, pines above
  valley: B(0.42, ["agave", 0.3, 1.1, 2.6], ["prickly-pear", 0.2, 1.4, 3], ["ahuehuete", 0.05, 14, 24], ["ahuejote", 0.01, 9, 14], ["white-pine", 0.03, 9, 16], ["live-oak", 0.06, 5, 9], ["flower", 0.12, 0.3, 0.7], ["cattail", 0.06, 1.6, 2.6], ["rock", 0.13, 0.4, 1.8], ["boulder", 0.05, 2, 6]),
  jungle: B(0.85, ["cohune-palm", 0.24, 8, 14], ["kapok", 0.1, 24, 38], ["heliconia", 0.22, 1.6, 3], ["elephant-ear", 0.2, 0.9, 1.7], ["sword-fern", 0.14, 0.8, 1.7], ["flower", 0.04, 0.3, 0.7], ["mushroom", 0.03, 0.15, 0.4], ["log", 0.03, 3, 7]),
  island: B(0.5, ["coconut-palm", 0.28, 7, 14], ["pandanus", 0.12, 3, 7], ["hibiscus", 0.14, 1.2, 2.6], ["ti-plant", 0.1, 1.2, 2.4], ["bush", 0.08, 0.8, 1.5], ["flower", 0.12, 0.3, 0.6], ["rock", 0.1, 0.5, 1.8], ["reed", 0.06, 1.2, 2]),
  mountains: B(0.5, ["norway-spruce", 0.22, 14, 28], ["golden-larch", 0.08, 10, 20], ["mountain-pine", 0.1, 1.2, 2.4], ["alpenrose", 0.08, 0.5, 1], ["scots-pine", 0.05, 6, 14], ["rock", 0.29, 0.6, 3], ["snag", 0.06, 3, 7], ["sage", 0.06, 0.3, 0.7], ["boulder", 0.06, 3, 9]),
  river: B(0.55, ["live-oak", 0.22, 7, 13], ["bush", 0.22, 0.8, 1.6], ["fern", 0.16, 0.6, 1.2], ["flower", 0.16, 0.3, 0.6], ["palm", 0.08, 6, 10], ["reed", 0.16, 1.4, 2.4]),
  coast: B(0.45, ["stone-pine", 0.15, 8, 16], ["scots-pine", 0.07, 6, 13], ["gorse", 0.16, 0.8, 1.6], ["harakeke", 0.1, 1.2, 2.2], ["marram", 0.15, 0.6, 1.1], ["rock", 0.22, 0.6, 2.4], ["reed", 0.05, 1, 1.8], ["sage", 0.06, 0.4, 0.8], ["boulder", 0.04, 2, 6]),
  savanna: B(0.3, ["live-oak", 0.12, 5, 9], ["sage", 0.4, 0.5, 1], ["rock", 0.2, 0.5, 1.6], ["joshua", 0.08, 3, 5], ["flower", 0.2, 0.3, 0.5]),
  tundra: B(0.22, ["rock", 0.46, 0.4, 1.8], ["sage", 0.3, 0.2, 0.5], ["flower", 0.19, 0.15, 0.35], ["boulder", 0.05, 2, 5]),
  steppe: B(0.28, ["sage", 0.5, 0.3, 0.8], ["flower", 0.3, 0.2, 0.5], ["rock", 0.2, 0.4, 1.4]),
};
/** Per biome: the grass. How much of the ground it covers (0-1), its colour and its height in metres, and `clump` (0-1,
 * default CLUMP) how much it gathers into tussocks with bare ground between instead of an even carpet. `scrub`: the ground
 * is low leafy shrubs (huckleberry, low blueberry, scrub oak) in place of grass blades, each tuft a wide knee-high mound. */
export const TURF: Record<Biome, { cover: number; colour: number; height: number; clump?: number; scrub?: boolean }> = {
  "pine-barrens": { cover: 1, colour: 0x7c7442, height: 0.9, clump: 0.25, scrub: true }, forest: { cover: 0.55, colour: 0x5f8a3c, height: 0.4 }, rainforest: { cover: 0.6, colour: 0x4d8040, height: 0.5 },
  lake: { cover: 0.7, colour: 0x7a9a48, height: 0.4 }, desert: { cover: 0.12, colour: 0xc0a868, height: 0.3, clump: 1 }, swamp: { cover: 0.75, colour: 0x6a8a3a, height: 0.6 },
  plains: { cover: 0.9, colour: 0x9ab050, height: 0.55 }, highlands: { cover: 0.6, colour: 0x8a9a50, height: 0.3 }, valley: { cover: 0.6, colour: 0xb0a058, height: 0.45, clump: 0.6 }, jungle: { cover: 0.5, colour: 0x4f8a3a, height: 0.6 },
  island: { cover: 0.5, colour: 0x8ab058, height: 0.35 }, mountains: { cover: 0.35, colour: 0x8a9460, height: 0.22, clump: 0.7 }, river: { cover: 0.8, colour: 0x80a850, height: 0.5 },
  coast: { cover: 0.55, colour: 0xa0a868, height: 0.4 }, savanna: { cover: 0.85, colour: 0xc0b060, height: 0.7 }, tundra: { cover: 0.5, colour: 0x98a080, height: 0.15 }, steppe: { cover: 0.85, colour: 0xb0a860, height: 0.4 },
};

function hash(x: number, y: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Groves and the open ground between: a slow wave over the ground, 0 to 1. */
export const grove = (x: number, z: number) => 0.5 + 0.28 * Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.013) + 0.22 * Math.sin((x + z) * 0.027 + 2) * Math.cos((x - z) * 0.021);
/** Glades: another wave, longer; above GLADE the trees stand back and the flowers and grass come in. */
export const glade = (x: number, z: number) => 0.5 + 0.3 * Math.sin(x * 0.0071 + 0.4) * Math.sin(z * 0.0083 + 1.1) + 0.2 * Math.cos((x - z) * 0.0137 + 3);
export const GLADE = 0.74;
/** How much a biome's grass clumps when its sheet doesn't say: a little, so a meadow stays a meadow. */
export const CLUMP = 0.3;
const CLUMP_CELL = 3.5; // metres across a tussock patch
/** Tussocks: a smooth bump field a few metres across, 0 to 1, high in a patch's middle and low on the bare ground between. */
export function tussock(x: number, z: number): number {
  const u = x / CLUMP_CELL, v = z / CLUMP_CELL, gx = Math.floor(u), gz = Math.floor(v), s = (k: number) => k * k * (3 - 2 * k);
  const fx = s(u - gx), fz = s(v - gz), at = (i: number, j: number) => hash(gx + i, gz + j, 41);
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fz) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fz;
}
/** A tuft's chance at (x, z) and how big it grows there, with the biome's clumping: in a patch the grass is thick and tall,
 * between patches sparse and short, and the bare ground shows. Clump 0 is the even carpet (chance 1, size 1). */
export function clumped(clump: number, x: number, z: number): { chance: number; size: number } {
  const c = tussock(x, z), patch = Math.min(1, Math.max(0, (c - 0.32) / 0.36));
  return { chance: 1 - clump + clump * patch * 1.6, size: 1 - clump * 0.35 + clump * 0.7 * patch };
}
/** How much of the ground at (x, z) the biome's grass covers, 0 to 1: what scatterTurf lays and the ground is tinted by. */
/** Scrub barely thins between the groves: under the pines and between them it is the same knee-high carpet. */
export const turfAt = (biome: Biome, x: number, z: number) => Math.min(1, TURF[biome].cover * (glade(x, z) > GLADE ? 1.3 : 1) * (TURF[biome].scrub ? 0.85 + 0.3 * grove(x + 37, z - 51) : 0.5 + 0.7 * grove(x + 37, z - 51)));

export interface Flora {
  group: THREE.Group;
  /** The near plants, one instanced mesh a kind. */
  meshes: Map<Kind, THREE.InstancedMesh>;
  /** The grown plants past PLANT_BUDGET's `lod`: their far models, one instanced mesh a kind. */
  lo: Map<Kind, THREE.InstancedMesh>;
  /** The far cards, one instanced mesh a tall kind. */
  cards: Map<Kind, THREE.InstancedMesh>;
  /** The grass round your feet, then the low scrub that takes its place where a biome's turf is `scrub`: a leafy mound
   * in the near ring and a cheaper one in the far ring (TURF_MESH picks which). Empty until the scenery set loads. */
  turf: THREE.InstancedMesh[];
  /** The far forest's next laying, row by row (scatterFar), until it is copied into `cards` at once. */
  farJob: { cx: number; cz: number; gz: number; counts: Map<Kind, number>; mats: Map<Kind, Float32Array>; cols: Map<Kind, Float32Array> } | null;
  /** The grass's next laying, row by row (scatterTurf), until it is copied into `turf` at once. */
  turfJob: { cx: number; cz: number; ring: number; gz: number; ns: number[]; mats: Float32Array[]; cols: Float32Array[] } | null;
  /** Near plants, far cards and grass tufts planted now. */
  spots: number; far: number; tufts: number;
  /** Near plants and far cards in the camera's view at the last pick: what the GPU is handed (src/world/cull.ts). */
  shown: number;
  /** Each near plant's and far card's mesh, with everything planted in it, picked down to what is in view before each render. */
  culled: Map<THREE.InstancedMesh, Culled>;
  /** Ground something huge has trodden (chase-view.ts): no tree is planted there again. The last `TRODDEN`. */
  trodden: { x: number; z: number; r: number }[];
  /** Where you stand: a plant between the camera and you is cut away so it never hides you. */
  you: THREE.Vector3;
  /** Where the near plants are centred (x, z) and how far they reach (z): a far card inside that ring is hidden. */
  near: THREE.Vector3;
  /** Moves the wind: `t` seconds, `wind` 0 to 1. */
  tick(t: number, wind: number): void;
}
const SIGHTLINE = 4; // metres either side of the camera's line to you kept clear
const sightU = { value: SIGHTLINE };
/** Keeps the plants `wide` metres either side of the camera's line to `f.you` out of the picture; no number, the walk's own. */
export const clearSight = (wide = SIGHTLINE) => { sightU.value = wide; };

/** The scenery set's plants, one geometry per kind (vertex-coloured, standing on its foot at 1 m tall), loaded once
 * and shared by the open world and the arenas' set dressing; empty when the set can't load. */
let sceneryP: Promise<Map<Kind, THREE.BufferGeometry>> | null = null;
export function scenery(): Promise<Map<Kind, THREE.BufferGeometry>> {
  return sceneryP ??= new GLTFLoader().loadAsync(sceneryUrl).then((gltf) => {
    // Only the plants: the park's own things (cairns, signs, tents) stay in the park.
    const out = new Map<Kind, THREE.BufferGeometry>();
    for (const [kind, geo] of sceneryKinds(gltf.scene, SCENERY)) {
      // The set is toy-sized for a fingerboard: stand each kind on its foot at 1 m tall, and size it per plant.
      geo.computeBoundingBox();
      const bb = geo.boundingBox!, h = Math.max(0.01, bb.max.y - bb.min.y);
      geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2).scale(1 / h, 1 / h, 1 / h);
      out.set(kind, geo);
    }
    return out;
  }).catch(() => new Map());
}

/** The grown plants: near and far geometry a kind, stood on its foot at 1 m tall (both by the near model's height),
 * with their own normals and baked colours. Loaded once, shared by the open world and the arenas. */
type GrownGeo = { near: THREE.BufferGeometry; far: THREE.BufferGeometry };
const grownOne = new Map<Grown, Promise<GrownGeo | null>>();
/** `ids` (the ones the world shows from the start, by default), each loaded once and kept. */
export async function grown(ids: readonly Grown[] = FIRST): Promise<Map<Kind, GrownGeo>> {
  const out = new Map<Kind, GrownGeo>();
  await Promise.all(ids.map(async (id) => {
    let p = grownOne.get(id);
    if (!p) { p = loadGrown(id); grownOne.set(id, p); }
    const g = await p;
    if (g) out.set(id, g);
  }));
  return out;
}
/** A mesh's shape in world space as plain floats: a baked copy's (baked.ts) positions are 16-bit integers scaled by
 *  its node, so moving them as they are would clip past ±1. Only what a plant draws with is kept. */
function worldFloats(o: THREE.Mesh): THREE.BufferGeometry {
  const src = o.geometry, g = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "color"] as const) { const a = src.getAttribute(k); if (a) g.setAttribute(k, flat(a)); }
  if (src.index) g.setIndex(src.index.clone());
  return g.applyMatrix4(o.matrixWorld);
}
async function loadGrown(id: Grown): Promise<GrownGeo | null> {
  const gltf = await gltfOf(`models/flora/${id}.glb`).catch(() => null);
  return gltf && grownGeo(gltf.scene, id);
}
/** A plant's near and far shapes out of its GLB's scene (meshes `id` and `id-lo`), 1 m tall on their foot. */
export function grownGeo(scene: THREE.Object3D, id: string): GrownGeo | null {
  const byName = new Map<string, THREE.BufferGeometry>();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o instanceof THREE.Mesh) byName.set(o.name, worldFloats(o)); });
  const near = byName.get(id), far = byName.get(`${id}-lo`) ?? near;
  if (!near || !far) return null;
  near.computeBoundingBox();
  const bb = near.boundingBox!, h = Math.max(0.01, bb.max.y - bb.min.y);
  for (const g of new Set([near, far])) {
    g.translate(0, -bb.min.y, 0).scale(1 / h, 1 / h, 1 / h);
  }
  return { near, far };
}

/** A plain material for a grown plant standing still (the arenas): its baked colours, both sides of every leaf, and
 * the leaf normals kept facing out of the crown on the back face too. */
export function grownMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal *= faceDirection;"); };
  m.customProgramCacheKey = () => "grown-still";
  return m;
}

// --- the plants made here: triangles with vertex colours, 1 m tall on their foot like the set's ------------------------
function coloured(pos: number[], col: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const tri = (pos: number[], col: number[], a: number[], b: number[], c: number[], ca: number[], cb: number[], cc: number[]) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); };
/** `blades` tapering blades round the foot, leaning out, `width` wide at the base, `dark` at the root to `light` at the tip. */
function tuft(blades: number, width: number, dark: number[], light: number[], lean = 0.25): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + 0.3, dx = Math.cos(a), dz = Math.sin(a), px = -dz * width / 2, pz = dx * width / 2, lx = dx * lean, lz = dz * lean;
    const foot = [dx * 0.05, 0, dz * 0.05];
    tri(pos, col, [foot[0]! - px, 0, foot[2]! - pz], [foot[0]! + px, 0, foot[2]! + pz], [foot[0]! + lx, 1, foot[2]! + lz], dark, dark, light);
  }
  return coloured(pos, col);
}
/** A low leafy shrub mound, 1 wide and 1 tall on its foot: small oval leaves over a lumpy dome, each turned out from its
 * middle so the mound shows leaf faces from the side, olive and dull green with red-brown ones mixed in (huckleberry and
 * scrub oak turn early), dark low and inside, a few bare stems from the foot. */
function scrub(leaves: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], r = mulberry32(7);
  const olive = [0.3, 0.34, 0.17], dull = [0.24, 0.3, 0.16], rust = [0.44, 0.22, 0.12], dark = [0.08, 0.08, 0.05], stem = [0.22, 0.14, 0.1];
  for (let s = 0; s < 6; s++) { // stems
    const t = (s / 6) * Math.PI * 2 + r(), w = 0.012;
    tri(pos, col, [-w, 0, 0], [w, 0, 0], [Math.cos(t) * 0.28, 0.75, Math.sin(t) * 0.28], dark, dark, stem);
  }
  // fewer leaves, each bigger, so the far mound covers as much; near, the scrub oak's and huckleberry's leaves are small
  const big = Math.sqrt(40 / leaves) * (leaves >= SCRUB_LEAVES[0] ? 0.78 : 1);
  for (let l = 0; l < leaves; l++) {
    const a = r() * Math.PI * 2, e = Math.asin(0.15 + 0.85 * r()), lump = 0.8 + 0.3 * Math.sin(a * 3 + 1.7);
    const ox = Math.cos(a) * Math.cos(e), oy = Math.sin(e), oz = Math.sin(a) * Math.cos(e), k = (0.75 + 0.25 * r()) * lump;
    const x = ox * 0.5 * k, y = 0.12 + oy * 0.88 * k, z = oz * 0.5 * k;
    // the leaf lies across the outward direction: one axis round the dome, one up its side
    const ux = -Math.sin(a), uz = Math.cos(a), vx = -ox * oy, vy = Math.cos(e) ** 2, vz = -oz * oy, spin = r() * Math.PI;
    const len = (0.15 + 0.07 * r()) * big, w = len * 0.5, cs = Math.cos(spin), sn = Math.sin(spin);
    const dx = (ux * cs + vx * sn) * len / 2, dy = (vy * sn) * len / 2, dz = (uz * cs + vz * sn) * len / 2;
    const px = (-ux * sn + vx * cs) * w / 2, py = (vy * cs) * w / 2, pz = (-uz * sn + vz * cs) * w / 2;
    const c = r() < 0.28 ? rust : r() < 0.5 ? dull : olive, lit = c.map((v) => v * (0.7 + 0.6 * y)), low = dark.map((v, i) => v + (lit[i]! - v) * 0.55);
    const base = [x - dx, y - dy, z - dz], tip = [x + dx + ox * 0.03, y + dy + 0.03, z + dz + oz * 0.03], m1 = [x + px, y + py, z + pz], m2 = [x - px, y - py, z - pz];
    tri(pos, col, base, m1, tip, low, lit, lit); tri(pos, col, base, tip, m2, low, lit, lit);
  }
  return coloured(pos, col);
}
/** Leaves on a scrub mound in the near grass ring and in the far one (about 2 triangles a leaf). */
const SCRUB_LEAVES = [40, 7] as const;
/** A cap on a stem. */
function mushroom(): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(0.1, 0.13, 0.55, 6), cap = new THREE.SphereGeometry(0.42, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  stem.translate(0, 0.275, 0); cap.scale(1, 0.85, 1); cap.translate(0, 0.52, 0);
  const paint = (g: THREE.BufferGeometry, c: number[]) => { const n = g.attributes.position!.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g.toNonIndexed(); };
  const g = mergeGeometries([paint(stem, [0.86, 0.8, 0.66]), paint(cap, [0.62, 0.3, 0.18])])!;
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "color") g.deleteAttribute(k);
  g.computeVertexNormals();
  return g;
}
/** A stone 1 m tall over the ground and a third of that under it, so it sits into a slope; `wide` for its height: broken faces in flat beds, dark and damp at the ground, paler on
 * the shoulders, lichen on the side away from the sun and moss in the shelves. Every face has its own shade. */
function rock(seed: number, wide: number, detail: number): THREE.BufferGeometry {
  const g = crag(seed, detail).toNonIndexed(), p = g.getAttribute("position"), rnd = mulberry32(seed + 1), pos: number[] = [], col: number[] = [];
  const at = (i: number) => {
    const y = Math.max(-0.48, p.getY(i)), bed = Math.round(y * 4) / 4; // pulled toward its bed, so it breaks in steps
    return [p.getX(i) * wide * 0.7, (y + (bed - y) * 0.45 + 0.08) / 1.1, p.getZ(i) * wide * 0.56];
  };
  for (let i = 0; i < p.count; i += 3) {
    const c = [at(i), at(i + 1), at(i + 2)], u = c[1]!.map((v, k) => v - c[0]![k]!), w = c[2]!.map((v, k) => v - c[0]![k]!);
    const nx = u[1]! * w[2]! - u[2]! * w[1]!, ny = u[2]! * w[0]! - u[0]! * w[2]!, nz = u[0]! * w[1]! - u[1]! * w[0]!, up = ny / (Math.hypot(nx, ny, nz) || 1), north = nz / (Math.hypot(nx, ny, nz) || 1);
    const grey = 0.15 + 0.05 * rnd(), moss = up > 0.55 && rnd() < 0.5, lichen = north < -0.2 && rnd() < 0.4;
    const shade = c.map(([, y]) => {
      const k = grey * (0.42 + 0.7 * clamp01(y! * 1.6)) * (1 + 0.2 * up);
      return moss ? [k * 0.5, k * 0.68, k * 0.22] : lichen ? [k * 1.12, k * 1.1, k * 0.82] : [k * 1.04, k, k * 0.93];
    });
    tri(pos, col, c[0]!, c[1]!, c[2]!, shade[0]!, shade[1]!, shade[2]!);
  }
  return coloured(pos, col);
}
/** Points round a trunk at height y, r wide, bowed off its foot by (bx, bz) and fluted a little: SIDES of them. */
const SIDES = 9;
function hoop(y: number, r: number, bx = 0, bz = 0, turn = 0, rough = 0.12): number[][] {
  return Array.from({ length: SIDES }, (_, i) => { const a = (i / SIDES) * Math.PI * 2 + turn, k = r * (1 + rough * Math.sin(i * 2.7 + y * 9)); return [bx + Math.cos(a) * k, y, bz + Math.sin(a) * k]; });
}
/** The skin between two hoops, each corner coloured by paint(corner, i). */
function sleeve(pos: number[], col: number[], lo: number[][], hi: number[][], paint: (p: number[], i: number) => number[]): void {
  for (let i = 0; i < lo.length; i++) {
    const j = (i + 1) % lo.length, a = lo[i]!, b = lo[j]!, c = hi[j]!, d = hi[i]!;
    tri(pos, col, a, d, b, paint(a, i), paint(d, i), paint(b, j)); tri(pos, col, b, d, c, paint(b, j), paint(d, i), paint(c, j));
  }
}
/** A dead standing tree, 1 m tall: bark gone silver with dark strips still on it, a flared foot, a bow in the trunk, five
 * broken limbs and a top snapped off in splinters. */
function deadTree(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], rnd = mulberry32(23), silver = [0.27, 0.25, 0.215], bark = [0.055, 0.04, 0.03], heart = [0.42, 0.28, 0.15];
  const paint = (p: number[], i: number) => { const strip = Math.sin(i * 1.9 + p[1]! * 5) > 0.45 - (1 - p[1]!) * 0.7; const k = 0.85 + 0.3 * Math.abs(Math.sin(i * 7.3 + p[1]! * 21)); return (strip ? bark : silver).map((v) => v * k); };
  const bow = (y: number) => [0.035 * Math.sin(y * 3.1), 0.028 * Math.sin(y * 2.3 + 1) - 0.0236] as const;
  const rings = [[0, 0.085], [0.05, 0.056], [0.2, 0.046], [0.4, 0.041], [0.6, 0.035], [0.76, 0.03]].map(([y, w]) => hoop(y!, w!, ...bow(y!), y! * 1.3, y === 0 ? 0.35 : 0.12));
  // the top: each side of the trunk tears off at its own height, pale inside
  const [tx, tz] = bow(0.86), top = hoop(0.86, 0.024, tx, tz, 1.1).map(([x, , z], i) => [x!, i % 3 === 0 ? 1 : 0.8 + rnd() * 0.1, z!]);
  rings.push(top);
  for (let k = 0; k + 1 < rings.length; k++) sleeve(pos, col, rings[k]!, rings[k + 1]!, paint);
  for (let i = 0; i < SIDES; i++) tri(pos, col, top[i]!, [tx, 0.74, tz], top[(i + 1) % SIDES]!, heart, bark, heart);
  for (const [y, a, len, up] of [[0.42, 0.5, 0.16, 0.05], [0.55, 2.7, 0.2, 0.09], [0.63, 4.6, 0.13, 0.03], [0.7, 1.5, 0.15, 0.1], [0.78, 3.6, 0.09, 0.06]] as const) {
    const [bx, bz] = bow(y), dx = Math.cos(a), dz = Math.sin(a), w = 0.013;
    const at = (d: number, h: number, s: number) => [0, 1, 2].map((i) => { const q = (i / 3) * Math.PI * 2; return [bx + dx * d - dz * Math.cos(q) * s, y + h + Math.sin(q) * s, bz + dz * d + dx * Math.cos(q) * s]; });
    const root = at(0.02, 0, w), knee = at(len * 0.6, up * 0.35, w * 0.7), tip = at(len, up, w * 0.18);
    sleeve(pos, col, knee, root, () => bark); sleeve(pos, col, tip, knee, (_, i) => silver.map((v) => v * (0.8 + i * 0.1)));
  }
  return coloured(pos, col);
}
/** A sawn stump, 1 m tall and as wide: roots spread at the foot, a pale cut on top with its rings, one side left torn. */
export function stump(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], bark = [0.11, 0.075, 0.05], moss = [0.12, 0.17, 0.05], pale = [0.7, 0.57, 0.38], ring = [0.5, 0.36, 0.21];
  const paint = (p: number[], i: number) => { const k = 0.8 + 0.4 * Math.abs(Math.sin(i * 5.1)); return (p[1]! < 0.35 && i % 3 === 0 ? moss : bark).map((v) => v * k); };
  const lift = (h: number[][]) => h.map(([x, y, z], i) => [x!, y! + (i < 2 ? 0.22 : 0), z!]);
  const foot = hoop(0, 0.72, 0, 0, 0, 0.42), waist = hoop(0.32, 0.5), rim = lift(hoop(0.86, 0.46)), inner = hoop(0.86, 0.25, 0, 0, 0, 0.05);
  sleeve(pos, col, foot, waist, paint); sleeve(pos, col, waist, rim, paint);
  sleeve(pos, col, rim, inner, (p) => (Math.hypot(p[0]!, p[2]!) > 0.35 ? pale : ring));
  for (let i = 0; i < SIDES; i++) tri(pos, col, inner[i]!, [0, 0.86, 0], inner[(i + 1) % SIDES]!, ring, pale, ring);
  return coloured(pos, col);
}
/** A fallen trunk, 1 m long and a quarter as tall (`size` is its length): bark with moss along its top, torn roots at one
 * end, the other snapped, and the stubs of three limbs. */
function log(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], bark = [0.12, 0.085, 0.058], moss = [0.1, 0.17, 0.045], pale = [0.5, 0.38, 0.24], rot = [0.1, 0.06, 0.04];
  // built standing, foot at 0 and tip at 1, then laid along x: what was +x comes out on top
  const paint = (p: number[], i: number) => { const k = 0.75 + 0.5 * Math.abs(Math.sin(i * 5.1)); return (p[0]! > 0.045 + 0.05 * Math.sin(p[1]! * 23 + i) ? moss : bark).map((v) => v * k); };
  const rings = [hoop(0.02, 0.17, 0, 0, 0, 0.35), hoop(0.09, 0.135, 0, 0, 0, 0.14), hoop(0.24, 0.124, 0.004, 0, 0.12, 0.16), hoop(0.4, 0.118, 0.004, 0, 0, 0.16), hoop(0.56, 0.112, -0.006, 0, 0.12, 0.16), hoop(0.72, 0.104, -0.004, 0, 0, 0.16), hoop(0.86, 0.098, 0.003, 0, 0.1, 0.16)];
  const snapped = hoop(0.96, 0.085).map(([x, y, z], i) => [x!, y! + (i % 3) * 0.035, z!]);
  rings.forEach((r, i) => sleeve(pos, col, r, rings[i + 1] ?? snapped, paint));
  for (let i = 0; i < SIDES; i++) {
    tri(pos, col, snapped[i]!, [0, 0.93, 0], snapped[(i + 1) % SIDES]!, pale, rot, pale);
    tri(pos, col, rings[0]![(i + 1) % SIDES]!, [0, 0.05, 0], rings[0]![i]!, rot, bark, rot);
  }
  const spike = (at: number[], to: number[], r: number, c: number[]) => { for (let i = 0; i < 4; i++) { const p = (k: number) => { const a = (k / 4) * Math.PI * 2; return [at[0]! + Math.cos(a) * r * 0.4, at[1]! + Math.sin(a) * r, at[2]! + Math.sin(a + 0.8) * r]; }; tri(pos, col, p(i), to, p(i + 1), c, c, c); } };
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, r = 0.24 + 0.09 * Math.abs(Math.sin(i * 4.7)); spike([Math.cos(a) * 0.09, 0.05, Math.sin(a) * 0.09], [Math.cos(a) * r, -0.05 + 0.05 * Math.sin(i * 3.1), Math.sin(a) * r], 0.035, i % 3 ? bark : rot); }
  spike([0.05, 0.42, 0.08], [0.17, 0.52, 0.2], 0.024, bark); spike([0.06, 0.6, -0.07], [0.15, 0.68, -0.21], 0.022, bark); spike([0.09, 0.76, 0], [0.21, 0.82, 0.03], 0.02, pale);
  const g = coloured(pos, col);
  g.rotateZ(Math.PI / 2).translate(0.5, 0.1, 0);
  return g;
}
/** A tree's roots over a river bank: from the trunk's foot at 0 out along +x to the water at 1, where they hang to -1. They
 * run on past the lip of the bank and droop, with thin ones dangling from them. */
function bankRoots(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], bark = [0.17, 0.115, 0.075], wet = [0.06, 0.045, 0.035];
  const cord = (pts: number[][], r: number) => {
    const rings = pts.map(([x, y, z], k) => [0, 1, 2, 3].map((i) => { const a = (i / 4) * Math.PI * 2, w = r * (1 - (0.8 * k) / (pts.length - 1)); return [x!, y! + Math.sin(a) * w * 1.6, z! + Math.cos(a) * w]; }));
    const paint = (p: number[], i: number) => { const k = clamp01(-p[1]!) , s = 0.8 + 0.4 * Math.abs(Math.sin(i * 5.1 + p[0]! * 9)); return bark.map((v, j) => (v + (wet[j]! - v) * k) * s); };
    for (let k = 0; k + 1 < rings.length; k++) sleeve(pos, col, rings[k + 1]!, rings[k]!, paint);
  };
  for (let i = 0; i < 7; i++) {
    const side = (i - 3) / 3, long = 0.82 + 0.28 * Math.abs(Math.sin(i * 4.7)), bend = 0.1 * Math.sin(i * 2.9);
    const at = (t: number) => [t * long, 0.1 * (1 - t) + (0.05 + 0.05 * (i % 3)) * Math.sin(t * Math.PI) - 1.12 * t ** (2.6 + 0.3 * (i % 3)), side * (0.12 + 0.95 * t) + bend * Math.sin(t * 5)];
    cord([0, 0.2, 0.42, 0.62, 0.78, 0.9, 1].map(at), 0.055 - 0.02 * Math.abs(side));
    for (const t of [0.6, 0.78]) { const [x, y, z] = at(t) as [number, number, number]; cord([[x, y, z], [x + 0.03, y - 0.25, z + 0.02], [x + 0.02, y - 0.5, z - 0.02]], 0.018); }
  }
  return coloured(pos, col);
}
/** Trees that hold no bank: they get no roots over it. */
const NO_ROOTS: ReadonlySet<Kind> = new Set(["palm", "coconut-palm", "cohune-palm", "joshua", "saguaro", "snag"]);
const ROOTED = (k: Kind) => TALL.has(k) && !NO_ROOTS.has(k);
/** Share of the spots on a river bank where one of the biome's trees stands, whatever the groves say. */
const BANKED = 0.4;
/** From (x, z): which way the nearest river's water lies, how far off, and its level; undefined off the banks. */
export function toWater(yAt: (x: number, z: number) => number, waterAt: (x: number, z: number) => number, x: number, z: number): { dx: number; dz: number; far: number; level: number } | undefined {
  const n = riverLine(x, z);
  if (Math.abs(n) > 0.014) return undefined;
  const gx = riverLine(x + 2, z) - n, gz = riverLine(x, z + 2) - n, g = Math.hypot(gx, gz) || 1, s = n > 0 ? -1 : 1, dx = (s * gx) / g, dz = (s * gz) / g;
  for (let far = 1; far <= 8; far++) {
    const px = x + dx * far, pz = z + dz * far, w = waterAt(px, pz);
    if (w > 0 && yAt(px, pz) < w) return { dx, dz, far, level: w };
  }
  return undefined;
}
/** An umbrella tree's far card: a crown of humps, lit on top and dark beneath, on limbs that fan from a tall bare trunk.
 * Two crossed silhouettes, no two sides alike, and a lobed leaf layer lying between them, so it is a crown from a hilltop too. */
function umbrellaCard(canopy: THREE.Color): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], trunk = [0.3, 0.26, 0.2], WIDE = 0.42, STEPS = 12;
  const tone = (k: number) => [canopy.r * k, canopy.g * k, canopy.b * k], lit = tone(1.25), mid = tone(0.95), dark = tone(0.55);
  for (const [rot, ph] of [[0, 0.4], [Math.PI / 2, 2.3]] as const) {
    const c = Math.cos(rot), s = Math.sin(rot), P = (x: number, y: number) => [x * c, y, x * s];
    tri(pos, col, P(-0.035, 0), P(0.035, 0), P(0.018, 0.84), trunk, trunk, trunk);
    tri(pos, col, P(-0.035, 0), P(0.018, 0.84), P(-0.018, 0.84), trunk, trunk, trunk);
    for (const x of [-0.24, 0.22]) tri(pos, col, P(-0.012, 0.68), P(0.012, 0.68), P(x, 0.86), trunk, trunk, trunk);
    // across the crown: its humped top, the middle and its nearly level underside
    const row = Array.from({ length: STEPS + 1 }, (_, i) => {
      const u = (i / STEPS) * 2 - 1, round = Math.sqrt(1 - u * u), hump = Math.abs(Math.sin(u * 5.2 + ph)), low = 0.82 - 0.03 * u * u;
      return { top: P(u * WIDE, low + round * (0.1 + 0.07 * hump)), mid: P(u * WIDE * 1.03, low + round * 0.05), under: P(u * WIDE * 0.94, low - round * (0.02 + 0.03 * Math.abs(Math.sin(u * 4.1 + ph)))) };
    });
    for (let i = 0; i < STEPS; i++) {
      const a = row[i]!, b = row[i + 1]!;
      tri(pos, col, a.mid, b.mid, b.top, mid, mid, lit); tri(pos, col, a.mid, b.top, a.top, mid, lit, lit);
      tri(pos, col, a.under, b.under, b.mid, dark, dark, mid); tri(pos, col, a.under, b.mid, a.mid, dark, mid, mid);
    }
  }
  const rim = (i: number) => { const a = (i / 10) * Math.PI * 2, r = WIDE * (0.86 + 0.12 * Math.sin(a * 3 + 1)); return [Math.cos(a) * r, 0.86, Math.sin(a) * r]; };
  for (let i = 0; i < 10; i++) tri(pos, col, [0, 0.95, 0], rim(i + 1), rim(i), lit, mid, mid);
  return coloured(pos, col);
}
/** The far card of a tall kind: two crossed silhouettes, a trunk and a canopy in the kind's own colour. */
function card(kind: Kind, canopy: THREE.Color): THREE.BufferGeometry {
  if (UMBRELLA.has(kind)) return umbrellaCard(canopy);
  const pos: number[] = [], col: number[] = [], trunk = [0.3, 0.22, 0.15], leaf = [canopy.r, canopy.g, canopy.b];
  const spire = SPIRE.has(kind), base = spire ? 0.12 : 0.35, top = spire ? 0.02 : 0.2, wide = spire ? 0.36 : 0.5;
  for (const rot of [0, Math.PI / 2]) {
    const c = Math.cos(rot), s = Math.sin(rot), P = (x: number, y: number) => [x * c, y, x * s];
    tri(pos, col, P(-0.05, 0), P(0.05, 0), P(0.05, base + 0.05), trunk, trunk, trunk);
    tri(pos, col, P(-0.05, 0), P(0.05, base + 0.05), P(-0.05, base + 0.05), trunk, trunk, trunk);
    // The canopy, as a fan of triangles from its middle so round and spire shapes both read.
    const mid = P(0, (base + 1) / 2), ring: number[][] = [];
    const steps = 7;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, y = base + u * (1 - base);
      const w = spire ? wide * (1 - u) + top : wide * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05)) + top * (1 - u);
      ring.push(P(-w, y), P(w, y));
    }
    for (let i = 0; i + 2 < ring.length; i += 2) {
      tri(pos, col, ring[i]!, ring[i + 2]!, mid, leaf, leaf, leaf);
      tri(pos, col, ring[i + 3]!, ring[i + 1]!, mid, leaf, leaf, leaf);
    }
    tri(pos, col, ring[0]!, mid, ring[1]!, leaf, leaf, leaf);
    tri(pos, col, ring.at(-2)!, ring.at(-1)!, mid, leaf, leaf, leaf);
  }
  return coloured(pos, col);
}
/** The mean colour of a kind's upper half: what its canopy looks like from far off. */
function canopyColour(g: THREE.BufferGeometry): THREE.Color {
  const p = g.attributes.position!, c = g.attributes.color!, sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.4) { sum[0]! += c.getX(i); sum[1]! += c.getY(i); sum[2]! += c.getZ(i); n++; }
  return n ? new THREE.Color(sum[0]! / n, sum[1]! / n, sum[2]! / n) : new THREE.Color(0x4a6a3a);
}

/** One material a kind: the sightline cut, and the wind: a sway that grows with height up the plant. A far card
 * (`near` given) is also cut where the near plants grow, so the two never stand side by side. */
function plantMaterial(you: THREE.Vector3, time: { value: number }, gust: { value: number }, sway: number, twoSided = false, near?: THREE.Vector3, smooth = false): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: smooth ? 0.85 : 1, flatShading: !smooth, side: twoSided ? THREE.DoubleSide : THREE.FrontSide });
  // A grown plant's leaves are cards seen from both sides, their normals pointing out of the crown: keep that way
  // round on the back face too, or a crown flickers light and dark as it turns.
  if (smooth) mat.customProgramCacheKey = () => "grown";
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uYou = { value: you }; sh.uniforms.uSight = sightU; sh.uniforms.uTime = time; sh.uniforms.uGust = gust; sh.uniforms.uSway = { value: sway }; sh.uniforms.uNear = { value: near ?? new THREE.Vector3(0, 0, -1) }; sh.uniforms.uReach = reachU;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPlant;\nvarying float vNear;\nuniform float uTime;\nuniform float uGust;\nuniform float uSway;\nuniform vec3 uNear;\nuniform float uReach;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  #ifdef USE_INSTANCING
  vec2 ip = instanceMatrix[3].xz;
  float ph = uTime * 1.6 + ip.x * 0.17 + ip.y * 0.13;
  float bend = (sin(ph) + 0.5 * sin(ph * 2.3 + 1.0)) * uSway * (0.25 + uGust) * transformed.y * transformed.y;
  transformed.x += bend; transformed.z += bend * 0.4;
  vNear = distance(ip, uNear.xy) - min(uNear.z, uReach);
  #else
  vNear = 1.0;
  #endif
  vPlant = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vPlant;\nvarying float vNear;\nuniform vec3 uYou;\nuniform float uSight;")
      .replace("void main() {", `void main() {
  if (vNear < 0.0) discard;
  vec3 seg = uYou - cameraPosition; float t = clamp(dot(vPlant - cameraPosition, seg) / dot(seg, seg), 0.0, 1.0);
  if (t < 0.97 && distance(vPlant, cameraPosition + seg * t) < uSight) discard;`);
    if (smooth) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal *= faceDirection;");
  };
  return mat;
}
/** How far each kind's top swings, in its own height: grass and reeds a lot, flowers and ferns some, trees a little, rock none. */
const SWAY: Partial<Record<Kind, number>> = {
  "sword-fern": 0.07, "skunk-cabbage": 0.04, cattail: 0.12, bluestem: 0.14, coneflower: 0.1, "pitcher-plant": 0.03, palmetto: 0.05, agave: 0, "prickly-pear": 0, "barrel-cactus": 0,
  ocotillo: 0.04, "cypress-knees": 0, blueberry: 0.04, rhododendron: 0.03, "red-osier": 0.04, sumac: 0.04, "paper-birch": 0.03, tamarack: 0.025, "sugar-maple": 0.02, "bigleaf-maple": 0.02,
  kapok: 0.012, "cohune-palm": 0.04, heliconia: 0.05, "elephant-ear": 0.05,
  grass: 0.16, reed: 0.14, flower: 0.08, fern: 0.07, sage: 0.05, bush: 0.04, aspen: 0.03, oak: 0.02, pine: 0.02, palm: 0.05, sequoia: 0.012, joshua: 0.015, snag: 0.01, saguaro: 0, rock: 0, stump: 0, log: 0, roots: 0, mushroom: 0.01, boulder: 0 };
const made = (): Map<Kind, THREE.BufferGeometry> => new Map<Kind, THREE.BufferGeometry>([
  ["grass", tuft(6, 0.16, [0.22, 0.34, 0.12], [0.62, 0.74, 0.3], 0.4)],
  ["reed", tuft(5, 0.06, [0.3, 0.38, 0.14], [0.68, 0.66, 0.34], 0.12)],
  ["mushroom", mushroom()],
  ["log", log()],
  ["boulder", rock(41, 1.35, 2)],
  ["rock", rock(12, 1.5, 1)],
  ["snag", deadTree()],
  ["stump", stump()],
  ["roots", bankRoots()],
]);

/** The plants' meshes, empty until the scenery set loads (a moment after the world first shows); then `loaded`. */
export function flora(loaded: () => void): Flora {
  const time = { value: 0 }, gust = { value: 0.3 };
  const f: Flora = { group: new THREE.Group(), meshes: new Map(), lo: new Map(), cards: new Map(), turf: [], farJob: null, turfJob: null, spots: 0, far: 0, tufts: 0, shown: 0, culled: new Map(), trodden: [], you: new THREE.Vector3(0, -1e6, 0), near: new THREE.Vector3(0, 0, -1), tick(t, w) { time.value = t; gust.value = w; hook(); } };
  // The pick runs as the scene starts to render, with the camera it renders with, before three uploads the instances.
  let hooked = false;
  const hook = () => {
    if (hooked) return;
    let sc = f.group.parent;
    while (sc && !(sc instanceof THREE.Scene)) sc = sc.parent;
    if (!sc) return;
    const was = sc.onBeforeRender.bind(sc);
    sc.onBeforeRender = (...a) => { was(...a); if (a[2] instanceof THREE.PerspectiveCamera) cullPlants(f, a[2]); };
    hooked = true;
  };
  const add = (kind: Kind, geo: THREE.BufferGeometry, far: THREE.BufferGeometry | undefined) => {
      const smooth = isGrown(kind), mat = plantMaterial(f.you, time, gust, SWAY[kind] ?? 0.02, smooth || kind === "grass" || kind === "reed", undefined, smooth);
      if (kind === "rock" || kind === "boulder") stony(mat);
      const m = new THREE.InstancedMesh(geo, mat, CAP);
      m.count = 0; m.frustumCulled = false; m.visible = false;
      f.meshes.set(kind, m); f.group.add(m); f.culled.set(m, new Culled(m));
      if (far) {
        const l = new THREE.InstancedMesh(far, mat, CAP);
        l.count = 0; l.frustumCulled = false; l.visible = false;
        f.lo.set(kind, l); f.group.add(l); f.culled.set(l, new Culled(l));
      }
      if (TALL.has(kind)) {
        const c = new THREE.InstancedMesh(card(kind, canopyColour(geo)), plantMaterial(f.you, time, gust, 0, true, f.near), FAR_CAP);
        c.count = 0; c.frustumCulled = false;
        f.cards.set(kind, c); f.group.add(c); f.culled.set(c, new Culled(c));
      }
  };
  void Promise.all([scenery(), grown()]).then(([plain, more]) => {
    const kinds = new Map(plain);
    for (const [k, g] of made()) kinds.set(k, g);
    for (const [k, g] of more) kinds.set(k, g.near);
    for (const [kind, geo] of kinds) add(kind, geo, more.get(kind)?.far);
    const scrubMat = plantMaterial(f.you, time, gust, 0.03, true);
    f.turf = [new THREE.InstancedMesh(kinds.get("grass")!, plantMaterial(f.you, time, gust, SWAY.grass!, true), TURF_CAP), new THREE.InstancedMesh(scrub(SCRUB_LEAVES[0]), scrubMat, TURF_CAP), new THREE.InstancedMesh(scrub(SCRUB_LEAVES[1]), scrubMat, TURF_CAP)];
    for (const m of f.turf) { m.count = 0; m.frustumCulled = false; f.group.add(m); }
    loaded();
    // then the plants of the regions still to open, planted from the next time the patches are picked
    void grown(LATER).then((later) => { for (const [kind, g] of later) add(kind, g.near, g.far); stale = true; });
  });
  return f;
}

const TRODDEN = 60;
const isTrodden = (f: Flora, x: number, z: number) => f.trodden.some((t) => Math.hypot(t.x - x, t.z - z) < t.r);
/** Takes the trees within `r` metres of (x, z) out of the wood, and gives each back to be drawn coming down. */
export function fellTrees(f: Flora, x: number, z: number, r: number): { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; stood: THREE.Matrix4; color: THREE.Color }[] {
  f.trodden.push({ x, z, r });
  if (f.trodden.length > TRODDEN) f.trodden.shift();
  const cut = [f.meshes, f.lo].flatMap((kinds) => [...kinds].flatMap(([kind, m]) => (TALL.has(kind) ? (f.culled.get(m)?.take(x, z, r) ?? []).map((t) => ({ ...t, geometry: m.geometry, material: m.material })) : [])));
  for (const m of f.cards.values()) f.culled.get(m)?.take(x, z, r); // too far off to see one go
  stale = true;
  return cut;
}

const o = new THREE.Object3D(), tintC = new THREE.Color();
/** A plant's own shade of its kind's colour: a little lighter or darker, a little warmer or cooler, and snowed on high up. */
function tint(gx: number, gz: number, y: number): THREE.Color {
  const l = 0.84 + 0.32 * hash(gx, gz, 11), warm = 0.94 + 0.12 * hash(gx, gz, 12), snow = clamp01((y - SNOWLINE) / 10);
  return tintC.setRGB(l * warm, l, l / warm).lerp(snowC, snow * 0.8);
}
const snowC = new THREE.Color(2.4, 2.5, 2.7); // over a dark green it reads as white
/** Which of a biome's kinds a roll lands on. */
function draw(spec: { kinds: Plant[] }, roll: number): Plant {
  let r = roll * spec.kinds.reduce((a, k) => a + k[1], 0);
  for (const k of spec.kinds) if ((r -= k[1]) < 0) return k;
  return spec.kinds[0]!;
}
const RUBBLE: Plant = ["rock", 1, 0.7, 2.2], BLOCK: Plant = ["boulder", 1, 2.4, 6.5], DEADFALL: Plant = ["log", 1, 5, 10];
/** How steeply the ground stands up over (x, z), a dozen metres off, the steepest of four ways: over 1 is the foot of a cliff. */
const footing = (yAt: (x: number, z: number) => number, x: number, z: number, y: number) => (Math.max(yAt(x + 13, z), yAt(x - 13, z), yAt(x, z + 13), yAt(x, z - 13)) - y) / 13;
/** Steepness at (x, z): rise over a 2 m run, from `yAt`. */
const slopeAt = (yAt: (x: number, z: number) => number, x: number, z: number, y: number, run = 2) => Math.max(Math.abs(yAt(x + run, z) - y), Math.abs(yAt(x, z + run) - y)) / run;

/**
 * Plants the ground within `radius` of (cx, cz). `regionOf` says whose ground a spot is (undefined: plant
 * nothing there), `yAt` how high the drawn ground is.
 */
export function scatterFlora(f: Flora, cx: number, cz: number, radius: number, regionOf: (x: number, z: number) => Region | undefined, yAt: (x: number, z: number) => number, w: World, waterAt: (x: number, z: number) => number = () => 0) {
  if (!f.meshes.size) return;
  radius = Math.min(radius, budget.reach);
  const counts = new Map<string, number>();
  for (let gz = Math.floor((cz - radius) / GRID); gz <= Math.floor((cz + radius) / GRID); gz++)
    for (let gx = Math.floor((cx - radius) / GRID); gx <= Math.floor((cx + radius) / GRID); gx++) {
      const x = (gx + hash(gx, gz, 1)) * GRID, z = (gz + hash(gx, gz, 2)) * GRID;
      if (Math.hypot(x - cx, z - cz) > radius) continue;
      const g = regionOf(x, z);
      if (!g) continue;
      const spec = FLORA[g.biome], open = glade(x, z) > GLADE, bank = spec.kinds.find((k) => BANKS.has(k[0]));
      // A spot the groves leave empty still grows the bank kind along a stream, most times: the cedars stand as a wall there.
      const thin = hash(gx, gz, 3) > spec.density * (0.25 + 0.95 * grove(x, z));
      const wall = thin && !!bank && hash(gx, gz, 16) < WALL && streamside(waterAt, x, z);
      // A river's bank holds a tree wherever one will root, so the water runs between trunks and their roots.
      const bankside = toWater(yAt, waterAt, x, z), tree = bankside && !wall && hash(gx, gz, 33) < BANKED ? spec.kinds.find((k) => ROOTED(k[0])) : undefined;
      if (thin && !wall && !tree) continue;
      const pad = w.pads.get(g.n);
      if (pad && Math.hypot(x - pad.x, z - pad.z) < 24) continue; // the arena stands in a clearing
      const y = yAt(x, z);
      const cold = coldAt(x, z, y), sight = inView(g.n, x, z);
      if (cold > BARE) continue;
      let [kind, , lo, hi] = wall ? bank! : tree ?? draw(spec, hash(gx, gz, 4));
      // The water's edge grows reeds and nothing else; reeds grow nowhere else.
      const above = y - waterAt(x, z);
      const wet = spec.kinds.find((k) => k[0] === "reed") ?? spec.kinds.find((k) => WET.has(k[0]));
      // At the very edge a dry-ground roll is the biome's reeds or sedge instead, most times, so the water is lined.
      if (!WET.has(kind) && above < 0.3 && above > -0.3 && wet && hash(gx, gz, 14) < 0.8) [kind, , lo, hi] = wet;
      if (WET.has(kind) ? above < -0.3 || above > WATER_EDGE : above < 0.3) continue;
      // White cedar keeps to the stream banks, and there it is most of the trees; away from water its spot goes to the pines.
      const side = bank && TALL.has(kind) && (wall || streamside(waterAt, x, z));
      if (BANKS.has(kind) && !side) [kind, , lo, hi] = spec.kinds[0]!;
      else if (side && hash(gx, gz, 15) < SWAMP) [kind, , lo, hi] = bank;
      // In a glade the trees stand back: a tree there is a flower or grass instead, twice as often. A cedar swamp has no glades.
      if (sight && TALL.has(kind) && hash(gx, gz, 32) > 0.1) continue;
      if (open && TALL.has(kind) && !(side && BANKS.has(kind))) { if (hash(gx, gz, 13) > 0.5) continue; [kind, , lo, hi] = spec.kinds.find((k) => k[0] === "flower") ?? spec.kinds.find((k) => k[0] === "sage") ?? ["grass", 1, 0.4, 0.7]; }
      // Above the treeline, and on steep faces, only rock stands.
      const slope = slopeAt(yAt, x, z, y);
      if (Math.max(slope, Math.abs(slopeAt(yAt, x, z, y, -2))) > 0.95) continue; // a wall: a stone would hang there
      // Under a cliff lies what fell off it: blocks, the biggest at the foot, and now and then a dead tree across them.
      const scree = slope < 0.6 && above > 0.5 ? clamp01((footing(yAt, x, z, y) - 0.75) / 0.8) : 0;
      if (scree > 0 && hash(gx, gz, 17) < scree * 0.75) { const big = hash(gx, gz, 18) < 0.3; [kind, , lo, hi] = hash(gx, gz, 19) < 0.1 ? DEADFALL : big ? BLOCK : RUBBLE; }
      // One tree in thirty is the old one the rest grew up round.
      else if (TALL.has(kind) && hash(gx, gz, 20) < 0.034) { lo *= 1.5; hi *= 1.55; }
      if ((cold > TREELINE && TALL.has(kind)) || (slope > 0.6 && kind !== "rock")) { if (hash(gx, gz, 6) > 0.3) continue; kind = "rock"; lo = 0.5; hi = 2; }
      const far = f.lo.has(kind) && Math.hypot(x - cx, z - cz) > budget.lod + (LOD_MORE[kind] ?? 0), m = far ? f.lo.get(kind) : f.meshes.get(kind), key = far ? `${kind}-lo` : kind, n = counts.get(key) ?? 0;
      if (!m || n >= CAP) continue;
      if (TALL.has(kind) && isTrodden(f, x, z)) continue;
      const size = lo + (hi - lo) * hash(gx, gz, 5), girth = kind === "rock" ? 1.2 + hash(gx, gz, 7) : TALL.has(kind) ? (0.85 + 0.3 * hash(gx, gz, 7)) * (GIRTH[kind] ?? 1) : kind === "log" ? 0.6 : 1.1;
      o.position.set(x, y - (kind === "rock" || kind === "boulder" ? size * (0.2 + 0.5 * Math.min(1, slope)) : 0.05), z);
      // A tree stands up; a rock, a log and a tuft lie with the ground.
      const lean = CROOKED[kind] ?? 0;
      if (TALL.has(kind) || kind === "mushroom") o.rotation.set((hash(gx, gz, 10) - 0.5) * 2 * lean, hash(gx, gz, 8) * Math.PI * 2, (hash(gx, gz, 11) - 0.5) * 2 * lean);
      else o.rotation.set(Math.atan2(y - yAt(x, z + 2), 2) * 0.5, hash(gx, gz, 8) * Math.PI * 2, Math.atan2(yAt(x + 2, z) - y, 2) * 0.5);
      o.scale.set(size * girth, kind === "log" ? size * 0.5 : size, size * girth * (kind === "rock" ? 0.8 + 0.4 * hash(gx, gz, 9) : 1));
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      const stone = kind === "rock" || kind === "boulder" ? STONE[g.biome] : undefined, shade = tint(gx, gz, cold);
      m.setColorAt(n, stone ? shade.multiply(stone) : shade);
      counts.set(key, n + 1);
      // A tree on a river bank has its roots out over the water.
      const roots = f.meshes.get("roots"), k = counts.get("roots") ?? 0;
      if (!bankside || !ROOTED(kind) || !roots || k >= CAP) continue;
      o.position.set(x, y, z); o.rotation.set(0, Math.atan2(-bankside.dz, bankside.dx), 0);
      o.scale.set(bankside.far + 0.8, Math.max(0.8, y - bankside.level + 0.25), 2 + size * 0.09);
      o.updateMatrix(); roots.setMatrixAt(k, o.matrix); roots.setColorAt(k, shade); counts.set("roots", k + 1);
    }
  f.spots = 0;
  const done = (m: THREE.InstancedMesh, n: number) => { f.culled.get(m)?.keep(n); f.spots += n; };
  for (const [kind, m] of f.meshes) done(m, counts.get(kind) ?? 0);
  for (const [kind, m] of f.lo) done(m, counts.get(`${kind}-lo`) ?? 0);
  stale = true;
}

/** The colour of the stones by the land they broke from; the rest are plain grey. */
export const STONE: Partial<Record<string, THREE.Color>> = { desert: new THREE.Color(2.5, 0.95, 0.5), savanna: new THREE.Color(1.7, 1.15, 0.7), valley: new THREE.Color(1.25, 1.05, 0.88), plains: new THREE.Color(1.5, 1.35, 1.05), island: new THREE.Color(1.3, 1.2, 1) };
let stale = true;
const lastEye = new THREE.Vector3(Infinity, 0, 0), lastLook = new THREE.Vector3(), look = new THREE.Vector3(), frustum = new THREE.Frustum(), viewProj = new THREE.Matrix4();
let lastProj = 0;
/** Hands the GPU only the plants and far cards in `cam`'s view: picked again when something was planted, the camera moved
 * CULL_MOVE metres or turned, or its lens changed. */
function cullPlants(f: Flora, cam: THREE.PerspectiveCamera) {
  if (!f.culled.size) return;
  if (f.group.parent?.visible === false) { stale = true; return; } // the world is put away: a fight, the title
  cam.getWorldDirection(look);
  const proj = cam.projectionMatrix.elements[0]! * 7 + cam.projectionMatrix.elements[5]!;
  if (!stale && cam.position.distanceTo(lastEye) < CULL_MOVE && look.dot(lastLook) > CULL_TURN && proj === lastProj) return;
  stale = false; lastEye.copy(cam.position); lastLook.copy(look); lastProj = proj;
  frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  f.shown = 0;
  for (const [m, c] of f.culled) if (c.planted || m.count) f.shown += c.show(frustum, CULL_MARGIN);
}

/** A scratch colour for the cards' and the grass's tints. */
const turfC = new THREE.Color();
/**
 * The far forest: tall kinds only, as cards, between `inner` and `outer` metres of (cx, cz), on a coarser grid than
 * the near plants so the two don't match spot for spot (they are never seen side by side: the near ring hides the join).
 */
export function scatterFar(f: Flora, cx: number, cz: number, inner: number, outer: number, regionOf: (x: number, z: number) => Region | undefined, yAt: (x: number, z: number) => number, waterAt: (x: number, z: number) => number = () => 0, budget = Infinity): boolean {
  if (!f.cards.size) return true;
  // Like scatterTurf: rows for up to `budget` ms into arrays of its own, copied into the cards at once when done.
  const t0 = performance.now(), gz0 = Math.floor((cz - outer) / FAR_GRID), gz1 = Math.floor((cz + outer) / FAR_GRID);
  let j = f.farJob;
  if (!j || j.cx !== cx || j.cz !== cz) {
    const mats = j?.mats ?? new Map([...f.cards].map(([k, m]) => [k, new Float32Array(m.instanceMatrix.array.length)]));
    const cols = j?.cols ?? new Map([...f.cards].map(([k, m]) => [k, new Float32Array(m.instanceMatrix.count * 3)]));
    j = f.farJob = { cx, cz, gz: gz0, counts: new Map(), mats, cols };
  }
  const counts = j.counts;
  for (; j.gz <= gz1; j.gz++) {
    if (j.gz > gz0 && performance.now() - t0 > budget) return false;
    const gz = j.gz;
    for (let gx = Math.floor((cx - outer) / FAR_GRID); gx <= Math.floor((cx + outer) / FAR_GRID); gx++) {
      const x = (gx + hash(gx, gz, 21)) * FAR_GRID, z = (gz + hash(gx, gz, 22)) * FAR_GRID, d = Math.hypot(x - cx, z - cz);
      if (d < inner || d > outer) continue;
      const g = regionOf(x, z);
      if (!g) continue;
      const spec = FLORA[g.biome];
      const bank = spec.kinds.find((k) => BANKS.has(k[0]));
      const thin = glade(x, z) > GLADE || hash(gx, gz, 23) > spec.density * (0.25 + 0.95 * grove(x, z));
      const wall = !!bank && (thin ? hash(gx, gz, 28) < WALL : hash(gx, gz, 29) < SWAMP) && streamside(waterAt, x, z);
      if (thin && !wall) continue;
      let [kind, , lo, hi] = wall ? bank! : draw(spec, hash(gx, gz, 24));
      if (!TALL.has(kind) || (hash(gx, gz, 33) > 0.1 && inView(g.n, x, z))) continue;
      if (BANKS.has(kind) && !streamside(waterAt, x, z)) [kind, , lo, hi] = spec.kinds[0]!;
      const y = yAt(x, z);
      if (y - waterAt(x, z) < 0.3 || coldAt(x, z, y) > TREELINE || slopeAt(yAt, x, z, y, 6) > 0.6) continue;
      const mats = j.mats.get(kind), n = counts.get(kind) ?? 0;
      if (!mats || n >= FAR_CAP || isTrodden(f, x, z)) continue;
      const size = lo + (hi - lo) * hash(gx, gz, 25), girth = (0.9 + 0.3 * hash(gx, gz, 26)) * (GIRTH[kind] ?? 1);
      o.position.set(x, y - 0.3, z); o.rotation.set(0, hash(gx, gz, 27) * Math.PI, 0); o.scale.set(size * girth, size, size * girth);
      o.updateMatrix();
      o.matrix.toArray(mats, n * 16);
      tint(gx, gz, coldAt(x, z, y)).toArray(j.cols.get(kind)!, n * 3);
      counts.set(kind, n + 1);
    }
  }
  f.far = 0;
  for (const [kind, m] of f.cards) {
    const n = counts.get(kind) ?? 0, mats = j.mats.get(kind), cols = j.cols.get(kind);
    if (!mats || !cols) continue; // a kind that came in after this job began: the next one has it
    m.instanceMatrix.array.set(mats.subarray(0, n * 16));
    if (!m.instanceColor) m.setColorAt(0, turfC);
    m.instanceColor!.array.set(cols.subarray(0, n * 3));
    f.culled.get(m)?.keep(n); f.far += n;
  }
  f.farJob = null;
  stale = true;
  return true;
}

/** The grass round (cx, cz): a tuft every TURF_GRID metres out to TURF_R and every TURF_FAR_GRID out to TURF_FAR (fewer as
 * the outer ring ends, so it has no edge), where the biome's turf covers, in its colour. Lays rows for up to `budget` ms
 * into arrays of its own and answers true once they are copied into the mesh, all at once, so no frame draws half the old
 * grass and half the new; called again for another centre, it starts over there. A phone on low stops at its plants' reach. */
export function scatterTurf(f: Flora, cx: number, cz: number, regionOf: (x: number, z: number) => Region | undefined, yAt: (x: number, z: number) => number, waterAt: (x: number, z: number) => number = () => 0, budget = Infinity): boolean {
  const ms = f.turf;
  if (!ms.length) return true;
  const t0 = performance.now(), cap = TURF_CAP;
  let j = f.turfJob;
  if (!j || j.cx !== cx || j.cz !== cz) j = f.turfJob = { cx, cz, ring: 0, gz: NaN, ns: ms.map(() => 0), mats: j?.mats ?? ms.map(() => new Float32Array(cap * 16)), cols: j?.cols ?? ms.map(() => new Float32Array(cap * 3)) };
  const ns = j.ns;
  for (; j.ring < TURF_RINGS.length; j.ring++, j.gz = NaN) {
    const { grid, r0, salt, size } = TURF_RINGS[j.ring]!, r1 = Math.min(TURF_RINGS[j.ring]!.r1, Math.max(TURF_R, reachU.value)), fade = j.ring === TURF_RINGS.length - 1 ? r1 - 25 : Infinity;
    const gz0 = Math.floor((cz - r1) / grid), gz1 = Math.floor((cz + r1) / grid);
    if (Number.isNaN(j.gz)) j.gz = gz0;
    for (; j.gz <= gz1; j.gz++) {
      if ((j.ring > 0 || j.gz > gz0) && performance.now() - t0 > budget) return false;
      const gz = j.gz;
      for (let gx = Math.floor((cx - r1) / grid); gx <= Math.floor((cx + r1) / grid); gx++) {
        const x = (gx + hash(gx, gz, salt)) * grid, z = (gz + hash(gx, gz, salt + 1)) * grid, d = Math.hypot(x - cx, z - cz);
        if (d > r1 || d < r0 || (d > fade && hash(gx, gz, salt + 5) < (d - fade) / (r1 - fade))) continue;
        const g = regionOf(x, z);
        if (!g) continue;
        const turf = TURF[g.biome], y = yAt(x, z);
        const lump = clumped(turf.clump ?? CLUMP, x, z);
        if (y - waterAt(x, z) < 0.3 || (y > TREELINE && coldAt(x, z, y) > TREELINE + 6) || hash(gx, gz, salt + 2) > turfAt(g.biome, x, z) * lump.chance || slopeAt(yAt, x, z, y) > 0.85) continue; // nor on a cliff's face
        const h = turf.height * (0.7 + 0.6 * hash(gx, gz, salt + 3)) * lump.size * (size > 1 ? 1.25 : 1);
        const k = turf.scrub ? 1 + Math.min(j.ring, 1) : 0, wide = turf.scrub ? 2.6 : 2.2;
        if (ns[k]! >= cap) continue;
        o.position.set(x, y - 0.03, z); o.rotation.set(0, hash(gx, gz, salt + 4) * Math.PI * (k ? 2 : 1), 0); o.scale.set(h * wide * size, h, h * wide * size);
        o.updateMatrix();
        const c = tint(gx, gz, y).multiply(turfC.setHex(turf.colour)).multiplyScalar(2.2);
        o.matrix.toArray(j.mats[k]!, ns[k]! * 16); c.toArray(j.cols[k]!, ns[k]! * 3); ns[k]!++;
      }
    }
  }
  ms.forEach((m, k) => {
    const n = ns[k]!;
    m.instanceMatrix.array.set(j.mats[k]!.subarray(0, n * 16));
    if (!m.instanceColor) m.setColorAt(0, turfC);
    m.instanceColor!.array.set(j.cols[k]!.subarray(0, n * 3));
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor!.needsUpdate = true;
  });
  f.tufts = ns.reduce((a, n) => a + n, 0);
  f.turfJob = null;
  return true;
}
