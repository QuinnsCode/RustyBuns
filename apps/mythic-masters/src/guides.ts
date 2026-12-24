// The Book's guides (#7567): three tracks (travel, combat, play) of short steps, each one idea, shown the first time it
// matters and never again on this save. The steps are data (content/guides.json, `bun run cms`, checked by `GuideBook`).
// main.ts raises a cue when something first happens (the world opens, a fight starts, a fire is lit) and asks `due` which
// step to show; it shows one only when the Book's chatter (src/chatter.ts) is quiet and the first fight's coach is done.
// Pure, no DOM: the tests play it.
import { arr, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import type { Journey } from "./journey.ts";
import raw from "../content/guides.json";

/** What first happening wakes a step. */
export const CUES = ["world", "strode", "fire", "keeper", "water", "fight", "fought", "hurt", "worn", "fell", "bound", "resting", "board", "full"] as const;
export type Cue = (typeof CUES)[number];
/** Where a step can show: on the trail, or in a fight. */
export type Where = "world" | "fight";
/** What "Show me" does: rings the key caps, the corner map or the Book's button, or turns the camera to the next keeper. */
export const SHOWS = ["keys", "map", "book", "keeper"] as const;

const Step = obj({
  id: str(24), cue: oneOf(CUES), where: oneOf(["world", "fight"] as const), title: str(60), say: str(200),
  /** Action ids (src/controls.ts), drawn as the player's own key caps. */
  keys: opt(arr(str(24), 6)), show: opt(oneOf(SHOWS)),
});
export const GuideBook = obj({ tracks: arr(obj({ id: oneOf(["travel", "combat", "play"] as const), title: str(30), steps: arr(Step, 12, { min: 1 }) }), 3, { min: 3 }) });
export type GuideBook = Of<typeof GuideBook>;
export type Track = GuideBook["tracks"][number];
export type GuideStep = Track["steps"][number];
/** A broken guides file fails at load, not as a Book that never teaches. */
export const GUIDES: GuideBook = GuideBook(raw);

/** A step's save id, "track.step": what `Journey.guides` keeps. */
export const keyOf = (t: Track, s: GuideStep) => `${t.id}.${s.id}`;
/** Every step in reading order, with its track and its place in it. */
export const ALL = (book: GuideBook = GUIDES) => book.tracks.flatMap((t) => t.steps.map((s, i) => ({ track: t, step: s, key: keyOf(t, s), n: i + 1, of: t.steps.length })));
export type Due = ReturnType<typeof ALL>[number];

export const seen = (j: Journey, key: string) => !!j.guides?.includes(key);
/** Marks a step shown on the save (once). */
export function mark(j: Journey, key: string) { (j.guides ??= []).includes(key) || j.guides.push(key); }

/** The step to show now: the first in reading order not yet seen on this save, whose cue has happened, that shows here.
 *  Null when the guides are off or nothing is due. */
export function due(j: Journey, cues: ReadonlySet<Cue>, where: Where, on = true, book: GuideBook = GUIDES): Due | null {
  if (!on) return null;
  return ALL(book).find((d) => d.step.where === where && cues.has(d.step.cue) && !seen(j, d.key)) ?? null;
}
/** The walking keys: on a phone, the move stick. */
const MOVE = new Set(["forward", "back", "left", "right", "turnLeft", "turnRight"]);
/** The touch buttons the trail shows (styles.css `.touch.world`): only Run. A fight shows them all. */
const TRAIL_BUTTONS = new Set(["dash"]);
/** What Show me rings on a phone, where the key caps hide (#7585): "stick" for the walking keys, else the ids of the
 *  touch buttons (src/controls.ts TOUCH_BUTTONS) on screen here. Empty: nothing to ring, so no Show me. */
export function touchTargets(keys: readonly string[] | undefined, where: Where, buttons: readonly string[]): string[] {
  const out = new Set<string>();
  for (const k of keys ?? []) {
    if (MOVE.has(k)) out.add("stick");
    else if (buttons.includes(k) && (where === "fight" || TRAIL_BUTTONS.has(k))) out.add(k);
  }
  return [...out];
}
/** A step by its save id, for a replay from the Book's Guides page. */
export const byKey = (key: string, book: GuideBook = GUIDES) => ALL(book).find((d) => d.key === key) ?? null;
