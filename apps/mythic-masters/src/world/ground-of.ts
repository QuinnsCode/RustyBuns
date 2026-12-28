// Whose land you are on, and how deep in it you are (#8262). Each section's keeper and each region's mythic keeps the
// ground round its stone in four rings: one odd thing at the edge, then its signs, then the land itself is its own, then
// its den. The rings blend (`depthAt` is one smooth number), and after dark they reach a third further.
// Once a keeper is beaten or bound its land goes back to the birds, so only the ones still ahead of you hold any.
// This says who, how deep, and where every sign lies, the same every journey; the words are content/grounds.json.
// No three.js and no DOM: ground-view.ts draws it, the tests walk it.
import { clamp, lerp } from "@rustybuns/util";
import { arr, Bad, obj, rec, str, type Of } from "@rustybuns/util/guard";
import raw from "../../content/grounds.json";
import { SECTIONS, sections } from "../journey.ts";
import { REGIONS } from "../regions.ts";
import { creature, type Creature } from "../roster.ts";
import { onLodge } from "./lodges.ts";
import { inBuilding } from "./pines.ts";
import { hash } from "./seed.ts";
import { onLot } from "./towns.ts";
import { pointAt, TRAILS, WORLD, type Trail } from "./trail.ts";
import { dry, ownerAt } from "./world.ts";

/** Metres from the den to the outside of each ring by day: the edge, its signs, its changed land, its den. */
export const RINGS = [220, 140, 80, 35] as const;
/** After dark every ring reaches this much further. */
export const NIGHT_REACH = 4 / 3;
export const CLUE_R = 6; // walk this close to a den's best sign, by day, to read it

export const KINDS = ["cat", "bird", "water", "digger", "giant"] as const;
export type Kind = (typeof KINDS)[number];

const Said = obj({ /** What the Book says on the way in, a ring at a time. */ lines: arr(str(200, { min: 1 }), 4, { min: 4 }), /** What its best sign tells you, by day. */ clue: str(240, { min: 1 }) });
const Words = obj({ creatures: rec(Said, 100), kinds: obj({ cat: Said, bird: Said, water: Said, digger: Said, giant: Said }), back: arr(str(200, { min: 1 }), 12, { min: 1 }) });
type Said = Of<typeof Said>;
export const WORDS = Words(raw);

/** The pieces a land is told with; ground-view.ts holds the shape of each. */
export const THINGS = ["claws", "snag", "axe", "boots", "gate", "goat", "boat", "reeds", "pool", "lamp", "mothlamp", "bunker", "beads", "shirt", "horn", "blackrock", "emberring", "xtree", "cairn", "leanto", "chimney", "cradle", "burntpine",
  "star", "ironfeather", "ironnest", "ring", "orb", "vent", "kettle", "corn", "fence", "splinters", "wall", "stack", "icepool", "rod", "tonic", "frost", "bridge", "lily", "ledge", "bones", "feather", "nest", "hole", "mound", "boulder"] as const;
export type Thing = (typeof THINGS)[number];
export type Track = "six" | "cat" | "wolf" | "turning" | "hoof" | "foot" | "web" | "claw" | "stub" | "hand" | "drag" | "skid";
export type Drift = "moths" | "steam" | "embers" | "sparks" | "flies" | "flakes" | "glow";

export interface Look {
  kind: Kind;
  /** The one odd thing at the edge. */
  edge: Thing;
  signs: readonly Thing[];
  land: readonly Thing[];
  den: Thing;
  track: Track;
  /** The colour the ground turns, how far (0 to 1), and how much of its grass is gone at the den (0 to 1). */
  soil: number; stain: number; bare: number;
  /** How much sooner its ground turns than most, in rings: a lake's shore is wet a long way out. */
  early?: number;
  /** The colour of its mist, and how thick it lies at the den (0 to 1). */
  mist: number; thick: number;
  /** Eyes at the edge of your sight after dark: colour, metres up, metres between, size. `day`: a shape that hangs back at the edge by day too. */
  eyes?: { colour: number; up: number; gap: number; size: number; day?: boolean };
  drift?: Drift;
}

