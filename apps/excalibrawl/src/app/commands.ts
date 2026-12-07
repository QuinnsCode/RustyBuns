// The page's commands (@rustybuns/util/commands): the Cmd/Ctrl+K menu for a person, and the same list as WebMCP tools
// for an agent in the browser (and window.__commands for `bun run probe`). An agent can watch, pick a fight, read
// the pen and draw with it on a practice canvas the arena shows, with no model and no account. viewer.ts owns the
// arena, so it hands these the few things they do.

import { addCommands, type Command } from "@rustybuns/util/commands";
import { obj, str } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";
import { penCommands, type PenControls } from "../pen-tools.ts";

export interface Controls extends PenControls {
  /** What the arena shows now (window.excalibrawl.state()). */
  state(): unknown;
  /** The archived fights, newest first. */
  fights(): { id: string; prompt: string; startedAt: number; fighters: string[] }[];
  /** Play an archived fight; false when there's no such fight. */
  play(id: string): Promise<boolean>;
}

const FightId = obj({ id: str(80) });

export function commandsFor(c: Controls): Command[] {
  return [
    { name: "eb_state", title: "What's on the canvas", group: "Watch", annotations: { readOnlyHint: true },
      description: "What the arena shows now: live fight, replay, sample or your practice drawing; its id, prompt, turn and shape count, and when the next fight starts.",
      execute: () => c.state() },
    { name: "eb_fights", title: "List past fights", group: "Watch", annotations: { readOnlyHint: true },
      description: "The archived fights, newest first: id, prompt, when it started (ms) and the two fighters. Play one with eb_play_fight.",
      execute: () => c.fights().slice(0, 48) },
    { name: "eb_play_fight", title: "Play a past fight", group: "Watch", ask: "Fight id (List past fights shows them)",
      description: "Play an archived fight from the start, by the id eb_fights gives. A live fight still takes the arena when one starts.",
      inputSchema: { type: "object", properties: { id: { type: "string", description: "Fight id" } }, required: ["id"], additionalProperties: false },
      annotations: { idempotentHint: true },
      execute: async (a) => { const { id } = FightId(a); return (await c.play(id)) ? { playing: id } : { error: `No fight ${id}: eb_fights lists them.` }; } },
    ...penCommands(c, { where: "This page shows it; a live fight takes the arena back.", cleared: "The page goes back to the fights." }),
  ];
}

/** Add the commands and the Cmd/Ctrl+K button. The answer takes the commands away again. */
export function mountCommands(c: Controls): () => void {
  const off = addCommands(commandsFor(c));
  mountPalette({ button: true, placeholder: "Watch a fight, or draw with the pen" });
  return off;
}
