// The open world between the arenas, without three.js: the supercontinent's ground stitched from each
// region's real elevation, which regions you may walk into, and what happens as you walk. src/world/view.ts
// draws it; the tests walk it headless.
import { clamp, lerp } from "@rustybuns/util";
import { int, obj, rec, str } from "@rustybuns/util/guard";
import { ROWS as CREATURES } from "../creatures.ts";
import { LAND, roamingEvents } from "../packs.ts";
import { REGIONS, type Biome, type Region } from "../regions.ts";
import { awake, inSeason, ROAM_WEIGHT, tierOf, TIER_LEVEL } from "../tiers.ts";
import { GRID, PLACES } from "./places.ts";
import { DEN, DEN_CHANCE, DEN_SALT, denHead, hash, wildLevel } from "./seed.ts";

export { DEN, wildLevel };

export const GROUND_N = 33;   // samples along a region's side in public/ground/<n>.bin
export const COARSE_N = 9;    // samples along a region's side in the bundled coarse.json (every 4th of the fine ones)
export const SEA_FLOOR = -400; // metres: deeper sea is cut to this, so a coast is a shelf, not a cliff
export const SCALE = 25;      // how many times wider the world is than its first cut, which had 256 m regions
export const CELL = 256 * SCALE; // metres of game world a region spans, whatever its real width: 6.4 km, an hour's walk across
export const ARENA_R = 4;     // walk this close to a region's arena marker to go in
export const STEP = CELL / (GROUND_N - 1); // metres between ground samples
const SEAM = 6;               // samples either side of a border that blend into the next region
export const WILD_EVERY = 400;       // metres walked in a high-level region before the wild creatures come
const PAD_R = 16;             // metres of level ground around every arena marker

/** coarse.json: COARSE_N × COARSE_N Int16 metres per region, base64, row 0 the north edge: the far land, always bundled.
 * The full GROUND_N × GROUND_N ground of a region is its own file, fetched when you come near (src/world/view.ts).
 * Both are written by scripts/fetch-world.ts. */
export const Coarse = obj({ n: int(COARSE_N, COARSE_N), regions: rec(str(1000), 64) });

/** A region's fine ground from the bytes of its file; undefined when it is not a whole GROUND_N × GROUND_N of Int16. */
export function groundFrom(bytes: Uint8Array): Int16Array | undefined {
  return bytes.length === GROUND_N * GROUND_N * 2 ? new Int16Array(bytes.slice().buffer) : undefined;
}
/** The coarse sample of a fine ground: every (GROUND_N - 1) / (COARSE_N - 1)th row and column. */
export function coarseOf(fine: Int16Array): Int16Array {
  const k = (GROUND_N - 1) / (COARSE_N - 1), out = new Int16Array(COARSE_N * COARSE_N);
  for (let r = 0; r < COARSE_N; r++) for (let c = 0; c < COARSE_N; c++) out[r * COARSE_N + c] = fine[r * k * GROUND_N + c * k]!;
  return out;
}

/** Real metres to game metres. Square-rooted, so 6000 m of Andes is a 77 m wall over a region 6.4 km wide, and a
 * 50 m rise is a 7 m hill you notice on foot. */
export const toGame = (m: number) => (m >= 0 ? Math.sqrt(m) : -0.15 * Math.sqrt(-m));

/** A lake: its middle, its radius and its water's level, and how high the island in its middle stands (0: none). */
export interface Lake { x: number; z: number; r: number; level: number; isle: number; /** How deep its middle is, and by how many radii the land is its own height again, where it is not like the rest: a pool you jump into. */ deep?: number; rim?: number }
/** What stands on the plain ground (src/world/landform.ts): metres the land's form raises it, and the lake there, if any. */
export interface Landform { rise(x: number, z: number): number; lakeAt(x: number, z: number): Lake | undefined }

export interface World {
  cols: number; rows: number; // samples
  y: Float32Array;            // game height per sample, row-major, row 0 the north edge
  /** How rough the ground is near each sample, metres: the fine detail heightAt adds between samples. */
  rough: Float32Array;
  /** The level pad under each open arena, by region number. */
  pads: Map<number, { x: number; z: number; y: number }>;
  width: number; depth: number;
  /** The ground each region is built from now: its coarse sample, or its fine file once `refine` has it. */
  src: Map<number, { n: number; h: Int16Array }>;
  /** The coarse samples every region started from (what `refine(w, n)` goes back to). */
  coarse: Map<number, Int16Array>;
  /** Game height per sample before the borders are eased, and how far each sample is from another region's. */
  raw: Float32Array; edge: Float32Array;
  /** The landforms, once they stand (landform.ts `landscape`). Without them this is the plain ground every trail, town
   * and place was laid on, which is why nothing in a save moves when a form changes. */
  land?: Landform;
}

/** A region's [column, row] on the world grid. Every region has a place; a missing one would be open sea at -1, -1. */
export const cell = (g: Region): [number, number] => PLACES[g.n]?.cell ?? [-1, -1];
const byCell = new Map(REGIONS.map((g) => [`${cell(g)[0]},${cell(g)[1]}`, g]));
const byN = new Map(REGIONS.map((g) => [g.n, g]));
export const regionAtCell = (cx: number, cz: number): Region | undefined => byCell.get(`${cx},${cz}`);

// --- the pieces: where one region ends and the next begins ---------------------------------------------------
// The grid only says which region sits next to which. Each region is grown from a seed jittered off its
// cell's centre, through a slow warp of the plane, so a region is a piece with a ragged edge, not a square,
// and the empty cells and a ring around the grid are sea seeds, which gives the supercontinent a coast.

/** Samples across and down the whole world, as in ground.json's grid. */
export const COLS = GRID.w * (GROUND_N - 1) + 1, ROWS = GRID.h * (GROUND_N - 1) + 1;

