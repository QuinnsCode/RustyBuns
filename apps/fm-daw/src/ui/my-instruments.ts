// Instruments you kept, by name, to put on any track: in this browser, and signed in, on your account too, so they're on
// your other computers (kept-list.ts). One of a name: keeping it again replaces it.
import { num, obj, str, type Of } from "@rustybuns/util/guard";
import { sha256 } from "@rustybuns/util/bytes";
import type { Pick } from "../instrument-pick.ts";
import { myInstruments } from "../kept-page.ts";
import type { KeptInstrument } from "../kept.ts";
import { INSTRUMENT_NAME, Params } from "../shared-instruments.ts";
import { keptList } from "./kept-list.ts";

const Mine = obj({ name: str(INSTRUMENT_NAME, { min: 1 }), at: num(0, 8.64e15, 0), params: Params });
export type Mine = Of<typeof Mine>;

const kept = keptList<Mine, KeptInstrument>({
  key: "fm-daw.instruments", max: 500, one: Mine, account: myInstruments,
  same: (a, b) => a.name === b.name,
  id: async (m) => `i-${(await sha256(m.name)).slice(0, 16)}`,
  body: (m) => ({ params: m.params }),
  from: (i) => ({ name: i.name.slice(0, INSTRUMENT_NAME), at: i.at, params: i.body.params }),
});

export const minePick = (m: Mine): Pick => ({ name: m.name, group: "Mine", params: m.params });
/** Keeps it, and says where it went. */
export const keepInstrument = (name: string, params: readonly number[]) => kept.save({ name, at: Date.now(), params: [...params] });
export const forgetInstrument = kept.forget;
export const useMyInstruments = kept.use;
