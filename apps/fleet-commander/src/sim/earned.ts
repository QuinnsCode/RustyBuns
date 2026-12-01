// Earned plays: a new player opens with four plays and the plain ring, and each level won opens what it taught, so
// the playbook grows with the player. A level lends what its lesson calls while you fight it, so every level can be
// won the first time. Only the player's keys and buttons ask: the sim, the Liberation's captains, the tests and the
// balance script call every play as before. Plain data, no DOM; the save is view/earned.ts.
import type { PlayId } from "./plays.ts";
import type { ShapeId } from "./shape.ts";
import type { Trigger } from "./world.ts";

export type Earn = { k: "play"; id: PlayId } | { k: "shape"; id: ShapeId } | { k: "press"; id: Trigger };
const play = (id: PlayId): Earn => ({ k: "play", id });
const shape = (id: ShapeId): Earn => ({ k: "shape", id });
const press = (id: Trigger): Earn => ({ k: "press", id });

/** A fresh save's plays. No shapes yet: Zone holds the plain ring round the flagship. */
export const STARTER: PlayId[] = ["torpedo-run", "screen", "zone", "recall"];

/** What winning each level opens, by its id. Every play and shape is opened by exactly one. */
export const EARNS: Record<string, Earn[]> = {
  "hold-the-zone": [shape("2-1")],
  shadow: [play("man"), play("hunt")],
  "drive-first": [play("hammer-anvil")],
  "cornered-cat": [shape("1-2")],
  "the-press": [shape("1-1-1"), press("bomber"), press("alone"), press("launch")],
  "split-shields": [play("pincer")],
  "into-the-rift": [play("feint")],
};

/** What a level lends on top of what it opens: its lesson calls these before a player has them. */
const LENDS: Record<string, Earn[]> = { "the-screen": [play("hunt")], incoming: [play("hunt")], "escort-run": [play("hunt")] };

export interface Open { plays: Set<PlayId>; shapes: Set<ShapeId>; press: Set<Trigger> }

/** What is open: the starter plays, everything the `cleared` levels opened (all of it with `all`), and in a battle
 *  of level `lending`, what that level lends. */
export function opened(cleared: Iterable<string>, all = false, lending?: string): Open {
  const o: Open = { plays: new Set(STARTER), shapes: new Set(), press: new Set() };
  const done = new Set(cleared);
  const add = (e: Earn) => { if (e.k === "play") o.plays.add(e.id); else if (e.k === "shape") o.shapes.add(e.id); else o.press.add(e.id); };
  for (const [level, earns] of Object.entries(EARNS)) if (all || done.has(level) || level === lending) earns.forEach(add);
  if (lending) (LENDS[lending] ?? []).forEach(add);
  return o;
}

export const isOpen = (o: Open, e: Earn) => (e.k === "play" ? o.plays.has(e.id) : e.k === "shape" ? o.shapes.has(e.id) : o.press.has(e.id));

/** The level whose win opens `e` (none for a starter play). */
export const openedBy = (e: Earn) => Object.keys(EARNS).find((l) => EARNS[l].some((x) => x.k === e.k && x.id === e.id));

/** What winning `level` opens that `before` did not have: the debrief's new cards. */
export const newOn = (before: Open, level: string) => (EARNS[level] ?? []).filter((e) => !isOpen(before, e));