/** Smooth value noise in [-1, 1]. */
export function noise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), tx = x - xi, ty = y - yi;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  return 2 * lerp(lerp(hash(xi, yi, s), hash(xi + 1, yi, s), sx), lerp(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), sx), sy) - 1;
}
const WARP = 0.4; // cells
/** Where (u, v), in cells, lands in the warped plane the pieces are cut in. */
function warp(u: number, v: number): [number, number] {
  const o = (s: number) => noise(u * 1.2, v * 1.2, s) * 0.7 + noise(u * 3.1, v * 3.1, s + 1) * 0.22 + noise(u * 7, v * 7, s + 2) * 0.12;
  return [u + WARP * o(1), v + WARP * o(11)];
}

interface Seed { n: number; u: number; v: number; wu: number; wv: number } // n 0 is sea; u, v in cells
const SEEDS = new Map<string, Seed>();
for (let cz = -1; cz <= GRID.h; cz++) for (let cx = -1; cx <= GRID.w; cx++) {
  const g = regionAtCell(cx, cz), j = g ? 0.26 : 0.4;
  const u = cx + 0.5 + j * (2 * hash(cx, cz, 5) - 1), v = cz + 0.5 + j * (2 * hash(cx, cz, 6) - 1);
  const [wu, wv] = warp(u, v);
  SEEDS.set(`${cx},${cz}`, { n: g?.n ?? 0, u, v, wu, wv });
}

/** The region number that owns each sample, row-major, row 0 the north edge; 0 is sea. */
export const OWNER: Uint8Array = (() => {
  const own = new Uint8Array(COLS * ROWS), per = GROUND_N - 1;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const u = c / per, v = r / per, [wu, wv] = warp(u, v);
    // Sea wins near the world's edge, so the land never runs off it.
    const edge = Math.min(u, v, GRID.w - u, GRID.h - v), seaPull = lerp(0.3, 1, clamp(edge / 0.7, 0, 1));
    if (edge < 0.1) continue;
    let best = Infinity, n = 0;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const s = SEEDS.get(`${Math.floor(wu) + dx},${Math.floor(wv) + dz}`);
      if (!s) continue;
      const d = Math.hypot(wu - s.wu, wv - s.wv) * (s.n ? 1 : seaPull);
      if (d < best) { best = d; n = s.n; }
    }
    own[r * COLS + c] = n;
  }
  // Every arena stands in its own region, whatever the warp did.
  for (const g of REGIONS) {
    const s = SEEDS.get(cell(g).join())!, R = Math.max(2, (PAD_R * 2) / STEP);
    for (let r = Math.floor(s.v * per - R); r <= Math.ceil(s.v * per + R); r++)
      for (let c = Math.floor(s.u * per - R); c <= Math.ceil(s.u * per + R); c++)
        if (r >= 0 && c >= 0 && r < ROWS && c < COLS && Math.hypot(c - s.u * per, r - s.v * per) <= R) own[r * COLS + c] = g.n;
  }
  return own;
})();

export const ownerAt = (x: number, z: number) => {
  const c = Math.round(x / STEP), r = Math.round(z / STEP);
  return c < 0 || r < 0 || c >= COLS || r >= ROWS ? 0 : OWNER[r * COLS + c]!;
};
export const regionAt = (x: number, z: number) => byN.get(ownerAt(x, z));
/** A region's arena: at its seed, somewhere near its cell's middle. */
export const arenaOf = (g: Region) => { const s = SEEDS.get(cell(g).join())!; return { x: s.u * CELL, z: s.v * CELL }; };

// Two regions are neighbours when their pieces share a stretch of border, not just a corner.
const NEIGH = new Map<number, Set<number>>(REGIONS.map((g) => [g.n, new Set()]));
{
  const shared = new Map<string, number>();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const a = OWNER[r * COLS + c]!;
    for (const b of [c + 1 < COLS ? OWNER[r * COLS + c + 1]! : 0, r + 1 < ROWS ? OWNER[(r + 1) * COLS + c]! : 0])
      if (a && b && a !== b) { const k = a < b ? `${a},${b}` : `${b},${a}`; shared.set(k, (shared.get(k) ?? 0) + 1); }
  }
  for (const [k, len] of shared) if (len >= 4) { const [a, b] = k.split(",").map(Number) as [number, number]; NEIGH.get(a)!.add(b); NEIGH.get(b)!.add(a); }
}
export const neighbours = (g: Region): Region[] => [...(NEIGH.get(g.n) ?? [])].map((n) => byN.get(n)!);

/** A region's real ground at world (x, z): its fetched square, mirrored past the edge where its piece pokes out. */
function realAt(hs: Int16Array, n: number, g: Region, x: number, z: number) {
  const m = (t: number) => clamp(t < 0 ? -t : t > 1 ? 2 - t : t, 0, 1);
  const fx = m(x / CELL - cell(g)[0]) * (n - 1), fz = m(z / CELL - cell(g)[1]) * (n - 1);
  const c = Math.min(Math.floor(fx), n - 2), r = Math.min(Math.floor(fz), n - 2), tx = fx - c, tz = fz - r, i = r * n + c;
  return lerp(lerp(hs[i]!, hs[i + 1]!, tx), lerp(hs[i + n]!, hs[i + n + 1]!, tx), tz);
}

