// The amps and pedals by name, and their knobs. The amps are Q Amp's heads, kept in `@rustybuns/gear/circuit`
// (heads.ts) so Sound Guy Simulator plays the same ones; here each stage is built from its tscircuit board.
// `buildRig` turns an amp, an optional pedal, the knobs, the mic on the cab and what is on the speaker jack into a
// rig. Names are ours and describe the circuit, never a product.
import { cleanBoost, fuzz, hardClip, overdrive, sustainer, toneStack, triodeStage, type BoardId, type Swaps } from "./circuits.ts";
import { changedJson, type Edit } from "./edits.ts";
import { envelopeWah, germaniumFuzz, octaveUp, opticalComp, opticalTremolo, phaser, ringHz, ringMod, vibe, wah } from "./effects.ts";
import { DEFAULT_MIC, HEADS, headRig, type Blend, type Head, type HeadKnobs, type Link, type Mic, type Mod, type Netlist, type RigSpec } from "@rustybuns/gear/circuit";
import type { BoardPedal, BoardStep } from "../amp/messages.ts";

export { gainPot, noiseScale, tremHz, tremOf } from "@rustybuns/gear/circuit";
/** The amp's front panel (gear's `HeadKnobs`). */
export type Knobs = HeadKnobs;
/** One of Q Amp's heads (gear's `Head`). */
export type AmpDef = Head;
export const AMPS: AmpDef[] = HEADS;

/**
 * A pedal: its circuit at its one knob (0 to 10) with the player's part swaps, what the knob is called (Drive if not
 * said), what moves its `VarR`s, and its board (`circuits/<board>.tsx`), if it has one: a pedal dropped on the bench doesn't.
 * Every pedal with a board also reads another copy of it as `net`'s `json`: a remake of it, which
 * is how Q Builder retests one, and how a pedal with its circuit edited plays (`pedalLink`).
 */
export interface PedalDef { id: string; name: string; blurb: string; knob?: string; board?: BoardId; net: (k: number, swaps?: Swaps, json?: unknown) => Netlist; mods?: (k: number) => Mod[] }

export const PEDALS: PedalDef[] = [
  { id: "drive", name: "Q Drive", blurb: "Diodes in the op-amp's feedback: rounded clipping and a mid push. In front of an amp at low Drive, it tightens the lows.", board: "drive", net: (d, s, j) => overdrive(d / 10, s, j) },
  { id: "fuzz", name: "Q Fuzz", blurb: "×2000 into soft diodes, then hard ones. Its input resistor hisses, and the hiss gets clipped with the notes.", board: "fuzz", net: (d, s, j) => fuzz(d / 10, s, j) },
  { id: "dist", name: "Q Dist", blurb: "Op-amp gain into two diodes to ground: flat-topped, buzzy distortion.", board: "dist", net: (d, s, j) => hardClip(10e3 + (d / 10) * 190e3, s, j) },
  {
    id: "phase", name: "Q Phase", knob: "Rate", blurb: "Four all-pass stages, JFETs as their resistors, one LFO on the gates, some fed back: two notches sweeping.",
    board: "phase", net: (_, s, j) => phaser(s, j), mods: (k) => [{ ctl: "gate", hz: 0.05 + (k / 10) ** 2 * 6 }],
  },
  {
    id: "vibe", name: "Q Vibe", knob: "Speed", blurb: "Four phase stages, four LDRs, one lamp. The lamp heats faster than it cools, so the throb leans.",
    board: "vibe", net: (_, s, j) => vibe(s, j), mods: (k) => [{ ctl: "lamp", hz: 0.5 + (k / 10) * 9, pow: 2, lag: [[0.02, 0.07], [0.004, 0.05]] }],
  },
  {
    id: "trem", name: "Q Trem", knob: "Rate", blurb: "An LED blinking on an LDR that shunts the signal to ground. The LDR recovers slowly, so each dip has a soft back.",
    board: "trem", net: (_, s, j) => opticalTremolo(s, j), mods: (k) => [{ ctl: "led", hz: 1 + (k / 10) * 11, lag: [[0.002, 0.02]] }],
  },
  { id: "wah", name: "Q Wah", knob: "Treadle", blurb: "An inductor and capacitor ringing; the treadle pot sets a Miller capacitor's size. Heel ~550 Hz, toe ~1.8 kHz. An expression pedal (MIDI CC 11) rocks it.", board: "wah", net: (k, s, j) => wah(k / 10, s, j) },
  {
    id: "autowah", name: "Q Envelope", knob: "Sens", blurb: "The same wah, its treadle pushed by how hard you play: a quick attack, then it falls back to the heel.",
    board: "autowah", net: (_, s, j) => envelopeWah(s, j), mods: (k) => [{ ctl: "foot", sens: 0.5 + (k / 10) ** 2 * 10, lag: [[0.005, 0.15]] }],
  },
  {
    id: "comp", name: "Q Squeeze", knob: "Sustain", blurb: "Optical compressor: the output lights an LED that darkens an LDR ahead of the gain. The LDR's slow recovery is the smooth release.",
    board: "comp", net: (k, s, j) => opticalComp(k / 10, s, j), mods: () => [{ ctl: "led", sens: 0.4, lag: [[0.01, 0.6]] }],
  },
  { id: "octave", name: "Q Octave", knob: "Fuzz", blurb: "A fuzz, then two diodes keeping the higher of it and its mirror: the wave folds, the pitch doubles.", board: "octave", net: (k, s, j) => octaveUp(k / 10, s, j) },
  {
    id: "germ", name: "Q Germ", knob: "Warm", blurb: "Two germanium transistors. They leak more as the room warms, and the bias moves: cold is spitty, 25 °C at 4, hot is mush.",
    board: "germ", net: (k, s, j) => germaniumFuzz(5 + k * 5, s, j),
  },
  { id: "boost", name: "Q Boost", knob: "Gain", blurb: "A clean op-amp boost, 0 to +20 dB, then a tilt between a low-pass and a high-pass (flat here). Pushes an amp harder without its own grit.", board: "boost", net: (k, s, j) => cleanBoost(k / 10, s, j) },
  {
    id: "ring", name: "Q Ring", knob: "Rate", blurb: "Four diodes in a ring flip the guitar with a sine carrier; the carrier cancels and the sum and difference tones stay: metallic, bell-like.",
    board: "ring", net: (_, s, j) => ringMod(s, j), mods: (k) => [{ ctl: "carrier", hz: ringHz(k) }],
  },
  { id: "sustain", name: "Q Sustain", knob: "Sustain", blurb: "Four transistors: a lift, two stages clipping through diodes, a tone from mid-scoop to flat, and a recovery stage. Thick, singing sustain.", board: "sustain", net: (k, s, j) => sustainer(k / 10, s, j) },
];