const LOOKS: Record<string, Look> = {
  "wampus-cat": { kind: "cat", edge: "claws", signs: ["claws", "claws", "claws", "bones"], land: ["claws", "claws", "bones"], den: "ledge", track: "six", soil: 0x3c3226, stain: 0.55, bare: 0.7, mist: 0x4a4e3e, thick: 0.45, eyes: { colour: 0xd8ff4a, up: 0.9, gap: 0.3, size: 0.13 } },
  hidebehind: { kind: "cat", edge: "axe", signs: ["boots", "axe", "boots"], land: ["snag", "boots", "axe"], den: "snag", track: "claw", soil: 0x2a241e, stain: 0.6, bare: 0.8, mist: 0x2e3436, thick: 0.65, eyes: { colour: 0xe8e4d0, up: 1.9, gap: 0.16, size: 0.07, day: true } },
  chupacabra: { kind: "cat", edge: "gate", signs: ["goat", "bones", "goat"], land: ["goat", "bones", "hole"], den: "hole", track: "claw", soil: 0x9a8a6a, stain: 0.6, bare: 0.9, mist: 0x8a6a4c, thick: 0.4, eyes: { colour: 0xff2a1a, up: 0.7, gap: 0.22, size: 0.12 }, drift: "flies" },
  champ: { kind: "water", edge: "boat", signs: ["pool", "reeds", "boat", "reeds"], land: ["pool", "reeds", "reeds"], den: "pool", track: "drag", soil: 0x2c302a, early: 1.5, stain: 0.85, bare: 0.9, mist: 0x8fa8b0, thick: 0.45, eyes: { colour: 0x8affd8, up: 2.6, gap: 0.42, size: 0.13 } },
  mothman: { kind: "bird", edge: "mothlamp", signs: ["lamp", "lamp", "feather"], land: ["lamp", "burntpine", "lamp"], den: "bunker", track: "claw", soil: 0x8a8a88, stain: 0.6, bare: 0.6, mist: 0x6a6468, thick: 0.6, eyes: { colour: 0xff1808, up: 3.1, gap: 0.62, size: 0.3 }, drift: "moths" },
  rougarou: { kind: "cat", edge: "beads", signs: ["shirt", "shirt", "bones"], land: ["shirt", "fence", "bones"], den: "leanto", track: "turning", soil: 0x33301f, stain: 0.55, bare: 0.4, mist: 0x5a6a48, thick: 0.65, eyes: { colour: 0xffb020, up: 1.9, gap: 0.26, size: 0.12 } },
  "ozark-howler": { kind: "cat", edge: "blackrock", signs: ["horn", "blackrock", "horn"], land: ["burntpine", "blackrock", "horn"], den: "emberring", track: "cat", soil: 0x191512, stain: 0.75, bare: 0.95, mist: 0x5a3a30, thick: 0.55, eyes: { colour: 0xff5a10, up: 1.3, gap: 0.34, size: 0.15 }, drift: "embers" },
  sasquatch: { kind: "giant", edge: "xtree", signs: ["snag", "xtree", "cairn"], land: ["xtree", "cairn", "snag"], den: "leanto", track: "foot", soil: 0x3e3020, stain: 0.45, bare: 0.4, mist: 0x5a6e62, thick: 0.6, eyes: { colour: 0xffc890, up: 2.7, gap: 0.3, size: 0.1 } },
  "jersey-devil": { kind: "bird", edge: "chimney", signs: ["burntpine", "fence", "burntpine"], land: ["burntpine", "burntpine", "fence"], den: "cradle", track: "hoof", soil: 0x2a2420, stain: 0.6, bare: 0.8, mist: 0x5c4a48, thick: 0.6, eyes: { colour: 0xff6a20, up: 2.2, gap: 0.26, size: 0.12 }, drift: "embers" },
  snallygaster: { kind: "bird", edge: "star", signs: ["star", "ironfeather", "star"], land: ["star", "ironfeather", "ironfeather"], den: "ironnest", track: "claw", soil: 0x6a4630, stain: 0.55, bare: 0.6, mist: 0x786a5e, thick: 0.4, eyes: { colour: 0x9ad8ff, up: 2.6, gap: 0.24, size: 0.11 } },
  "flatwoods-monster": { kind: "digger", edge: "ring", signs: ["burntpine", "ring", "vent"], land: ["vent", "burntpine", "ring"], den: "orb", track: "skid", soil: 0x8a8a3a, stain: 0.6, bare: 0.7, mist: 0x8aa850, thick: 0.8, eyes: { colour: 0xff8a20, up: 2.8, gap: 0.4, size: 0.2 }, drift: "glow" },
  teakettler: { kind: "digger", edge: "kettle", signs: ["vent", "kettle", "vent"], land: ["vent", "vent", "burntpine"], den: "vent", track: "stub", soil: 0xb0a890, stain: 0.5, bare: 0.7, mist: 0xe0e6e8, thick: 0.8, eyes: { colour: 0xffd070, up: 0.5, gap: 0.16, size: 0.09 }, drift: "steam" },
  "beast-of-bray-road": { kind: "cat", edge: "corn", signs: ["fence", "corn", "bones"], land: ["corn", "fence", "bones"], den: "bones", track: "wolf", soil: 0x5a4224, stain: 0.55, bare: 0.7, mist: 0x6a6050, thick: 0.5, eyes: { colour: 0xffd21a, up: 1.7, gap: 0.26, size: 0.12 } },
  splintercat: { kind: "giant", edge: "snag", signs: ["snag", "claws", "splinters"], land: ["snag", "splinters", "claws"], den: "splinters", track: "cat", soil: 0xb08a58, stain: 0.55, bare: 0.7, mist: 0x8a7a60, thick: 0.3, eyes: { colour: 0xffe890, up: 0.7, gap: 0.22, size: 0.1 } },
  "dover-demon": { kind: "digger", edge: "wall", signs: ["wall", "stack", "wall"], land: ["stack", "wall", "stack"], den: "wall", track: "hand", soil: 0x7a746a, stain: 0.45, bare: 0.7, mist: 0x8a8688, thick: 0.5, eyes: { colour: 0xff8a10, up: 0.95, gap: 0.3, size: 0.18 } },
  "fur-bearing-trout": { kind: "water", edge: "rod", signs: ["tonic", "frost", "rod"], land: ["frost", "icepool", "frost"], den: "icepool", track: "drag", soil: 0xe4eef4, stain: 0.8, bare: 0.8, mist: 0xd0e2ee, thick: 0.6, drift: "flakes" },
  "loveland-frogman": { kind: "water", edge: "bridge", signs: ["lily", "reeds", "pool"], land: ["lily", "pool", "reeds"], den: "bridge", track: "web", soil: 0x34402a, stain: 0.6, bare: 0.3, mist: 0x7a9a80, thick: 0.6, eyes: { colour: 0xa8ff60, up: 1.1, gap: 0.36, size: 0.14 }, drift: "sparks" },
};
const DEFAULTS: Record<Kind, Look> = {
  cat: { kind: "cat", edge: "claws", signs: ["claws", "bones"], land: ["claws", "bones"], den: "ledge", track: "cat", soil: 0x3c3226, stain: 0.5, bare: 0.6, mist: 0x4a4e3e, thick: 0.45, eyes: { colour: 0xe8d040, up: 0.9, gap: 0.24, size: 0.11 } },
  bird: { kind: "bird", edge: "feather", signs: ["feather", "snag"], land: ["burntpine", "feather", "bones"], den: "nest", track: "claw", soil: 0x9a968a, stain: 0.5, bare: 0.5, mist: 0x7a7c80, thick: 0.4, eyes: { colour: 0xffa030, up: 2.6, gap: 0.24, size: 0.11 } },
  water: { kind: "water", edge: "pool", signs: ["pool", "reeds"], land: ["pool", "reeds"], den: "pool", track: "web", soil: 0x3a3a2c, stain: 0.6, bare: 0.3, mist: 0x8fa8b0, thick: 0.7, eyes: { colour: 0x90ffb0, up: 0.8, gap: 0.26, size: 0.1 } },
  digger: { kind: "digger", edge: "mound", signs: ["hole", "mound"], land: ["hole", "mound", "bones"], den: "hole", track: "drag", soil: 0x6a4c30, stain: 0.6, bare: 0.9, mist: 0x8a7660, thick: 0.35, eyes: { colour: 0xffe070, up: 0.4, gap: 0.14, size: 0.07 } },
  giant: { kind: "giant", edge: "snag", signs: ["snag", "boulder"], land: ["boulder", "snag", "cairn"], den: "boulder", track: "foot", soil: 0x5a4a34, stain: 0.45, bare: 0.6, mist: 0x707468, thick: 0.45, eyes: { colour: 0xffb060, up: 2.7, gap: 0.34, size: 0.12 } },
};

