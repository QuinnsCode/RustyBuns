// Secret society lodges (#7566). One society per playable region keeps a lodge out on the open ground, beside one of
// its landmarks, that looks like nothing much: a boarded root cellar, an old well. The society's sign is cut into it,
// and round it stand two to four things to use (a salt crock, an ember pot, a bell, a crank). Walk up to them in the
// order the sign shows and the lodge opens; walk in, and two or three members each say a line. The first one you talk
// to hands you the society's token (the Compendium keeps it, in the Factions chapter) and a quest step.
// Each society is a file, content/society-<id>.json: who they are, what they want, the puzzle, the room's colours, the
// members and their lines, the token and the step. A new region's lodge is a new file added to SOCIETIES.
// The lodge's room is a pocket like a town's (towns.ts): its own small scene, laid out in metres with the door at the
// origin and the open ground toward +z, turned by the same toWorld / toLocal. No three.js and no DOM: lodge-view.ts
// draws it, view.ts walks you in and out, the tests walk it.
import { arr, Bad, int, num, obj, oneOf, str, type Of } from "@rustybuns/util/guard";
import { SECTIONS, type Journey } from "../journey.ts";
/** What the journey keeps of the lodges: society id to 1 (open) or 2 (token handed over). */
type Log = Pick<Journey, "lodges">;
import { REGIONS } from "../regions.ts";
import type { Spot } from "./hunts.ts";
import { POIS } from "./poi.ts";
import { BODY, FRONT, OUT_Z, TALK_R, toWorld, type Prop, type Rect } from "./towns.ts";
import { dry, ownerAt } from "./world.ts";
import { WORLD } from "./trail.ts";
import saltAndEmber from "../../content/society-salt-and-ember.json";
import bellFounders from "../../content/society-bell-founders.json";
import iceCutters from "../../content/society-ice-cutters.json";
import wildComb from "../../content/society-wild-comb.json";
import shipGraveyards from "../../content/society-ship-graveyards.json";
import longShadow from "../../content/society-long-shadow.json";
import lampOil from "../../content/society-lamp-oil.json";
import unmarkedTrains from "../../content/society-unmarked-trains.json";
import saltLine from "../../content/society-salt-line.json";

const ID = /^[a-z0-9-]{2,40}$/, HEX = /^#[0-9a-f]{6}$/;
/** No faiths, temples or priests (the 100-groups page's rule): a society is a club, a guild, a trade. */
const FAITH = /\b(temples?|priests?|priestess|church|shrines?|worship\w*|faiths?|gods?|goddess|holy|sacred|saints?|cults?)\b/i;
const text = (max: number) => (v: unknown) => {
  const s = str(max)(v);
  if (FAITH.test(s)) throw new Bad("no faiths, temples or priests in a society");
  return s;
};
const At = obj({ x: num(-12, 12), z: num(-12, 12) });

/** What a society's file holds (content/society-<id>.json). */
const Shape = obj({
  id: str(40, { re: ID }),
  /** The region it keeps its lodge in, and the trail section whose first landmark the lodge stands by. */
  n: int(1, 9),
  section: int(0, SECTIONS - 1),
  name: text(80), want: text(240),
  /** What the lodge looks like from outside. */
  disguise: obj({ kind: oneOf(["cellar", "well", "blind", "icehouse", "stump", "boathouse", "sundial", "shack", "switchstand"] as const), name: text(60) }),
  /** What is cut into it: the order, told so you can work it out. */
  sign: text(200),
  /** The things to use round it, in the lodge's metres (the door at 0, 0, the open ground toward +z). */
  pieces: arr(obj({ id: str(40, { re: ID }), kind: oneOf(["crock", "brazier", "plate", "bell", "crank", "lantern", "block", "wheel", "mirror", "lamp", "lever"] as const), name: text(60), at: At, says: text(160) }), 4, { min: 2 }),
  /** The order they must be used in: every piece, once each. */
  order: arr(str(40, { re: ID }), 4, { min: 2 }),
  /** What you hear when you use one out of turn (you start again), and when the last one opens the lodge. */
  wrong: text(160), opened: text(160),
  /** The room's colours. */
  room: obj({ floor: str(7, { re: HEX }), wall: str(7, { re: HEX }), light: str(7, { re: HEX }) }),
  /** Two or three members, where each stands in the room, and their one line. */
  members: arr(obj({ id: str(40, { re: ID }), who: text(60), at: At, line: text(240) }), 3, { min: 2 }),
  token: obj({ name: text(60), says: text(200) }),
  quest: obj({ title: text(60), step: text(240) }),
});

