// The old drum machines' own knobs on the 808 and 909 voices (src/drum-machines.ts) and the 808 basses
// (src/sounds.ts): Tune, Decay, Tone, Snappy, Length, Glide, Drive. No knob is a new engine param: each one reads a
// lead patch value and moves the values behind it together, so the raw patch editor stays the truth underneath.
// Accent is the step's velocity (X in the groove), as on the machines.
import { OPS, P, clampParam } from "./engine/params.ts";
import { SOUNDS } from "./sounds.ts";

type Params = readonly number[];
type Move = [index: number, value: number];

export interface MachineKnob {
  label: string;
  /** What it does, in the machine's terms and the patch's. */
  title: string;
  min: number;
  max: number;
  log?: boolean;
  format(v: number): string;
  get(p: Params): number;
  /** The patch values to change for the knob at `v`. */
  set(p: Params, v: number): Move[];
}

const ms = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const moves = (m: Move[]): Move[] => m.map(([i, v]) => [i, clampParam(i, v)]);

/** Pitch in semitones: every operator's ratio scaled together, so the timbre keeps its shape. */
const tune: MachineKnob = {
  label: "Tune", title: "Pitch, ±12 semitones: every operator's ratio moves together",
  min: -12, max: 12, format: (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)} st`,
  get: (p) => 12 * Math.log2(p[P.ratio(0)]),
  set: (p, v) => {
    const k = Math.pow(2, v / 12) / p[P.ratio(0)];
    return moves(Array.from({ length: OPS }, (_, op): Move => [P.ratio(op), p[P.ratio(op)] * k]));
  },
};

/** How long it rings: the first listed operator's decay leads, the rest (and the noise, if asked) scale with it. */
const ringing = (label: string, title: string, ops: number[], noise: boolean, min: number, max: number): MachineKnob => ({
  label, title, min, max, log: true, format: ms,
  get: (p) => p[P.decay(ops[0])],
  set: (p, v) => {
    const k = v / p[P.decay(ops[0])];
    const m = ops.flatMap((op): Move[] => [[P.decay(op), p[P.decay(op)] * k], [P.release(op), p[P.release(op)] * k]]);
    return moves(noise ? [...m, [P.NOISE_DECAY, p[P.NOISE_DECAY] * k]] : m);
  },
});

/** One patch value under the machine's name for it. */
const direct = (label: string, title: string, i: number, min: number, max: number, format = pct): MachineKnob => ({
  label, title, min, max, format, get: (p) => p[i], set: (_, v) => moves([[i, v]]),
});

const KICK = [
  tune,
  ringing("Decay", "How long the kick rings: the sine's decay", [0], false, 0.05, 4),
  direct("Tone", "The click on the front of the hit: its noise burst", P.NOISE, 0, 1),
];
const SNARE = [
  tune,
  direct("Tone", "Brightness of the snare's noise", P.NOISE_TONE, 0, 1),
  direct("Snappy", "How loud the snares are: the noise level", P.NOISE, 0, 1),
];
const METAL = [
  ringing("Decay", "How long it rings: every operator and the noise", [0, 1, 2, 3], true, 0.01, 3),
  direct("Tone", "How thin and bright: the low-cut", P.LOCUT, 0.5, 0.95),
];
const BASS_FM = [
  tune,
  ringing("Length", "How long the note rings", [0, 1], false, 0.1, 6),
  direct("Drive", "Grit: the second harmonic's depth", P.level(1), 0, 1),
];
// The analog voice plays the note's own pitch (no ratio to tune) and the FM voice can't glide, so each bass gets
// the knobs its voice can honour.
const BASS_ANALOG = [
  ringing("Length", "How long the note rings", [0], false, 0.1, 6),
  direct("Glide", "Slide time from one note to the next", P.GLIDE, 0, 0.5, (v) => (v === 0 ? "off" : `${Math.round(v * 1000)} ms`)),
  direct("Drive", "Saturation after the filter", P.DRIVE, 0, 1),
];

/** The values no knob moves that tell a loaded 808 bass from any other patch, whatever the track is called. */
const PRINT = [P.MODE, P.ALGO, P.PITCH_AMT, P.PITCH_DECAY, P.attack(0), P.sustain(0)];
const sound = (name: string) => SOUNDS.find((s) => s.name === name)?.params ?? [];
const BASSES: [string, MachineKnob[]][] = [["808 bass", BASS_FM], ["808 glide", BASS_ANALOG]];

export interface MachineVoice { name: string; knobs: MachineKnob[] }

/** The machine knobs for a track's sound, or null when it isn't one of the 808 or 909 voices. */
export function machineVoice(t: { name: string; params: Params }): MachineVoice | null {
  const fm = t.params[P.MODE] < 0.5;
  const m = /^(808|909) (kick|boom|snare|hat|open hat|cymbal|ride)$/.exec(t.name);
  if (m && fm) {
    const knobs = m[2] === "kick" || m[2] === "boom" ? KICK : m[2] === "snare" ? SNARE : METAL;
    return { name: `${m[1]} ${m[2]}`, knobs };
  }
  for (const [name, knobs] of BASSES) {
    const ref = sound(name);
    if (ref.length && PRINT.every((i) => Math.abs(t.params[i] - ref[i]) < 1e-6)) return { name, knobs };
  }
  return null;
}
