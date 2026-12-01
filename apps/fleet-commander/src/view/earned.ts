// The save behind earned plays (sim/earned.ts): the levels won, kept in the browser, and the testing switch that opens
// everything. Also each play, shape and press trigger as its drawing, and as a card: open, or a dim outline with a
// lock and the level that opens it (the Table), or new (the debrief).
import { CircleDashed, Crosshair, Footprints, Ghost, Hammer, Lock, PlaneTakeoff, Radar, Shield, Split, Target, Undo2, UserX, type IconNode } from "lucide";
import { esc } from "@rustybuns/util";
import { icon, keycap, tip } from "./hud.ts";
import { levelById } from "../sim/levels.ts";
import { opened, openedBy, type Earn } from "../sim/earned.ts";
import { playById, type PlayId } from "../sim/plays.ts";
import type { ShapeId } from "../sim/shape.ts";
import { TRIGGERS, type Trigger } from "../sim/world.ts";

const CLEARED = "fleet-commander.levels";
const ALL_OPEN = "fleet-commander.unlocked";

// Storage can be off (a private window, a full disk): then nothing is remembered, and nothing breaks.
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not kept */ } };

/** The level ids won. */
export const cleared = () => new Set((get(CLEARED) ?? "").split(",").filter(Boolean));
export const clearLevel = (id: string) => set(CLEARED, [...cleared().add(id)].join(","));
/** For testing: every play open, whatever was won. */
export const allOpen = () => get(ALL_OPEN) === "1";
export const setAllOpen = (on: boolean) => set(ALL_OPEN, on ? "1" : "");
/** What the player can call now; `lending` is the level being fought, if any. */
export const openNow = (lending?: string) => opened(cleared(), allOpen(), lending);

export const PLAY_ICON: Record<PlayId, IconNode> = { "torpedo-run": Crosshair, pincer: Split, "hammer-anvil": Hammer, screen: Shield, hunt: Radar, feint: Ghost, zone: CircleDashed, man: Footprints, recall: Undo2 };
/** A shape as its drawing: a dot a wing, the back band at the bottom (your flagship's side), the front at the top. */
export const shapeGlyph = (s: ShapeId): IconNode => s.split("-").flatMap((n, band) =>
  Array.from({ length: Number(n) }, (_, i): IconNode[number] => ["circle", { cx: 12 + (i - (Number(n) - 1) / 2) * 7, cy: 19 - band * 7, r: 2.6, fill: "currentColor" }]));
export const PRESS_ICON: Record<Trigger, IconNode> = { bomber: Target, alone: UserX, launch: PlaneTakeoff };
export const PRESS_NAME: Record<Trigger, [string, string]> = {
  bomber: ["Press bombers", "A wing chases a bomber that flies into its band."],
  alone: ["Press the loner", "A wing chases an enemy wing in its band with no friend near it."],
  launch: ["Press the launch", "A wing chases a flight just off their carrier's deck."],
};

/** The key a play is called with in battle (Recall answers H), or the Table key for a shape or press. */
export const playKey = (id: PlayId) => (id === "recall" ? "H" : playById(id).key);
const look = (e: Earn): [IconNode, string, string] =>
  e.k === "play" ? [PLAY_ICON[e.id], playById(e.id).name, playKey(e.id)]
    : e.k === "shape" ? [shapeGlyph(e.id), `Shape ${e.id}`, "F"]
      : [PRESS_ICON[e.id], PRESS_NAME[e.id][0], String(4 + TRIGGERS.indexOf(e.id))];

/** The level that opens `e`, by name. */
export const opener = (e: Earn) => levelById(openedBy(e) ?? "")?.name ?? "";

/** One card: its drawing and key, or (locked) a dim outline with a lock and the level that opens it. */
export function earnCard(e: Earn, state: "open" | "locked" | "new" = "open"): string {
  const [glyph, name, key] = look(e);
  if (state === "locked") return `<li class="earn locked" ${tip(name, `Win ${opener(e)} to open it.`)} data-earn="${esc(e.id)}">${icon(glyph, 34)}<span class="lock">${icon(Lock, 14)}<small>${esc(opener(e))}</small></span></li>`;
  return `<li class="earn${state === "new" ? " new" : ""}" ${tip(name, e.k === "play" ? playById(e.id).blurb : "", key)} data-earn="${esc(e.id)}">${icon(glyph, 34)}${keycap(key)}</li>`;
}
