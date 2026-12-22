// The Qone mixer's face as a control surface (#7464), as the deck's is (surface.ts): every control a signal with an id
// that never changes, and a layout of where each sits, in mixer px (MIXER.w × MIXER.h). The default is the face as it
// stood before it had a layout: filter 1's column, the four channels over the crossfader, filter 2's column and the
// black master panel. Plates (the panel, the filters' frames, the crossfader's bed) sit under the controls on them.
// Pure: no DOM, so the Worker's account store (src/layout-store.ts) reads it with the same guard.
import { check } from "@rustybuns/util/guard";
import { surface, type Layout } from "./surface.ts";

const channel = <N extends 1 | 2 | 3 | 4>(n: N) => [
  [`ch${n}-send1`, "dial", `Channel ${n} aux send 1`],
  [`ch${n}-send2`, "dial", `Channel ${n} aux send 2`],
  [`ch${n}-trim`, "dial", `Channel ${n} trim`],
  [`ch${n}-high`, "dial", `Channel ${n} HI`],
  [`ch${n}-hi-mid`, "dial", `Channel ${n} HI MID`],
  [`ch${n}-lo-mid`, "dial", `Channel ${n} LO MID`],
  [`ch${n}-low`, "dial", `Channel ${n} LOW`],
  [`ch${n}-filter`, "button", `Channel ${n} filter switch`],
  [`ch${n}-xf`, "button", `Channel ${n} crossfader switch`],
  [`ch${n}-cue`, "button", `Channel ${n} cue`],
  [`ch${n}-number`, "readout", `Channel ${n} number`],
  [`ch${n}-meter`, "readout", `Channel ${n} meter`],
  [`ch${n}-fader`, "range", `Channel ${n} fader`],
] as const;

const filter = <N extends 1 | 2>(n: N) => [
  [`f${n}-lfo-frame`, "plate", `LFO ${n} frame`],
  [`f${n}-filter-frame`, "plate", `Filter ${n} frame`],
  [`f${n}-lfo`, "readout", `LFO ${n} lamp`],
  [`f${n}-depth`, "dial", `LFO ${n} depth`],
  [`f${n}-shape`, "button", `LFO ${n} shape`],
  [`f${n}-beats`, "button", `LFO ${n} beats`],
  [`f${n}-follow`, "button", `LFO ${n} tempo from`],
  [`f${n}-tap`, "button", `LFO ${n} tap`],
  [`f${n}-res`, "dial", `Filter ${n} resonance`],
  [`f${n}-curve`, "readout", `Filter ${n} curve`],
  [`f${n}-hpf`, "button", `Filter ${n} HPF`],
  [`f${n}-bpf`, "button", `Filter ${n} BPF`],
  [`f${n}-lpf`, "button", `Filter ${n} LPF`],
  [`f${n}-freq`, "dial", `Filter ${n} sweep`],
  [`f${n}-on`, "button", `Filter ${n} on`],
] as const;

export const MIXER_SIGNALS = [
  ...channel(1), ...channel(2), ...channel(3), ...channel(4),
  ...filter(1), ...filter(2),
  ["master-panel", "plate", "Master panel"],
  ["brand", "readout", "QONE"],
  ["master-meter", "readout", "Master meter"],
  ["master", "dial", "Master"],
  ["booth", "dial", "Booth"],
  ["split", "button", "Split cue"],
  ["cue-mix", "dial", "Cue / master"],
  ["phones", "dial", "Headphone level"],
  ["jack", "readout", "Headphone jack"],
  ["night", "button", "Night"],
  ["quantize", "button", "Quantize"],
  ["xf-bed", "plate", "Crossfader bed"],
  ["xf-curve", "button", "Crossfader curve"],
  ["crossfader", "range", "Crossfader"],
] as const;

export type MixerSignalId = (typeof MIXER_SIGNALS)[number][0];

