// What the flow page and its server say to each other, each shape written once: flow.ts sends them, flow-page.ts reads
// them, and the guard is the type. No Bun and no DOM here.
import { arr, bool, field, int, nul, num, obj, opt, rec, str, type Guard, type Of } from "./guard.ts";

const text = str(Infinity, { min: 0 }), count = int(0, Infinity);

/** A screen size to look at the app on. `id` names its pictures: `<stop>-<id>.jpg`. `mobile`: touch, and a phone's browser. */
export const Device = obj({ id: str(40, { re: /^[\w-]+$/ }), name: text, w: int(1, 10_000), h: int(1, 10_000), mobile: bool() });
export type Device = Of<typeof Device>;
/** Sizes worth looking at. An app lists the ones it wants, or its own beside them. */
export const DEVICES = {
  desktop: { id: "desktop", name: "Computer", w: 1280, h: 720, mobile: false },
  wide: { id: "wide", name: "Big screen", w: 1920, h: 1080, mobile: false },
  tablet: { id: "tablet", name: "Tablet", w: 820, h: 1180, mobile: true },
  phone: { id: "phone", name: "Phone", w: 390, h: 844, mobile: true },
  small: { id: "small", name: "Small phone", w: 320, h: 568, mobile: true },
  sideways: { id: "sideways", name: "Phone, sideways", w: 844, h: 390, mobile: true },
} as const satisfies Record<string, Device>;

const stop = { id: str(200), part: text, name: text, why: text, to: opt(arr(obj({ say: text, id: str(200) }), Infinity)) };
/** One screen, and where each of its buttons leads. */
export const Stop = obj(stop);
export type Stop = Of<typeof Stop>;

const part = num(-Infinity, Infinity);
/** What a picture holds, counted in the page as it was taken. `main`: its biggest words, and their box as shares of the screen. */
export const Seen = obj({ words: count, buttons: count, main: opt(obj({ say: text, x: part, y: part, w: part, h: part })) });
export type Seen = Of<typeof Seen>;

const Pic = obj({ at: num(0, Infinity), seen: nul(Seen) });
export const StopData = obj({ ...stop, lines: count, depth: nul(count), canShoot: bool(), pics: rec(Pic) });
export type StopData = Of<typeof StopData>;
export const FlowData = obj({ title: text, devices: arr(Device, Infinity, { min: 1 }), stops: arr(StopData, Infinity, { min: 1 }) });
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
export const Kept = obj({ done: arr(text, Infinity), at: text, kind: text });
export type Kept = Of<typeof Kept>;

/** How to stand on a screen in a fresh browser: the address, then a script. In the script `wait(ms)` waits, `press("Words")`
 *  presses the button that says that, and the app's `setup` has run. `before` runs once on a page of its own (to sign in), and
 *  every screen with the same one gets its cookies.
 *  `settle`: how long it takes to come to rest, in ms. */
export interface Pose { path: string; js?: string; settle?: number; before?: { path: string; js: string } }
/** A screen in an app's list. `from`: where its words are written (`file#path`, `*` for anything; see scripts/flow/words.ts). */
export interface Step extends Stop { shot?: Pose; from?: readonly string[] }
/** What `apps/<app>/scripts/flow.ts` hands `bun run flow <app>`: its screens, and what is special about it. */
export interface AppFlow {
  title: string;
  steps: readonly Step[];
  /** The sizes to look at it on; a computer and a phone when left out. */
  devices?: readonly Device[];
  /** Files whose words can be edited beside their screen, and the lines in them nobody reads. None: pictures only. */
  words?: { files: readonly string[]; skip?: readonly string[] };
  /** An expression that comes out true once the app is up, and what every pose's script can use. */
  ready?: string;
  setup?: string;
  /** Screens to take pictures of side by side; one when left out, since a game wants the whole graphics card. */
  atOnce?: number;
  /** The folder in ~/.rustybuns its pictures are in; `flow/<app>` when left out. */
  shots?: string;
}