/** What sort of land a creature with no look of its own keeps, by its body and its fields: it digs or it slides, it swims, it flies, it is huge, or it stalks. */
export function kindOf(c: Pick<Creature, "archetype" | "fields" | "heightM" | "id">): Kind {
  if (/snake|worm|khorkhoi|wurm/.test(c.id)) return "digger";
  if (c.archetype === "flyer") return "bird";
  if (c.fields.includes("tide")) return "water";
  return c.archetype === "tank" || c.heightM >= 2.2 ? "giant" : "cat";
}
export const lookOf = (id: string): Look => LOOKS[id] ?? DEFAULTS[kindOf(creature(id))];
export const wordsOf = (id: string): Said => WORDS.creatures[id] ?? WORDS.kinds[kindOf(creature(id))];
for (const id of new Set([...Object.keys(LOOKS), ...Object.keys(WORDS.creatures)])) if (!LOOKS[id] || !WORDS.creatures[id] || creature(id).id !== id) throw new Bad("a creature with both a look and words", ["creatures", id]);

export interface Den {
  /** `ground:<n>:<k>`: also where its clue is told, for the cases (src/cases.ts). */
  id: string;
  n: number;
  /** 0-based section; the last is the mythic's. */
  k: number;
  creature: string;
  x: number; z: number;
}
/** Every den along region n's trail, in order: a keeper's at each stone, the mythic's at the arena. */
export const DENS = new Map<number, Den[]>([...TRAILS.values()].map((t) => {
  const secs = sections(REGIONS[t.n - 1]!);
  return [t.n, t.stones.map((p, k) => ({ id: `ground:${t.n}:${k}`, n: t.n, k, creature: secs[k]!.keeper, x: p.x, z: p.z }))];
}));

