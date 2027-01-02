// The lock on each mythic's lair (#8228): a short dungeon between the lair's mouth and its fight. Five or six rooms, one
// mechanism each, taught in the first room, twisted in the middle and tested at the end, where the answer is what the
// region's people say about the thing that lives there. Region 1 is water that rises and falls, 2 a lamp and mirrors, 3 a
// hoist and its stones, 4 knocks in the dark, 5 a tide, 6 sun and shade, 7 roots that shrink from a lantern, 8 echoes,
// 9 one spring that can fill one channel at a time.
// The rooms are a cave's (caves.ts: round chambers, tunnels, a floor with heights you walk by `step`). What a dungeon
// adds is a small state (a few whole numbers), devices you walk up to that change it, and ways that are shut or open by
// it. Nothing is ever lost for good: test/locks.test.ts searches every state you can reach and finds a way on from each.
// The words are content/locks.json. No three.js and no DOM: lock-view.ts draws it, view.ts walks you through it.
import { arr, Bad, int, obj, opt, rec, str, type Of } from "@rustybuns/util/guard";
import { cleared, SECTIONS, type Journey } from "../journey.ts";
import type { Creature } from "../roster.ts";
import { alongTunnel, chamberAt, chamberFloor, OUT_Z, step, THEMES, toward, type Chamber, type P3, type Rock, type Theme, type Tunnel } from "./caves.ts";
import type { Spot } from "./hunts.ts";
import { travelOf } from "./world.ts";
import WORDS from "../../content/locks.json";

// --- the words -------------------------------------------------------------------------------------------------------
const line = str(260, { min: 0 }), said = str(260);
const Words = obj({
  /** What the Book puts before a hint, ruder each minute you stay stuck. */
  rude: arr(line, 8, { min: 2 }),
  /** Said once a dungeon is beaten. */
  passed: said,
  locks: arr(obj({
    n: int(1, 9), name: str(60),
    /** The Book's one line in the film of the way in (src/films/), where there is one. */
    film: opt(line),
    /** Each room: its name, what the mythic does there the first time you walk in ("" for nothing), and the Book's hint. */
    rooms: arr(obj({ name: str(60), omen: line, hint: said }), 7, { min: 4 }),
    /** Why a way is shut, by way id. */
    ways: rec(said, 12),
    /** Each device: its name, and what using it says, one line for each way it can go. */
    devices: rec(obj({ name: str(60), says: arr(said, 9, { min: 1 }) }), 16),
  }), 9, { min: 9 }),
});
type Words = Of<typeof Words>;
export type LockWords = Words["locks"][number];

// --- the parts of a dungeon --------------------------------------------------------------------------------------------
/** A dungeon's state: a few small whole numbers. Never changed in place. */
export type State = Readonly<Record<string, number>>;
/** What a beast in the line-up is good for down here: a shortcut, never the only way. */
export type Beast = "swimmer" | "flier" | "heavy" | "quick";
/** What shuts a way, for the view. */
export type Barrier = "flood" | "float" | "steel" | "perch" | "lift" | "dark" | "slab" | "heat" | "roots" | "curtain" | "rubble";
export type DeviceLook = "sign" | "wheel" | "boards" | "mirror" | "bucket" | "stone" | "log" | "chain" | "bell" | "cart" | "trough" | "stand" | "jar" | "beads" | "note" | "post" | "horn" | "seat";

export interface Way {
  id: string;
  a: number;
  /** The room it leads to; a way back into `a` itself is a loop (you walk in and come out where you went in). */
  b: number;
  look: Barrier;
  /** Whether it is shut now; never, if missing. */
  shut?(s: State): boolean;
  /** A beast that gets you through while it is shut. */
  by?: Beast;
  /** Only this beast gets you through at all: a shortcut past a room. */
  only?: Beast;
  /** Whether water stands in its channel now, where each way has water of its own (region 9). */
  full?(s: State): boolean;
  tunnel: Tunnel;
}
export interface Device {
  id: string;
  /** Its words in content/locks.json (its own id, unless several share them). */
  word: string;
  room: number;
  look: DeviceLook;
  at: P3;
  /** The state after you use it, and which of its lines is said. */
  use(s: State): [State, number];
}
export interface Lock {
  n: number;
  name: string;
  words: LockWords;
  rock: Rock;
  ways: Way[];
  devices: Device[];
  start: State;
  /** Stepping into a room, for what follows you (a lantern). */
  enter?(s: State, room: number): State;
  /** What moves by itself: the state after the next beat, and how long the one in `s` lasts, in seconds. */
  beat?: { next(s: State): State; secs(s: State): number };
  /** Where the lair's door is, in the last room. */
  door: P3;
}

export const USE_R = 1.15;  // walk this close to a device and you use it
export const DOOR_R = 1.5;  // walk this close to the lair's door and you are through
const GATE = 0.7;           // how deep a shut way's barrier is, either side of its middle

type Raw = {
  theme?: Partial<Theme>;
  /** Each room's middle (x, z), radius and floor height; the first is at the mouth, the last has the lair's door. */
  rooms: [x: number, z: number, r: number, y: number][];
  ways: (Omit<Way, "tunnel" | "shut"> & { shut?: (s: State) => boolean; dip?: number; to?: [number, number]; w?: number })[];
  devices: [id: string, look: DeviceLook, room: number, dx: number, dz: number, use: Device["use"], word?: string][];
  start: State;
  enter?: Lock["enter"];
  beat?: Lock["beat"];
};

