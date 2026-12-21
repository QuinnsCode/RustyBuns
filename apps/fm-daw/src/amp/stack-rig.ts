// What a track's stack (src/stack.ts) plays as: rigs of circuits and web plugins, in order. Pedalboards next to an amp
// are one rig with it, so a boost pushes the amp's first tube in volts, as a cable between them does, and the first rig
// plays on FM DAW's own audio thread. Boards on their own go in and out at the track's level. Numbers only: the page's
// pump (src/ui/stack-pump.ts), the engine's load and the bounce all read their stacks from here.
import { guitarSettings } from "../guitar.ts";
import type { AmpDevice, PedalsDevice, StackDevice, Stacked } from "../stack.ts";
import type { AmpSettings } from "./messages.ts";
import { boardSlots } from "./pedals.ts";

/** One thing to play. `id` names it for as long as it's in the stack (an amp's id, else its first board's); `ids` are the devices in it. */
export type Segment =
  | { kind: "rig"; id: string; ids: string[]; on: boolean; settings: AmpSettings }
  | { kind: "web"; id: string; ids: string[]; on: boolean; device: Extract<StackDevice, { kind: "web" }> };

/** Pedalboards into an amp, the boards inside it in its effects loop. */
function ampRig(boards: readonly PedalsDevice[], d: AmpDevice): AmpSettings {
  const base = guitarSettings(d.amp), pre = boards.flatMap((b) => boardSlots(b.board)), loop = (d.inside ?? []).flatMap((b) => (b.on ? boardSlots(b.board) : []));
  return { ...base, bypass: !d.on, ...(pre.length || loop.length ? { chain: [...pre, { amp: true }, ...loop] } : {}) };
}
const boardRig = (boards: readonly PedalsDevice[]): AmpSettings => ({ ...guitarSettings(undefined), bypass: false, direct: true, unity: true, chain: boards.flatMap((b) => boardSlots(b.board)) });

/** The stack as it plays. A board that's off, empty or not cabled through isn't in it: the sound passes it by. */
export function segments(t: Stacked): Segment[] {
  const out: Segment[] = [];
  let boards: PedalsDevice[] = [];
  const flush = () => {
    const [first] = boards;
    if (first) out.push({ kind: "rig", id: first.id, ids: boards.map((b) => b.id), on: true, settings: boardRig(boards) });
    boards = [];
  };
  for (const d of t.stack ?? []) {
    if (d.kind === "pedals") { if (d.on && boardSlots(d.board).length) boards.push(d); continue; }
    if (d.kind === "web") { if (d.on) flush(); out.push({ kind: "web", id: d.id, ids: [d.id], on: d.on, device: d }); continue; }
    if (!d.on) { out.push({ kind: "rig", id: d.id, ids: [d.id], on: false, settings: ampRig([], d) }); continue; }
    out.push({ kind: "rig", id: d.id, ids: [...boards.map((b) => b.id), d.id], on: true, settings: ampRig(boards, d) });
    boards = [];
  }
  flush();
  return out;
}

const frontOf = (t: Stacked, list: readonly Segment[]): Segment | undefined => {
  const first = t.plugin?.web ? undefined : list.find((s) => s.on);
  return first?.kind === "rig" ? first : undefined;
};
/**
 * The rig the audio thread plays itself: the first thing that's on, when it is one. A web plugin's track has none
 * (its sound is in the page, so its whole stack is too).
 */
export function frontRig(t: Stacked): AmpSettings | null {
  const front = frontOf(t, segments(t));
  return front?.kind === "rig" ? front.settings : null;
}
/** What the page plays, in order: all but the front rig. None on a desktop plugin's track, whose sound isn't in the page. */
export function pageStack(t: Stacked): Segment[] {
  if (t.plugin && !t.plugin.web) return [];
  const list = segments(t), front = frontOf(t, list);
  return list.filter((s) => s !== front);
}