/** The world from the bundled coarse ground; `refine` then swaps a region's fine ground in as it is fetched. */
export function buildWorld(raw: unknown): World {
  const coarse = Coarse(raw), cols = COLS, rows = ROWS;
  const w: World = { cols, rows, y: new Float32Array(cols * rows), rough: new Float32Array(cols * rows), pads: new Map(), width: GRID.w * CELL, depth: GRID.h * CELL,
    src: new Map(), coarse: new Map(), raw: new Float32Array(cols * rows), edge: borderDistance(OWNER, cols, rows) };
  for (const g of REGIONS) {
    const b64 = coarse.regions[g.n];
    if (!b64) continue;
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    if (bytes.length !== COARSE_N * COARSE_N * 2) continue;
    const h = new Int16Array(bytes.buffer);
    w.coarse.set(g.n, h); w.src.set(g.n, { n: COARSE_N, h });
  }
  for (let i = 0; i < w.raw.length; i++) w.raw[i] = rawAt(w, i);
  // Near a border, ease into a blurred copy: two real places that never touched meet as a slope, not a step.
  let blur: Float32Array = w.raw;
  for (let pass = 0; pass < 4; pass++) blur = boxBlur(blur, cols, rows, 2);
  for (let i = 0; i < w.y.length; i++) w.y[i] = lerp(blur[i]!, w.raw[i]!, clamp(w.edge[i]! / SEAM, 0, 1));
  // How rough each biome's ground is between samples, blurred so it never steps at a border.
  let rough = new Float32Array(cols * rows);
  for (let i = 0; i < rough.length; i++) { const g = byN.get(OWNER[i]!); rough[i] = g ? ROUGH[g.biome] : 0; }
  for (let pass = 0; pass < 3; pass++) rough = boxBlur(rough, cols, rows, 2);
  w.rough = rough;
  for (const g of REGIONS) setPad(w, g);
  return w;
}

// --- a pack's island: its own map, off the continent (src/packs.ts) ------------------------------------------------
/** Samples across and down a pack's island: LAND's 3 × 2 cells at the continent's spacing (public/packs/<id>/ground.bin). */
export const ISLAND_COLS = LAND[0] * (GROUND_N - 1) + 1, ISLAND_ROWS = LAND[1] * (GROUND_N - 1) + 1;
/** The island's coast, in parts of the map's half-width: a rounded square (a superellipse) roughened by noise. Past
 * it the land sinks to the sea floor over SHORE, so it is an island whatever the real place around it is. */
const COAST = 0.95, SHORE = 0.04;

/** An island's ground from the bytes of its file; undefined when it is not a whole ISLAND_COLS × ISLAND_ROWS. */
export function islandFrom(bytes: Uint8Array): Int16Array | undefined {
  if (bytes.byteLength !== ISLAND_COLS * ISLAND_ROWS * 2) return undefined;
  return new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

/**
 * A pack's island as a World of its own, from its fetched ground (`islandFrom`): the same heights, detail, rivers
 * and water as the continent (heightAt, dry, depthAt work on it), its north-west corner at (0, 0). Its real ground
 * sinks under the sea past COAST, so it is an island with a shore all round and open water at the map's edge.
 */
export function buildIsland(fine: Int16Array): World {
  const cols = ISLAND_COLS, rows = ISLAND_ROWS, width = (cols - 1) * STEP, depth = (rows - 1) * STEP, n = cols * rows;
  const y = new Float32Array(n), rough = new Float32Array(n).fill(ROUGH.island);
  for (let i = 0; i < n; i++) {
    const x = (i % cols) * STEP, z = Math.floor(i / cols) * STEP, u = 2 * x / width - 1, v = 2 * z / depth - 1;
    const r = Math.sqrt(Math.sqrt(u ** 4 + v ** 4)) + 0.02 * noise(x / 900, z / 900, 91), t = clamp((COAST - r) / SHORE + 0.5, 0, 1);
    const sea = toGame(SEA_FLOOR), land = toGame(Math.max(SEA_FLOOR, fine[i]!));
    y[i] = lerp(sea, land, t * t * (3 - 2 * t));
  }
  return { cols, rows, y, rough, pads: new Map(), width, depth, src: new Map(), coarse: new Map(), raw: y, edge: new Float32Array(n).fill(SEAM) };
}

/** Where a pack's place at [u, v] across its island stands on the island's map, metres. */
export const onIsland = (at: readonly [number, number]) => ({ x: at[0] * (ISLAND_COLS - 1) * STEP, z: at[1] * (ISLAND_ROWS - 1) * STEP });

/** Sample i's game height from the ground its region is built from now. */
function rawAt(w: World, i: number) {
  const g = byN.get(OWNER[i]!), s = g && w.src.get(g.n);
  return toGame(g && s ? Math.max(SEA_FLOOR, realAt(s.h, s.n, g, (i % COLS) * STEP, Math.floor(i / COLS) * STEP)) : SEA_FLOOR);
}
/** A level pad above the water for a region's arena marker, at the ground's height there. */
function setPad(w: World, g: Region) {
  if (g.tier === "coming-soon") return;
  const a = arenaOf(g);
  w.pads.set(g.n, { ...a, y: Math.max(0.6, baseAt(w, a.x, a.z) + detailAt(w, a.x, a.z, baseAt(w, a.x, a.z))) });
}

/** The rows and columns [r0, r1, c0, c1] a region's samples span. */
const BOX = new Map<number, [number, number, number, number]>();
function boxOf(n: number): [number, number, number, number] {
  let b = BOX.get(n);
  if (!b) {
    b = [ROWS, -1, COLS, -1];
    for (let i = 0; i < OWNER.length; i++) if (OWNER[i] === n) {
      const r = Math.floor(i / COLS), c = i % COLS;
      b[0] = Math.min(b[0], r); b[1] = Math.max(b[1], r); b[2] = Math.min(b[2], c); b[3] = Math.max(b[3], c);
    }
    BOX.set(n, b);
  }
  return b;
}

/**
 * Builds region n from its fine ground (`fine`, GROUND_N × GROUND_N metres) or, with none, back from its coarse
 * sample, and redraws the heights it and its borders touch. Returns the rows and columns [r0, r1, c0, c1] that
 * changed, or null when the region owns no ground. Other regions' heights are untouched, so the world a test
 * walks is the same one the browser starts with.
 */
export function refine(w: World, n: number, fine?: Int16Array): [number, number, number, number] | null {
  const g = byN.get(n), coarse = w.coarse.get(n), [r0, r1, c0, c1] = boxOf(n);
  if (!g || !coarse || r1 < 0) return null;
  if (fine && fine.length !== GROUND_N * GROUND_N) fine = undefined;
  w.src.set(n, fine ? { n: GROUND_N, h: fine } : { n: COARSE_N, h: coarse });
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const i = r * COLS + c; if (OWNER[i] === n) w.raw[i] = rawAt(w, i); }
  // The blur reaches 8 samples (4 passes of radius 2) and the seam 6: blur a crop padded past both, keep the middle.
  const P = 8, Q = P + 8, ur0 = Math.max(0, r0 - P), ur1 = Math.min(ROWS - 1, r1 + P), uc0 = Math.max(0, c0 - P), uc1 = Math.min(COLS - 1, c1 + P);
  const cr0 = Math.max(0, r0 - Q), cr1 = Math.min(ROWS - 1, r1 + Q), cc0 = Math.max(0, c0 - Q), cc1 = Math.min(COLS - 1, c1 + Q), cw = cc1 - cc0 + 1, ch = cr1 - cr0 + 1;
  let blur: Float32Array = new Float32Array(cw * ch);
  for (let r = 0; r < ch; r++) for (let c = 0; c < cw; c++) blur[r * cw + c] = w.raw[(cr0 + r) * COLS + cc0 + c]!;
  for (let pass = 0; pass < 4; pass++) blur = boxBlur(blur, cw, ch, 2);
  for (let r = ur0; r <= ur1; r++) for (let c = uc0; c <= uc1; c++) {
    const i = r * COLS + c;
    w.y[i] = lerp(blur[(r - cr0) * cw + c - cc0]!, w.raw[i]!, clamp(w.edge[i]! / SEAM, 0, 1));
  }
  setPad(w, g);
  return [ur0, ur1, uc0, uc1];
}

