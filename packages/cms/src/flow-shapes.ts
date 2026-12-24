// What the flow page and its server say to each other, each shape written once: flow.ts sends them, flow-page.ts reads
// them, and the guard is the type. No Bun and no DOM here.
import { arr, bool, field, int, nul, num, obj, oneOf, opt, str, type Guard, type Of } from "./guard.ts";

const text = str(Infinity, { min: 0 }), count = int(0, Infinity);

export const Kind = oneOf(["desktop", "phone"]);
export type Kind = Of<typeof Kind>;

const stop = { id: str(200), part: text, name: text, why: text, to: opt(arr(obj({ say: text, id: str(200) }), Infinity)) };
/** One screen, and where each of its buttons leads. */
export const Stop = obj(stop);
export type Stop = Of<typeof Stop>;

/** What a picture holds, counted in the page as it was taken. */
export const Seen = obj({ words: count, buttons: count });
export type Seen = Of<typeof Seen>;

const Pic = obj({ at: num(0, Infinity), seen: nul(Seen) });
export const StopData = obj({ ...stop, lines: count, depth: nul(count), canShoot: bool(), pics: obj({ desktop: opt(Pic), phone: opt(Pic) }) });
export type StopData = Of<typeof StopData>;
export const FlowData = obj({ title: text, stops: arr(StopData, Infinity, { min: 1 }) });
export type FlowData = Of<typeof FlowData>;

/** One line on a screen. `key` finds it again when it is saved; `inside` fills a gap in the line before it. */
export const Word = obj({ key: text, label: text, text, inside: opt(bool()), twins: count });
export type Word = Of<typeof Word>;
export const Words = arr(Word, Infinity);

export const Edit = obj({ key: text, was: text, now: text, everywhere: bool() });
export type Edit = Of<typeof Edit>;
const done = obj({ places: count }), refused = obj({ no: text });
export type Saved = { ok: true; places: number } | { ok: false; no: string };
export const Saved: Guard<Saved> = (v) => (field(v, "ok") === true ? { ok: true, ...done(v) } : { ok: false, ...refused(v) });

/** New pictures: the stop with them, or why there are none. */
export const Shot = obj({ no: opt(text), stop: opt(StopData) });
export type Shot = Of<typeof Shot>;
export const Found = obj({ total: count, hits: arr(obj({ stop: text, key: text, text }), Infinity) });
export type Found = Of<typeof Found>;

/** What the page keeps between visits. */
export const Kept = obj({ done: arr(text, Infinity), at: text, kind: Kind });
export type Kept = Of<typeof Kept>;
