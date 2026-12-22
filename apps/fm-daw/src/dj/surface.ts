// A face as a control surface (#7380, #7464): a list of signals, each one thing a DJ drives or reads (play, a fader, a
// knob, the track's name), and a layout that says where each sits on the face, in face px (0,0 its top left, w × h in
// all). A face (player-panel.ts for a deck, mixer-panel.ts for the mixer) draws itself from its layout; MIDI (midi.ts)
// and any later remote drive the same signals, whatever sits where. `surface()` makes one kind of face: its signals,
// size, guard and default; the deck's is here, the mixer's in mixer-surface.ts. Pure: no DOM, so the Worker's account
// store (src/layout-store.ts) reads a layout with the same guard.
import { arr, Bad, check, int, obj, oneOf, type Guard } from "@rustybuns/util/guard";

/** A button presses; a range is a fader; a dial is a knob; a jog is the platter; a readout only shows; a plate frames others (it sits under them). */
export type SignalKind = "button" | "range" | "dial" | "jog" | "readout" | "plate";

/** A signal: an id that never changes, its kind, and its name in words (the tray's chip, a MIDI tag). */
type SignalSpec = readonly (readonly [string, SignalKind, string])[];

/** The smallest a control may be pulled, face px: under the mixer's 8 px meters, which its default must pass. */
export const MIN_SIDE = 6;

/** Where one signal sits on a face, face px. */
export type Slot<Id extends string = string> = { signal: Id; x: number; y: number; w: number; h: number };
/** A layout: where each signal on the face sits, the first at the bottom and the last on top (#7507). A signal not in it is in the tray, off the face. */
export type Layout<Id extends string = string> = Slot<Id>[];
type Box = { x: number; y: number; w: number; h: number };

/** One kind of face: what's on it and how its layout is read, kept and changed. */
export interface Surface<Id extends string> {
  /** "deck" or "mixer": the face's name in words, and where its layout is kept (`qdj.<key>-layout`, `/<key>-layout`). */
  key: string;
  ids: readonly Id[];
  w: number;
  h: number;
  /** The layout's guard: the same on the page and the Worker. */
  Layout: Guard<Layout<Id>>;
  /** The most characters a layout takes on the way in. */
  max: number;
  /** The default layout (a fresh copy each read is `layoutOf(null)`). */
  defaults: Layout<Id>;
  kind(id: Id): SignalKind;
  name(id: Id): string;
  /** A layout as kept: the guard's reading of it, each signal once (the first wins); anything else is `fallback` (the default). */
  layoutOf(v: unknown, fallback?: Layout<Id>): Layout<Id>;
  /** The signals not on the face: the tray's chips, in the list's order. */
  off(l: Layout<Id>): Id[];
  /** A control moved or pulled to `to`, kept on the face (at least half of it inside) and at least MIN_SIDE a side, and on top: last in the list (#7507). */
  place(l: Layout<Id>, signal: Id, to: Box): Layout<Id>;
  /** A control taken off the face (back to the tray). */
  remove(l: Layout<Id>, signal: Id): Layout<Id>;
  /** Where a control goes back to from the tray: its slot in `fallback` (the default), else the default's. */
  home(signal: Id, fallback?: Layout<Id>): Box;
}

