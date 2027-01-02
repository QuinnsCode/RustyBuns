// What a track's stack (src/stack.ts) plays as: rigs of circuits and web plugins, in order. Pedalboards next to an amp
// are one rig with it, so a boost pushes the amp's first tube in volts, as a cable between them does, and the first rig
// plays on FM DAW's own audio thread. Boards on their own go in and out at the track's level. A web plugin plays in the
// page, so an amp with one inside is cut open at its loop: a rig up to the plugin, the plugin, and a rig from there on. Numbers only: the page's
// pump (src/ui/stack-pump.ts), the engine's load and the bounce all read their stacks from here.
import { guitarSettings } from "../guitar.ts";
import type { AmpDevice, PedalsDevice, StackDevice, Stacked, WebDevice } from "../stack.ts";
import { clipsOf } from "../take.ts";
import type { AmpSettings, ChainSlot } from "./messages.ts";
import { boardSlots } from "./pedals.ts";

/** One thing to play. `id` names it for as long as it's in the stack (an amp's id, else its first board's); `ids` are the devices in it. `cut`: a piece of the amp with that id, cut open at its loop: its rigs play all together or not at all. */
export type Segment =
  | { kind: "rig"; id: string; ids: string[]; on: boolean; cut?: string; settings: AmpSettings }
  | { kind: "web"; id: string; ids: string[]; on: boolean; cut?: string; device: WebDevice };

/** Pedalboards into an amp, the boards inside it in its effects loop. */
function ampRig(boards: readonly PedalsDevice[], d: AmpDevice): AmpSettings {
  const base = guitarSettings(d.amp), pre = boards.flatMap((b) => boardSlots(b.board)), loop = (d.inside ?? []).flatMap((b) => (b.on && b.kind === "pedals" ? boardSlots(b.board) : []));
  return { ...base, bypass: !d.on, ...(pre.length || loop.length ? { chain: [...pre, { amp: true }, ...loop] } : {}) };
}
/** An amp with web plugins playing inside it: the rigs either side of each, in order. */
function cutAmp(boards: readonly PedalsDevice[], d: AmpDevice): Segment[] {
  const out: Segment[] = [], base = guitarSettings(d.amp);
  let id = d.id, piece: "pre" | "loop" = "pre", chain: ChainSlot[] = [...boards.flatMap((b) => boardSlots(b.board)), { amp: true }];
  const rig = (as: AmpSettings["piece"]) => out.push({ kind: "rig", id, ids: as === "pre" ? [...boards.map((b) => b.id), d.id] : [], on: true, cut: d.id, settings: { ...base, bypass: false, chain, piece: as } });
  for (const x of d.inside ?? []) {
    if (!x.on) continue;
    if (x.kind === "pedals") { chain.push(...boardSlots(x.board)); continue; }
    if (chain.length) rig(piece);
    out.push({ kind: "web", id: x.id, ids: [x.id], on: true, cut: d.id, device: x });
    id = `${d.id}>${x.id}`; piece = "loop"; chain = [];
  }
  id = `${d.id}>power`;
  rig("power");
  return out;
}
const boardRig = (boards: readonly PedalsDevice[]): AmpSettings => ({ ...guitarSettings(undefined), bypass: false, direct: true, unity: true, chain: boards.flatMap((b) => boardSlots(b.board, true)) });

/** The stack as it plays. A board that's off, empty or not cabled through isn't in it: the sound passes it by. */
export function segments(t: Stacked): Segment[] {
  const out: Segment[] = [], inPage = !t.plugin || !!t.plugin.web;   // a desktop plugin's track has nothing playing in the page
  let boards: PedalsDevice[] = [];
  const flush = () => {
    const [first] = boards;
    if (first) out.push({ kind: "rig", id: first.id, ids: boards.map((b) => b.id), on: true, settings: boardRig(boards) });
    boards = [];
  };
  for (const d of t.stack ?? []) {
    if (d.kind === "pedals") { if (d.on && boardSlots(d.board).length) boards.push(d); continue; }
    if (d.kind === "web") { if (d.on) flush(); out.push({ kind: "web", id: d.id, ids: [d.id], on: d.on, device: d }); continue; }
    // a plugin inside that isn't heard still runs, so its sliders are there and it's back at once
    if (d.kind === "amp") for (const x of d.inside ?? []) if (x.kind === "web" && !(d.on && x.on)) out.push({ kind: "web", id: x.id, ids: [x.id], on: false, device: x });
    if (!d.on) { out.push({ kind: "rig", id: d.id, ids: [d.id], on: false, settings: ampRig([], d) }); continue; }
    if (inPage && d.inside?.some((x) => x.kind === "web" && x.on)) out.push(...cutAmp(boards, d));
    else out.push({ kind: "rig", id: d.id, ids: [...boards.map((b) => b.id), d.id], on: true, settings: ampRig(boards, d) });
    boards = [];
  }
  flush();
  const seen = new Set<string>();
  return out.filter((s) => !seen.has(s.id) && seen.add(s.id));   // one node each: the same one twice would feed itself
}

const frontOf = (t: Stacked, list: readonly Segment[]): Segment | undefined => {
  const first = t.plugin?.web ? undefined : list.find((s) => s.on);
  return first?.kind === "rig" && !first.cut ? first : undefined;
};
/**
 * The rig the audio thread plays itself: the first thing that's on, when it is one. A web plugin's track has none
 * (its sound is in the page, so its whole stack is too), nor has an amp cut open for a web plugin: the sound leaves for the
 * page either way, so all of it plays there.
 */
export function frontRig(t: Stacked): AmpSettings | null {
  const front = frontOf(t, segments(t));
  return front?.kind === "rig" ? front.settings : null;
}
/** An older track (src/project.ts `mixed`) whose recordings, or pedals or amp at the front, skip its own mixer. */
export const skipsMixer = (t: Stacked & Parameters<typeof clipsOf>[0] & { mixed?: true }): boolean => !t.mixed && (clipsOf(t).length > 0 || !!frontRig(t));
const DRY = guitarSettings(undefined), guitarRigs = new WeakMap<readonly StackDevice[], AmpSettings>();
/** What a guitar plugged into a track meets first: its stack's front rig, or straight through. The rest is `pageStack({ stack })`. Asked every frame, so kept by stack. */
export function guitarRig(stack: StackDevice[] | undefined): AmpSettings {
  if (!stack) return DRY;
  let rig = guitarRigs.get(stack);
  if (!rig) guitarRigs.set(stack, (rig = frontRig({ stack }) ?? DRY));
  return rig;
}
/** What the page plays, in order: all but the front rig. None on a desktop plugin's track, whose sound isn't in the page. */
export function pageStack(t: Stacked): Segment[] {
  if (t.plugin && !t.plugin.web) return [];
  const list = segments(t), front = frontOf(t, list);
  return list.filter((s) => s !== front);
}