// --- the fine ground: what lies between two samples 200 m apart --------------------------------------------------
// The real elevation gives the hills; a seeded fractal adds the ridges, hummocks, gullies and boulder fields a
// region of that biome has, so the ground under your feet is never a flat 200 m facet. The two big octaves
// (LARGE of them) are hills in their own right and, where the ground is rough, ridged: the noise folded so its
// crests are sharp and its hollows wide, the way eroded ranges run. The small ones are the texture underfoot.
// Rough in the mountains, gentle on the plains and the swamp, none under the sea, and fading out on the beach.
const ROUGH: Record<Biome, number> = {
  "pine-barrens": 1.2, forest: 2.4, rainforest: 2.6, lake: 1.2, desert: 2, swamp: 0.4, plains: 0.8, highlands: 3.6, valley: 2.4, jungle: 2.2,
  island: 1.4, mountains: 6, river: 1, coast: 1.8, savanna: 1, tundra: 1.4, steppe: 0.8,
};
const OCTAVES: [number, number][] = [[1500, 3], [620, 1.7], [190, 1], [72, 0.5], [27, 0.24], [10, 0.1]]; // wavelength m, weight
/** How many of OCTAVES are the big ones: hills that the mid-distance ground still draws (src/world/view.ts). */
export const LARGE = 2;
/** Noise folded into ridges: crests at ±1 become sharp peaks, and the middle a broad valley floor. */
const ridged = (n: number) => 1 - 2 * Math.abs(n);
/**
 * The fine detail at (x, z), metres, for ground whose coarse height there is `base`: octaves `lo` up to `hi` of
 * OCTAVES (all by default). Rougher ground gets a ridged shape in the big octaves, and high ground is a little
 * rougher than the valley floor of the same region.
 */
export function detailAt(w: World, x: number, z: number, base: number, lo = 0, hi = OCTAVES.length): number {
  if (base <= 0) return 0;
  const rough = sample(w.rough, w, x, z), ridge = clamp((rough - 1.6) / 3, 0, 1);
  let d = 0;
  // The big hills grow with the land's own relief: flat country stays flat, a range gets its ridges.
  const relief = clamp(base / 14, 0.3, 1);
  for (let k = lo; k < hi; k++) {
    const [l, a] = OCTAVES[k]!, n = noise(x / l, z / l, 31 + k);
    d += a * (k < LARGE ? lerp(n, ridged(n), ridge) * relief : n);
  }
  return d * rough * (0.7 + 0.3 * clamp(base / 30, 0, 1)) * clamp(base / 1.5, 0, 1);
}
/** Bilinear between samples of a per-sample field. */
export function sample(f: Float32Array, w: Pick<World, "cols" | "rows">, x: number, z: number) {
  const fx = clamp(x / STEP, 0, w.cols - 1.001), fz = clamp(z / STEP, 0, w.rows - 1.001);
  const c = Math.floor(fx), r = Math.floor(fz), tx = fx - c, tz = fz - r, i = r * w.cols + c;
  return lerp(lerp(f[i]!, f[i + 1]!, tx), lerp(f[i + w.cols]!, f[i + w.cols + 1]!, tx), tz);
}
const baseAt = (w: World, x: number, z: number) => sample(w.y, w, x, z);
// --- rivers: channels cut where a slow noise crosses zero, so they wind across the country and over borders ---------
// A channel is about 10 m to either side of the line and RIVER_D deep in the middle, and runs only on land that
// stands above the sea. Its water lies a little under the uncut ground, so the banks are dry and the middle a wade.
// The sea is water at 0 everywhere.
const RIVER_D = 2.6, RIVER_FILL = 0.55; // the water stands this much of the depth above the channel floor
/** The slow noise whose zero is a river's midstream; about 0.008 of it is a bank. */
export const riverLine = (x: number, z: number) => noise(x / 1100, z / 1100, 81) + 0.35 * noise(x / 380, z / 380, 82);
/** How much of a river's channel (x, z) is in, 0 (bank) to 1 (midstream); 0 away from any river. */
export function riverAt(x: number, z: number): number {
  const t = 1 - Math.abs(riverLine(x, z)) / 0.008;
  return t <= 0 ? 0 : t * t * (3 - 2 * t);
}
/** How deep a river may run where the ground stands `base` high: nothing in the sea, full a couple of metres up. */
const riverDepth = (base: number) => RIVER_D * clamp((base - 1) / 2, 0, 1);
/** Metres a river cuts out of ground that stands `base` high at (x, z). */
const riverCut = (x: number, z: number, base: number) => riverDepth(base) * riverAt(x, z);
const LAKE_D = 1.5; // metres deep in the middle: a wade, like a river
/** Whether (x, z) is out on lake l's water. */
export const onLake = (l: Lake | undefined, x: number, z: number): l is Lake => !!l && Math.hypot(l.x - x, l.z - z) < l.r;
/** The ground where a lake lies: its bed and its island measured from the water's level, a beach round it a step above the
 * water, and then the land's own height `h` again. */
