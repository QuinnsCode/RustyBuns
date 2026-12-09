// Towns as pockets (docs/WORLD-EXPANSION.md, step 4; #3966). Each sighting board (hunts.ts) hangs in a town: on the
// open ground a row of three buildings with one door, and through it a pocket you walk around in rather than fight in.
// Which three is the region's building kit (town-kits.ts, #7565): a gas station, a diner and a motel in the Pine
// Barrens, a company store, a union hall and a boarding house in the hollows, and so on. The board is on the middle
// room's back wall; the three who work there and whoever saw the thing are inside, each with a line for you.
// A kit is in metres, the middle room's front door at the origin, the street toward +z, the back wall at -DEEP. A town
// is its kit stood at its board's place and turned to face `yaw` (local +z is (sin yaw, cos yaw)).
// No three.js and no DOM: town-view.ts draws it, poi-view.ts the fronts, view.ts walks you in and out, the tests walk it.
import { sections } from "../journey.ts";
import { REGIONS } from "../regions.ts";
import { CLUES, HUNTS, type Hunt, type Spot } from "./hunts.ts";
import { hash, poiById, yawOf } from "./poi.ts";
import { DEEP, kitOf, type Rect, type Role, type Room, type TownKit } from "./town-kits.ts";

export { DEEP, KITS, kitOf, type Prop, type Rect, type Room, type TownKit } from "./town-kits.ts";
export const CEILING = 3.2;
export const BODY = 0.4;     // how close you come to a wall, a counter or a person
export const TALK_R = 2.3;   // walk this close to someone and they say their line; this close to the board and you read it
export const OUT_Z = 0.8;    // past the doorstep by this much, you are back outside

/** Someone in a town: one of the kit's staff (`id` their place), or the witness. */
export interface Person { id: Role | "witness"; who: string; at: Spot; room: Room["id"] }

/** The front door, in the middle room's front wall, every kit. */
export const FRONT = { x0: -0.9, x1: 0.9 };
/** Where you stand when you walk in (and where an agent's `town(id)` puts you). */
export const DOORSTEP: Spot = { x: 0, z: -1 };

export interface Town {
  /** The board's place id, which is its contract's. */
  id: string;
  n: number;
  /** The trail section's name: the town is called after it. */
  name: string;
  /** The front door on the open ground (the board's place), and which way the street is. */
  door: Spot;
  yaw: number;
  hunt: Hunt;
  /** Its region's building kit: the rooms, the furniture, the board. */
  kit: TownKit;
  people: Person[];
}

function town(h: Hunt): Town | null {
  const p = poiById(h.id), g = REGIONS[h.n - 1];
  if (!p || !g) return null;
  const kit = kitOf(h.n), [left, middle, right] = kit.rooms, rooms: Record<Role, string> = { clerk: left.id, cook: middle.id, manager: right.id };
  const staff: Person[] = kit.staff.map((s) => ({ id: s.id, who: s.who, at: s.at, room: rooms[s.id] }));
  // The witness is one of the staff when they work here (the cook), else they stand by the board, waiting to be asked.
  const people = staff.some((s) => s.who === h.witness) ? staff : [...staff, { id: "witness" as const, who: h.witness, at: kit.byBoard, room: middle.id }];
  return { id: h.id, n: h.n, name: sections(g)[h.k]!.name, door: { x: p.x, z: p.z }, yaw: yawOf(p.id), hunt: h, kit, people };
}

/** Every town, by its board's id: one per sighting board, two per playable region. */
export const TOWNS = new Map<string, Town>([...HUNTS.values()].flatMap((h) => { const t = town(h); return t ? [[h.id, t] as const] : []; }));

const LOT = 24; // metres round a town's middle kept clear of trees: its lot and the street in front
const MIDDLES = [...TOWNS.values()].map((t) => toWorld(t, { x: 0, z: -DEEP / 2 + 2 }));
/** Whether (x, z) on the open ground is on a town's lot, where nothing grows (view.ts's planting asks). */
export const onLot = (x: number, z: number) => MIDDLES.some((m) => Math.hypot(m.x - x, m.z - z) < LOT);

/** A spot in town `t` (local metres) on the open ground, and back. */
export function toWorld(t: Pick<Town, "door" | "yaw">, at: Spot): Spot {
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
  return { x: t.door.x + at.x * c + at.z * s, z: t.door.z - at.x * s + at.z * c };
}
export function toLocal(t: Pick<Town, "door" | "yaw">, at: Spot): Spot {
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw), dx = at.x - t.door.x, dz = at.z - t.door.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

