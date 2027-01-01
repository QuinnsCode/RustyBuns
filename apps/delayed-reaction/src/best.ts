// Your best score on each level, as the browser keeps it. A damaged save loses only what is damaged.
import { check, int, isRecord } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { LEVELS } from "./sim.ts";

const score = int(1, Number.MAX_SAFE_INTEGER);

/** The scores in a save, by level number: whatever isn't a real score on a real level is left out. */
export function readBest(saved: string | null): Record<number, number> {
  const from = parseJson(saved), best: Record<number, number> = {};
  if (isRecord(from)) for (let n = 1; n <= LEVELS.length; n++) { const s = check(score, from[n]); if (s !== null) best[n] = s; }
  return best;
}