/** A society's file, checked: its shape, and an order that uses every piece once, and members and pieces where you can
 *  reach them (inside the room, clear of the door). Throws `Bad` saying what is wrong. */
export function Society(v: unknown) {
  const s = Shape(v), ids = s.pieces.map((p) => p.id);
  if (new Set(ids).size !== ids.length) throw new Bad("two pieces with one id", ["pieces"]);
  if (s.order.length !== ids.length || !ids.every((id) => s.order.includes(id))) throw new Bad("every piece once, in the order it is used", ["order"]);
  for (const [i, m] of s.members.entries()) if (!inRect(ROOM, m.at.x, m.at.z, -BODY) || m.at.z > -4) throw new Bad("a member stands in the back half of the room", ["members", i, "at"]);
  for (const [i, p] of s.pieces.entries()) if (Math.hypot(p.at.x, p.at.z) < 2) throw new Bad("a piece stands clear of the door", ["pieces", i, "at"]);
  return s;
}
export type Society = Of<typeof Shape>;
export type Piece = Society["pieces"][number];
export type Member = Society["members"][number];

// --- the room ------------------------------------------------------------------------------------------------------
/** One room, its front door in the middle of the front wall (the same door as a town's), its back wall at z0. */
export const ROOM: Rect = { x0: -4, x1: 4, z0: -7.5, z1: 0 };
export const CEILING = 2.6;
/** The long table between the door and the members. */
export const TABLE: Prop = { what: "table", x0: -1.4, x1: 1.4, z0: -3.4, z1: -2.6, h: 0.8 };
/** Where you stand when you walk in. */
export const DOORSTEP: Spot = { x: 0, z: -1 };
const inRect = (r: Rect, x: number, z: number, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;
const FLOOR: Rect[] = [
  { x0: ROOM.x0 + BODY, x1: ROOM.x1 - BODY, z0: ROOM.z0 + BODY, z1: ROOM.z1 - BODY },
  { x0: FRONT.x0 + BODY, x1: FRONT.x1 - BODY, z0: -BODY - 0.3, z1: OUT_Z + 1 },
];

/** Every society with a lodge, one per region, 1 to 9 (#7566, #7589, #8265). Each quest step points to the next one. */
export const SOCIETIES: readonly Society[] = [saltAndEmber, bellFounders, iceCutters, wildComb, shipGraveyards, longShadow, lampOil, unmarkedTrains, saltLine].map((f) => Society(f));

// --- where each lodge stands ------------------------------------------------------------------------------------------
export interface Lodge {
  /** The society's id. */
  id: string;
  n: number;
  s: Society;
  /** The door on the open ground, and which way the open ground in front of it is (local +z is (sin yaw, cos yaw)). */
  door: Spot;
  yaw: number;
  /** The landmark it stands by (poi.ts place id). */
  mark: string;
}
const OFF = 16; // metres from its landmark

/** Its section's first landmark, then a spot OFF metres from it, facing away, where the door and every piece are on dry
 *  ground of the region. Null if the region has no such spot. */
function place(s: Society): Lodge | null {
  const marks = (POIS.get(s.n) ?? []).filter((p) => p.kind === "landmark");
  const m = marks.find((p) => p.k === s.section) ?? marks.find((p) => p.k >= s.section) ?? marks[0];
  if (!m) return null;
  for (let i = 0; i < 12; i++) {
    const yaw = (i / 12) * Math.PI * 2, l = { door: { x: m.x + Math.sin(yaw) * OFF, z: m.z + Math.cos(yaw) * OFF }, yaw };
    const spots = [{ x: 0, z: 0 }, ...s.pieces.map((p) => p.at)].map((at) => toWorld(l, at));
    if (spots.every((w) => ownerAt(w.x, w.z) === s.n && dry(WORLD, w.x, w.z, 0.8))) return { id: s.id, n: s.n, s, ...l, mark: m.id };
  }
  return null;
}
/** Every lodge, by its society's id. */
export const LODGES = new Map<string, Lodge>(SOCIETIES.flatMap((s) => { const l = place(s); return l ? [[s.id, l] as const] : []; }));
/** Region n's lodge. */
export const lodgeIn = (n: number) => [...LODGES.values()].find((l) => l.n === n);
/** The lodge within `r` metres of (x, z), if any. */
export const lodgeNear = (x: number, z: number, r = 40) => [...LODGES.values()].find((l) => Math.hypot(l.door.x - x, l.door.z - z) < r);
/** Whether (x, z) is on a lodge's patch, where nothing grows (view.ts's planting asks). */
export const onLodge = (x: number, z: number) => !!lodgeNear(x, z, 12);

// --- the puzzle ------------------------------------------------------------------------------------------------------
export const DOOR_R = 2.2;  // walk this close to the door and it opens for you, or tells you its sign
export const PIECE_R = 1.6; // walk this close to a piece and you use it

/** How far the journey has come with a lodge: 0 shut, 1 open, 2 its token handed over. */
export const stageOf = (j: Log | null, id: string): number => j?.lodges?.[id] ?? 0;

/** What is at world spot `at` by lodge `l`: a piece to use (only while it is shut), else its door, else nothing. */
export function reachAt(l: Lodge, j: Log | null, at: Spot): { piece: Piece } | { door: true } | null {
  if (!stageOf(j, l.id)) for (const p of l.s.pieces) { const w = toWorld(l, p.at); if (Math.hypot(w.x - at.x, w.z - at.z) < PIECE_R) return { piece: p }; }
  return Math.hypot(l.door.x - at.x, l.door.z - at.z) < DOOR_R ? { door: true } : null;
}

/** Uses `piece` with `done` the pieces used in order so far: the right next one goes on the list (the last one opens it);
 *  any other starts it again (from this one, when it is the first). What is said, and the list now. */
export function press(s: Society, done: readonly string[], piece: string): { done: string[]; said: string; open: boolean } {
  const p = s.pieces.find((q) => q.id === piece);
  if (!p) return { done: [...done], said: "", open: false };
  if (s.order[done.length] === piece) {
    const now = [...done, piece], open = now.length === s.order.length;
    return { done: now, said: open ? `${p.says} ${s.opened}` : p.says, open };
  }
  const again = s.order[0] === piece ? [piece] : [];
  return { done: again, said: again.length ? `${s.wrong} ${p.says}` : s.wrong, open: false };
}
/** The lodge open on this journey, for good. */
export function open(j: Log, id: string) { if (!stageOf(j, id)) j.lodges = { ...j.lodges, [id]: 1 }; }

// --- inside ------------------------------------------------------------------------------------------------------------
/** Whether you can stand at (x, z) in lodge `l`: on the floor, clear of the table and the members. */
export function free(l: Lodge, x: number, z: number): boolean {
  return FLOOR.some((r) => inRect(r, x, z)) && !inRect(TABLE, x, z, BODY) && l.s.members.every((m) => Math.hypot(m.at.x - x, m.at.z - z) > BODY * 2);
}
/** A step by (dx, dz) from `at`: straight on if it is clear, else sliding along whatever is in the way, else not at all. */
export function step(l: Lodge, at: Spot, dx: number, dz: number): Spot {
  for (const [x, z] of [[at.x + dx, at.z + dz], [at.x + dx, at.z], [at.x, at.z + dz]] as const) if (free(l, x, z)) return { x, z };
  return at;
}
/** Out of the door: past the step, you are back on the open ground. */
export const outside = (at: Spot) => at.z > OUT_Z;
/** The member you stand beside (the nearest, within TALK_R). */
export function beside(l: Lodge, at: Spot): Member | null {
  let best: Member | null = null, d = TALK_R;
  for (const m of l.s.members) { const e = Math.hypot(m.at.x - at.x, m.at.z - at.z); if (e < d) { best = m; d = e; } }
  return best;
}
/** A member's line. The first one you talk to in an open lodge also hands you the token and the quest step (the
 *  journey keeps both: `tokensOf`). */
export function talk(j: Log, l: Lodge, m: Member): { said: string; token: boolean } {
  const said = `${m.who}: ${m.line}`;
  if (stageOf(j, l.id) !== 1) return { said, token: false };
  j.lodges = { ...j.lodges, [l.id]: 2 };
  return { said: `${said} They hand you ${l.s.token.name}. Next: ${l.s.quest.title}.`, token: true };
}

/** A token the journey holds, for the Compendium's Factions chapter: whose, what it is, and the step they gave you. */
export interface SocietyToken { id: string; society: string; region: string; token: Society["token"]; quest: Society["quest"] }
export function tokensOf(j: Log | null): SocietyToken[] {
  return SOCIETIES.flatMap((s) => stageOf(j, s.id) >= 2 ? [{ id: s.id, society: s.name, region: REGIONS[s.n - 1]?.name ?? "", token: s.token, quest: s.quest }] : []);
}