const v = (s: State, k: string) => s[k] ?? 0;
/** Reads something: says its one line and changes nothing. */
const read: Device["use"] = (s) => [s, 0];
/** Turns `k` on to the next of `of` values, round and round, and says the line for the new one. */
const turn = (k: string, of: number): Device["use"] => (s) => { const x = (v(s, k) + 1) % of; return [{ ...s, [k]: x }, x]; };
/** The same, the other way round. */
const back = (k: string, of: number): Device["use"] => (s) => { const x = (v(s, k) + of - 1) % of; return [{ ...s, [k]: x }, x]; };
/** Turns `k` on for good. */
const once = (k: string, say = 0): Device["use"] => (s) => [{ ...s, [k]: 1 }, say];

/** A water wheel: full or half goes to empty; empty fills to the brim. */
const wheel: Device["use"] = (s) => (v(s, "w") ? [{ ...s, w: 0 }, 0] : [{ ...s, w: 2 }, 1]);
/** One past the stop boards: with them in, it fills only halfway. The wheels before the boards never do, or the boards
 *  could shut you out of the room they stand in. */
const boarded: Device["use"] = (s) => { const w = v(s, "w") ? 0 : v(s, "b") ? 1 : 2; return [{ ...s, w }, w]; };
/** A lantern stand in `room`: puts yours down, or picks it up. */
const stand = (room: number): Device["use"] => (s) => v(s, "c") ? [{ ...s, c: 0, l: room }, 1] : v(s, "l") === room ? [{ ...s, c: 1 }, 2] : [s, 0];
/** What each curtain of the singing cave wants, room by room: 0 low, 1 middle, 2 high. The first is the tune itself, the
 *  rest are its echo; the last leaves out each howl and the note after it, which is the howler's too. The tunes are TUNES. */
export const ANSWERS = [[0, 2], [2, 1, 0], [1, 2, 0, 0], [2, 0, 1, 2, 0, 2, 0, 0, 1]] as const;
/** How many of the last room's answer are its first verse: then the cave sings the last of TUNES, where the howler's note comes before its howl. */
export const VERSE = 5;
/** What the cave sings in each room (3 is the howl that is not the cave's); the last is the fourth room's second verse. */
export const TUNES = [[0, 2], [0, 1, 2], [0, 0, 2, 1], [0, 2, 3, 1, 1, 0, 3, 2, 2], [1, 2, 3, 0, 0, 2, 1, 3]] as const;
const NOTE = ["low", "mid", "high"] as const;
/** Touching note `x` in `room`: the next of its answer goes on, a wrong one starts its verse again (from this one if it is the first). */
const touch = (room: number, x: number): Device["use"] => (s) => {
  const want: readonly number[] = ANSWERS[room]!, k = `q${room}`, at = v(s, k), from = room === 3 && at >= VERSE ? VERSE : 0;
  if (at >= want.length) return [s, 1];
  if (want[at] === x) return [{ ...s, [k]: at + 1 }, at + 1 === want.length ? 2 : room === 3 && at + 1 === VERSE ? 4 : 1];
  return want[from] === x ? [{ ...s, [k]: from + 1 }, 3] : [{ ...s, [k]: from }, 0];
};
/** What the thing in the dark tube says in the knocking hall. You answer each in turn, never with its number or with your own
 *  last one, and end on three, "come on": only 2, 3, 1, 2, 3 does all of that, and it is found from the end backwards. */
export const SAYS = [1, 2, 3, 1, 2] as const;
/** The great log: one more knock, up to three; a fourth is no word, and you start that answer again. */
const knock: Device["use"] = (s) => { if (v(s, "g") === SAYS.length) return [s, 4]; const n = (v(s, "n") + 1) % 4; return [{ ...s, n }, n]; };
/** The sitting stump: with nothing knocked you hear what it says, else you have said your answer. */
const sit: Device["use"] = (s) => {
  const { n = 0, g = 0, a = 0 } = s;
  if (g === SAYS.length) return [s, g];
  if (!n) return [s, 0];
  const wrong = n === SAYS[g] ? 6 : n === a ? 7 : g === SAYS.length - 1 && n !== 3 ? 8 : 0;
  return wrong ? [{ ...s, n: 0, g: 0, a: 0 }, wrong] : [{ ...s, n: 0, g: g + 1, a: n }, g + 1];
};
/** The three stones round the far side of `room`, low to high from the left, on the side (1 is +x) its ways leave free. */
const notes = (room: number, side: 1 | -1): Raw["devices"] => ([[0.4, -3.7], [2.5, -2.7], [3.7, -0.8]] as const).map(([dx, dz], i): Raw["devices"][number] => {
  const x = side > 0 ? i : 2 - i;
  return [`${NOTE[x]}${room}`, "note", room, dx * side, dz, touch(room, x), NOTE[x]!];
});