function lakeBed(l: Lake, x: number, z: number, h: number): number {
  const d = Math.hypot(l.x - x, l.z - z) / l.r, ease = (a: number, b: number) => { const t = clamp((d - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const bed = l.level + lerp(-(l.deep ?? LAKE_D), 0.7, ease(0.72, 1.06)) + (l.isle ? (l.isle + LAKE_D) * (1 - ease(0.1, 0.34)) : 0);
  return lerp(bed, h, ease(1.06, l.rim ?? 1.5));
}
/** The water's surface at (x, z): a lake's, a river's where one runs (under the uncut ground), else the sea's at 0. */
export function waterAt(w: World, x: number, z: number): number {
  const base = baseAt(w, x, z), lake = w.land?.lakeAt(x, z);
  if (onLake(lake, x, z)) return lake.level;
  if (riverAt(x, z) <= 0 || riverDepth(base) <= 0) return 0;
  return Math.max(0, surface(w, x, z, base, 1, 1, 1, 0) - riverDepth(base) * (1 - RIVER_FILL));
}
/** Water over the ground at (x, z), metres: positive is under water. */
export const depthAt = (w: World, x: number, z: number) => waterAt(w, x, z) - heightAt(w, x, z);
/** Dry, walkable ground: stands `min` above the sea and no river runs over it. */
export const dry = (w: World, x: number, z: number, min = 0.3) => heightAt(w, x, z) > min && depthAt(w, x, z) < -0.05;

/**
 * The ground at (x, z) from a coarse height `base` (the real one, or a lower one while a piece is unformed):
 * `big` of the big octaves' hills added, `small` of the texture underfoot, `pad` of the way flattened onto an
 * arena's pad, and `river` of the river channels cut. heightAt is all of all four. `rise` is what the landform there
 * adds (landform.ts; a coarse patch passes its own, read off its grid), by `pad` like the pads.
 */
export function surface(w: World, x: number, z: number, base: number, big = 1, small = big, pad = 1, river = 1, rise = w.land && pad > 0 ? w.land.rise(x, z) : 0): number {
  let h = base + (big === small ? big * detailAt(w, x, z, base) : big * detailAt(w, x, z, base, 0, LARGE) + small * detailAt(w, x, z, base, LARGE));
  h += pad * rise;
  if (river > 0) h -= river * riverCut(x, z, base);
  const lake = pad > 0 ? w.land?.lakeAt(x, z) : undefined;
  if (lake) h = lerp(h, lakeBed(lake, x, z, h), pad);
  const p = pad > 0 ? w.pads.get(ownerAt(x, z)) : undefined;
  if (p) { const d = Math.hypot(x - p.x, z - p.z); if (d < PAD_R) h = lerp(h, lerp(p.y, h, clamp((d - PAD_R / 2) / (PAD_R / 2), 0, 1)), pad); }
  return h;
}

/** Samples from each sample to the nearest one owned by someone else (a two-pass chamfer). */
function borderDistance(own: Uint8Array, cols: number, rows: number): Float32Array {
  const d = new Float32Array(cols * rows).fill(1e9), D = Math.SQRT2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, o = own[i];
    if ((c > 0 && own[i - 1] !== o) || (c < cols - 1 && own[i + 1] !== o) || (r > 0 && own[i - cols] !== o) || (r < rows - 1 && own[i + cols] !== o)) d[i] = 0;
  }
  const relax = (i: number, j: number, k: number) => { if (d[j]! + k < d[i]!) d[i] = d[j]! + k; };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c > 0) relax(i, i - 1, 1);
    if (r > 0) { relax(i, i - cols, 1); if (c > 0) relax(i, i - cols - 1, D); if (c < cols - 1) relax(i, i - cols + 1, D); }
  }
  for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
    const i = r * cols + c;
    if (c < cols - 1) relax(i, i + 1, 1);
    if (r < rows - 1) { relax(i, i + cols, 1); if (c < cols - 1) relax(i, i + cols + 1, D); if (c > 0) relax(i, i + cols - 1, D); }
  }
  return d;
}

function boxBlur(src: Float32Array, cols: number, rows: number, rad: number): Float32Array<ArrayBuffer> {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let s = 0, k = 0;
    for (let d = -rad; d <= rad; d++) { const cc = c + d; if (cc >= 0 && cc < cols) { s += src[r * cols + cc]!; k++; } }
    tmp[r * cols + c] = s / k;
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let s = 0, k = 0;
    for (let d = -rad; d <= rad; d++) { const rr = r + d; if (rr >= 0 && rr < rows) { s += tmp[rr * cols + c]!; k++; } }
    out[r * cols + c] = s / k;
  }
  return out;
}

/** Game height of the ground at (x, z): the samples, the fine detail between them, the arena pads. Below 0 is under the sea. */
export const heightAt = (w: World, x: number, z: number): number => surface(w, x, z, baseAt(w, x, z));

/**
 * The regions you may walk into. The Pine Barrens is open from the start; beating a region's arena opens
 * the roads to its neighbours. The high-level south opens like the rest, and once one of it is open the
 * whole of it is, since there are no arenas there to beat. Coming-soon regions never open.
 */
export function openRegions(beaten: ReadonlySet<number>): Set<number> {
  const open = reach(beaten);
  if (can) for (const n of Object.keys(GATES).map(Number)) if (!can.has(GATES[n]!.needs)) open.delete(n);
  return open;
}

