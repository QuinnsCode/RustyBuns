// The page's commands (@rustybuns/util/commands): the Cmd/Ctrl+K menu for a person, and the same list as WebMCP tools
// for an agent in the browser (and window.__commands for `bun run probe`). An agent can watch, pick a fight, read
// the pen and draw with it on a practice canvas the arena shows, with no model and no account. viewer.ts owns the
// arena, so it hands these the few things they do.

import { addCommands, type Command } from "@rustybuns/util/commands";
import { obj, str } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";

export interface Controls {
  /** What the arena shows now (window.excalibrawl.state()). */
  state(): unknown;
  /** The archived fights, newest first. */
  fights(): { id: string; prompt: string; startedAt: number; fighters: string[] }[];
  /** Play an archived fight; false when there's no such fight. */
  play(id: string): Promise<boolean>;
  /** The pen's rules, as a fighter reads them. */
  card(): string;
  /** Draw pen lines on the practice canvas: what's drawn now, as pen lines, and any line skipped with its reason. */
  draw(lines: string): { canvas: string; skipped: string[]; done: boolean };
  /** Wipe the practice canvas and go back to the fights. */
  clear(): void;
}

const FightId = obj({ id: str(80) });
const Lines = obj({ lines: str(4000) });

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
    { name: "eb_pen_card", title: "How to draw with the pen", group: "Draw", annotations: { readOnlyHint: true },
      description: "The pen's rules and drawing advice, word for word what the arena's text-model fighters read. Read it before eb_draw.",
      execute: () => c.card() },
    { name: "eb_draw", title: "Draw with the pen", group: "Draw", ask: "Pen lines (o head 350 300 160 140 orange)",
      description: "Draw pen lines on a practice canvas (700x700, the whole arena) that this page shows. Up to 8 lines a call; shapes stay between calls, so later calls can anchor to them, move or recolour them. Answers with the canvas as pen lines and any skipped line with its reason. Free: no model, no account. A live fight takes the arena back.",
      inputSchema: { type: "object", properties: { lines: { type: "string", description: "Pen lines, one command a line" } }, required: ["lines"], additionalProperties: false },
      execute: (a) => c.draw(Lines(a).lines) },
    { name: "eb_clear", title: "Clear my drawing", group: "Draw", annotations: { destructiveHint: true },
      description: "Wipe the practice canvas and go back to the fights.",
      execute: () => { c.clear(); return { cleared: true }; } },
  ];
}

/** Add the commands and the Cmd/Ctrl+K button. The answer takes the commands away again. */
export function mountCommands(c: Controls): () => void {
  const off = addCommands(commandsFor(c));
  mountPalette({ button: true, placeholder: "Watch a fight, or draw with the pen" });
  return off;
}