const LAMPS = { light: "lamps" as const };
/** The rooms zigzag away from the mouth, so a shortcut can run down one side past the room between. */
const RAW: Record<number, Raw> = {
  // w: the water, 0 out, 1 halfway, 2 to the brim. b: the stop boards in.
  1: {
    theme: { ...LAMPS, props: ["timbers"], rock: 0x5e5244, floor: 0x4c4034, lamp: 0xffc890, water: 0x3a2412, fog: { color: 0x1a120c, near: 9, far: 38 } },
    rooms: [[0, -10, 5, -0.6], [8, -23, 4.6, -2], [-6, -32, 5, -2], [7, -43, 5.2, -2], [-7, -54, 4.8, -2], [6, -65, 5, -0.9]],
    ways: [
      { id: "culvert", a: 0, b: 1, look: "flood", dip: -1.4, w: 2.4, by: "swimmer", shut: (s) => v(s, "w") !== 0 },
      { id: "plank", a: 1, b: 2, look: "flood", by: "swimmer", shut: (s) => v(s, "w") === 2 },
      { id: "raft", a: 2, b: 3, look: "float", dip: -1.6, by: "flier", shut: (s) => v(s, "w") !== 2 },
      { id: "weir", a: 3, b: 4, look: "float", dip: -0.6, shut: (s) => v(s, "w") !== 1 },
      { id: "chimney", a: 4, b: 5, look: "float", dip: -1.2, w: 2.4, shut: (s) => v(s, "w") !== 2 },
    ],
    devices: [
      ["plate", "sign", 0, -3.2, 1.2, read], ["headgate", "wheel", 0, -2.8, -2.2, wheel],
      ["sluice", "wheel", 2, -3.1, -0.6, wheel],
      ["boards", "boards", 3, 3.2, 1.4, turn("b", 2)], ["pondgate", "wheel", 3, 3, -2, boarded],
      ["folk", "sign", 4, -3, 1.4, read], ["bellows", "wheel", 4, -2.9, -1.8, boarded],
    ],
    start: { w: 2, b: 0 },
  },
  // m0 to m4: where each mirror points. The light reaches a mirror only if every one before it sends it on (`lit`).
  2: {
    theme: { ...LAMPS, rock: 0x5c5c54, floor: 0x3e3e3a, lamp: 0xffd9a0, props: [], fog: { color: 0x0e1012, near: 8, far: 36 } },
    rooms: [[0, -10, 5, -0.6], [8, -22, 5, -1], [-7, -31, 4.6, -1.4], [8, -41, 5.2, -1.4], [-6, -53, 5.4, -1.8], [8, -64, 5, -1.8]],
    ways: [
      { id: "guard", a: 0, b: 1, look: "steel", shut: (s) => lit(s) < 1 },
      { id: "fuse", a: 1, b: 2, look: "steel", shut: (s) => lit(s) < 2 },
      { id: "switch", a: 2, b: 3, look: "steel", shut: (s) => lit(s) < 3 || v(s, "m1") === 2 },
      { id: "heave", a: 1, b: 3, look: "rubble", only: "heavy" },
      { id: "perch", a: 3, b: 4, look: "perch", shut: (s) => v(s, "m3") === 0 },
      { id: "blast", a: 4, b: 5, look: "perch", shut: (s) => lit(s) < 3 || v(s, "m3") !== 2 || v(s, "m4") !== 2 },
    ],
    devices: [
      ["plate", "sign", 0, -3.2, 1.2, read], ["m0", "mirror", 0, -2.4, -2.4, turn("m0", 2)], ["m1", "mirror", 1, 1.4, 2.6, turn("m1", 3)],
      ["m2", "mirror", 2, -2.8, -0.6, turn("m2", 2)], ["m3", "mirror", 3, 2.8, -2, turn("m3", 3)],
      ["folk", "sign", 3, 3.2, 1.6, read], ["m4", "mirror", 4, -3, -1.4, turn("m4", 3)],
    ],
    start: { m0: 0, m1: 0, m2: 0, m3: 0, m4: 0 },
  },
  // b0, b1, b2, b4: the stones in each bucket. x: the spare stone, once you have it.
  3: {
    theme: { ...LAMPS, rock: 0x4a3a2a, floor: 0x35281c, lamp: 0xffa850, props: ["timbers"], fog: { color: 0x120e0a, near: 7, far: 32 } },
    rooms: [[0, -10, 5, -0.6], [8, -23, 4.8, 1.6], [-6, -34, 5, 3.6], [-20, -43, 4.4, 1.8], [5, -47, 5.4, 0], [-9, -59, 5, 1.6]],
    ways: [
      { id: "first", a: 0, b: 1, look: "lift", shut: (s) => v(s, "b0") !== 2 },
      { id: "second", a: 1, b: 2, look: "lift", by: "heavy", shut: (s) => v(s, "b1") !== 3 },
      { id: "tools", a: 2, b: 3, look: "lift", shut: (s) => v(s, "b2") !== 2 },
      { id: "deep", a: 2, b: 4, look: "lift", shut: (s) => v(s, "b2") !== 1 },
      { id: "door", a: 4, b: 5, look: "lift", shut: (s) => v(s, "b4") !== 5 },
    ],
    devices: [
      ["plate", "sign", 0, -3.2, 1.2, read], ["b0", "bucket", 0, -2.8, -2.2, turn("b0", 4)], ["b1", "bucket", 1, 2.8, -1.4, turn("b1", 4)],
      ["b2", "bucket", 2, 2.9, -1.2, (s) => { const x = (v(s, "b2") + 3) % 4; return [{ ...s, b2: x }, x]; }],
      ["spare", "stone", 3, -2.4, -1, (s) => (v(s, "x") ? [s, 0] : [{ ...s, x: 1 }, 1])],
      ["folk", "sign", 1, 2.8, 2, read],
      ["b4", "bucket", 4, 3.2, -1.2, (s) => { const x = (v(s, "b4") + 1) % (v(s, "x") ? 6 : 5); return [{ ...s, b4: x }, x]; }],
    ],
    start: { b0: 0, b1: 2, b2: 3, b4: 0, x: 0 },
  },
  // k0 to k2: whether you have knocked in that room and heard which way answers. n: the knocks of the answer
  // you are on, g: how many answers it has taken, a: the last of them.
  4: {
    theme: { light: "glow", rock: 0x2e2a2a, floor: 0x2a2624, lamp: 0x9ad8c8, props: [], fog: { color: 0x050807, near: 4, far: 20 } },
    rooms: [[0, -10, 5, -0.6], [-3, -25, 5, -1.4], [14, -33, 5.2, -2], [30, -42, 5.4, -2.6], [30, -58, 5, -2]],
    ways: [
      { id: "drip", a: 0, b: 1, look: "dark", shut: (s) => !v(s, "k0") },
      { id: "fork", a: 1, b: 2, look: "dark", shut: (s) => !v(s, "k1") },
      { id: "loop1", a: 1, b: 1, look: "dark", to: [-15, -33], shut: (s) => !v(s, "k1") },
      { id: "deep", a: 2, b: 3, look: "dark", shut: (s) => !v(s, "k2") },
      { id: "loop2", a: 2, b: 2, look: "dark", to: [14, -46], shut: (s) => !v(s, "k2") },
      { id: "loop3", a: 2, b: 2, look: "dark", to: [2, -42], shut: (s) => !v(s, "k2") },
      { id: "sky", a: 0, b: 2, look: "rubble", only: "flier" },
      { id: "last", a: 3, b: 4, look: "slab", shut: (s) => v(s, "g") < SAYS.length },
    ],
    devices: [
      ["plate", "sign", 0, -3.2, 1.2, read], ["k0", "log", 0, -2.8, -2, once("k0")], ["k1", "log", 1, -2.8, 1.8, once("k1")],
      ["folk", "sign", 2, -0.6, 3.2, read], ["k2", "log", 2, 2.6, 2.4, once("k2")], ["rule", "sign", 3, 2, 3.4, read],
      ["k3", "log", 3, 3.3, 0.9, knock], ["seat", "seat", 3, 2.4, -2.9, sit],
    ],
    start: { k0: 0, k1: 0, k2: 0, n: 0, g: 0, a: 0 },
  },
  // p: the tide, 0 out, 1 rising, 2 in, 3 falling. h: the gate holds it where it is. b: the bell has been rung.
  5: {
    theme: { light: "glow", rock: 0x9a9484, floor: 0x7a7262, props: [], fog: { color: 0x0e1c22, near: 9, far: 38 } },
    rooms: [[0, -10, 5, -0.6], [8, -23, 4.8, -2.2], [-6, -33, 5, -0.4], [-20, -42, 4.4, -2.2], [6, -46, 5.4, 0.8], [-8, -58, 5, -1.6]],
    ways: [
      { id: "slip", a: 0, b: 1, look: "flood", dip: -0.8, by: "swimmer", shut: (s) => v(s, "p") !== 0 },
      { id: "ledge", a: 1, b: 2, look: "float", by: "swimmer", shut: (s) => v(s, "p") !== 2 },
      { id: "bell", a: 2, b: 3, look: "flood", shut: (s) => v(s, "p") !== 0 },
      { id: "swell", a: 2, b: 4, look: "float", dip: -0.6, shut: (s) => v(s, "p") !== 2 || !v(s, "b") },
      { id: "door", a: 4, b: 5, look: "flood", dip: -1, shut: (s) => v(s, "p") !== 0 || !v(s, "h") },
    ],
    devices: [
      ["plate", "sign", 0, -3.2, 1.2, read], ["chain", "chain", 2, 3, -1, turn("h", 2)], ["folk", "sign", 2, -0.6, 3.4, read],
      ["bell", "bell", 3, -2.2, -1, once("b", 1)], ["chain2", "chain", 4, 3.2, -1, turn("h", 2)],
    ],
    start: { p: 2, h: 0, b: 0 },
    beat: { next: (s) => (v(s, "h") ? s : { ...s, p: (v(s, "p") + 1) % 4 }), secs: (s) => (v(s, "p") % 2 ? 4 : 13) },
  },
  // s: the sun, 0 morning, 1 noon, 2 evening. c: the canvas cart, 0 in its bay, 1 half way, 2 at the far end. t: the stair wet.
  6: {
    theme: { light: "sky", props: ["timbers"], rock: 0x96583a, floor: 0x7a462e, fog: { color: 0x2a180e, near: 10, far: 42 } },
    rooms: [[0, -10, 5, -0.6], [8, -23, 5, -1], [-7, -33, 4.8, -1.4], [8, -44, 5.4, -1.4], [-7, -56, 5, -2], [7, -67, 5, -3]],
    ways: [
      { id: "court", a: 0, b: 1, look: "heat", shut: (s) => v(s, "s") === 1 },
      { id: "morning", a: 1, b: 2, look: "heat", shut: (s) => v(s, "s") !== 0 },
      { id: "cart", a: 2, b: 3, look: "heat", shut: (s) => v(s, "c") !== 1 },
      { id: "evening", a: 3, b: 4, look: "heat", by: "quick", shut: (s) => v(s, "s") !== 2 || v(s, "c") !== 2 },
      { id: "noon", a: 4, b: 5, look: "heat", shut: (s) => v(s, "s") !== 1 || !v(s, "t") },
    ],
    devices: [
      ["plate", "sign", 0, -3.2, 1.2, read], ["chain", "chain", 0, -2.8, -2.2, turn("s", 3)], ["cart", "cart", 2, -3, -0.6, turn("c", 3)],
      ["rope", "cart", 3, 3.4, 1, turn("c", 3)], ["chain3", "chain", 3, 3, -2, turn("s", 3)],
      ["folk", "sign", 4, -3.2, 1.2, read], ["chain4", "chain", 4, -3, -1.6, turn("s", 3)], ["trough", "trough", 4, 0, -3.3, turn("t", 2)],
    ],
    start: { s: 1, c: 0, t: 0 },
  },
  // l: the room the lantern is in. c: you are carrying it. j: the jar is open. n: beads on the sill, past ten.
  7: {
    theme: { light: "glow", props: [], lamp: 0x9ac860, fog: { color: 0x0c1008, near: 6, far: 28 } },
    rooms: [[0, -10, 5, -0.6], [8, -23, 4.8, -1.2], [-6, -33, 5.2, -1.6], [-21, -42, 4.4, -2], [6, -46, 5.2, -1.8], [-8, -58, 5, -2.2]],
    ways: [
      { id: "landing", a: 0, b: 1, look: "roots", shut: (s) => !v(s, "c") && v(s, "l") !== 1 },
      { id: "knees", a: 1, b: 2, look: "roots", shut: (s) => v(s, "l") !== 1 && v(s, "l") !== 2 },
      { id: "blind", a: 2, b: 3, look: "roots", shut: (s) => v(s, "l") !== 2 && v(s, "l") !== 3 },
      { id: "slip", a: 2, b: 4, look: "roots", by: "heavy", shut: (s) => v(s, "l") !== 3 },
      { id: "sill", a: 4, b: 5, look: "roots", shut: (s) => !v(s, "j") || v(s, "n") !== 3 },
    ],
    devices: [
      ["plate", "sign", 0, -3.2, 1.2, read], ["stand0", "stand", 0, -2.6, -2.4, stand(0)], ["stand1", "stand", 1, 3, -0.8, stand(1)],
      ["stand2", "stand", 2, 3.2, -0.4, stand(2)], ["stand3", "stand", 3, -2.2, -1, stand(3)],
      ["folk", "sign", 4, 3.4, 1, read], ["jar", "jar", 4, 3, -1.8, turn("j", 2)], ["beads", "beads", 4, 0.2, -3.5, turn("n", 4)],
    ],
    start: { l: 0, c: 0, j: 0, n: 0 },
    enter: (s, room) => (v(s, "c") && v(s, "l") !== room ? { ...s, l: room } : s),
  },
  // q0 to q3: how many notes of each room's answer you have right so far.
  8: {
    theme: { ...LAMPS, props: [], rock: 0x7e7262, floor: 0x5c5244, lamp: 0xffdcae, fog: { color: 0x1a1612, near: 10, far: 42 } },
    rooms: [[0, -10, 5.4, -0.6], [9, -24, 5.4, -1.2], [-8, -35, 5.4, -1.6], [9, -47, 5.6, -2.2], [-6, -59, 5, -2.6]],
    ways: [
      { id: "ticket", a: 0, b: 1, look: "curtain", shut: (s) => v(s, "q0") < 2 },
      { id: "organ", a: 1, b: 2, look: "curtain", shut: (s) => v(s, "q1") < 3 },
      { id: "curtain", a: 2, b: 3, look: "curtain", by: "heavy", shut: (s) => v(s, "q2") < 4 },
      { id: "choir", a: 3, b: 4, look: "curtain", shut: (s) => v(s, "q3") < ANSWERS[3].length },
    ],
    devices: [
      ["plate", "sign", 0, -3.7, 1.4, read], ["sing0", "post", 0, 3.4, 1.6, read], ["low0", "note", 0, -3, -1.6, touch(0, 0), "low"], ["high0", "note", 0, -0.6, -3.3, touch(0, 2), "high"],
      ["sing1", "post", 1, 3.3, 2.2, read], ...notes(1, 1),
      ["sing2", "post", 2, -3.3, 2.2, read], ...notes(2, -1), ["folk", "sign", 2, -0.6, 3.9, read],
      ["sing3", "post", 3, 3.3, 2.2, (s) => [s, v(s, "q3") < VERSE ? 0 : 1]], ...notes(3, 1), ["guest", "sign", 3, 0.6, 3.9, read],
    ],
    start: { q0: 0, q1: 0, q2: 0, q3: 0 },
  },
  // w: where the one spring runs, 0 the old pipe, 1 the canal, 2 the dike. b: the dike board is shut. k: you have called out.
  // The reed beds' wheel and the pool's turn the other way.
  9: {
    theme: { ...LAMPS, props: ["roots"], rock: 0x7a4e40, floor: 0x5e4a40, water: 0x1f8a86, lamp: 0xffb868, fog: { color: 0x0c1a1c, near: 9, far: 38 } },
    rooms: [[0, -10, 5, -0.6], [8, -23, 4.8, -1.2], [-6, -33, 5.2, -1.6], [-21, -42, 4.4, -2], [6, -46, 5.2, -1.8], [-8, -58, 5, -2.2]],
    ways: [
      { id: "canal", a: 0, b: 1, look: "float", dip: -0.7, by: "swimmer", shut: (s) => v(s, "w") !== 1, full: (s) => v(s, "w") === 1 },
      { id: "arch", a: 1, b: 2, look: "flood", dip: -0.7, by: "swimmer", shut: (s) => v(s, "w") === 1, full: (s) => v(s, "w") === 1 },
      { id: "dike", a: 2, b: 3, look: "flood", dip: -0.7, shut: (s) => v(s, "w") === 2, full: (s) => v(s, "w") === 2 },
      { id: "boat", a: 2, b: 4, look: "float", dip: -0.7, by: "flier", shut: (s) => v(s, "w") !== 2 || !v(s, "b"), full: (s) => v(s, "w") === 2 && !!v(s, "b") },
      { id: "cry", a: 4, b: 5, look: "flood", dip: -0.7, shut: (s) => v(s, "w") !== 0 || !v(s, "k"), full: (s) => v(s, "w") !== 0 },
    ],
    devices: [
      ["plate", "sign", 0, -3.2, 1.2, read], ["wheel", "wheel", 0, -2.6, -2.4, turn("w", 3)], ["wheel1", "wheel", 1, 3, -0.8, turn("w", 3), "wheel"],
      ["back", "wheel", 2, 3.2, -0.4, back("w", 3)], ["board", "boards", 3, -2.2, -1, turn("b", 2)],
      ["folk", "sign", 4, 3.4, 1, read], ["wheel4", "wheel", 4, 3, -1.8, back("w", 3), "back"], ["horn", "horn", 4, 0.2, -3.5, turn("k", 2)],
    ],
    start: { w: 0, b: 0, k: 0 },
  },
};
/** How far down the bunkers the lamp's light gets, in rooms: each mirror passes it on only if it points at the next. The
 *  magazine's can also send it straight to the switch house, through a gap in the rubble too small for you. */
