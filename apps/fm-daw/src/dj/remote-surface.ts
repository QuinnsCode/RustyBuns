// A phone or tablet as a control surface for the booth's decks (#7465, /surface.html?room=<sesh>). It joins the room
// like any page, hears what each deck's player says (booth.ts `deck`), and drives the deck's signals (surface.ts) with
// the very `press` a hand on someone else's deck sends, over the room socket, to that deck's player. The World lets a
// press through only from someone who may play the decks (spin.ts `mayDeck`), as it does from the decks themselves.
// So the surface offers the signals a press carries (and the readouts a say carries), laid out with the decks' own
// Edit layout; the rest of a deck (loops, tempo, the platter) stays on the decks. Pure: the page and the tests share it.
import { posAt, type Press, type Theirs } from "./booth.ts";
import type { DeckLayout, SignalId } from "./surface.ts";

/** Each signal a press drives from here, and its press. CUE is held: down on the touch, up on the let-go. */
export const REMOTE_PRESSES = {
  play: "play", sync: "sync", "hot-cue-1": "hot1", "hot-cue-2": "hot2", "hot-cue-3": "hot3", "hot-cue-4": "hot4",
  "jump-back": "back", "jump-forward": "fwd",
} as const satisfies Partial<Record<SignalId, Press>>;
export type RemoteButton = keyof typeof REMOTE_PRESSES;
/** What the surface only shows, from the deck's say; and the overview, which shows the track and seeks it (stopped). */
export const REMOTE_READS = ["track-name", "bpm-key", "times", "overview"] as const satisfies readonly SignalId[];
/** Every signal a remote surface has a control for. */
export const REMOTE_SIGNALS: readonly SignalId[] = [...REMOTE_READS, "cue", ...(Object.keys(REMOTE_PRESSES) as RemoteButton[])];

/** The remote's deck before any edit, in deck px: big pads a thumb finds, PLAY and CUE at the bottom as on a player. */
export const DEFAULT_REMOTE_LAYOUT: DeckLayout = ([
  ["track-name", 8, 8, 460, 30], ["times", 8, 42, 220, 22], ["bpm-key", 248, 42, 220, 22],
  ["overview", 8, 70, 460, 52],
  ["hot-cue-1", 8, 132, 107, 80], ["hot-cue-2", 125, 132, 107, 80], ["hot-cue-3", 242, 132, 107, 80], ["hot-cue-4", 359, 132, 109, 80],
  ["jump-back", 8, 222, 220, 70], ["jump-forward", 248, 222, 220, 70],
  ["sync", 8, 302, 460, 60],
  ["cue", 8, 372, 220, 194], ["play", 248, 372, 220, 194],
] as const).map(([signal, x, y, w, h]) => ({ signal, x, y, w, h }));

/** A press from a touch on `signal`'s control (`down`: the finger lands; false: it lifts), or null when it sends none. */
export function pressFor(signal: SignalId, down: boolean): Press | null {
  if (signal === "cue") return down ? "cueDown" : "cueUp";
  if (!down || !(signal in REMOTE_PRESSES)) return null;
  return REMOTE_PRESSES[signal as RemoteButton];
}

/** The room message for `press` on deck `side`, to whoever plays it; null when nobody does (nothing to drive). */
export function pressTo(deck: Theirs | null, side: 0 | 1, press: Press, x?: number) {
  return deck ? { t: "press" as const, to: deck.owner, side, press, ...(x === undefined ? {} : { x }) } : null;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** What the readouts say for a deck, `ago` ms after its say came (its player's clock moved on that much since). */
export function readouts(deck: Theirs | null, ago: number) {
  if (!deck) return { name: "", bpmKey: "", times: "", pos: 0, len: 0, playing: false };
  const s = deck.say, pos = posAt(s, s.at + Math.max(0, ago));
  const bpm = s.grid ? `${Math.round(s.grid.bpm * s.rate * 10) / 10} BPM` : "";
  return { name: s.name ?? "", bpmKey: [bpm, s.key ? `${s.key.camelot} ${s.key.name}` : ""].filter(Boolean).join("  "), times: `${clock(pos)}  -${clock(Math.max(0, s.len - pos))}`, pos, len: s.len, playing: s.playing };
}
