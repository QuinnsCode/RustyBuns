// Named boards: four ready-made ones and the ones you save, kept in this browser. A preset is the whole sound of the
// board (amp, its knobs, the tiles in order, which are on, their knobs, the loop's machines); your part swaps and
// circuit edits stay as they are. Plain data, no DOM beyond localStorage.
import { arr, check, num, obj, rec, str, type Of } from "@rustybuns/util/guard";
import { freshLoop, KnobsGuard, LoopGuard, type Loop } from "../amp/loop-state.ts";
import { freshOrder, moveTo } from "../amp/pedalboard.ts";

const ids = arr(str(20), 32, { drop: true });
export const RackPreset = obj({
  name: str(40), amp: str(20), knobs: KnobsGuard, order: ids,
  /** The pedals switched on (the machines carry their own `on` in `loop`). */
  lit: ids,
  /** The tiles on the rack, bypassed ones too. */
  racked: ids,
  drive: rec(num(0, 10, 5), 32),
  loop: LoopGuard,
});
export type RackPreset = Of<typeof RackPreset>;

const loop = (change: (l: Loop) => void): Loop => { const l = freshLoop(); change(l); return l; };
const knobs = (gain: number, bass: number, mid: number, treble: number, master: number, noise: number) => ({ gain, bass, mid, treble, master, noise, rate: 5, depth: 0 });
const squeezeFirst = moveTo(freshOrder(), "comp", 0);

export const FACTORY: readonly RackPreset[] = [
  {
    name: "Clean", amp: "clean", knobs: knobs(4, 5, 4, 6, 5, 2), order: squeezeFirst, lit: ["comp"], racked: ["comp", "spring"], drive: { comp: 4 },
    loop: loop((l) => { l.spring = { on: 1, dwell: 4, mix: 3 }; }),
  },
  {
    name: "Crunch", amp: "brit", knobs: knobs(6, 5, 7, 6, 5, 3), order: freshOrder(), lit: ["drive"], racked: ["drive", "spring"], drive: { drive: 4 },
    loop: freshLoop(),
  },
  {
    name: "Lead", amp: "lead", knobs: knobs(8, 4, 6, 6, 5, 3), order: freshOrder(), lit: ["drive"], racked: ["drive", "tape"], drive: { drive: 6 },
    loop: loop((l) => { l.tape = { on: 1, time: 4, repeats: 3, mix: 3 }; }),
  },
  {
    name: "Ambient", amp: "clean", knobs: knobs(3, 5, 4, 6, 5, 2), order: squeezeFirst, lit: ["comp"], racked: ["comp", "bbd", "tape", "spring"], drive: { comp: 5 },
    loop: loop((l) => { l.bbd = { on: 1, mode: "chorus", rate: 2, depth: 6 }; l.tape = { on: 1, time: 7, repeats: 6, mix: 5 }; l.spring = { on: 1, dwell: 5, mix: 6 }; }),
  },
];

export const PRESETS_KEY = "q-amp-presets";
const Kept = arr(RackPreset, 40, { drop: true });

/** The boards you saved, oldest first. */
export function ownPresets(): RackPreset[] {
  try { return check(Kept, JSON.parse(localStorage.getItem(PRESETS_KEY) ?? "[]")) ?? []; } catch { return []; }
}
export const allPresets = (): RackPreset[] => [...FACTORY, ...ownPresets()];
export const isFactory = (name: string): boolean => FACTORY.some((p) => p.name === name);

const keep = (list: RackPreset[]) => { try { localStorage.setItem(PRESETS_KEY, JSON.stringify(list)); } catch { /* private window: not kept */ } };
/** Save `p` under its name, in place of one of yours with that name. False for an empty name or a ready-made one's. */
export function savePreset(p: RackPreset): boolean {
  if (!p.name || isFactory(p.name)) return false;
  keep([...ownPresets().filter((x) => x.name !== p.name), p].slice(-40));
  return true;
}
export function dropPreset(name: string): boolean {
  const list = ownPresets(), rest = list.filter((x) => x.name !== name);
  keep(rest);
  return rest.length < list.length;
}

/** The name `by` places on from `at` in `names`, round the ends; from none of them, the first (or the last, going back). */
export function stepName(names: readonly string[], at: string, by: 1 | -1): string {
  const i = names.indexOf(at);
  return names[i < 0 ? (by > 0 ? 0 : names.length - 1) : (i + by + names.length) % names.length] ?? at;
}