export const lit = (s: State): number => !v(s, "m0") ? 0 : v(s, "m1") === 2 ? 3 : !v(s, "m1") ? 1 : v(s, "m2") ? 3 : 2;

/** The dungeons' words, checked against their parts: every room, way and device has its line, and none is left over. Throws `Bad`. */
export function LockBook(raw: unknown): Words {
  const w = Words(raw);
  for (const [i, l] of w.locks.entries()) {
    const r = RAW[l.n], at = ["locks", i];
    if (!r || w.locks.findIndex((o) => o.n === l.n) !== i) throw new Bad("one dungeon for each of regions 1 to 9", at);
    if (l.rooms.length !== r.rooms.length) throw new Bad(`${r.rooms.length} rooms`, [...at, "rooms"]);
    const same = (have: string[], want: string[], where: string) => { const a = [...have].sort().join(), b = [...new Set(want)].sort().join(); if (a !== b) throw new Bad(`exactly ${b}`, [...at, where]); };
    same(Object.keys(l.ways), r.ways.map((x) => (x.a === x.b ? "loop" : x.id)), "ways");
    same(Object.keys(l.devices), r.devices.map((d) => d[6] ?? d[0]), "devices");
  }
  return w;
}
const BOOK = LockBook(WORDS);
/** Said once a dungeon is beaten. */
export const PASSED = BOOK.passed;

