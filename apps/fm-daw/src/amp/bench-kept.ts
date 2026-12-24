// The board of your own on Q Amp's bench, as this browser keeps it (src/amp/bench-slot.ts puts it there), and that board
// as a pedal for a QPedals pedalboard, once it has played on the bench at every turn of its knobs.
import { check, num, obj, raw, rec, str, type Of } from "@rustybuns/util/guard";
import { bench } from "../circuit/bench.ts";
import { BENCH_KEY } from "../visits.ts";
import { packCircuit, type Circuit } from "./own-circuit.ts";

const Kept = obj({ name: str(80), board: raw, knobs: rec(num(0, 10, 5), 64) });
export type Kept = Of<typeof Kept>;

export function readBench(): Kept | null {
  try {
    const s = localStorage.getItem(BENCH_KEY);
    return s ? check(Kept, JSON.parse(s)) : null;
  } catch { return null; } // private window or bad JSON: an empty bench
}
export function keepBench(k: Kept): void {
  try { localStorage.setItem(BENCH_KEY, JSON.stringify(k)); } catch { /* too big or blocked: not kept, fine */ }
}

/** The bench's board as a pedal, its knobs where you left them; a string says why it can't be one. */
export function benchCircuit(k: Kept): { circuit: Circuit; knobs: number[] } | string {
  const r = bench(k.board, { name: k.name });
  if (!r.ok) return `${k.name} won't play: ${r.why.join("; ")}.`;
  const circuit = packCircuit(k.name, r.pedal.net({}), r.pedal.knobs.map((p) => p.name));
  return typeof circuit === "string" ? circuit : { circuit, knobs: r.pedal.knobs.map((p) => k.knobs[p.name] ?? 5) };
}