/** The road: the playable regions in the order a player who takes the lowest-numbered open region each time beats
 * them, region 1 first (1, 2, 3, 5, 4, ...: the lakes open before the northwest). Faction steps and levels follow it.
 * The gates don't hold here (a flier and a swimmer are along), so it is the same road whoever is in the line-up. */
export function road(): number[] {
  const playable = REGIONS.filter((g) => g.tier === "playable").map((g) => g.n), done: number[] = [];
  while (done.length < playable.length) {
    const open = reach(new Set(done)), next = playable.find((n) => open.has(n) && !done.includes(n));
    if (next === undefined) break;
    done.push(next);
  }
  return done;
}

// Some roads need more than an arena: a creature in your line-up that can get you across. Beat the Jersey Devil, bind it,
// keep it in the line-up, and the flier crosses the gorge to Mothman's hollows. The road south to the Valley of Mexico
// is dry land all the way: it waits on one mythic (`WAITS`), not on a beast. Past it is water: a swimmer (Champ, the
// Lizard Man, or the ahuizotl you just beat) carries you over the gulf, and the Andes need a flier for the passes. So
// the map opens by what you have collected, not by your level (docs/ROAD-SOUTH.md).
export type Travel = "flier" | "swimmer";
const GULF = "the gulf is too wide to wade: bring a swimmer in your line-up (Champ, the Lizard Man, the Loveland Frogman: a beast of the water you have bound)";
export const GATES: Record<number, { needs: Travel; why: string }> = {
  2: { needs: "flier", why: "a gorge too wide to walk: bring a flier in your line-up (the Jersey Devil, once you have beaten it and bound it)" },
  ...Object.fromEntries([10, 11, 12, 14, 15, 16].map((n) => [n, { needs: "swimmer" as const, why: GULF }])),
  13: { needs: "flier", why: "passes too high to climb: bring a flier in your line-up to glide them" },
};
/** Roads that wait on one region's mythic, whichever neighbour you come from: the road south starts at the Ozarks. */
export const WAITS: Readonly<Record<number, number>> = { 9: 8 };
const mayOpen = (n: number, beaten: ReadonlySet<number>) => WAITS[n] === undefined || beaten.has(WAITS[n]!) || beaten.has(n);
/** What a creature can carry you over: a flyer flies, a beast whose first field is the tide swims. */
export const travelOf = (c: { archetype: string; fields?: readonly string[] }): Travel[] =>
  [...(c.archetype === "flyer" ? ["flier" as const] : []), ...(c.fields?.[0] === "tide" ? ["swimmer" as const] : [])];
let can: ReadonlySet<Travel> | null = null;
/** Sets who is in the line-up; `null` (the default, for the bots and the sim) means no gate holds. */
export const setTravel = (party: readonly { archetype: string; fields?: readonly string[] }[] | null) => { can = party && new Set(party.flatMap(travelOf)); };
/** Whether the line-up can travel this way (always, for the bots and the sim). */
export const canTravel = (t: Travel) => !can || can.has(t);

export const PACE_MAX = 20;  // m/s: no beast carries you faster than the ground streams in (a near patch every 3 s)
const GLIDE_SLOPE = -0.08;   // the ground falling this steeply ahead (metres down per metre on) and a flier glides
const PADDLE = 1.6;          // the canoe's pace over walking's or running's: as fast as a friend's page believes (src/net/party.ts RUN_MPS)
const STEEP = 0.8;           // the ground climbing more steeply than this ahead and you scramble up it on your hands
export type Gait = "walk" | "wade" | "swim" | "glide" | "climb" | "paddle";
/**
 * How fast you cross the ground, and how: `v` is the pace on dry level ground (walking or running), `depth` the water over the ground where you
 * stand (above WADE_DEPTH is a wade at under half pace, or a swim with a swimmer along), `slope` the ground's fall ahead
 * (negative is downhill: a flier glides it half as fast again; a cliff is a slow scramble up, never a wall, so nobody is
 * shut in anywhere). `boat` is the canoe under you (tools.ts): water becomes a road. Never past PACE_MAX.
 */
export function pace(v: number, depth: number, slope: number, boat = false): { v: number; gait: Gait } {
  if (boat) return { v: Math.min(PACE_MAX, v * PADDLE), gait: "paddle" };
  const wet = depth > WADE_DEPTH, gait: Gait = wet ? (can?.has("swimmer") ? "swim" : "wade") : slope < GLIDE_SLOPE && can?.has("flier") ? "glide" : slope > STEEP ? "climb" : "walk";
  const k = gait === "wade" ? 0.45 : gait === "swim" ? 1.25 : gait === "glide" ? 1.5 : gait === "climb" ? Math.max(0.12, 0.45 * STEEP / slope) : 1;
  return { v: Math.min(PACE_MAX, v * k), gait };
}
export const WADE_DEPTH = 0.1; // water this deep over the ground is a wade (or a swim)

/** The gate holding region g shut: only its arena road is open, but the line-up can't cross. */
export const gateShut = (g: Region, beaten: ReadonlySet<number>) => GATES[g.n] && reach(beaten).has(g.n) && !openRegions(beaten).has(g.n) ? GATES[g.n] : undefined;

/** Every region the beaten arenas open, the gates aside (`openRegions` holds them; src/next.ts weighs them itself). */
export function reach(beaten: ReadonlySet<number>): Set<number> {
  const open = new Set<number>([1]);
  for (const n of beaten) {
    const g = REGIONS.find((x) => x.n === n);
    if (!g) continue;
    open.add(n);
    for (const o of neighbours(g)) if (o.tier !== "coming-soon" && mayOpen(o.n, beaten)) open.add(o.n);
  }
  const queue = REGIONS.filter((g) => g.tier === "high-level" && open.has(g.n));
  while (queue.length) for (const o of neighbours(queue.pop()!)) if (o.tier === "high-level" && !open.has(o.n)) { open.add(o.n); queue.push(o); }
  return open;
}

/**
 * The arena that opens the road to closed region g: an open, unbeaten playable neighbour, the one you're
 * in (`from`) first when it qualifies; a road that waits on one mythic names that one. Undefined when g is already open, or no such arena borders it.
 */