/** The cab and the jack: where the mic sits, and the ohms on the speaker jack (0 for nothing plugged in). */
export interface Room { mic: Mic; load: number }
export const DEFAULT_ROOM: Room = { mic: DEFAULT_MIC, load: 8 };

/** A pedal as one rig link: its knob and the player's part swaps, on its board as they changed it (edits.ts). */
export interface Played { def: PedalDef; drive: number; swaps?: Swaps; edits?: readonly Edit[] }
export const pedalLink = ({ def, drive, swaps, edits }: Played): Link =>
  ({ net: def.net(drive, swaps, changedJson(def.board, edits)), mods: def.mods?.(drive) });

/**
 * A board's pedals as rig links, in order, with a `Blend` for each split: what goes ahead of the amp's links.
 * An unknown pedal is left out; a split with no pedal on either side is no split.
 */
export function boardLinks(board: readonly BoardStep[]): { links: Link[]; blends: Blend[] } {
  const links: Link[] = [], blends: Blend[] = [];
  const one = (p: BoardPedal): number => {
    const def = PEDALS.find((d) => d.id === p.pedal);
    if (p.pedal === "bench" && p.bench) links.push({ net: p.bench });
    else if (def) links.push(pedalLink({ ...p, def }));
    else return 0;
    return 1;
  };
  for (const st of board) {
    if (!("split" in st)) { one(st); continue; }
    const at = links.length, lanes = st.split.map((side) => side.reduce((n, p) => n + one(p), 0));
    if (links.length > at) blends.push({ at, lanes, mix: st.mix });
  }
  return { links, blends };
}

/** A pedal (or none, and with the player's parts) into an amp, with these knobs, into a cab. */
export function buildRig(amp: AmpDef, knobs: Knobs, pedal?: Played, room: Room = DEFAULT_ROOM): RigSpec {
  const pre = pedal ? [pedalLink(pedal)] : [];
  return headRig(amp, knobs, { stage: triodeStage, tone: toneStack, pre, mic: room.mic, load: room.load });
}

/** A pedal (or nothing) straight into a desk: no amp, no power stage, no cab. The loop's machines go after it. */
export function deskRig(pedal?: Played): RigSpec {
  return { inputVolts: 0.5, links: pedal ? [pedalLink(pedal)] : [], power: 0, cab: null };
}

const amp = (id: string) => {
  const a = AMPS.find((x) => x.id === id);
  if (!a) throw new Error(`no amp ${id}`);
  return a;
};
const pedalRig = (net: Netlist): RigSpec => ({ inputVolts: 0.5, links: [{ net }], power: 0, cab: null });

/** Every amp at its own knob settings, and the two pedals alone into a clean desk. */
export const RIGS = {
  "hard-clip": pedalRig(hardClip()),
  overdrive: pedalRig(overdrive(0.6)),
  brit: buildRig(amp("brit"), amp("brit").knobs),
  lead: buildRig(amp("lead"), amp("lead").knobs),
  triple: buildRig(amp("triple"), amp("triple").knobs),
  clean: buildRig(amp("clean"), amp("clean").knobs),
} satisfies Record<string, RigSpec>;
