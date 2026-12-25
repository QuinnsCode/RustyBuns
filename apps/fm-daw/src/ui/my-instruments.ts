// Instruments you kept, by name, to put on any track: in this browser. One of a name: keeping it again replaces it.
import { useSyncExternalStore } from "react";
import { arr, check, num, obj, str, type Of } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { NPARAMS, clampParam } from "../engine/params.ts";
import type { Pick } from "../instrument-pick.ts";

const KEY = "fm-daw.instruments";
const Mine = obj({ name: str(24, { min: 1 }), params: arr(num(-1e6, 1e6), NPARAMS) });
const All = arr(Mine, 500, { drop: true });
type Mine = Of<typeof Mine>;

// a sound kept by an older build has fewer knobs, or one from elsewhere wrong ones: only whole ones, inside their ranges
const read = (): Mine[] => { try { return (check(All, parseJson(localStorage.getItem(KEY) ?? "[]")) ?? []).filter((m) => m.params.length === NPARAMS); } catch { return []; } };
const asPick = (m: Mine): Pick => ({ name: m.name, group: "Mine", params: m.params.map((v, i) => clampParam(i, v)) });
let shown: Pick[] | null = null;
const subs = new Set<() => void>();
const now = () => (shown ??= read().map(asPick));

function write(next: Mine[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return false; }
  shown = null;
  for (const f of subs) f();
  return true;
}
/** False when the browser wouldn't keep it. */
export const keepInstrument = (name: string, params: readonly number[]) => write([...read().filter((m) => m.name !== name), { name, params: [...params] }]);
export const forgetInstrument = (name: string) => write(read().filter((m) => m.name !== name));
export const useMyInstruments = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, now);
