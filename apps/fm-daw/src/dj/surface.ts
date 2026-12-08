// The deck face as a control surface (#7380): a list of signals, each one thing a DJ drives or reads (play, cue, the tempo
// fader, a hot cue, the track's name), and a layout that says where each sits on the deck, in deck px (0,0 the deck's
// top left, DECK_W × DECK_H in all). The face (player-panel.ts) draws itself from the layout; MIDI (midi.ts) and any
// later remote drive the same signals, whatever sits where. The default is the owner's own, laid out by hand on a drag
// canvas. Pure: no DOM, so the Worker's account store (src/layout-store.ts) reads a layout with the same guard.
import { arr, check, int, obj, oneOf, type Of } from "@rustybuns/util/guard";

/** A button presses; a range is a fader; a dial is a knob; a jog is the platter; a readout only shows. */
export type SignalKind = "button" | "range" | "dial" | "jog" | "readout";

/** Every deck signal: an id that never changes, its kind, and its name in words (the tray's chip, a MIDI tag). */
export const SIGNALS = [
  ["track-name", "readout", "Track name"],
  ["bpm-key", "readout", "Tempo and key"],
  ["times", "readout", "Played and left"],
  ["deck-letter", "readout", "Deck letter"],
  ["overview", "range", "The whole track"],
  ["upload", "button", "Load a track"],
  ["sync", "button", "Sync"],
  ["loop-half", "button", "Loop ½ beat"],
  ["loop-1", "button", "Loop 1 beat"],
  ["loop-2", "button", "Loop 2 beats"],
  ["loop-4", "button", "Loop 4 beats"],
  ["loop-8", "button", "Loop 8 beats"],
  ["loop-16", "button", "Loop 16 beats"],
  ["jog-mode", "button", "Jog mode: vinyl or CD"],
  ["search-back", "button", "Search back (held)"],
  ["nudge-back", "button", "Nudge back"],
  ["nudge-forward", "button", "Nudge on"],
  ["search-forward", "button", "Search on (held)"],
  ["master-tempo", "button", "Master tempo"],
  ["loop-in", "button", "Loop in"],
  ["loop-out", "button", "Loop out"],
  ["reloop", "button", "Reloop / exit"],
  ["weight", "dial", "Weight"],
  ["tempo-range", "range", "Tempo range"],
  ["start", "dial", "Start"],
  ["brake", "dial", "Brake"],
  ["platter", "jog", "Platter"],
  ["tempo", "range", "Tempo fader"],
  ["tempo-percent", "readout", "Tempo percent"],
  ["hot-cue-1", "button", "Hot cue 1"],
  ["hot-cue-2", "button", "Hot cue 2"],
  ["hot-cue-3", "button", "Hot cue 3"],
  ["hot-cue-4", "button", "Hot cue 4"],
  ["cue", "button", "Cue"],
  ["play", "button", "Play / pause"],
  ["jump-back", "button", "Jump back 4 beats"],
  ["jump-forward", "button", "Jump on 4 beats"],
] as const satisfies readonly (readonly [string, SignalKind, string])[];

export type SignalId = (typeof SIGNALS)[number][0];
export const SIGNAL_IDS = SIGNALS.map((s) => s[0]) as readonly SignalId[];
export const signalKind = (id: SignalId): SignalKind => SIGNALS.find((s) => s[0] === id)![1];
export const signalName = (id: SignalId): string => SIGNALS.find((s) => s[0] === id)![2];

/** The deck's size in deck px. */
export const DECK_W = 476, DECK_H = 574;
/** The smallest a control may be pulled, deck px. */
export const MIN_SIDE = 12;

const Slot = obj({ signal: oneOf(SIGNAL_IDS), x: int(-DECK_W, DECK_W * 2), y: int(-DECK_H, DECK_H * 2), w: int(MIN_SIDE, DECK_W), h: int(MIN_SIDE, DECK_H) });
export type Slot = Of<typeof Slot>;
/** A layout: where each signal on the deck sits. A signal not in it is in the tray, off the deck. */
export const DeckLayout = arr(Slot, SIGNALS.length);
export type DeckLayout = Of<typeof DeckLayout>;
/** The most characters a layout takes on the way in (each slot about 60). */
export const DECK_LAYOUT_MAX = 4096;

