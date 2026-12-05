// The page's commands (@rustybuns/util/commands): the Cmd/Ctrl+K menu for a person, the same list as WebMCP tools
// for an agent in the browser, and window.voxmodel for `bun run probe voxmodel`. Studio.tsx owns the state and hands
// these the few things they do.
import { addCommands, type Command } from "@rustybuns/util/commands";
import { int, obj, opt, str } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";
import { MAX_RENDER_CHARS, type Segment } from "../wire.ts";

export interface Controls {
  state(): unknown;
  segment(i: number): Segment | null;
  render(i: number, text?: string): Promise<unknown>;
  setText(i: number, text: string): boolean;
  playAll(from?: number): void;
  stop(): void;
  refresh(): Promise<unknown>;
  json(): string;
}

const Index = obj({ index: int(0, 999) });
const RenderArgs = obj({ index: int(0, 999), text: opt(str(MAX_RENDER_CHARS)) });
const TextArgs = obj({ index: int(0, 999), text: str(8000) });
const From = obj({ from: opt(int(0, 999)) });

declare global { interface Window { voxmodel?: Controls } }

export function commandsFor(c: Controls): Command[] {
  return [
    { name: "vm_state", title: "What's loaded", group: "Script", annotations: { readOnlyHint: true },
      description: "Segment count, the engine and voice picked, which engines are ready, what's playing, and each segment's takes (by segment index).",
      execute: () => c.state() },
    { name: "vm_segment", title: "Read a segment", group: "Script", ask: "Segment number (from 0)", annotations: { readOnlyHint: true },
      description: "One segment's text, pauseAfter (seconds) and tone, by index from 0.",
      inputSchema: { type: "object", properties: { index: { type: "number" } }, required: ["index"], additionalProperties: false },
      execute: (a) => c.segment(Index(a).index) ?? { error: "No such segment." } },
    { name: "vm_set_text", title: "Change a segment's text", group: "Script", palette: false,
      description: "Replace one segment's text (punctuation included). Render it afterwards with vm_render.",
      inputSchema: { type: "object", properties: { index: { type: "number" }, text: { type: "string" } }, required: ["index", "text"], additionalProperties: false },
      execute: (a) => { const { index, text } = TextArgs(a); return c.setText(index, text) ? { ok: true } : { error: "No such segment." }; } },
    { name: "vm_render", title: "Render a segment", group: "Listen", ask: "Segment number (from 0)",
      description: "Render a segment (or just `text`, words from it) with the picked engine and voice, keep it as a take and play it.",
      inputSchema: { type: "object", properties: { index: { type: "number" }, text: { type: "string" } }, required: ["index"], additionalProperties: false },
      execute: (a) => { const { index, text } = RenderArgs(a); return c.render(index, text); } },
    { name: "vm_play_all", title: "Play all", group: "Listen",
      description: "Play every segment from `from` (default 0), each followed by its pause.",
      inputSchema: { type: "object", properties: { from: { type: "number" } }, additionalProperties: false },
      execute: (a) => { c.playAll(From(a).from); return { playing: true }; } },
    { name: "vm_stop", title: "Stop playing", group: "Listen", execute: () => { c.stop(); return { stopped: true }; },
      description: "Stop the take or the play-all that's running." },
    { name: "vm_engines", title: "Refresh engines", group: "Engines",
      description: "Ask every engine again whether it's ready (start the VoxCPM2 bridge first), and say why one isn't.",
      execute: () => c.refresh() },
    { name: "vm_json", title: "Script as JSON", group: "Script", annotations: { readOnlyHint: true },
      description: "The script as the file would be saved, in its original shape.",
      execute: () => c.json() },
  ];
}

/** Add the commands, the Cmd/Ctrl+K button and window.voxmodel. The answer takes them away again. */
export function mountCommands(c: Controls): () => void {
  const off = addCommands(commandsFor(c));
  mountPalette({ button: true, placeholder: "Render, play, read the script" });
  window.voxmodel = c;
  return () => { off(); delete window.voxmodel; };
}
