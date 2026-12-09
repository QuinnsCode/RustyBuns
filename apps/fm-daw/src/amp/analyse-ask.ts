// What Q Amp's Analyse panel (analyse-panel.ts) and its worker (analyse-worker.ts) say to each other, read through
// these guards at both ends, and the pedal an ask names, as a netlist. Plain data, no DOM.
import type { Mod, Netlist } from "@rustybuns/gear/circuit";
import { arr, int, num, obj, oneOf, opt, raw, rec, str, type Of } from "@rustybuns/util/guard";
import { AMPS, PEDALS } from "../circuit/amps.ts";
import { toneStack } from "../circuit/circuits.ts";
import { bench } from "../circuit/bench.ts";
import { changedJson, Edit } from "../circuit/edits.ts";

const ID = int(0, Number.MAX_SAFE_INTEGER);
const PEDAL_IDS = [...PEDALS.map((p) => p.id), "bench", "amp"] as const;
const KNOB = num(0, 10);

/**
 * Analyse one pedal at its knob, with the player's part swaps and circuit edits, the harmonics at `level` volts peak.
 * The bench pedal brings its board (tscircuit circuit JSON, read again in the worker) and its knobs, 0 to 10 by pot.
 * The amp ("amp") is its head's tone stack at the head's Bass, Mid and Treble (#7582).
 */
export const AnalyseAsk = obj({
  id: ID,
  pedal: oneOf(PEDAL_IDS),
  drive: num(0, 10),
  swaps: opt(rec(str(40), 64)),
  edits: opt(arr(Edit, 200)),
  bench: opt(obj({ board: raw, knobs: rec(KNOB, 64) })),
  amp: opt(obj({ head: oneOf(AMPS.map((h) => h.id)), bass: KNOB, mid: KNOB, treble: KNOB })),
  level: num(0.001, 10),
});
export type AnalyseAsk = Of<typeof AnalyseAsk>;

const volts = num(-1e6, 1e6);
const list = (n: number) => arr(volts, n);
/** The worker's answer: the four plots' numbers (analyse.ts), or why the pedal wouldn't run. */
export const AnalyseReply = obj({
  id: ID,
  why: opt(str(400)),
  result: opt(obj({
    response: obj({ hz: list(200), db: list(200), phase: list(200) }),
    transfer: obj({ vin: list(1000), vout: list(1000), hz: num(1, 1e5) }),
    harmonics: obj({ level: num(0, 10), db: list(20), thd: num(0, 1e9) }),
    thd: obj({ level: list(50), thd: list(50) }),
    sweep: opt(obj({ at: arr(num(0, 1), 9), db: arr(list(200), 9) })),
    misses: int(0, Number.MAX_SAFE_INTEGER),
  })),
});
export type AnalyseReply = Of<typeof AnalyseReply>;

/** The netlist an ask names: one of Q Amp's pedals as the player has it, the bench's board at its knobs, or the amp's tone stack. */
export function askedNet(a: AnalyseAsk): Netlist {
  if (a.pedal === "bench") {
    const b = a.bench && bench(a.bench.board);
    if (!b) throw new Error("no board on the bench");
    if (!b.ok) throw new Error(b.why.join("; "));
    const k = a.bench?.knobs ?? {};
    return b.pedal.net(Object.fromEntries(b.pedal.knobs.map((p) => [p.name, (k[p.name] ?? 5) / 10])));
  }
  if (a.pedal === "amp") {
    const head = AMPS.find((h) => h.id === a.amp?.head);
    if (!a.amp || !head) throw new Error("no amp head named");
    return toneStack({ ...head.tone, bass: a.amp.bass, mid: a.amp.mid, treble: a.amp.treble });
  }
  const def = PEDALS.find((p) => p.id === a.pedal);
  if (!def) throw new Error(`no pedal ${a.pedal}`);
  return def.net(a.drive, a.swaps ?? {}, changedJson(def.board, a.edits));
}

/** What moves the asked pedal's controls (Q Phase's LFO, Q Squeeze's envelope), at its knob: what the sweep holds still. */
export const askedMods = (a: AnalyseAsk): Mod[] => PEDALS.find((p) => p.id === a.pedal)?.mods?.(a.drive) ?? [];

/** What the panel caches a run by: the same pedal, knob, parts and level is the same answer. */
export const askKey = (a: Omit<AnalyseAsk, "id">): string =>
  JSON.stringify([a.pedal, a.drive, a.swaps ?? {}, a.edits ?? [], a.bench ?? null, a.amp ?? null, a.level]);
