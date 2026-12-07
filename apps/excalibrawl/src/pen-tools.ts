// The pen as tools, one list for every door: the page's Cmd+K menu and WebMCP (app/commands.ts) and the remote MCP
// door (mcp.ts). Each door says where the practice canvas lives; the drawing itself is penStep, the same parser and
// clamp a pen fighter's turn goes through. No DOM, no I/O.

import type { Command } from "@rustybuns/util/commands";
import { obj, str } from "@rustybuns/util/guard";
import { CANVAS } from "./engine/match.ts";
import { regionFor } from "./engine/ops.ts";
import { penScene, penSystem, penTurn, type PenResult } from "./engine/pen.ts";
import type { Scene } from "./engine/types.ts";

/** The practice canvas: the whole arena, one side. */
export const PRACTICE_REGION = regionFor(0, 1, CANVAS);
export const PRACTICE_PREFIX = "0-";

/** The pen's rules, as a blind fighter reads them. */
export const practiceCard = () => penSystem(PRACTICE_REGION, false);

/** One call's pen lines on the practice canvas: the new scene, and the answer a tool gives. */
export function penStep(scene: Scene, lines: string): { r: PenResult; answer: { canvas: string; skipped: string[]; done: boolean } } {
  const r = penTurn(lines, scene, PRACTICE_REGION, PRACTICE_PREFIX);
  return { r, answer: { canvas: penScene(r.scene, PRACTICE_REGION, PRACTICE_PREFIX), skipped: r.skipped.map((s) => `${s.line} → ${s.reason}`), done: r.done } };
}

export interface PenControls {
  draw(lines: string): unknown;
  clear(): unknown;
}

const Lines = obj({ lines: str(4000) });

/** eb_pen_card, eb_draw and eb_clear. `where` finishes eb_draw's description and `cleared` eb_clear's, for this door. */
export function penCommands(c: PenControls, door: { where: string; cleared: string }): Command[] {
  return [
    { name: "eb_pen_card", title: "How to draw with the pen", group: "Draw", annotations: { readOnlyHint: true },
      description: "The pen's rules and drawing advice, word for word what the arena's text-model fighters read. Read it before eb_draw.",
      execute: () => practiceCard() },
    { name: "eb_draw", title: "Draw with the pen", group: "Draw", ask: "Pen lines (o head 350 300 160 140 orange)",
      description: `Draw pen lines on a practice canvas (700x700, the whole arena). Up to 8 lines a call; shapes stay between calls, so later calls can anchor to them, move or recolour them. A \`done\` line says the drawing is finished. Answers with the canvas as pen lines (the pen's look) and any skipped line with its reason. Free: no model, no account. ${door.where}`,
      inputSchema: { type: "object", properties: { lines: { type: "string", description: "Pen lines, one command a line" } }, required: ["lines"], additionalProperties: false },
      execute: (a) => c.draw(Lines(a).lines) },
    { name: "eb_clear", title: "Clear my drawing", group: "Draw", annotations: { destructiveHint: true },
      description: `Wipe the practice canvas. ${door.cleared}`,
      execute: async () => { await c.clear(); return { cleared: true }; } },
  ];
}