/** How deep you are, `d` metres from a den: 0 outside, 1 where its signs start, 2 where the land is its own, 3 at the den's ring, 4 on it. */
export function depthAt(d: number, night = 0): number {
  const r = d / lerp(1, NIGHT_REACH, clamp(night, 0, 1));
  if (r >= RINGS[0]) return 0;
  for (let i = 0; i < 3; i++) if (r >= RINGS[i + 1]!) return i + (RINGS[i]! - r) / (RINGS[i]! - RINGS[i + 1]!);
  return 4 - r / RINGS[3];
}

export interface Land { den: Den; look: Look; d: number; depth: number; /** 0 to 3: the edge, the signs, the land, the den. */ ring: number }
/** The dens of region n still held, given how many of its sections you have cleared. */
export const held = (n: number, cleared: number): readonly Den[] => (DENS.get(n) ?? []).slice(cleared);
/** Whose land (x, z) is, or null: the nearest den still held in its own region. */
export function landAt(x: number, z: number, cleared: (n: number) => number, night = 0): Land | null {
  const n = ownerAt(x, z);
  let den: Den | null = null, d = Infinity;
  for (const e of held(n, cleared(n))) { const f = Math.hypot(e.x - x, e.z - z); if (f < d) { d = f; den = e; } }
  const depth = depthAt(d, night);
  return den && depth > 0 ? { den, look: lookOf(den.creature), d, depth, ring: Math.min(3, Math.floor(depth)) } : null;
}