export function opensRoadTo(g: Region, beaten: ReadonlySet<number>, from = 0): Region | undefined {
  const open = openRegions(beaten);
  if (open.has(g.n)) return undefined;
  if (WAITS[g.n]) return REGIONS.find((o) => o.n === WAITS[g.n]);
  const near = neighbours(g).filter((o) => o.tier === "playable" && open.has(o.n) && !beaten.has(o.n));
  return near.find((o) => o.n === from) ?? near[0];
}

export interface Walker {
  x: number; z: number;
  region: number;  // where you are
  home: number;    // the last playable region you were in: where a lost fight sends you back to
  armed: boolean;  // false while you stand on an arena marker you just came out of
  wild: number;    // metres walked in high-level country since the last encounter
}
export type WalkEvent =
  | { kind: "enter"; region: Region }
  | { kind: "blocked"; region: Region | undefined; why: "sea" | "soon" | "locked" | "gate" }
  | { kind: "arena"; region: Region }
  | { kind: "wild"; region: Region };

export function spawn(n = 1): Walker {
  const g = REGIONS.find((x) => x.n === n) ?? REGIONS[0]!, a = arenaOf(g);
  return { x: a.x, z: a.z + ARENA_R * 3, region: g.n, home: g.n, armed: true, wild: 0 };
}

/** Moves the walker by (dx, dz) metres if the ground there is open, sliding along a closed border. `fence`, when
 * given, closes more ground inside open regions (a trail's sections not reached yet, src/world/trail.ts): true blocks.
 * `solid`, when given, says where a wall stands (a cabin's, poi.ts inWalls): you slide along it with no word said, and
 * a walker already inside one (an old save) may walk out. `dock`, when given, says where you may walk past a region's
 * ground anyway (a port town's pier out over the sea, ferry.ts): out there your region stays the one you came from. */
export function walk(me: Walker, dx: number, dz: number, beaten: ReadonlySet<number>, fence?: (x: number, z: number) => boolean, solid?: (x: number, z: number) => boolean, dock?: (x: number, z: number) => boolean): WalkEvent[] {
  const out: WalkEvent[] = [], open = openRegions(beaten);
  open.add(me.region); // where you stand stays walkable, even after the beast that brought you left the line-up
  const walled = solid && !solid(me.x, me.z) ? solid : undefined;
  const can = (x: number, z: number) => {
    if (walled?.(x, z)) return false;
    if (x < 0 || z < 0 || x >= GRID.w * CELL || z >= GRID.h * CELL) return false;
    const g = regionAt(x, z);
    if (!g && dock?.(x, z)) return true;
    if (g && open.has(g.n) && fence?.(x, z)) {
      if (!out.some((e) => e.kind === "blocked")) out.push({ kind: "blocked", region: g, why: "gate" });
      return false;
    }
    if (g && open.has(g.n)) return true;
    if (!out.some((e) => e.kind === "blocked")) out.push({ kind: "blocked", region: g, why: !g ? "sea" : g.tier === "coming-soon" ? "soon" : "locked" });
    return false;
  };
  const x0 = me.x, z0 = me.z;
  if (can(me.x + dx, me.z)) me.x += dx;
  if (can(me.x, me.z + dz)) me.z += dz;
  const g = regionAt(me.x, me.z);
  if (!g) return out; // out on a pier
  if (g.n !== me.region) {
    me.region = g.n; me.wild = 0;
    if (g.tier === "playable") me.home = g.n;
    out.push({ kind: "enter", region: g });
  }
  if (g.tier === "playable") {
    const a = arenaOf(g), d = Math.hypot(me.x - a.x, me.z - a.z);
    if (d < ARENA_R && me.armed) { me.armed = false; out.push({ kind: "arena", region: g }); }
    else if (d > ARENA_R * 2) me.armed = true;
  } else if (g.tier === "high-level") {
    me.wild += Math.hypot(me.x - x0, me.z - z0);
    if (me.wild >= WILD_EVERY) { me.wild = 0; out.push({ kind: "wild", region: g }); }
  }
  return out;
}

/** After a fight lost in the wild or an arena: back on your last playable arena's doorstep. */
export function sendHome(me: Walker) {
  Object.assign(me, spawn(me.home));
}

// --- what you've seen: the map fills in as you walk ---------------------------------------------------------
export const FOG = 160; // metres a cell of the fog covers
export const FOG_W = Math.ceil((GRID.w * CELL) / FOG), FOG_H = Math.ceil((GRID.h * CELL) / FOG);
const SIGHT = 360;     // metres you see around you
/** The region at the middle of each fog cell. */
const FOG_OWNER = Uint8Array.from({ length: FOG_W * FOG_H }, (_, i) => ownerAt(((i % FOG_W) + 0.5) * FOG, (Math.floor(i / FOG_W) + 0.5) * FOG));
const FOG_SIZE = new Map<number, number>();
for (const n of FOG_OWNER) if (n) FOG_SIZE.set(n, (FOG_SIZE.get(n) ?? 0) + 1);

/** One bit per fog cell, set once seen. */
export const newSeen = () => new Uint8Array(Math.ceil((FOG_W * FOG_H) / 8));
export const isSeen = (seen: Uint8Array, i: number) => (seen[i >> 3]! & (1 << (i & 7))) !== 0;

/** Clears the fog around (x, z), `sight` metres off. How many cells it cleared. */
export function explore(seen: Uint8Array, x: number, z: number, sight = SIGHT): number {
  let fresh = 0;
  const r = Math.ceil(sight / FOG), cx = Math.floor(x / FOG), cz = Math.floor(z / FOG);
  for (let j = cz - r; j <= cz + r; j++) for (let k = cx - r; k <= cx + r; k++) {
    if (k < 0 || j < 0 || k >= FOG_W || j >= FOG_H || Math.hypot((k + 0.5) * FOG - x, (j + 0.5) * FOG - z) > sight) continue;
    const i = j * FOG_W + k;
    if (!isSeen(seen, i)) { seen[i >> 3]! |= 1 << (i & 7); fresh++; }
  }
  return fresh;
}