function build(words: LockWords): Lock {
  const raw = RAW[words.n]!, theme: Theme = { ...THEMES[words.n]!, ...raw.theme, name: words.name };
  const chambers: Chamber[] = raw.rooms.map(([x, z, r, y], i) => ({ x, z, r, y, roof: i === raw.rooms.length - 1 ? 7 : 5 }));
  const first = chambers[0]!, last = chambers[chambers.length - 1]!;
  const mouth: Tunnel = { kind: "mouth", w: 3.2, h: 3.4, pts: [{ x: 0, z: OUT_Z + 2, y: 0 }, { x: 0, z: 0, y: 0 }, toward(first, 0, 0, first.r - 1)] };
  const ways = raw.ways.map(({ dip = 0, to, w = 2.8, ...way }): Way => {
    const a = chambers[way.a]!, b = chambers[way.b]!, end = to ?? [b.x, b.z];
    const p = toward(a, end[0], end[1], a.r - 1), q: P3 = to ? { x: to[0], z: to[1], y: a.y - 0.4 } : toward(b, a.x, a.z, b.r - 1);
    return { ...way, tunnel: { kind: "way", w, h: 3.2, pts: [p, { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, y: (p.y + q.y) / 2 + dip }, q] } };
  });
  const devices = raw.devices.map(([id, look, room, dx, dz, use, word = id]): Device => {
    const c = chambers[room]!, x = c.x + dx, z = c.z + dz;
    return { id, word, room, look, use, at: { x, z, y: chamberFloor(c, x, z) } };
  });
  // the lair's door is across the last room from the way in
  const into = chambers[raw.ways.at(-1)!.a]!, d = toward(last, 2 * last.x - into.x, 2 * last.z - into.z, last.r - 1.3);
  return { n: words.n, name: words.name, words, rock: { n: words.n, theme, chambers, tunnels: [mouth, ...ways.map((w) => w.tunnel)] }, ways, devices, start: raw.start, enter: raw.enter, beat: raw.beat, door: { ...d, y: chamberFloor(last, d.x, d.z) } };
}
/** Every dungeon, by its region's number. */
export const LOCKS = new Map(BOOK.locks.map((l) => [l.n, build(l)] as const));