/** The mixer: today's face (measured at 1440 × 1000, before it had a layout), mixer px. */
export const MIXER = surface({
  key: "mixer", signals: MIXER_SIGNALS, w: 486, h: 716,
  layout: [
    ...([1, 2, 3, 4] as const).flatMap((n) => {
      const x = 83 + (n - 1) * 68;
      return [
        [`ch${n}-send1`, x, 0, 20, 20], [`ch${n}-send2`, x + 23, 0, 20, 20],
        [`ch${n}-trim`, x + 6, 24, 30, 46], [`ch${n}-high`, x + 6, 74, 30, 46], [`ch${n}-hi-mid`, x + 6, 124, 30, 46],
        [`ch${n}-lo-mid`, x + 6, 174, 30, 46], [`ch${n}-low`, x + 6, 224, 30, 46],
        [`ch${n}-filter`, x + 1, 274, 41, 23], [`ch${n}-xf`, x, 301, 43, 23], [`ch${n}-cue`, x + 5, 328, 32, 32],
        [`ch${n}-number`, x + 4, 364, 34, 18], [`ch${n}-meter`, x + 4, 386, 8, 286], [`ch${n}-fader`, x + 15, 386, 24, 286],
      ] as const;
    }),
    ...([1, 2] as const).flatMap((n) => {
      const x = n === 1 ? 0 : 348;
      return [
        [`f${n}-lfo-frame`, x, 0, 64, 221], [`f${n}-filter-frame`, x, 231, 64, 485],
        [`f${n}-lfo`, x + 6, 7, 52, 13], [`f${n}-depth`, x + 14, 26, 35, 42],
        [`f${n}-shape`, x + 8, 74, 23, 22], [`f${n}-beats`, x + 33, 74, 22, 22], [`f${n}-follow`, x + 11, 102, 42, 22],
        [`f${n}-tap`, x + 14, 130, 36, 36], [`f${n}-res`, x + 19, 172, 26, 42], [`f${n}-curve`, x + 3, 238, 58, 30],
        [`f${n}-hpf`, x + 16, 347, 32, 32], [`f${n}-bpf`, x + 16, 387, 32, 32], [`f${n}-lpf`, x + 16, 427, 32, 32],
        [`f${n}-freq`, x + 10, 538, 44, 60], [`f${n}-on`, x + 16, 677, 32, 32],
      ] as const;
    }),
    ["master-panel", 418, 0, 68, 716], ["brand", 419, 8, 66, 22], ["master-meter", 441, 36, 22, 134],
    ["master", 430, 176, 44, 42], ["booth", 434, 224, 37, 42], ["split", 436, 283, 32, 32], ["cue-mix", 427, 321, 50, 42],
    ["phones", 436, 369, 32, 32], ["jack", 437, 407, 30, 30], ["night", 425, 686, 23, 22], ["quantize", 451, 686, 28, 22],
    ["xf-bed", 70, 680, 271, 36], ["xf-curve", 78, 687, 23, 22], ["crossfader", 104, 686, 232, 24],
  ],
});

/**
 * The mixer's second default, for a short, wide room (a laptop, #7470): the same controls in 492 mixer px of height
 * instead of 716. The owner's layout (2026-12-19): each channel's trim and four EQ knobs in one line down, as on the
 * hardware, its number and cue button beside them, then the switches and the fader; the filters' and the master's
 * columns packed up. The face shows it in place of the tall one while the layout is still a default (never moved, or
 * Reset) and it draws bigger there (surface-face.ts); a layout someone has moved stays theirs.
 */
export const MIXER_SHORT: Layout<MixerSignalId> = shortOf([
  ...([1, 2, 3, 4] as const).flatMap((n) => {
    // the room between the two filters' frames, in four
    const x = 64 + (n - 1) * 71;
    return [
      [`ch${n}-send1`, x + 12, 0, 20, 20], [`ch${n}-send2`, x + 39, 0, 20, 20],
      [`ch${n}-trim`, x + 7, 23, 30, 46], [`ch${n}-high`, x + 7, 69, 30, 46], [`ch${n}-hi-mid`, x + 7, 115, 30, 46],
      [`ch${n}-lo-mid`, x + 7, 161, 30, 46], [`ch${n}-low`, x + 7, 207, 30, 46],
      [`ch${n}-number`, x + 42, 33, 28, 18], [`ch${n}-cue`, x + 43, 196, 26, 26],
      [`ch${n}-filter`, x + 14, 254, 43, 23], [`ch${n}-xf`, x + 14, 279, 43, 23],
      [`ch${n}-meter`, x + 17, 306, 8, 146], [`ch${n}-fader`, x + 30, 306, 24, 146],
    ] as const;
  }),
  ...([1, 2] as const).flatMap((n) => {
    const x = n === 1 ? 0 : 348;
    return [
      [`f${n}-lfo-frame`, x, 0, 64, 206], [`f${n}-filter-frame`, x, 212, 64, 280],
      [`f${n}-lfo`, x + 6, 4, 52, 13], [`f${n}-depth`, x + 14, 20, 35, 42],
      [`f${n}-shape`, x + 8, 66, 23, 22], [`f${n}-beats`, x + 33, 66, 22, 22], [`f${n}-follow`, x + 11, 92, 42, 22],
      [`f${n}-tap`, x + 14, 118, 36, 36], [`f${n}-res`, x + 19, 158, 26, 42], [`f${n}-curve`, x + 3, 218, 58, 30],
      [`f${n}-hpf`, x + 16, 258, 32, 32], [`f${n}-bpf`, x + 16, 296, 32, 32], [`f${n}-lpf`, x + 16, 334, 32, 32],
      [`f${n}-freq`, x + 10, 374, 44, 60], [`f${n}-on`, x + 16, 448, 32, 32],
    ] as const;
  }),
  ["master-panel", 418, 0, 68, 492], ["brand", 419, 8, 66, 22], ["master-meter", 441, 36, 22, 134],
  ["master", 430, 176, 44, 42], ["booth", 434, 224, 37, 42], ["split", 436, 282, 32, 32], ["cue-mix", 427, 328, 50, 42],
  ["phones", 436, 384, 32, 32], ["jack", 437, 424, 30, 30], ["night", 425, 462, 23, 22], ["quantize", 451, 462, 28, 22],
  ["xf-bed", 70, 456, 271, 36], ["xf-curve", 78, 463, 23, 22], ["crossfader", 104, 462, 232, 24],
]);

