// A building kit per region (#7565): the three rooms a town's door opens on, what stands in them, who works there and
// how the row looks from the street. Pine Barrens towns are a gas station, a diner and a motel; a hollow's are a company
// store, a union hall and a boarding house; and so on for each playable region. Every kit is the same plan: three rooms
// in a row, the front door in the middle one's front wall at the origin, the street toward +z, the back wall at -DEEP,
// the sighting board on the middle room's back wall. Room widths, the furniture, the staff and the look differ.
// The words (room names, who works there and what they say) are content/towns.json (`bun run cms`). No three.js and no
// DOM: towns.ts walks a kit, town-view.ts draws it.
import { arr, int, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import raw from "../../content/towns.json";
import type { Spot } from "./hunts.ts";

export const DEEP = 9; // front wall to back wall, every kit
/** An axis-aligned box on the floor (x0 < x1, z0 < z1). */
export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** How a room looks: inside, its floor, walls, strip light (colour, power) and sign colour; from the street, its
 *  front's colour, wall height, roofline and the pictogram on its sign. No words on any of it. */
export interface Look {
  floor: number; wall: number; light: number; power: number; neon: number;
  front: number; h: number; roof: "flat" | "gable" | "shed" | "false-front"; roofColor: number;
  sign: Pictogram;
}
/** What a room's lit sign shows, so it says what the place is without words: a fuel pump, a plate with a fork and
 *  knife, a bed, a fish, a hook, a boat, and so on (town-view.ts draws them). */
export type Pictogram = "pump" | "plate" | "cup" | "bowl" | "bed" | "fish" | "hook" | "boat" | "bag" | "star" | "tent" | "gem" | "note";
export interface Room extends Rect { id: string; name: string; look: Look }
/** Something solid on the floor, `h` metres tall: a counter, a booth, a shelf, a desk. */
export interface Prop extends Rect { h: number; what: string }
/** The three who work in a town. Their ids are their places, the same in every kit: the clerk keeps the left room, the
 *  cook the middle one, the manager the right one (a fiddler or a lighthouse keeper can be the "cook"). The factions'
 *  rumours (content/faction-*.json) are written for the Pine Barrens names and passed on by whoever has the place. */
export const ROLES = ["clerk", "cook", "manager"] as const;
export type Role = (typeof ROLES)[number];
export interface Staff { id: Role; who: string; at: Spot; coat: number; line: string; taken?: string; done?: string }
/** Something built onto the row: a gas canopy or a porch out front, a lighthouse or a chimney, a dock out back on the
 *  water side. `room` is which. */
export interface Extra { kind: "canopy" | "porch" | "tower" | "chimney" | "dock"; room: 0 | 1 | 2 }

export interface TownKit {
  n: number;
  rooms: [Room, Room, Room];
  /** The way between two rooms, through the wall at x, from z0 to z1. */
  doorways: { x: number; z0: number; z1: number }[];
  props: Prop[];
  /** The sighting board on the middle room's back wall, and where you stand to read it. */
  board: { x: number; z: number; read: Spot };
  staff: [Staff, Staff, Staff];
  /** Where the witness stands when they don't work here. */
  byBoard: Spot;
  extras: Extra[];
}

const Line = str(300, { min: 1 });
const Words = obj({
  kits: arr(obj({
    n: int(1, 64),
    rooms: arr(str(40, { min: 1 }), 3, { min: 3 }),
    staff: arr(obj({ id: oneOf(ROLES), who: str(30, { min: 1 }), line: Line, taken: opt(Line), done: opt(Line) }), 3, { min: 3 }),
  }), 64, { min: 1 }),
});
type Words = Of<typeof Words>;
/** A broken words file fails loudly here, at load. */
const WORDS: Words = Words(raw);

type Plan = Omit<TownKit, "rooms" | "staff"> & {
  rooms: [Omit<Room, "name" | "z0" | "z1">, Omit<Room, "name" | "z0" | "z1">, Omit<Room, "name" | "z0" | "z1">];
  staff: Record<Role, { at: Spot; coat: number }>;
};

const D = -DEEP;
const PLANS: Plan[] = [
  { // 1 Pine Barrens: the gas station, the diner, the motel office
    n: 1,
    rooms: [
      { id: "gas", x0: -16, x1: -6, look: { floor: 0x9a9a92, wall: 0xd8d4c4, light: 0xeef6ff, power: 30, neon: 0xff5a3a, front: 0xe4e0d4, h: 3.6, roof: "flat", roofColor: 0xb8b4a8, sign: "pump" } },
      { id: "diner", x0: -6, x1: 6, look: { floor: 0x2a2a2a, wall: 0xb8463a, light: 0xffd8a0, power: 34, neon: 0xff6aa8, front: 0xc8c8cc, h: 4.0, roof: "flat", roofColor: 0x9a9aa2, sign: "plate" } },
      { id: "motel", x0: 6, x1: 16, look: { floor: 0x5a4a3a, wall: 0x4a7a78, light: 0xffc890, power: 24, neon: 0x5ae0d0, front: 0x6a9a96, h: 3.4, roof: "shed", roofColor: 0x4a5a58, sign: "bed" } },
    ],
    doorways: [{ x: -6, z0: -6.2, z1: -4.2 }, { x: 6, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "counter", x0: -4, x1: 3, z0: -7.2, z1: -6.4, h: 1.05 },
      { what: "booth", x0: -5.8, x1: -3.6, z0: -2.8, z1: -0.8, h: 1.2 },
      { what: "booth", x0: 3.6, x1: 5.8, z0: -2.8, z1: -0.8, h: 1.2 },
      { what: "shelf", x0: -14.5, x1: -13.6, z0: -6.5, z1: -2, h: 1.6 },
      { what: "shelf", x0: -11.8, x1: -10.9, z0: -6.5, z1: -2, h: 1.6 },
      { what: "cooler", x0: -15.6, x1: -9, z0: D, z1: -8.3, h: 2.2 },
      { what: "till", x0: -9.4, x1: -7.2, z0: -2.4, z1: -1.6, h: 1.0 },
      { what: "desk", x0: 8, x1: 11.4, z0: -5.2, z1: -4.4, h: 1.1 },
      { what: "couch", x0: 12.4, x1: 15.4, z0: -1.4, z1: -0.5, h: 0.8 },
    ],
    board: { x: 4.6, z: D, read: { x: 4.6, z: -7.9 } },
    staff: { cook: { at: { x: -0.5, z: -8.0 }, coat: 0xf0f0e8 }, clerk: { at: { x: -8.3, z: -3.1 }, coat: 0x2a5aa8 }, manager: { at: { x: 9.7, z: -5.9 }, coat: 0x6a3a6a } },
    byBoard: { x: 1.8, z: -5.9 }, // leaning on the counter
    extras: [{ kind: "canopy", room: 0 }],
  },
  { // 2 Appalachian hollows: the company store, the union hall, the boarding house
    n: 2,
    rooms: [
      { id: "store", x0: -15, x1: -5, look: { floor: 0x6a5038, wall: 0xc8b898, light: 0xffe0a8, power: 26, neon: 0xffb040, front: 0x9a3a2a, h: 3.8, roof: "false-front", roofColor: 0x6a2a20, sign: "bag" } },
      { id: "hall", x0: -5, x1: 7, look: { floor: 0x7a6248, wall: 0x8a9aa8, light: 0xfff0d0, power: 32, neon: 0xe8e8f0, front: 0x7a8a9a, h: 4.4, roof: "gable", roofColor: 0x3a3a40, sign: "star" } },
      { id: "boarding", x0: 7, x1: 16, look: { floor: 0x5a4030, wall: 0xd8ccb0, light: 0xffc888, power: 22, neon: 0xffd878, front: 0xe8e2d0, h: 4.8, roof: "gable", roofColor: 0x4a3a34, sign: "bed" } },
    ],
    doorways: [{ x: -5, z0: -6.2, z1: -4.2 }, { x: 7, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "shelf", x0: -14.8, x1: -14, z0: -8, z1: -1.5, h: 1.8 },
      { what: "counter", x0: -12, x1: -8, z0: -8.6, z1: -7.8, h: 1.05 },
      { what: "barrel", x0: -11, x1: -10, z0: -2.6, z1: -1.6, h: 0.9 },
      { what: "table", x0: -3, x1: 2, z0: -8, z1: -7.2, h: 0.8 },
      { what: "bench", x0: -4.2, x1: -1.4, z0: -3.2, z1: -2.6, h: 0.5 },
      { what: "bench", x0: 1.4, x1: 4.6, z0: -3.2, z1: -2.6, h: 0.5 },
      { what: "stove", x0: 8, x1: 9, z0: -8.6, z1: -7.8, h: 1.0 },
      { what: "table", x0: 9.5, x1: 12.5, z0: -3, z1: -1.8, h: 0.8 },
      { what: "couch", x0: 13, x1: 15.5, z0: -1.4, z1: -0.5, h: 0.8 },
    ],
    board: { x: 4.6, z: D, read: { x: 4.6, z: -7.9 } },
    staff: { clerk: { at: { x: -9.5, z: -3.4 }, coat: 0x5a4a3a }, cook: { at: { x: -1, z: -6.3 }, coat: 0x3a4a6a }, manager: { at: { x: 11, z: -6.6 }, coat: 0x8a5a6a } },
    byBoard: { x: 2.8, z: -5.9 },
    extras: [{ kind: "porch", room: 2 }, { kind: "chimney", room: 2 }],
  },
  { // 3 Great North Woods: the outfitter, the logging-camp cookhouse, the bunkhouse
    n: 3,
    rooms: [
      { id: "outfitter", x0: -14, x1: -5, look: { floor: 0x7a5a3a, wall: 0x9a6a44, light: 0xffd8a0, power: 26, neon: 0xff8a3a, front: 0x7a5034, h: 3.6, roof: "gable", roofColor: 0x2a3a2a, sign: "tent" } },
      { id: "cookhouse", x0: -5, x1: 6, look: { floor: 0x6a4a30, wall: 0x8a5a38, light: 0xffc070, power: 30, neon: 0xffc060, front: 0x6a4428, h: 3.8, roof: "gable", roofColor: 0x3a3028, sign: "plate" } },
      { id: "bunkhouse", x0: 6, x1: 16, look: { floor: 0x5a4028, wall: 0x7a5030, light: 0xffb060, power: 20, neon: 0xe8a050, front: 0x5a3c24, h: 3.2, roof: "shed", roofColor: 0x2a2a24, sign: "bed" } },
    ],
    doorways: [{ x: -5, z0: -6.2, z1: -4.2 }, { x: 6, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "rack", x0: -13.6, x1: -12.8, z0: -8, z1: -2, h: 1.8 },
      { what: "counter", x0: -10, x1: -6.5, z0: -2.6, z1: -1.8, h: 1.05 },
      { what: "crate", x0: -9, x1: -7.5, z0: -8.6, z1: -7.6, h: 0.8 },
      { what: "table", x0: -3.6, x1: 3, z0: -3.4, z1: -2.4, h: 0.8 },
      { what: "stove", x0: -4.6, x1: -3, z0: -8.6, z1: -7.8, h: 1.0 },
      { what: "bunk", x0: 7, x1: 9.2, z0: -8.6, z1: -7.4, h: 1.6 },
      { what: "bunk", x0: 10.5, x1: 12.7, z0: -8.6, z1: -7.4, h: 1.6 },
      { what: "bunk", x0: 13.8, x1: 15.6, z0: -8.6, z1: -7.4, h: 1.6 },
      { what: "bunk", x0: 13.6, x1: 15.6, z0: -2, z1: -0.6, h: 1.6 },
      { what: "stove", x0: 8, x1: 8.8, z0: -1.4, z1: -0.6, h: 1.0 },
    ],
    board: { x: 3.8, z: D, read: { x: 3.8, z: -7.9 } },
    staff: { clerk: { at: { x: -8.2, z: -3.5 }, coat: 0x8a2a24 }, cook: { at: { x: -2, z: -7.2 }, coat: 0xe8e4d8 }, manager: { at: { x: 11, z: -3.8 }, coat: 0x3a5a3a } },
    byBoard: { x: 1.6, z: -5.6 },
    extras: [{ kind: "chimney", room: 1 }, { kind: "porch", room: 0 }],
  },
  { // 4 Pacific Northwest: the bait shop, the chowder house, the ferry office
    n: 4,
    rooms: [
      { id: "bait", x0: -15, x1: -6, look: { floor: 0x6a6a62, wall: 0x6a8a8a, light: 0xe8f4ff, power: 26, neon: 0x7ad0ff, front: 0x4a6a6a, h: 3.4, roof: "shed", roofColor: 0x3a4444, sign: "fish" } },
      { id: "chowder", x0: -6, x1: 6, look: { floor: 0x4a3a30, wall: 0xd8d0c0, light: 0xffd8a8, power: 32, neon: 0xffe0a0, front: 0x8a4a3a, h: 4.2, roof: "gable", roofColor: 0x2a3438, sign: "bowl" } },
      { id: "ferry", x0: 6, x1: 15, look: { floor: 0x5a5048, wall: 0x2a4a6a, light: 0xeef0ff, power: 24, neon: 0xffffff, front: 0xe0e4e0, h: 3.6, roof: "gable", roofColor: 0x2a4a6a, sign: "boat" } },
    ],
    doorways: [{ x: -6, z0: -6.2, z1: -4.2 }, { x: 6, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "tank", x0: -14.5, x1: -12, z0: -8.6, z1: -7.4, h: 0.9 },
      { what: "rack", x0: -14.6, x1: -13.8, z0: -6, z1: -1.5, h: 1.8 },
      { what: "till", x0: -9.4, x1: -7.2, z0: -2.4, z1: -1.6, h: 1.0 },
      { what: "counter", x0: -4, x1: 3, z0: -7.2, z1: -6.4, h: 1.05 },
      { what: "table", x0: -5.4, x1: -3.6, z0: -2.8, z1: -1.2, h: 0.8 },
      { what: "table", x0: 3.6, x1: 5.4, z0: -2.8, z1: -1.2, h: 0.8 },
      { what: "desk", x0: 8, x1: 11.4, z0: -5.2, z1: -4.4, h: 1.1 },
      { what: "bench", x0: 11.6, x1: 14.4, z0: -1.4, z1: -0.8, h: 0.5 },
      { what: "rack", x0: 13.8, x1: 14.4, z0: -8.6, z1: -6.4, h: 1.8 },
    ],
    board: { x: 4.6, z: D, read: { x: 4.6, z: -7.9 } },
    staff: { clerk: { at: { x: -8.3, z: -3.1 }, coat: 0xe8c030 }, cook: { at: { x: -0.5, z: -8.0 }, coat: 0xf0f0e8 }, manager: { at: { x: 9.7, z: -5.9 }, coat: 0x2a3a5a } },
    byBoard: { x: 1.8, z: -5.9 },
    extras: [{ kind: "dock", room: 2 }],
  },
  { // 5 Great Lakes: the tackle shop, the lighthouse keeper's kitchen, the boathouse
    n: 5,
    rooms: [
      { id: "tackle", x0: -14, x1: -5, look: { floor: 0x7a7060, wall: 0xa8b8a0, light: 0xf0f4ff, power: 26, neon: 0x60e070, front: 0x5a7a5a, h: 3.4, roof: "shed", roofColor: 0x4a5a4a, sign: "hook" } },
      { id: "kitchen", x0: -5, x1: 5, look: { floor: 0x8a3a30, wall: 0xf0ece0, light: 0xffe0b0, power: 30, neon: 0xff4a3a, front: 0xf0ece4, h: 4.0, roof: "gable", roofColor: 0x9a2a24, sign: "cup" } },
      { id: "boathouse", x0: 5, x1: 16, look: { floor: 0x6a5a48, wall: 0x7a6a58, light: 0xffd090, power: 24, neon: 0xffd060, front: 0x8a3a2a, h: 5.0, roof: "gable", roofColor: 0x3a3a3a, sign: "boat" } },
    ],
    doorways: [{ x: -5, z0: -6.2, z1: -4.2 }, { x: 5, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "rack", x0: -13.6, x1: -12.8, z0: -8, z1: -2, h: 1.8 },
      { what: "case", x0: -10.5, x1: -7, z0: -8.6, z1: -7.8, h: 1.0 },
      { what: "till", x0: -8.4, x1: -6.4, z0: -2.4, z1: -1.6, h: 1.0 },
      { what: "stove", x0: -4.6, x1: -3, z0: -8.6, z1: -7.8, h: 1.0 },
      { what: "table", x0: -1.6, x1: 1.6, z0: -3.8, z1: -2.6, h: 0.8 },
      { what: "boat", x0: 8, x1: 14, z0: -7.4, z1: -5.6, h: 0.9 },
      { what: "rack", x0: 15, x1: 15.6, z0: -8.6, z1: -3, h: 1.8 },
      { what: "bench", x0: 7, x1: 10, z0: -1.4, z1: -0.8, h: 0.5 },
    ],
    board: { x: 3.2, z: D, read: { x: 3.2, z: -7.9 } },
    staff: { clerk: { at: { x: -7.4, z: -3.3 }, coat: 0x6a7a3a }, cook: { at: { x: -1.8, z: -7.4 }, coat: 0x1a2a4a }, manager: { at: { x: 11, z: -3.4 }, coat: 0x9a6a3a } },
    byBoard: { x: 1.2, z: -6.0 },
    extras: [{ kind: "tower", room: 1 }, { kind: "dock", room: 2 }],
  },
  { // 6 Southwest desert: the rock shop, the roadside cafe, the motor court office
    n: 6,
    rooms: [
      { id: "rocks", x0: -15, x1: -6, look: { floor: 0xb89870, wall: 0xd8b088, light: 0xfff0d0, power: 28, neon: 0x40d0c0, front: 0xc88a5a, h: 3.4, roof: "false-front", roofColor: 0x8a5a3a, sign: "gem" } },
      { id: "cafe", x0: -6, x1: 6, look: { floor: 0xa86a4a, wall: 0xe8d8b8, light: 0xffe0b0, power: 32, neon: 0xff4a6a, front: 0xe8d4b0, h: 3.8, roof: "flat", roofColor: 0xb8a080, sign: "cup" } },
      { id: "court", x0: 6, x1: 14, look: { floor: 0x8a5a48, wall: 0x6aa0a0, light: 0xffc8a0, power: 24, neon: 0xffe040, front: 0x5a9a9a, h: 3.2, roof: "flat", roofColor: 0x3a6a6a, sign: "bed" } },
    ],
    doorways: [{ x: -6, z0: -6.2, z1: -4.2 }, { x: 6, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "rockbin", x0: -14, x1: -12, z0: -6, z1: -2, h: 0.9 },
      { what: "rockbin", x0: -10.5, x1: -8.5, z0: -8.6, z1: -7, h: 0.9 },
      { what: "case", x0: -11, x1: -7.5, z0: -1.6, z1: -0.8, h: 1.0 },
      { what: "counter", x0: -3, x1: 4, z0: -7.2, z1: -6.4, h: 1.05 },
      { what: "table", x0: -1.2, x1: 1.2, z0: -3.6, z1: -2.4, h: 0.8 },
      { what: "booth", x0: 3.8, x1: 5.8, z0: -2.8, z1: -0.8, h: 1.2 },
      { what: "desk", x0: 8, x1: 11, z0: -6, z1: -5.4, h: 1.1 },
      { what: "couch", x0: 11.6, x1: 13.6, z0: -1.4, z1: -0.5, h: 0.8 },
      { what: "rack", x0: 6.6, x1: 7.2, z0: -2.4, z1: -1, h: 1.6 },
    ],
    board: { x: -4.4, z: D, read: { x: -4.4, z: -7.9 } },
    staff: { clerk: { at: { x: -9, z: -3.6 }, coat: 0x8a6a4a }, cook: { at: { x: 1.5, z: -8.0 }, coat: 0xf0f0e8 }, manager: { at: { x: 9.5, z: -7.0 }, coat: 0x2a6a8a } },
    byBoard: { x: -2.2, z: -5.6 },
    extras: [{ kind: "porch", room: 2 }],
  },
  { // 7 Bayou: the bait and ice, the crawfish shack, the dance hall
    n: 7,
    rooms: [
      { id: "bait", x0: -14, x1: -5, look: { floor: 0x5a5a50, wall: 0x7a9a8a, light: 0xe8f8ff, power: 24, neon: 0x60c0ff, front: 0x6a8a7a, h: 3.2, roof: "shed", roofColor: 0x6a6a60, sign: "fish" } },
      { id: "shack", x0: -5, x1: 6, look: { floor: 0x5a4a38, wall: 0xc8a070, light: 0xffc070, power: 28, neon: 0xff3a2a, front: 0xb84a30, h: 3.6, roof: "shed", roofColor: 0x5a5a54, sign: "bowl" } },
      { id: "dance", x0: 6, x1: 17, look: { floor: 0x7a5038, wall: 0x6a3a5a, light: 0xffa8d0, power: 30, neon: 0xd060ff, front: 0xe8d8a8, h: 4.6, roof: "gable", roofColor: 0x3a3030, sign: "note" } },
    ],
    doorways: [{ x: -5, z0: -6.2, z1: -4.2 }, { x: 6, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "tank", x0: -13.6, x1: -11, z0: -8.6, z1: -7.4, h: 0.9 },
      { what: "cooler", x0: -9.5, x1: -6.5, z0: -8.6, z1: -7.8, h: 1.0 },
      { what: "till", x0: -8, x1: -6, z0: -2.4, z1: -1.6, h: 1.0 },
      { what: "table", x0: -4.6, x1: -2, z0: -3, z1: -1.6, h: 0.8 },
      { what: "table", x0: 2, x1: 4.6, z0: -3, z1: -1.6, h: 0.8 },
      { what: "pot", x0: -1, x1: 1, z0: -8.4, z1: -7.4, h: 1.0 },
      { what: "stage", x0: 12, x1: 16.6, z0: -8.6, z1: -5.8, h: 0.5 },
      { what: "bench", x0: 7, x1: 10.6, z0: -1.4, z1: -0.8, h: 0.5 },
    ],
    board: { x: 4.2, z: D, read: { x: 4.2, z: -7.9 } },
    staff: { clerk: { at: { x: -7, z: -3.3 }, coat: 0x4a6a3a }, cook: { at: { x: -3, z: -7.8 }, coat: 0xe8e0d0 }, manager: { at: { x: 13.5, z: -4.4 }, coat: 0x9a2a4a } },
    byBoard: { x: 1.8, z: -5.6 },
    extras: [{ kind: "porch", room: 2 }, { kind: "dock", room: 0 }],
  },
  { // 8 Ozarks: the general store, the fiddle hall, the float outfitter
    n: 8,
    rooms: [
      { id: "store", x0: -15, x1: -5, look: { floor: 0x6a4a30, wall: 0xb89a70, light: 0xffd8a0, power: 26, neon: 0xffc040, front: 0xa89070, h: 3.8, roof: "false-front", roofColor: 0x5a4a3a, sign: "bag" } },
      { id: "fiddle", x0: -5, x1: 7, look: { floor: 0x8a6440, wall: 0x9a7a58, light: 0xffc890, power: 30, neon: 0xff9a50, front: 0x8a6a4a, h: 4.4, roof: "gable", roofColor: 0x6a2a24, sign: "note" } },
      { id: "float", x0: 7, x1: 15, look: { floor: 0x6a6050, wall: 0x5a7a6a, light: 0xf0f4e8, power: 24, neon: 0x50e0a0, front: 0x4a6a5a, h: 3.4, roof: "shed", roofColor: 0x3a4a3a, sign: "boat" } },
    ],
    doorways: [{ x: -5, z0: -6.2, z1: -4.2 }, { x: 7, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "shelf", x0: -14.6, x1: -13.8, z0: -8, z1: -1.5, h: 1.8 },
      { what: "counter", x0: -11.5, x1: -7, z0: -8.6, z1: -7.8, h: 1.05 },
      { what: "barrel", x0: -10, x1: -9, z0: -2.6, z1: -1.6, h: 0.9 },
      { what: "stage", x0: -4.6, x1: -1, z0: -8.6, z1: -6.6, h: 0.5 },
      { what: "bench", x0: -3.6, x1: -1, z0: -3, z1: -2.4, h: 0.5 },
      { what: "bench", x0: 1, x1: 3.6, z0: -3, z1: -2.4, h: 0.5 },
      { what: "boat", x0: 9, x1: 14.4, z0: -8.6, z1: -7.4, h: 0.9 },
      { what: "rack", x0: 14, x1: 14.6, z0: -6, z1: -1, h: 1.8 },
      { what: "desk", x0: 8.5, x1: 11, z0: -2.4, z1: -1.6, h: 1.0 },
    ],
    board: { x: 5, z: D, read: { x: 5, z: -7.9 } },
    staff: { clerk: { at: { x: -9, z: -7.0 }, coat: 0x6a5a8a }, cook: { at: { x: -2.8, z: -5.8 }, coat: 0x8a2a2a }, manager: { at: { x: 9.8, z: -3.2 }, coat: 0x3a6a8a } },
    byBoard: { x: 3, z: -5.6 },
    extras: [{ kind: "porch", room: 0 }, { kind: "dock", room: 2 }],
  },
  { // 9 Valley of Mexico: the market stall, the fonda, the boat landing
    n: 9,
    rooms: [
      { id: "market", x0: -16, x1: -6, look: { floor: 0x8a5a44, wall: 0xe0a040, light: 0xffe0a8, power: 30, neon: 0xffb030, front: 0xd86a3a, h: 3.8, roof: "flat", roofColor: 0x8a3a2a, sign: "bag" } },
      { id: "fonda", x0: -6, x1: 7, look: { floor: 0x9a5038, wall: 0x2f7a8a, light: 0xffd090, power: 34, neon: 0xff5a8a, front: 0x2f6f9a, h: 4.4, roof: "flat", roofColor: 0x9a3a2a, sign: "bowl" } },
      { id: "landing", x0: 7, x1: 16, look: { floor: 0x7a6040, wall: 0xc84a7a, light: 0xf4f0d8, power: 26, neon: 0x50e0c0, front: 0xe0b040, h: 3.4, roof: "shed", roofColor: 0x5a4a3a, sign: "boat" } },
    ],
    doorways: [{ x: -6, z0: -6.2, z1: -4.2 }, { x: 7, z0: -6.2, z1: -4.2 }],
    props: [
      { what: "shelf", x0: -15.6, x1: -14.8, z0: -8, z1: -1.5, h: 1.8 },
      { what: "counter", x0: -12.5, x1: -8, z0: -8.6, z1: -7.8, h: 1.05 },
      { what: "barrel", x0: -12, x1: -11, z0: -2.8, z1: -1.8, h: 0.9 },
      { what: "barrel", x0: -10.4, x1: -9.4, z0: -2.8, z1: -1.8, h: 0.9 },
      { what: "pot", x0: -4.6, x1: -2.8, z0: -8.6, z1: -7.6, h: 1.0 },
      { what: "counter", x0: -2.4, x1: 1.4, z0: -8.6, z1: -7.8, h: 1.05 },
      { what: "table", x0: -4.8, x1: -2.2, z0: -3, z1: -1.6, h: 0.8 },
      { what: "table", x0: 2.6, x1: 5.2, z0: -3, z1: -1.6, h: 0.8 },
      { what: "boat", x0: 9.4, x1: 15.2, z0: -8.6, z1: -7.4, h: 0.9 },
      { what: "rack", x0: 15, x1: 15.6, z0: -6, z1: -1, h: 1.8 },
      { what: "bench", x0: 8.2, x1: 11, z0: -1.6, z1: -1, h: 0.5 },
    ],
    board: { x: 4.8, z: D, read: { x: 4.8, z: -7.9 } },
    staff: { clerk: { at: { x: -10.2, z: -7.0 }, coat: 0xc83a5a }, cook: { at: { x: -0.6, z: -7.0 }, coat: 0xf0e8d8 }, manager: { at: { x: 12, z: -5.6 }, coat: 0x2a5a7a } },
    byBoard: { x: 2.6, z: -5.6 },
    extras: [{ kind: "canopy", room: 0 }, { kind: "dock", room: 2 }],
  },
];

function kit(p: Plan): TownKit {
  const w = WORDS.kits.find((k) => k.n === p.n);
  if (!w) throw new Error(`content/towns.json: no words for region ${p.n}'s town`);
  const room = (i: 0 | 1 | 2): Room => ({ ...p.rooms[i], name: w.rooms[i]!, z0: -DEEP, z1: 0 });
  const staff = (id: Role): Staff => {
    const s = w.staff.find((x) => x.id === id);
    if (!s) throw new Error(`content/towns.json: region ${p.n}'s town has no ${id}`);
    return { ...s, ...p.staff[id] };
  };
  return { ...p, rooms: [room(0), room(1), room(2)], staff: [staff("clerk"), staff("cook"), staff("manager")] };
}

/** Every region's kit, by region number. */
export const KITS = new Map(PLANS.map((p) => [p.n, kit(p)]));
/** Region n's kit: the Pine Barrens' where a region has none of its own. */
export const kitOf = (n: number): TownKit => KITS.get(n) ?? KITS.get(1)!;
