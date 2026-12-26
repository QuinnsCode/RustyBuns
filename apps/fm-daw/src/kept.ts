// What a person keeps on their Profile besides designs (#6741): pedal boards, speaker stacks, sets, QDAW's saved
// pedalboards and amps (#8296), and the instruments you kept (#8417). One shape, five kinds, so the Worker (src/kept-store.ts) and every page that saves or opens one (src/kept-client.ts) read the same
// guard. Pure: no DOM.
import { arr, int, num, obj, raw, str, type Guard, type Of } from "@rustybuns/util/guard";
import { RackPreset } from "./rack/presets.ts";
import { Params } from "./shared-instruments.ts";
import { StackDevice } from "./stack.ts";
import { DESIGN_MAX, MAX_MY_DESIGNS } from "./studio/designs.ts";

/** The kinds, and the path each is kept at (`/pedals`, `/stacks`, `/sets`, `/setups`, `/instruments`). */
export const KINDS = ["pedals", "stacks", "sets", "setups", "instruments"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (s: string): s is Kind => KINDS.some((k) => k === s);

/** The most one kind keeps, and how long one may be as JSON text: the same as designs. */
export const KEPT_MAX = MAX_MY_DESIGNS, KEPT_BYTES = DESIGN_MAX;

/** The most YouTube links a set (or the decks' library) holds. */
export const SHELF_MAX = 200;
/** A YouTube link: its video id and the title YouTube gave it. */
export const Shelved = obj({ id: str(11), title: str(300) });
/** A speaker stack: the plan it is, what its walls are made of, and how many braces. */
export const Stack = obj({ plan: str(40, { min: 1 }), material: str(40, { min: 1 }), braces: int(0, 64, 0) });
/** An instrument kept from QDAW: its knobs. */
export const KeptInstrument = obj({ params: Params });
export type KeptInstrument = Of<typeof KeptInstrument>;
/** A set is a list of links: a bare string or any other body is refused, not read as an empty set. */
const Links = arr(Shelved, SHELF_MAX);

export interface Item<B> { id: string; name: string; at: number; body: B }
const Head = obj({ id: str(32, { re: /^[a-z0-9-]+$/ }), name: str(60, { min: 1 }), at: num(0, 8.64e15), body: raw });
const itemOf = <B,>(body: Guard<B>): Guard<Item<B>> => (v) => {
  const h = Head(v);
  return { id: h.id, name: h.name, at: h.at, body: body(h.body) };
};
const listOf = <B,>(body: Guard<B>) => arr(itemOf(body), KEPT_MAX, { drop: true });

/** What each path answers with: the list as it now stands. */
export const PedalsReply = listOf(RackPreset);
export const StacksReply = listOf(Stack);
export const SetsReply = listOf(Links);
/** A QPedals pedalboard or a QAmps amp, as a track's stack has it (src/stack.ts). */
export const SetupsReply = listOf(StackDevice);
export const InstrumentsReply = listOf(KeptInstrument);
/** The same by kind, as the Worker reads them. */
export const REPLY: Record<Kind, Guard<Item<unknown>[]>> = { pedals: PedalsReply, stacks: StacksReply, sets: SetsReply, setups: SetupsReply, instruments: InstrumentsReply };
export const ONE: Record<Kind, Guard<Item<unknown>>> = { pedals: itemOf(RackPreset), stacks: itemOf(Stack), sets: itemOf(Links), setups: itemOf(StackDevice), instruments: itemOf(KeptInstrument) };

/** The one saved last, or null for none. */
export const newestOf = (list: readonly { id: string; at: number }[]): string | null =>
  list.reduce<{ id: string; at: number } | null>((a, d) => (!a || d.at > a.at ? d : a), null)?.id ?? null;
/** A name as an id the store takes. */
export const idOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "kept";
