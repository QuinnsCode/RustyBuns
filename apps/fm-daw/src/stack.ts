// A track's stack: the devices its sound goes through, in order, as many as you like (a heavy stack is the machine's
// problem, shown by its load, never a limit here). A device is a pedalboard (QPedals), an amp (QAmps, with boards and
// web plugins of its own in its effects loop) or a web plugin (a Web Audio Module). The project, the world and the page read it, so it
// imports no audio and no DOM.
//
// How it plays is src/amp/stack-rig.ts: boards and an amp at the front are one rig on FM DAW's own audio thread
// (src/amp/insert.ts), so a guitar played live through them comes no later than before; everything after is a chain of
// audio nodes in the page (src/ui/stack-pump.ts).
import { arr, bool, check, obj, oneOf, opt, str, type Guard, type Of } from "@rustybuns/util/guard";
import { Board } from "./amp/pedals.ts";
import { TrackAmp } from "./amp/track-amp.ts";
import { TrackPlugin } from "./plugin-track.ts";

const DEVICE_ID = str(40, { min: 1 });
const PedalsDevice = obj({ id: DEVICE_ID, on: bool(true), kind: oneOf(["pedals"]), board: Board });
export type PedalsDevice = Of<typeof PedalsDevice>;
const WebDevice = obj({ id: DEVICE_ID, on: bool(true), kind: oneOf(["web"]), plugin: TrackPlugin });
export type WebDevice = Of<typeof WebDevice>;
export type InnerDevice = PedalsDevice | WebDevice;
const InnerDevice: Guard<InnerDevice> = (v) => check(PedalsDevice, v) ?? WebDevice(v);
/** `inside`: boards and web plugins in the amp's effects loop, after its gain and before its power tubes. */
const AmpDevice = obj({ id: DEVICE_ID, on: bool(true), kind: oneOf(["amp"]), amp: TrackAmp, inside: opt(arr(InnerDevice, Number.MAX_SAFE_INTEGER, { drop: true })) });
export type AmpDevice = Of<typeof AmpDevice>;
/** One thing in a track's stack. `on` false: it stays in its place and the sound passes it by. */
export type StackDevice = PedalsDevice | AmpDevice | WebDevice;
export const StackDevice: Guard<StackDevice> = (v) => check(AmpDevice, v) ?? check(PedalsDevice, v) ?? WebDevice(v);

/** What a track needs to have for this file. */
export interface Stacked { stack?: StackDevice[]; plugin?: TrackPlugin }

/**
 * A saved track's stack. One saved before stacks had an `amp` and an `insert` (a web effect, unheard under an amp):
 * they become its first devices. A device nobody can read is left out; two with one id keep the first.
 */
export function readStack(v: { stack?: unknown; amp?: unknown; insert?: unknown }): StackDevice[] {
  const amp = check(TrackAmp, v.amp), insert = check(TrackPlugin, v.insert);
  const list: unknown[] = Array.isArray(v.stack) ? v.stack : [
    ...(amp ? [{ id: "amp", on: true, kind: "amp", amp }] : []), ...(insert ? [{ id: "insert", on: !amp, kind: "web", plugin: insert }] : []),
  ];
  const seen = new Set<string>();
  return list.flatMap((x) => {
    const d = check(StackDevice, x);
    if (!d || seen.has(d.id)) return [];
    seen.add(d.id);
    return [d];
  });
}

/** `stack` with `d` in it: in the place of the one with its id (or at `at`), a new one at `at` (or the end). */
export function withDevice(stack: readonly StackDevice[], d: StackDevice, at?: number): StackDevice[] {
  const was = stack.findIndex((x) => x.id === d.id), rest = stack.filter((x) => x.id !== d.id);
  rest.splice(Math.min(rest.length, at ?? (was < 0 ? rest.length : was)), 0, d);
  return rest;
}

/** The first amp in the stack that's on. A track with one is where a guitar in the 3D studio goes (src/guitar.ts guitarTrack). */
export function stackAmp(t: Stacked | undefined): TrackAmp | undefined {
  for (const d of t?.stack ?? []) if (d.kind === "amp" && d.on) return d.amp;
  return undefined;
}

/** The web plugins a device is or holds. */
const websIn = (d: StackDevice): WebDevice[] => (d.kind === "web" ? [d] : d.kind === "amp" ? (d.inside ?? []).flatMap((x) => (x.kind === "web" ? [x] : [])) : []);
/** Every plugin on a track: what plays it, then the ones in its stack, inside an amp too. */
export const webPlugins = (t: Stacked): TrackPlugin[] => [...(t.plugin ? [t.plugin] : []), ...(t.stack ?? []).flatMap(websIn).map((d) => d.plugin)];
/** The stack's device with web plugin `id` changed: the plugin itself, or the amp it's inside. Undefined when it isn't there. */
export function turnWeb(t: Stacked | undefined, id: string, to: (p: TrackPlugin) => TrackPlugin): StackDevice | undefined {
  const d = t?.stack?.find((x) => websIn(x).some((w) => w.id === id));
  if (d?.kind === "web") return { ...d, plugin: to(d.plugin) };
  return d?.kind === "amp" ? { ...d, inside: d.inside?.map((x) => (x.id === id && x.kind === "web" ? { ...x, plugin: to(x.plugin) } : x)) } : undefined;
}