/** The owner's deck (issue #7380, from their drag canvas, last moved 2026-12-07), deck px. */
export const DEFAULT_DECK_LAYOUT: DeckLayout = ([
  ["track-name", 8, 7, 270, 23], ["bpm-key", 286, 12, 65, 15], ["times", 363, 12, 105, 15],
  ["deck-letter", 8, 33, 26, 40], ["overview", 40, 33, 429, 40],
  ["upload", 8, 81, 31, 30], ["sync", 47, 81, 31, 30],
  ["loop-half", 101, 81, 23, 23], ["loop-1", 128, 81, 23, 23], ["loop-2", 155, 81, 24, 23],
  ["loop-4", 102, 109, 22, 23], ["loop-8", 128, 109, 23, 23], ["loop-16", 155, 109, 25, 23],
  ["jog-mode", 219, 111, 34, 30], ["search-back", 268, 81, 31, 30], ["nudge-back", 303, 81, 31, 30],
  ["nudge-forward", 338, 81, 31, 30], ["search-forward", 372, 81, 31, 30], ["master-tempo", 438, 81, 31, 30],
  ["loop-in", 8, 120, 31, 30], ["loop-out", 47, 121, 31, 30], ["reloop", 8, 158, 31, 30],
  ["weight", 303, 120, 35, 40], ["tempo-range", 413, 116, 62, 22], ["start", 363, 120, 35, 40], ["brake", 382, 166, 35, 40],
  ["platter", 56, 154, 361, 353], ["tempo", 438, 151, 20, 398], ["tempo-percent", 440, 553, 25, 13],
  ["hot-cue-1", 15, 336, 29, 29], ["hot-cue-2", 15, 374, 29, 29], ["hot-cue-3", 15, 413, 29, 29], ["hot-cue-4", 15, 453, 29, 29],
  ["cue", 10, 507, 59, 59], ["play", 78, 505, 63, 63], ["jump-back", 334, 519, 38, 34], ["jump-forward", 378, 519, 38, 34],
] as const).map(([signal, x, y, w, h]) => ({ signal, x, y, w, h }));

/** A layout as kept: the guard's reading of it, each signal once (the first wins); anything else is `fallback` (the owner's deck). */
export function deckLayoutOf(v: unknown, fallback: DeckLayout = DEFAULT_DECK_LAYOUT): DeckLayout {
  const l = v == null ? null : check(DeckLayout, v);
  if (!l) return fallback.map((s) => ({ ...s }));
  const seen = new Set<SignalId>();
  return l.filter((s) => !seen.has(s.signal) && !!seen.add(s.signal));
}

/** The signals not on the deck: the tray's chips, in the list's order. */
export const offDeck = (l: DeckLayout): SignalId[] => SIGNAL_IDS.filter((id) => !l.some((s) => s.signal === id));

/** A control moved or pulled to `to`, kept on the deck (at least half of it inside) and at least MIN_SIDE a side. */
export function place(l: DeckLayout, signal: SignalId, to: { x: number; y: number; w: number; h: number }): DeckLayout {
  const w = Math.round(Math.min(DECK_W, Math.max(MIN_SIDE, to.w))), h = Math.round(Math.min(DECK_H, Math.max(MIN_SIDE, to.h)));
  const x = Math.round(Math.min(DECK_W - w / 2, Math.max(-w / 2, to.x))), y = Math.round(Math.min(DECK_H - h / 2, Math.max(-h / 2, to.y)));
  const slot = { signal, x, y, w, h };
  return l.some((s) => s.signal === signal) ? l.map((s) => (s.signal === signal ? slot : s)) : [...l, slot];
}

/** A control taken off the deck (back to the tray). */
export const remove = (l: DeckLayout, signal: SignalId): DeckLayout => l.filter((s) => s.signal !== signal);

/** Where a control goes back to from the tray, pressed: its slot in `fallback`, or the owner's deck's when that has none. */
export const defaultSlot = (signal: SignalId, fallback: DeckLayout = DEFAULT_DECK_LAYOUT): Slot =>
  fallback.find((d) => d.signal === signal) ?? DEFAULT_DECK_LAYOUT.find((d) => d.signal === signal)!;