export function surface<const S extends SignalSpec>(o: { key: string; signals: S; w: number; h: number; layout: readonly (readonly [S[number][0], number, number, number, number])[] }): Surface<S[number][0]> {
  type Id = S[number][0];
  const { w: W, h: H, signals } = o;
  const ids = signals.map((s) => s[0]) as readonly Id[];
  // the signal read as a string, then narrowed to the face's own ids (a generic id defeats obj()'s inference)
  const names: readonly string[] = ids;
  const isId = (s: string): s is Id => names.includes(s);
  const Raw = obj({ signal: oneOf(names), x: int(-W, W * 2), y: int(-H, H * 2), w: int(MIN_SIDE, W), h: int(MIN_SIDE, H) });
  const Slot: Guard<Slot<Id>> = (v) => { const { signal, x, y, w, h } = Raw(v); if (!isId(signal)) throw new Bad("a signal on this face", ["signal"]); return { signal, x, y, w, h }; };
  const Layout: Guard<Layout<Id>> = arr(Slot, ids.length);
  const defaults: Layout<Id> = o.layout.map(([signal, x, y, w, h]) => ({ signal, x, y, w, h }));
  // a default its own guard turns away would make every edit read back as the default: say so at load instead
  if (!check(Layout, defaults)) throw new Error(`the ${o.key} surface's default layout fails its own guard`);
  const spec = (id: Id) => signals.find((s) => s[0] === id)!;
  return {
    key: o.key, ids, w: W, h: H, Layout, defaults,
    // each slot about 60 characters, and room to spare
    max: 2 ** Math.ceil(Math.log2(ids.length * 80)),
    kind: (id) => spec(id)[1],
    name: (id) => spec(id)[2],
    layoutOf(v, fallback = defaults) {
      const l = v == null ? null : check(Layout, v);
      if (!l) return fallback.map((s) => ({ ...s }));
      const seen = new Set<Id>();
      return l.filter((s) => !seen.has(s.signal) && !!seen.add(s.signal));
    },
    off: (l) => ids.filter((id) => !l.some((s) => s.signal === id)),
    place(l, signal, to) {
      const w = Math.round(Math.min(W, Math.max(MIN_SIDE, to.w))), h = Math.round(Math.min(H, Math.max(MIN_SIDE, to.h)));
      const x = Math.round(Math.min(W - w / 2, Math.max(-w / 2, to.x))), y = Math.round(Math.min(H - h / 2, Math.max(-h / 2, to.y)));
      const slot = { signal, x, y, w, h };
      return [...l.filter((s) => s.signal !== signal), slot];
    },
    remove: (l, signal) => l.filter((s) => s.signal !== signal),
    home: (signal, fallback = defaults) => { const s = fallback.find((d) => d.signal === signal) ?? defaults.find((d) => d.signal === signal)!; return { x: s.x, y: s.y, w: s.w, h: s.h }; },
  };
}

/** Every deck signal. */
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
] as const satisfies SignalSpec;

/** The deck: its signals and the owner's layout (issue #7380, from their drag canvas, last moved 2026-12-07), deck px. Both decks share it. */
export const DECK = surface({
  key: "deck", signals: SIGNALS, w: 476, h: 574,
  layout: [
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
  ],
});

/**
 * The deck on a phone: the owner's arrangement (the overview over the platter, the hot cues at its left, the tempo at its
 * right, CUE and PLAY in the platter's lower corner), the platter as wide as they leave it, each button big enough for a finger.
 */
export const DECK_PHONE: Layout<SignalId> = DECK.layoutOf(([
  ["deck-letter", 8, 0, 28, 28], ["track-name", 42, 2, 212, 24], ["bpm-key", 262, 6, 80, 16], ["times", 352, 6, 116, 16],
  ["overview", 0, 32, 476, 42],
  ["hot-cue-1", 0, 80, 56, 56], ["hot-cue-2", 0, 144, 56, 56], ["hot-cue-3", 0, 208, 56, 56], ["hot-cue-4", 0, 272, 56, 56],
  ["platter", 68, 76, 340, 340], ["tempo", 418, 80, 56, 270], ["tempo-percent", 412, 354, 64, 16],
  ["cue", 0, 380, 76, 76], ["play", 86, 386, 76, 76],
  ["sync", 172, 418, 56, 48], ["jump-back", 234, 418, 56, 48], ["jump-forward", 296, 418, 56, 48], ["upload", 358, 418, 56, 48], ["master-tempo", 420, 418, 56, 48],
  ["loop-half", 0, 470, 50, 48], ["loop-1", 53, 470, 50, 48], ["loop-2", 106, 470, 50, 48], ["loop-4", 159, 470, 50, 48], ["loop-8", 212, 470, 50, 48], ["loop-16", 265, 470, 50, 48],
  ["loop-in", 320, 470, 50, 48], ["loop-out", 373, 470, 50, 48], ["reloop", 426, 470, 50, 48],
  ["jog-mode", 0, 523, 48, 50], ["search-back", 51, 523, 48, 50], ["nudge-back", 102, 523, 48, 50], ["nudge-forward", 153, 523, 48, 50], ["search-forward", 204, 523, 48, 50],
  ["tempo-range", 256, 523, 68, 50], ["weight", 328, 520, 48, 54], ["start", 379, 520, 48, 54], ["brake", 428, 520, 48, 54],
] as const).map(([signal, x, y, w, h]) => ({ signal, x, y, w, h })));

export type SignalId = (typeof SIGNALS)[number][0];
export type DeckLayout = Layout<SignalId>;
export const { ids: SIGNAL_IDS, w: DECK_W, h: DECK_H, Layout: DeckLayout, max: DECK_LAYOUT_MAX, defaults: DEFAULT_DECK_LAYOUT, kind: signalKind, name: signalName, layoutOf: deckLayoutOf } = DECK;