/** How quiet the birds and the insects are at this depth, 0 to 1: they thin out among its signs and stop where the land is its own. */
export const hush = (depth: number) => { const u = clamp((depth - 0.9) / 1.2, 0, 1); return u * u * (3 - 2 * u); };
/** How far its colours and its mist have taken the land, 0 to 1. */
export const taken = (depth: number) => { const u = clamp((depth - 0.8) / 2.6, 0, 1); return u * u * (3 - 2 * u); };

// --- where its signs lie ------------------------------------------------------------------------------------------------
export interface Spot { thing: Thing; x: number; z: number; yaw: number; /** 0 at the edge, 1 at the den: how high the claws go. */ near: number; size: number; ring: number;
  /** Out past the day's edge: it is only seen after dark. */ night?: boolean; /** The one that can be read by day. */ clue?: boolean }
export interface Print { x: number; z: number; yaw: number; left: boolean; near: number; /** Pressed deep, with the ground scuffed pale round it: one you are meant to find. */ deep?: boolean }

const OFF = 6.5; // metres off the path's line, past the Pine Barrens' wide sand road
/** Region n's own dry ground with nothing built on it. */
export const onOpenGround = (n: number, x: number, z: number) => ownerAt(x, z) === n && dry(WORLD, x, z) && !inBuilding(x, z, 3) && !onLot(x, z) && !onLodge(x, z);
const ok = (den: Den, x: number, z: number) => onOpenGround(den.n, x, z);
/** The path's point `s` metres along and the unit vector it runs in there. */
function on(t: Trail, s: number) {
  const p = pointAt(t, s), a = pointAt(t, Math.max(0, s - 1)), b = pointAt(t, Math.min(t.length, s + 1)), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { ...p, ux: (b.x - a.x) / l, uz: (b.z - a.z) / l };
}
const SPOTS = new Map<string, readonly Spot[]>(), PRINTS = new Map<string, readonly Print[]>();