const inRect = (r: Rect, x: number, z: number, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;
/** The floor you can stand on in a kit: each room short of its walls, the doorways between them, and the front door
 *  out to the step. */
const floors = new Map<TownKit, Rect[]>();
function floorOf(k: TownKit): Rect[] {
  let f = floors.get(k);
  if (!f) {
    f = [
      ...k.rooms.map((r) => ({ x0: r.x0 + BODY, x1: r.x1 - BODY, z0: r.z0 + BODY, z1: r.z1 - BODY })),
      ...k.doorways.map((d) => ({ x0: d.x - BODY - 0.3, x1: d.x + BODY + 0.3, z0: d.z0 + BODY, z1: d.z1 - BODY })),
      { x0: FRONT.x0 + BODY, x1: FRONT.x1 - BODY, z0: -BODY - 0.3, z1: OUT_Z + 1 },
    ];
    floors.set(k, f);
  }
  return f;
}
/** Whether you can stand at (x, z) in town `t`: on the floor, clear of the furniture and the people. */
export function free(t: Town, x: number, z: number): boolean {
  return floorOf(t.kit).some((r) => inRect(r, x, z)) && !t.kit.props.some((p) => inRect(p, x, z, BODY)) && t.people.every((p) => Math.hypot(p.at.x - x, p.at.z - z) > BODY * 2);
}
/** A step by (dx, dz) from `at`: straight on if it is clear, else sliding along whatever is in the way, else not at all. */
export function step(t: Town, at: Spot, dx: number, dz: number): Spot {
  for (const [x, z] of [[at.x + dx, at.z + dz], [at.x + dx, at.z], [at.x, at.z + dz]] as const) if (free(t, x, z)) return { x, z };
  return at;
}
/** Out of the front door: past the step, you are back on the open ground. */
export const outside = (at: Spot) => at.z > OUT_Z;
/** The room of town `t` you stand in. */
export const roomAt = (t: Town, at: Spot): Room | undefined => t.kit.rooms.find((r) => inRect(r, at.x, at.z));
/** The three rooms as you hear them walking in: "the gas station, the diner and the motel office". */
export const roomNames = (t: Town) => t.kit.rooms.map((r) => r.name.replace(/^The/, "the")).join(", ").replace(/, ([^,]*)$/, " and $1");

/** What you stand beside: the board, or someone to talk to (the nearest, within TALK_R). */
export function beside(t: Town, at: Spot): { board: true } | { person: Person } | null {
  const read = t.kit.board.read;
  if (Math.hypot(read.x - at.x, read.z - at.z) < TALK_R) return { board: true };
  let best: Person | undefined, d = TALK_R;
  for (const p of t.people) { const e = Math.hypot(p.at.x - at.x, p.at.z - at.z); if (e < d) { best = p; d = e; } }
  return best ? { person: best } : null;
}

/** Who the factions' rumours (content/faction-*.json) name for each place: the Pine Barrens staff. */
const HEARD_AS: Record<Role, string> = { clerk: "Clerk", cook: "Diner cook", manager: "Night manager" };

/** What someone says to you, by how far along the town's contract is (`stage` as hunts.ts keeps it). The witness only
 * ever talks about what they saw. The staff also pass on what they have heard: `rumours` are lines that open with who
 * says them in the Pine Barrens ("Diner cook: ...", "Clerk: ...", "Night manager: ..."), told in any town by whoever
 * has that place there. On every second visit (`visit` is how many times you had walked into this town before this
 * one, so 1, 3, 5...) a staff member with a rumour of their own says it in place of their usual line. Which one comes
 * from the town's and the person's ids: the same after a reload, a different one in the next town. Their usual line is
 * the kit's (content/towns.json): `line`, or `taken` once the contract is, or `done` once it's closed. */
export function line(t: Town, p: Person, stage: number | undefined, rumours: readonly string[] = [], visit = 0): string {
  const h = t.hunt, title = h.title.replace(/^The/, "the");
  if (p.who === h.witness) {
    if (stage === undefined) return `${p.who}: I saw it. ${h.report[1]!.slice(h.witness.length + 2)} It's all on the board.`;
    if (stage < CLUES) return `${p.who}: You're going after ${title}? Follow the signs. I'm not going back out there.`;
    if (stage === CLUES) return `${p.who}: It's out there now, isn't it. Where the signs stop. Don't make me draw you a map.`;
    return `${p.who}: You got it? Then I'm sleeping tonight. First time in a week.`;
  }
  const s = t.kit.staff.find((x) => x.id === p.id);
  if (!s) return `${p.who}: ...`;
  if (visit % 2 === 1) {
    const as = `${HEARD_AS[s.id]}: `, heard = rumours.filter((r) => r.startsWith(as));
    if (heard.length) return `${p.who}: ${heard[hash(`${t.id}:${p.id}`) % heard.length]!.slice(as.length)}`;
  }
  const said = stage !== undefined && stage > CLUES && s.done ? s.done : stage !== undefined && s.taken ? s.taken : s.line;
  return `${p.who}: ${said.replaceAll("{town}", t.name)}`;
}
