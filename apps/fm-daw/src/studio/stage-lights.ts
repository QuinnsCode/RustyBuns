// The room's light desk: how bright the room is, what colour the truss's moving heads are, whether its lasers run, and
// the show desk's lamps (show.ts), each fixture's six DMX channels. One setting for the sesh, kept on its groove (the
// lights edit in project.ts), so everyone sees the same; the lights grant (src/grants.ts) is what lets someone work it.
// Pure, so the World, the page and the tests share it.
import { arr, bool, int, obj, oneOf, opt, type Of } from "@rustybuns/util/guard";
import { UNIVERSE } from "../control/dmx.ts";

export const LIGHT_LEVELS = ["full", "dim", "dark"] as const;
/** The moving heads' colour picks, after "each its own" (-1): the heads' four (open-air.ts BEAMS). */
export const BEAM_WORDS = ["Magenta", "Cyan", "Amber", "Violet"] as const;
export const StageLights = obj({
  level: oneOf(LIGHT_LEVELS), beam: int(-1, BEAM_WORDS.length - 1), lasers: bool(),
  /** The show desk's channels from address 1, left out when it holds no lamp: a lamp it holds isn't dimmed with the room. */
  lamps: opt(arr(int(0, 255), UNIVERSE)),
});
export type StageLights = Of<typeof StageLights>;
export const HOUSE_LIGHTS: StageLights = { level: "full", beam: -1, lasers: true };
/** How much of each lamp's own light is left at a level. */
export const LEVEL_GAIN: Record<StageLights["level"], number> = { full: 1, dim: 0.3, dark: 0.03 };
/** The same setting, the show desk's lamps and all. */
export const sameLights = (a: StageLights | undefined, b: StageLights) =>
  !!a && a.level === b.level && a.beam === b.beam && a.lasers === b.lasers && (a.lamps ?? []).join() === (b.lamps ?? []).join();