// --- the journey's side ----------------------------------------------------------------------------------------------
type Log = Pick<Journey, "locks" | "cleared">;
/** Whether region n's lair is open to walk straight into: no dungeon there, its mythic beaten, or its dungeon. A save
 *  from before the dungeons (no `locks` at all) keeps every lair whose trail it had already walked to the end. */
export const passed = (j: Log, n: number) => !LOCKS.has(n) || (j.cleared[n] ?? 0) >= SECTIONS || (j.locks ? !!j.locks[n] : (j.cleared[n] ?? 0) >= SECTIONS - 1);
/** Region n's dungeon beaten, for good. */
export function pass(j: Journey, n: number) {
  // the first time, an old save's lairs are written down with it, so none shuts
  j.locks = { ...(j.locks ?? Object.fromEntries([...LOCKS.keys()].flatMap((k) => (cleared(j, k) >= SECTIONS - 1 ? [[k, 1]] : [])))), [n]: 1 };
}

/** What the line-up can do down here. */
export function beastsOf(party: readonly Pick<Creature, "archetype" | "fields">[]): Set<Beast> {
  return new Set(party.flatMap((c): Beast[] => [...travelOf(c), ...(c.archetype === "tank" || c.archetype === "bruiser" ? ["heavy" as const] : c.archetype === "skirmisher" ? ["quick" as const] : [])]));
}

