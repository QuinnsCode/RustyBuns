// A sesh's own instruments (#8417): ones its people shared, kept by its World beside the groove, so a new song in the same
// sesh still has them. Only what someone shares goes in, one sesh at a time. Pure: no DOM.
import { arr, check, num, obj, oneOf, str, type Guard, type Of } from "@rustybuns/util/guard";
import { NPARAMS, clampParam } from "./engine/params.ts";

/** An instrument's knobs, each inside its range. One kept before a knob was added gets that knob at its lowest, as a groove does. */
export const Params: Guard<number[]> = (v) => {
  const had = arr(num(-1e6, 1e6), NPARAMS, { min: 1 })(v);
  return Array.from({ length: NPARAMS }, (_, i) => clampParam(i, had[i] ?? NaN));
};
/** How long an instrument's name may be: a track's. */
export const INSTRUMENT_NAME = 24;
const Name = str(INSTRUMENT_NAME, { min: 1 }), Who = str(64, { re: /^[0-9a-f]{8,64}$/ });

/** How many a sesh keeps. */
export const MAX_SHARED = 64;
/** `who`: the person who shared it, by their id in the chat (src/chat.ts). */
export const Shared = obj({ who: Who, name: Name, params: Params });
export type Shared = Of<typeof Shared>;
const List = arr(Shared, MAX_SHARED, { drop: true });
/** A stored list: one that isn't an instrument is left out; anything that isn't a list is none. */
export const sanitizeShared = (v: unknown): Shared[] => check(List, v) ?? [];

/** The list with `s` in it, over the one its person shared under that name; null when there's no room. */
export function share(list: readonly Shared[], s: Shared): Shared[] | null {
  const at = list.findIndex((x) => x.who === s.who && x.name === s.name);
  if (at >= 0) return list.map((x, i) => (i === at ? s : x));
  return list.length < MAX_SHARED ? [...list, s] : null;
}
export const unshare = (list: readonly Shared[], who: string, name: string): Shared[] => list.filter((x) => x.who !== who || x.name !== name);

/** Page to world: share this one, as whoever is asking, or take one out (your own, or anyone's if you lead). */
const Put = obj({ t: oneOf(["instrument-share"]), name: Name, params: Params });
const Out = obj({ t: oneOf(["instrument-unshare"]), who: Who, name: Name });
export type SharedClient = Of<typeof Put> | Of<typeof Out>;
export const decodeSharedClient = (v: unknown): SharedClient | null => check(Put, v) ?? check(Out, v);
/** World to page: the whole list, on joining and after each change, and to a page whose ask was turned down. */
const All = obj({ t: oneOf(["instruments"]), list: List });
export type SharedServer = Of<typeof All>;
export const decodeSharedServer = (v: unknown): SharedServer | null => check(All, v);