/** How much of region n you've seen, 0 to 1. */
export function explored(seen: Uint8Array, n: number): number {
  let k = 0;
  for (let i = 0; i < FOG_OWNER.length; i++) if (FOG_OWNER[i] === n && isSeen(seen, i)) k++;
  return k / (FOG_SIZE.get(n) ?? 1);
}

// --- wild creatures roaming the open regions -------------------------------------------------------------------
// The country between the arenas is split into dens DEN metres across. Some dens hold one wild creature from
// the region's own legends (now and then one wandered over from the regions either side on the route),
// circling its den. Walk into one and it fights you; win and it joins your party. Where a den is and who
// lives there come from a hash of the den, and where it has wandered to from the time, so the same den
// always holds the same creature and a test can say where it will be.
export const MEET_R = 3.5;       // walk this close to a wild creature to fight it
export const NIGHT_MEET_R = 9;   // out in the open after dark, they come at you from this far
export const TICK_R = 2;         // dens further than this many regions from you stop ticking

export interface Wild { den: string; id: string; region: number; level: number; x: number; z: number; heading: number }

/** Who may roam region n on a day: its own creatures three times over and the ones from the regions either side
 * once, each as often as its tier turns up (src/tiers.ts); a mythic never roams; a
 * region's boss may, but the ink won't hold it before its lair (journey.ts `elusive`); event creatures keep their season (and
 * an in-season pack's, src/packs.ts, roam every region, so you meet the pack before its island), and the night
 * ones (`NIGHT` there) come out only when `night` is set. */
const pools = new Map<string, Map<number, string[]>>();
export function poolOf(n: number, date: Date, night = false): string[] {
  const day = `${date.getMonth()}-${date.getDate()}-${night}`;
  let byRegion = pools.get(day);
  if (!byRegion) {
    const roaming = roamingEvents(date);
    byRegion = new Map(REGIONS.map((g) => [g.n, CREATURES.flatMap((c) => {
      const home = c.region === g.n, t = tierOf(c.id);
      if (!inSeason(c.id, date) || !awake(c.id, night) || t === "mythic" || !(home || roaming.has(c.id) || Math.abs(c.region - g.n) === 1)) return [];
      return Array<string>(ROAM_WEIGHT[t] * (home ? 3 : 1)).fill(c.id);
    })]));
    if (pools.size > 1) pools.clear();
    pools.set(day, byRegion);
  }
  return byRegion.get(n) ?? [];
}


/** The wild creatures within `radius` of (x, z) at time `t` seconds, on ground you may walk; at `night`, the night ones too. */
export function wildsNear(w: World, x: number, z: number, t: number, open: ReadonlySet<number>, radius = 200, date = new Date(), night = false): Wild[] {
  const out: Wild[] = [];
  for (let cz = Math.floor((z - radius) / DEN); cz <= Math.floor((z + radius) / DEN); cz++)
    for (let cx = Math.floor((x - radius) / DEN); cx <= Math.floor((x + radius) / DEN); cx++) {
      if (hash(cx, cz, DEN_SALT.holds) > DEN_CHANCE) continue;
      const [hx, hz] = denHead(cx, cz);
      if (Math.max(Math.abs(Math.floor(hx / CELL) - Math.floor(x / CELL)), Math.abs(Math.floor(hz / CELL) - Math.floor(z / CELL))) > TICK_R) continue; // too far to be worth ticking
      const g = regionAt(hx, hz), pool = g && poolOf(g.n, date, night);
      if (!g || g.tier !== "playable" || !open.has(g.n) || !pool?.length || heightAt(w, hx, hz) <= 0.3) continue;
      const a = arenaOf(g);
      if (w.land?.lakeAt(hx, hz)) continue; // nor on a lake's bed
      if (Math.hypot(hx - a.x, hz - a.z) < PAD_R * 3) continue; // the arena's doorstep is kept clear
      // It circles its den: a slow lap with the radius breathing in and out.
      const ph = hash(cx, cz, 44) * 6.283, spin = hash(cx, cz, 45) < 0.5 ? -1 : 1, ang = ph + spin * t * 0.05, rr = 14 + 8 * Math.sin(t * 0.11 + ph);
      const wx = hx + Math.cos(ang) * rr, wz = hz + Math.sin(ang) * rr;
      if (Math.hypot(wx - x, wz - z) > radius || heightAt(w, wx, wz) <= 0.1 || ownerAt(wx, wz) !== g.n) continue;
      const id = pool[Math.floor(hash(cx, cz, DEN_SALT.who) * pool.length)]!;
      out.push({ den: `${cx},${cz}`, id, region: g.n, level: wildLevel(g.n, hash(cx, cz, DEN_SALT.level)) + TIER_LEVEL[tierOf(id)], x: wx, z: wz, heading: ang + spin * Math.PI / 2 });
    }
  return out;
}

export const SCATTER_R = 60; // a fight's noise sends off the wild ones this near
/** The dens gone quiet after your fight at `den`: its own, and every roamer's near you, so the next one along isn't on
 *  you before you've taken a step. A hunt's lair and a stone's keeper stay put. */
export const scattered = (me: Walker, wilds: readonly Wild[], den: string): string[] =>
  [den, ...wilds.flatMap((c) => c.den !== den && !/^(hunt|keeper|mythic):/.test(c.den) && Math.hypot(c.x - me.x, c.z - me.z) < SCATTER_R ? [c.den] : [])];

/** The wild creature you've walked into, if any: the nearest within `reach` whose den isn't calm. */
export function meet(me: Walker, wilds: readonly Wild[], calm: ReadonlySet<string>, reach = MEET_R): Wild | undefined {
  let best: Wild | undefined, bd = reach;
  for (const c of wilds) { const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < bd && !calm.has(c.den)) { bd = d; best = c; } }
  return best;
}
