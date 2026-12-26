// Build's quick start (#8183), as data: pick a room, pick what is in it, go. A setup is a room like any other (room.ts
// StudioDef): a ready-made one or one you saved, with seats taken out or stood in it by the studio builder's own edits,
// so it is saved as a design, walked into and sent to the sesh the way a built room already is. Pure: no DOM; the
// picker is ../build-start.ts.
import type { Rect } from "./walk.ts";
import { edit } from "./builder.ts";
import { inviteLink, roomId } from "./door.ts";
import { solids } from "./jam.ts";
import { thingBox, type SpotKind, type StudioDef } from "./room.ts";
import { ROOMS } from "./rooms/index.ts";

/** What you can put in a room or leave out, in the order the picker shows them. Couches, desks and decor stay as the room has them. */
export const GEAR = ["drums", "keys", "bass", "guitar", "booth", "dj"] as const satisfies readonly SpotKind[];
export type Gear = (typeof GEAR)[number];
export const GEAR_WORDS: Record<Gear, string> = { drums: "Drums", keys: "Keys", bass: "Bass", guitar: "Guitar", booth: "Mic", dj: "Decks" };

/** The gear standing in a room. */
export const gearIn = (def: StudioDef): Gear[] => GEAR.filter((g) => def.spots.some((s) => s.kind === g));

/** Points across a box on the floor, its edges too. */
const across = (r: Rect): [number, number][] => {
  const c = Math.cos(r.turn ?? 0), s = Math.sin(r.turn ?? 0), out: [number, number][] = [];
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const x = (i / 3 - 1) * r.hw, z = (j / 3 - 1) * r.hd;
    out.push([r.cx + x * c + z * s, r.cz - x * s + z * c]);
  }
  return out;
};
/** Whether a point is within `pad` metres of a box. */
const near = (r: Rect, [x, z]: readonly [number, number], pad: number) => {
  const c = Math.cos(r.turn ?? 0), s = Math.sin(r.turn ?? 0), dx = x - r.cx, dz = z - r.cz;
  return Math.abs(dx * c - dz * s) < r.hw + pad && Math.abs(dx * s + dz * c) < r.hd + pad;
};
/** Room to walk round a thing, to sit down at it, and to come in at the door, metres. */
const GAP = 0.15, SEAT = 0.4, DOOR = 1.2;

/** `def` with one more seat of this kind on the clear floor nearest its middle, or null: nowhere it fits. */
function stand(def: StudioDef, kind: Gear): StudioDef | null {
  const { w, d } = def.size, there = solids(def), step = 0.5, spots: [number, number][] = [];
  for (let x = -Math.floor((w / 2 - 0.5) / step) * step; x <= w / 2 - 0.5; x += step)
    for (let z = -Math.floor((d / 2 - 0.5) / step) * step; z <= d / 2 - 0.5; z += step) spots.push([x, z]);
  spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  let id: string = kind;
  for (let n = 2; def.spots.some((s) => s.id === id); n++) id = `${kind}-${n}`;
  for (const at of spots) {
    if (Math.hypot(at[0] - def.door.at[0], at[1] - def.door.at[1]) < DOOR || there.some((r) => near(r, at, SEAT))) continue;
    const put = edit(def, { t: "spot", id, kind, at });
    if (!put.ok) continue;
    for (const by of [0, 4, 2, -2]) {
      const turned = by ? edit(put.def, { t: "turn", id, by }) : put;
      if (!turned.ok) continue;
      const box = thingBox(turned.def.spots.find((s) => s.id === id)!), pts = across(box);
      const inside = pts.every(([x, z]) => Math.abs(x) < w / 2 - 0.1 && Math.abs(z) < d / 2 - 0.1);
      const clear = !near(box, def.door.at, DOOR / 2) && !def.spots.some((s) => near(box, s.at, SEAT))
        && !there.some((r) => pts.some((p) => near(r, p, GAP)) || across(r).some((p) => near(box, p, GAP)));
      if (inside && clear) return turned.def;
    }
  }
  return null;
}

/** `def` with exactly this gear in it: the rest taken out, what is missing stood on clear floor. `no` is what there was no room for. */
export function outfit(def: StudioDef, want: readonly Gear[]): { def: StudioDef; no: Gear[] } {
  let out = def;
  const no: Gear[] = [];
  for (const g of gearIn(def)) if (!want.includes(g)) for (const s of def.spots) if (s.kind === g) out = edit(out, { t: "unspot", id: s.id }).def;
  for (const g of GEAR) if (want.includes(g) && !gearIn(def).includes(g)) { const next = stand(out, g); if (next) out = next; else no.push(g); }
  return { def: out, no };
}

/** Where a sesh's own built room is kept in this browser, by its room id: the jam room (main.ts) reads it for `studio=yours`. */
export const seshBuiltKey = (room: string) => `qollab-studio:sesh-built:${room}`;

/** The way into a setup: a new room of your own, the link that walks straight in (`in=1`), and the built room to keep
 *  for it first, or null when it is a ready-made room as it comes. */
export function walkIn(origin: string, def: StudioDef, name: string): { room: string; studio: string; href: string; built: StudioDef | null } {
  const ready = ROOMS[def.id], asIs = !!ready && JSON.stringify(ready) === JSON.stringify(def);
  const room = roomId(name), studio = asIs ? def.id : "yours";
  return { room, studio, href: `${inviteLink(origin, room, studio, name)}&in=1`, built: asIs ? null : def };
}