/**
 * The mixer on a phone: the two channels the decks play on (DECK_CHANNEL, mixer.ts), deck A at the left and deck B at the
 * right, the master between and the crossfader under them, then the filters, each big enough for a fingertip. Channels 1
 * and 4 (a line in, which a phone hasn't got) wait in Edit layout's tray.
 */
export const MIXER_PHONE: Layout<MixerSignalId> = rowsOf([
  ...([2, 3] as const).flatMap((n) => {
    // deck B's channel mirrors deck A's, so each fader stands on the inside
    const at = (x: number, w: number) => (n === 2 ? x : 486 - x - w);
    return [
      [`ch${n}-high`, at(0, 60), 0, 60, 74], [`ch${n}-hi-mid`, at(0, 60), 80, 60, 74], [`ch${n}-lo-mid`, at(0, 60), 160, 60, 74], [`ch${n}-low`, at(0, 60), 240, 60, 74],
      [`ch${n}-trim`, at(66, 60), 0, 60, 74], [`ch${n}-filter`, at(63, 66), 86, 66, 46], [`ch${n}-xf`, at(63, 66), 142, 66, 46],
      [`ch${n}-number`, at(72, 48), 204, 48, 22], [`ch${n}-cue`, at(69, 54), 246, 54, 54],
      [`ch${n}-meter`, at(134, 10), 4, 10, 310], [`ch${n}-fader`, at(148, 48), 0, 48, 316],
    ] as const;
  }),
  ["master-panel", 202, 0, 82, 318], ["master-meter", 232, 6, 22, 104], ["master", 212, 116, 62, 76], ["booth", 212, 196, 62, 76], ["quantize", 218, 278, 50, 36],
  ["xf-bed", 0, 326, 486, 62], ["xf-curve", 6, 331, 52, 52], ["crossfader", 66, 332, 414, 50],
  ...([1, 2] as const).flatMap((n) => {
    const x = n === 1 ? 0 : 246;
    return [
      [`f${n}-filter-frame`, x, 398, 240, 152], [`f${n}-lfo-frame`, x, 556, 240, 90],
      [`f${n}-hpf`, x + 7, 406, 52, 52], [`f${n}-bpf`, x + 65, 406, 52, 52], [`f${n}-lpf`, x + 123, 406, 52, 52], [`f${n}-on`, x + 181, 406, 52, 52],
      [`f${n}-freq`, x + 7, 466, 66, 78], [`f${n}-res`, x + 80, 466, 62, 78], [`f${n}-curve`, x + 150, 480, 84, 46],
      [`f${n}-depth`, x + 5, 562, 58, 74], [`f${n}-lfo`, x + 68, 562, 52, 13], [`f${n}-shape`, x + 66, 584, 50, 50], [`f${n}-beats`, x + 120, 584, 38, 50], [`f${n}-tap`, x + 162, 584, 50, 50], [`f${n}-follow`, x + 140, 560, 90, 22],
    ] as const;
  }),
  ["ch2-send1", 4, 656, 50, 50], ["ch2-send2", 60, 656, 50, 50], ["split", 122, 656, 52, 52], ["cue-mix", 182, 648, 56, 66], ["phones", 246, 648, 56, 66], ["night", 312, 656, 52, 52], ["ch3-send1", 376, 656, 50, 50], ["ch3-send2", 432, 656, 50, 50],
]);

function shortOf(rows: Rows): Layout<MixerSignalId> {
  const l = rowsOf(rows);
  if (MIXER.off(l).length) throw new Error("the mixer's short default leaves a control off");
  return l;
}

type Rows = readonly (readonly [MixerSignalId, number, number, number, number])[];
function rowsOf(rows: Rows): Layout<MixerSignalId> {
  const l = check(MIXER.Layout, rows.map(([signal, x, y, w, h]) => ({ signal, x, y, w, h })));
  if (!l) throw new Error("a second default of the mixer's fails its own guard");
  return l;
}
