// A track's stack: the devices its sound goes through, in order, as many as you like (a heavy stack is the machine's
// problem, shown by its load, never a limit here). A device is one of Q Amp's heads or a web plugin (a Web Audio
// Module). The project, the world and the page read it, so it imports no audio and no DOM.
//
// An amp at the front plays on FM DAW's own audio thread (src/amp/insert.ts), so a guitar played live through it comes
// no later than before; everything after it is a chain of audio nodes in the page (src/ui/stack-pump.ts).
import { bool, check, obj, oneOf, str, type Guard, type Of } from "@rustybuns/util/guard";
import { TrackAmp } from "./amp/track-amp.ts";
import { TrackPlugin } from "./plugin-track.ts";

const DEVICE_ID = str(40, { min: 1 });
const AmpDevice = obj({ id: DEVICE_ID, on: bool(true), kind: oneOf(["amp"]), amp: TrackAmp });
const WebDevice = obj({ id: DEVICE_ID, on: bool(true), kind: oneOf(["web"]), plugin: TrackPlugin });
/** One thing in a track's stack. `on` false: it stays in its place and the sound passes it by. */
export type StackDevice = Of<typeof AmpDevice> | Of<typeof WebDevice>;
export const StackDevice: Guard<StackDevice> = (v) => check(AmpDevice, v) ?? WebDevice(v);

/** What a track needs to have for this file. */
interface Stacked { stack?: StackDevice[]; plugin?: TrackPlugin }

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

/**
 * The amp the audio thread plays itself: the first device that's on, when it is one. A web plugin's track has none
 * (its sound is in the page, so its whole stack is too).
 */
export function frontAmp(t: Stacked): TrackAmp | null {
  if (t.plugin?.web) return null;
  const first = t.stack?.find((d) => d.on);
  return first?.kind === "amp" ? first.amp : null;
}

/** The devices the page plays, in order: all but the front amp. None on a desktop plugin's track, whose sound isn't in the page. */
export function pageStack(t: Stacked): StackDevice[] {
  if (t.plugin && !t.plugin.web) return [];
  const front = frontAmp(t), stack = t.stack ?? [];
  if (!front) return stack;
  const first = stack.findIndex((d) => d.on);
  return stack.filter((_, i) => i !== first);
}

/** The first amp in the stack that's on: what a guitar plugged into this track plays through in the 3D studio. */
export function stackAmp(t: Stacked | undefined): TrackAmp | undefined {
  for (const d of t?.stack ?? []) if (d.kind === "amp" && d.on) return d.amp;
  return undefined;
}

/** Every plugin on a track: what plays it, then the ones in its stack. */
export const webPlugins = (t: Stacked): TrackPlugin[] => [...(t.plugin ? [t.plugin] : []), ...(t.stack ?? []).flatMap((d) => (d.kind === "web" ? [d.plugin] : []))];