/** Everything `den` has left on its land, the same every journey: along the path both ways, and scattered off it. */
export function spotsOf(den: Den): readonly Spot[] {
  const had = SPOTS.get(den.id);
  if (had) return had;
  const t = TRAILS.get(den.n)!, look = lookOf(den.creature), home = t.stoneAt[den.k]!, out: Spot[] = [], r = (i: number, s: number) => hash(den.n * 64 + den.k, i, 900 + s);
  const others = t.stones.filter((_, k) => k !== den.k);
  const put = (thing: Thing, x: number, z: number, yaw: number, size: number, extra: Partial<Spot> = {}) => {
    const d = Math.hypot(x - den.x, z - den.z);
    if (!ok(den, x, z) || others.some((o) => Math.hypot(o.x - x, o.z - z) < 14) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 5)) return false;
    out.push({ thing, x, z, yaw, size, near: clamp(1 - d / RINGS[0], 0, 1), ring: Math.min(3, Math.floor(depthAt(d))), ...extra });
    return true;
  };
  /** Beside the path `s` metres along, on `side` or else the other one, facing the way you come. */
  const beside = (thing: Thing, s: number, side: number, off: number, size: number, extra?: Partial<Spot>) => {
    const p = on(t, s), back = s < home ? Math.PI : 0;
    return [side, -side].some((sd) => put(thing, p.x - p.uz * off * sd, p.z + p.ux * off * sd, Math.atan2(p.uz, p.ux) + back + (thing === "boat" ? 1.15 * sd : 0), size, extra)); // a boat lies side on, or all you see of it is a bow
  };
  // The den itself: beside its stone, across the path from where the keeper stands, further off where an arena's ring is.
  const mythic = den.k === SECTIONS - 1, h = on(t, home), away = mythic ? 27 : 12;
  for (let i = 0; i < 16 && !out.length; i++) {
    const a = Math.atan2(h.ux, -h.uz) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), x = den.x + Math.cos(a) * away, z = den.z + Math.sin(a) * away;
    put(look.den, x, z, Math.atan2(den.z - z, den.x - x), 1.7, { ring: 3 });
  }
  for (const way of [-1, 1]) {
    // The edge: one odd thing, by itself.
    for (let d = 190; d >= 155; d -= 5) { const s = home + way * d; if (s >= 0 && s <= t.length && beside(look.edge, s, r(way + 1, 1) < 0.5 ? 1 : -1, OFF, 1.15)) break; }
    // Then its signs, closer together the nearer you come.
    for (let d = 136, i = 0; d > 20; d -= lerp(9, 17, d / 136), i++) {
      const s = home + way * d, list = d > RINGS[2] ? look.signs : look.land;
      if (s >= 0 && s <= t.length) beside(list[i % list.length]!, s, i % 2 ? 1 : -1, OFF + 3 * r(i * 2 + way, 2), 0.9 + 0.3 * r(i * 2 + way, 3));
    }
    // Further out, seen only after dark.
    for (let d = 282, i = 0; d > 215; d -= 24, i++) { const s = home + way * d; if (s >= 0 && s <= t.length) beside(look.signs[i % look.signs.length]!, s, i % 2 ? -1 : 1, OFF + 1, 0.85, { night: true }); }
  }
  // Off the path, all round it, thicker toward the den: never a line on the ground.
  for (let i = 0; i < 110; i++) {
    const a = r(i, 5) * Math.PI * 2, d = 16 + 150 * r(i, 6), x = den.x + Math.cos(a) * d, z = den.z + Math.sin(a) * d;
    if (r(i, 7) > taken(depthAt(d)) + 0.12 || (mythic && d < 30) || pathDist(t, x, z) < OFF) continue;
    const list = d > RINGS[2] ? look.signs : look.land;
    put(list[Math.floor(r(i, 8) * list.length)]!, x, z, r(i, 9) * Math.PI * 2, 0.8 + 0.5 * r(i, 10));
  }
  // The sign you can read: the nearest to a hundred metres out, on the way in.
  const come = on(t, Math.max(0, home - 100)), best = out.filter((o) => !o.night && o.ring === 1 && look.signs.includes(o.thing)).sort((a, b) => Math.hypot(a.x - come.x, a.z - come.z) - Math.hypot(b.x - come.x, b.z - come.z))[0];
  if (best) best.clue = true;
  SPOTS.set(den.id, out);
  return out;
}
function pathDist(t: Trail, x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i + 1 < t.pts.length; i++) {
    const a = t.pts[i]!, b = t.pts[i + 1]!, dx = b.x - a.x, dz = b.z - a.z, u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - a.x - dx * u, z - a.z - dz * u));
  }
  return best;
}

const STRIDE: Record<Track, number> = { six: 1.5, cat: 1.5, wolf: 1.7, turning: 1.7, hoof: 1.9, foot: 2.4, web: 1.5, claw: 1.7, stub: 0.9, hand: 1.6, drag: 1.1, skid: 1.1 };
/** How far a foot falls to the side of the line it walks; some leave one line. */
const aside = (t: Track, left: boolean) => (t === "hoof" || t === "drag" || t === "skid" ? 0 : left ? 0.28 : -0.28);
/** Its tracks: in along the path from both ends of its signs to the den, wandering, broken where they start. */
export function printsOf(den: Den): readonly Print[] {
  const had = PRINTS.get(den.id);
  if (had) return had;
  const t = TRAILS.get(den.n)!, home = t.stoneAt[den.k]!, look = lookOf(den.creature), stride = STRIDE[look.track], out: Print[] = [];
  for (const way of [-1, 1]) for (let d = 150, i = 0; d > 9; d -= stride, i++) {
    const s = home + way * d;
    // a hoofed thing that flies leaves a few prints and then none for a while
    if (s < 0 || s > t.length || hash(den.k, i, 940 + way) > 0.35 + depthAt(d) || (look.track === "hoof" && Math.floor(i / 7) % 2)) continue;
    const p = on(t, s), left = i % 2 === 0, off = 1.7 * way + 1.3 * Math.sin(d * 0.07 + den.k) + aside(look.track, left);
    const x = p.x - p.uz * off, z = p.z + p.ux * off;
    // toward the den; a thing that walks backwards points away from it
    if (ok(den, x, z)) out.push({ x, z, yaw: Math.atan2(p.uz, p.ux) + (way === -1 ? 0 : Math.PI) + (look.track === "stub" ? Math.PI : 0), left, near: 1 - d / 150 });
  }
  PRINTS.set(den.id, out);
  return out;
}

