// Secret society lodges (#7566). In a region with a society (societies.ts, content/society-<id>.json), one early
// landmark slot is its lodge (poi.ts). On the open ground it looks like nothing much, a boarded cellar or a dry well,
// with two to four things round it: lanterns to light, bells to ring. Walk up to them in the order the society's sign
// shows and the lodge opens; one out of turn and you start again. Inside is a pocket like a town's (towns.ts: the same
// door, the same turn onto the open ground, the same sliding step), one low room with a table, where each member says
// their line. Once you have heard them all, they hand you a quest step and the society's token, which the journey's
// `found` keeps and the compendium shows on the region's page.
// Pure: no three.js and no DOM. lodge-view.ts draws it, view.ts walks you round it, the tests walk it.
import { POIS, yawOf } from "./poi.ts";
import { SOCIETIES, type Society, type Thing } from "./societies.ts";
import type { Spot } from "./hunts.ts";
import { BODY, inRect, OUT_Z, slide, TALK_R, toWorld, type Doorway, type Prop, type Rect } from "./towns.ts";

export { outside, toLocal, toWorld } from "./towns.ts";

/** Walk this close to a lantern or a bell and you light or ring it. */
export const THING_R = 1.6;
/** The room, in the lodge's own metres: the door at the origin, the room toward -z. */
export const ROOM: Rect = { x0: -4, x1: 4, z0: -7, z1: 0 };
export const CEILING = 2.6;
export const FRONT = { x0: -0.8, x1: 0.8 };
/** Where you stand when you walk in (and where an agent's `enterLodge(id)` puts you). */
export const DOORSTEP: Spot = { x: 0, z: -1 };
export const PROPS: Prop[] = [
  { what: "table", x0: -2, x1: 2, z0: -4.6, z1: -3.4, h: 0.8 },
  { what: "hearth", x0: 0.8, x1: 2.6, z0: -7, z1: -6.4, h: 1.3 },
];
/** Where the members stand, first to last: either end of the table, and by the back wall. */
export const SPOTS: Spot[] = [{ x: -2.9, z: -4 }, { x: 2.9, z: -4 }, { x: -1.6, z: -6 }];

export interface Placed extends Thing { x: number; z: number }
export interface Member { id: string; who: string; line: string; at: Spot }
export interface Lodge extends Doorway {
  /** The lodge's place id (poi.ts). */
  id: string;
  n: number;
  /** The place's name on the map (what it looks like). */
  name: string;
  society: Society;
  /** The puzzle's things, where they stand on the open ground. */
  things: Placed[];
  members: Member[];
}

function lodge(s: Society): Lodge | null {
  const p = (POIS.get(s.n) ?? []).find((q) => q.kind === "lodge");
  if (!p) return null;
  const at = { door: { x: p.x, z: p.z }, yaw: yawOf(p.id) };
  return {
    id: p.id, n: s.n, name: p.name, society: s, ...at,
    things: s.puzzle.things.map((t) => ({ ...t, ...toWorld(at, { x: t.at[0]!, z: t.at[1]! }) })),
    members: s.members.map((m, i) => ({ ...m, at: SPOTS[i]! })),
  };
}

/** Every lodge, by its place id. */
export const LODGES = new Map<string, Lodge>(SOCIETIES.flatMap((s) => { const l = lodge(s); return l ? [[l.id, l] as const] : []; }));
/** Region n's lodge, if it has a society. */
export const lodgeIn = (n: number): Lodge | undefined => [...LODGES.values()].find((l) => l.n === n);

// --- the puzzle, on the open ground ------------------------------------------------------------------------------
/** The thing you stand at (within THING_R), if any. */
export function thingAt(l: Lodge, me: Spot): Placed | null {
  let best: Placed | null = null, d = THING_R;
  for (const t of l.things) { const e = Math.hypot(t.x - me.x, t.z - me.z); if (e < d) { best = t; d = e; } }
  return best;
}
const fill = (line: string, t: Thing) => { const s = line.replace("{thing}", t.name); return s[0]!.toUpperCase() + s.slice(1); };
/** Walking up to thing `id` with `done` already lit or rung, in order: what is lit now, what you are told, and whether
 *  that opened the lodge. The next one in the sign's order goes on; one out of turn puts them all out; one already done
 *  does nothing. */
export function press(l: Lodge, done: readonly string[], id: string): { done: string[]; said: string; open: boolean } {
  const order = l.society.puzzle.order, t = l.things.find((x) => x.id === id);
  if (!t || done.includes(id) || done.length >= order.length) return { done: [...done], said: "", open: false };
  if (order[done.length] !== id) return { done: [], said: fill(l.society.puzzle.wrong, t), open: false };
  const now = [...done, id], open = now.length === order.length;
  return { done: now, said: open ? l.society.puzzle.open : fill(l.society.puzzle.step, t), open };
}

/** The ids the journey's `found` keeps: the lodge opened, and its token. */
export const openKey = (l: Lodge) => `${l.id}.open`;
export const tokenKey = (l: Lodge) => `${l.id}.token`;
export const opened = (found: readonly string[], l: Lodge) => found.includes(openKey(l));

// --- inside -------------------------------------------------------------------------------------------------------
const FLOOR: Rect[] = [
  { x0: ROOM.x0 + BODY, x1: ROOM.x1 - BODY, z0: ROOM.z0 + BODY, z1: ROOM.z1 - BODY },
  { x0: FRONT.x0 + BODY, x1: FRONT.x1 - BODY, z0: -BODY - 0.3, z1: OUT_Z + 1 },
];
/** Whether you can stand at (x, z) in lodge `l`: on the floor, clear of the table, the hearth and the members. */
export function free(l: Lodge, x: number, z: number): boolean {
  return FLOOR.some((r) => inRect(r, x, z)) && !PROPS.some((p) => inRect(p, x, z, BODY)) && l.members.every((m) => Math.hypot(m.at.x - x, m.at.z - z) > BODY * 2);
}
export const step = (l: Lodge, at: Spot, dx: number, dz: number): Spot => slide((x, z) => free(l, x, z), at, dx, dz);

/** The member you stand beside (the nearest, within TALK_R), if any. */
export function beside(l: Lodge, at: Spot): Member | null {
  let best: Member | null = null, d = TALK_R;
  for (const m of l.members) { const e = Math.hypot(m.at.x - at.x, m.at.z - at.z); if (e < d) { best = m; d = e; } }
  return best;
}
/** A word with member `id`, having `heard` the ones in that list: their line, everyone heard now, and whether this was
 *  the last of them, when they hand you the quest step and the token (said after the line). */
export function talk(l: Lodge, heard: readonly string[], id: string): { heard: string[]; said: string[]; token: boolean } {
  const m = l.members.find((x) => x.id === id);
  if (!m) return { heard: [...heard], said: [], token: false };
  const now = heard.includes(id) ? [...heard] : [...heard, id], token = !heard.includes(id) && now.length === l.members.length;
  const s = l.society, lead = l.members[0]!.who;
  return { heard: now, said: [`${m.who}: ${m.line}`, ...(token ? [`${lead}: ${s.quest} And take this. ${s.token.name}: ${s.token.about}`] : [])], token };
}

/** The societies whose token the journey keeps, in region n: the compendium's region page. */
export const tokensIn = (found: readonly string[], n: number): Society[] =>
  [...LODGES.values()].filter((l) => l.n === n && found.includes(tokenKey(l))).map((l) => l.society);
