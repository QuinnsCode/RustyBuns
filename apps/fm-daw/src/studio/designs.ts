// The Design desk's files (#6623). A design is a room somebody laid out: a built room, a Stage Builder build, its rig
// and all. Yours are kept on your Profile (src/design-store.ts) and go with you; a studio's are kept by its World, and
// everyone in it sees and changes them live. "Pin to this studio" and "Take a copy" copy one across. Pure: no DOM.
import { arr, check, num, obj, oneOf, str, type Of } from "@rustybuns/util/guard";
import { Studio } from "./builder.ts";

/** How many a studio keeps, how many a person keeps, and how long one may be as JSON text. */
export const MAX_STUDIO_DESIGNS = 8, MAX_MY_DESIGNS = 24, DESIGN_MAX = 60_000;
const ID = str(32, { re: /^[a-z0-9-]+$/ });
export const Design = obj({ id: ID, name: str(60, { min: 1 }), at: num(0, 8.64e15), def: Studio });
export type Design = Of<typeof Design>;
const List = arr(Design, MAX_MY_DESIGNS, { drop: true });
/** A stored or sent list: one that isn't a design is left out; anything that isn't a list is none. */
export const sanitizeDesigns = (v: unknown): Design[] => check(List, v) ?? [];

/** The list with `d` in it (in its old place, else first), or null: no room left, or too big to keep. Pedal boards, stacks and sets use it too (src/kept-store.ts). */
export function putDesign<T extends { id: string }>(list: T[], d: T, max: number): T[] | null {
  if (JSON.stringify(d).length > DESIGN_MAX) return null;
  if (list.some((x) => x.id === d.id)) return list.map((x) => (x.id === d.id ? d : x));
  return list.length < max ? [d, ...list] : null;
}
/** The one saved last, or null for none. */
export const newest = (list: readonly Design[]): Design | null => list.reduce<Design | null>((a, d) => (!a || d.at > a.at ? d : a), null);
/** A copy with its own id, so neither side's changes reach the other. */
export const copyOf = (d: Design, now = Date.now()): Design => ({ ...structuredClone(d), id: `d-${crypto.randomUUID().slice(0, 13)}`, at: now });

/** Page to world: keep this design (new, or changed), or throw one away. */
export const DesignPut = obj({ t: oneOf(["design-put"]), design: Design });
export const DesignBin = obj({ t: oneOf(["design-bin"]), id: ID });
export type DesignClient = Of<typeof DesignPut> | Of<typeof DesignBin>;
/** World to page: all of them (on joining a studio that has some, or to put a page back in step when the world said
 *  no), then each change. A page empties its list as it connects. */
const All = obj({ t: oneOf(["designs"]), designs: arr(Design, MAX_STUDIO_DESIGNS, { drop: true }) });
export type DesignServer = Of<typeof All> | DesignClient;
export const decodeDesignClient = (v: unknown): DesignClient | null => check(DesignPut, v) ?? check(DesignBin, v);
export const decodeDesignServer = (v: unknown): DesignServer | null => check(All, v) ?? decodeDesignClient(v);
/** A page's list after the world's word. */
export const heardDesigns = (list: Design[], m: DesignServer): Design[] =>
  m.t === "designs" ? m.designs : m.t === "design-bin" ? list.filter((d) => d.id !== m.id) : putDesign(list, m.design, MAX_STUDIO_DESIGNS) ?? list;