// --- walking it ------------------------------------------------------------------------------------------------------
/** Whether way `w` lets you through. */
export const isOpen = (w: Way, s: State, beasts: ReadonlySet<Beast>) => w.only ? beasts.has(w.only) : !w.shut?.(s) || (!!w.by && beasts.has(w.by));
/** The words for why it does not: a loop you may not try yet says what the way on beside it says. */
export const whyShut = (l: Lock, w: Way) => l.words.ways[w.id] ?? l.words.ways[l.ways.find((o) => o.a === w.a && o.b !== w.a)!.id]!;

/** Whether (x, z) is in way w's barrier: the middle of its tunnel, wall to wall, and in no room. */
function inGate(l: Lock, w: Way, at: Spot): boolean {
  const m = w.tunnel.pts[1]!, p = w.tunnel.pts[0]!, d = Math.hypot(m.x - p.x, m.z - p.z) || 1;
  const along = ((at.x - m.x) * (m.x - p.x) + (at.z - m.z) * (m.z - p.z)) / d;
  return Math.abs(along) < GATE && alongTunnel(w.tunnel, at.x, at.z).off < w.tunnel.w / 2 && chamberAt(l.rock, at) < 0;
}
/** A step by (dx, dz) as in a cave, but never into a shut way's barrier; the way that stopped you, if one did. One that
 *  shuts round you lets you walk on out of it. */
export function lockStep(l: Lock, s: State, beasts: ReadonlySet<Beast>, at: P3, dx: number, dz: number): { at: P3; shut?: Way } {
  const to = step(l.rock, at, dx, dz), shut = l.ways.find((w) => !isOpen(w, s, beasts) && inGate(l, w, to) && !inGate(l, w, at));
  return shut ? { at, shut } : { at: to };
}
/** The room you stand in, or -1 in a tunnel. */
export const roomAt = (l: Lock, at: Spot) => chamberAt(l.rock, at);
/** The device you stand at, if any. */
export const deviceAt = (l: Lock, at: Spot) => l.devices.find((d) => Math.hypot(d.at.x - at.x, d.at.z - at.z) < USE_R);
/** The loop you have walked to the end of, if any: you come out in its room again. */
export const loopAt = (l: Lock, at: Spot) => l.ways.find((w) => w.a === w.b && Math.hypot(w.tunnel.pts[2]!.x - at.x, w.tunnel.pts[2]!.z - at.z) < 1);
/** At the lair's door. */
export const atDoor = (l: Lock, at: Spot) => Math.hypot(l.door.x - at.x, l.door.z - at.z) < DOOR_R;

// --- the run ---------------------------------------------------------------------------------------------------------
/** What you have done in a dungeon since you last came in; kept while the page is, so walking out for air costs nothing. */
export interface Run {
  s: State;
  at: P3;
  /** The last room you stood in, and every room you have been in. */
  room: number;
  seen: number[];
  /** Seconds into the present beat (a tide), and since you last got somewhere new. */
  beat: number;
  stuck: number;
  hints: number;
  /** The device you stand at (used once as you walk up), or the shut way you last pushed at. */
  near: string | null;
}
export type LockEvent =
  | { kind: "room"; room: number; omen: string }
  | { kind: "use"; device: Device; say: number; text: string; changed: boolean }
  | { kind: "shut"; way: Way; text: string }
  | { kind: "loop"; text: string }
  | { kind: "beat" }
  | { kind: "hint"; text: string }
  | { kind: "out" } | { kind: "through" };

/** Where you stand when you walk in. */
const MOUTH: P3 = { x: 0, z: -0.5, y: 0 };
export const newRun = (l: Lock): Run => ({ s: l.start, at: { ...MOUTH }, room: -1, seen: [], beat: 0, stuck: 0, hints: 0, near: null });
/** Back in at the mouth of a run you walked out of. */
export const again = (r: Run) => { r.at = { ...MOUTH }; r.near = null; };
export const STUCK = 60; // seconds with no new room before the Book speaks up, and between one hint and the next