/** A few things left in one place, drawn as a den's are. */
export interface Site { id: string; n: number; x: number; z: number; creature: string; spots: readonly Spot[]; prints: readonly Print[] }
const SITES = new Map<string, Site>(), PRINTS_ON = 24; // metres its prints go on past a sign
/** The `i`th sign of a hunt (tracks.ts): one of the things `creature` leaves, beside the way, and its prints going on toward `to`. */
export function signSite(creature: string, n: number, from: { x: number; z: number }, to: { x: number; z: number }, i: number): Site {
  const id = `sign:${creature}:${[from.x, from.z, to.x, to.z].map(Math.round).join(":")}`, had = SITES.get(id);
  if (had) return had;
  const look = lookOf(creature), d = Math.hypot(to.x - from.x, to.z - from.z) || 1, ux = (to.x - from.x) / d, uz = (to.z - from.z) / d, yaw = Math.atan2(uz, ux);
  const thing = look.signs[i % look.signs.length]!, spots: Spot[] = [], prints: Print[] = [];
  for (const side of [3.5, -3.5]) {
    const x = from.x - uz * side, z = from.z + ux * side;
    if (!spots.length && onOpenGround(n, x, z)) spots.push({ thing, x, z, yaw: yaw + Math.PI, near: 0.5, size: 1, ring: 1 });
  }
  for (let s = -4, k = 0; s < Math.min(d - 2, PRINTS_ON); s += STRIDE[look.track], k++) {
    const left = k % 2 === 0, off = 0.5 * Math.sin(s * 0.3 + i) + aside(look.track, left), x = from.x + ux * s - uz * off, z = from.z + uz * s + ux * off;
    if (onOpenGround(n, x, z)) prints.push({ x, z, yaw: yaw + (look.track === "stub" ? Math.PI : 0), left, near: 0.5, deep: true });
  }
  const site = { id, n, x: from.x, z: from.z, creature, spots, prints };
  if (SITES.size > 200) SITES.clear();
  SITES.set(id, site);
  return site;
}

/** The clue at `me`, read by day from up close: where it is told and what it says. A case can hang on it (`cases.ts` keeps its clues by place). */
export function clueAt(land: Land | null, me: { x: number; z: number }, night: number): { at: string; creature: string; line: string } | null {
  if (!land || night >= 0.5) return null;
  const s = spotsOf(land.den).find((o) => o.clue);
  return s && Math.hypot(s.x - me.x, s.z - me.z) < CLUE_R ? { at: land.den.id, creature: land.den.creature, line: wordsOf(land.den.creature).clue } : null;
}

/** What the Book says as you go in, ring by ring, and once on the way out: each ring once a visit, never a step back. */
export function teller() {
  let den = "", deepest = -1, turn = 0;
  return {
    /** The line for where you stand now, or null. */
    next(land: Land | null): string | null {
      const ring = land?.ring ?? -1;
      if (land && land.den.id !== den) { den = land.den.id; deepest = -1; }
      if (land && ring > deepest) { deepest = ring; return wordsOf(land.den.creature).lines[ring]!; }
      // Out again, or back at its edge, after you had been in deep: the birds come back.
      if (deepest >= 2 && ring < 1) { deepest = land ? 0 : -1; if (!land) den = ""; return WORDS.back[turn++ % WORDS.back.length]!; }
      if (!land) { den = ""; deepest = -1; }
      return null;
    },
  };
}