/** One step of a run: time goes by, you walk (dx, dz) metres, and what came of it. */
export function play(l: Lock, r: Run, beasts: ReadonlySet<Beast>, dt: number, dx: number, dz: number): LockEvent[] {
  const out: LockEvent[] = [];
  if (l.beat) {
    r.beat += dt;
    if (r.beat >= l.beat.secs(r.s)) { r.beat = 0; const s = l.beat.next(r.s); if (s !== r.s) { r.s = s; out.push({ kind: "beat" }); } }
  }
  if (dx || dz) {
    const g = lockStep(l, r.s, beasts, r.at, dx, dz);
    r.at = g.at;
    if (g.shut && r.near !== g.shut.id) { r.near = g.shut.id; out.push({ kind: "shut", way: g.shut, text: whyShut(l, g.shut) }); }
  }
  if (r.at.z > OUT_Z) return [...out, { kind: "out" }];
  const loop = loopAt(l, r.at);
  if (loop) { const c = l.rock.chambers[loop.a]!; r.at = { x: c.x, z: c.z, y: chamberFloor(c, c.x, c.z) }; out.push({ kind: "loop", text: l.words.ways.loop! }); }
  const room = roomAt(l, r.at);
  if (room >= 0 && room !== r.room) {
    r.room = room;
    if (l.enter) r.s = l.enter(r.s, room);
    if (!r.seen.includes(room)) { r.seen.push(room); r.stuck = 0; r.hints = 0; out.push({ kind: "room", room, omen: l.words.rooms[room]!.omen }); }
  }
  const d = deviceAt(l, r.at);
  if (d && r.near !== d.id) {
    r.near = d.id;
    const [s, say] = d.use(r.s), w = l.words.devices[d.word]!, changed = s !== r.s;
    if (l.beat && changed) r.beat = Math.min(r.beat, l.beat.secs(s) - 1); // letting the water go never drops it on you at once
    r.s = s;
    out.push({ kind: "use", device: d, say, text: w.says[say] ?? w.says[0]!, changed });
  } else if (!d && room >= 0 && !out.some((e) => e.kind === "shut")) r.near = null;
  if (r.room === l.rock.chambers.length - 1 && atDoor(l, r.at)) return [...out, { kind: "through" }];
  r.stuck += dt;
  if (r.stuck >= STUCK && r.room >= 0) {
    r.stuck = 0;
    out.push({ kind: "hint", text: hintOf(l, r.room, r.hints++) });
  }
  return out;
}
/** Puts a run in `room` as its own shortest way would leave it there (an agent's jump). False if there is no way. */
export function skipTo(l: Lock, r: Run, beasts: ReadonlySet<Beast>, room: number): boolean {
  const hit = search(l, beasts, 0, l.start, (x) => x.room === room).hit, c = l.rock.chambers[room];
  if (!hit || !c) return false;
  Object.assign(r, { s: hit.s, at: { x: c.x, z: c.z, y: chamberFloor(c, c.x, c.z) }, near: null, beat: 0, stuck: 0 });
  return true;
}
/** The Book's `k`th hint for a room, ruder each time. */
export const hintOf = (l: Lock, room: number, k: number) => [BOOK.rude[Math.min(k, BOOK.rude.length - 1)], l.words.rooms[room]!.hint].filter(Boolean).join(" ");

// --- the way through --------------------------------------------------------------------------------------------------
export type Move = { kind: "walk"; way: Way; to: number } | { kind: "use"; device: Device } | { kind: "wait" };
interface Node { room: number; s: State; from?: Node; by?: Move }
const keyOf = (room: number, s: State) => `${room}|${Object.keys(s).sort().map((k) => s[k]).join()}`;
/** Everything you could do next, standing in `room` with the dungeon at `s`. */
function moves(l: Lock, room: number, s: State, beasts: ReadonlySet<Beast>): { room: number; s: State; by: Move }[] {
  const out: { room: number; s: State; by: Move }[] = [];
  for (const w of l.ways) if (w.a !== w.b && (w.a === room || w.b === room) && isOpen(w, s, beasts)) {
    const to = w.a === room ? w.b : w.a;
    out.push({ room: to, s: l.enter?.(s, to) ?? s, by: { kind: "walk", way: w, to } });
  }
  for (const device of l.devices) if (device.room === room) { const [n] = device.use(s); if (n !== s) out.push({ room, s: n, by: { kind: "use", device } }); }
  const n = l.beat?.next(s);
  if (n && n !== s) out.push({ room, s: n, by: { kind: "wait" } });
  return out;
}
/** Every place a run could be in, from (`room`, `s`), the nearest first. */
export function reachable(l: Lock, beasts: ReadonlySet<Beast>, room = 0, s = l.start): { room: number; s: State }[] { return search(l, beasts, room, s, () => false).all; }
/** The places a run could get into that the lair's door can't be reached from: one flood back from the door over every
 * move, not a search from each place. */
export function dead(l: Lock, beasts: ReadonlySet<Beast>): { room: number; s: State }[] {
  const all = reachable(l, beasts), into = new Map<string, string[]>(), door = l.rock.chambers.length - 1;
  for (const n of all) for (const m of moves(l, n.room, n.s, beasts)) { const k = keyOf(m.room, m.s), from = into.get(k); if (from) from.push(keyOf(n.room, n.s)); else into.set(k, [keyOf(n.room, n.s)]); }
  const out = new Set(all.filter((n) => n.room === door).map((n) => keyOf(n.room, n.s)));
  for (const k of out) for (const from of into.get(k) ?? []) out.add(from);
  return all.filter((n) => !out.has(keyOf(n.room, n.s)));
}
/** The shortest way from (`room`, `s`) to the lair's door, or null if there is none. */
export function solve(l: Lock, beasts: ReadonlySet<Beast>, room = 0, s = l.start): Move[] | null {
  let n: Node | undefined = search(l, beasts, room, s, (x) => x.room === l.rock.chambers.length - 1).hit;
  if (!n) return null;
  const out: Move[] = [];
  for (; n?.by; n = n.from) out.unshift(n.by);
  return out;
}
function search(l: Lock, beasts: ReadonlySet<Beast>, room: number, s: State, done: (n: Node) => boolean): { all: Node[]; hit?: Node } {
  const all: Node[] = [{ room, s }], seen = new Set([keyOf(room, s)]);
  for (const n of all) {
    if (done(n)) return { all, hit: n };
    for (const m of moves(l, n.room, n.s, beasts)) { const k = keyOf(m.room, m.s); if (!seen.has(k)) { seen.add(k); all.push({ ...m, from: n }); } }
  }
  return { all };
}
