// A bank of synth sounds to load onto any track: the wobble and growl basses,
// the old-school ladder and chorus sounds, and minimal stabs. Each is a plain
// patch on the same two voices (src/engine/params.ts), so they're this repo's
// own and both engines play them alike. Loading one keeps the track's pan.
import { P } from "./engine/params.ts";
import { brass, feel, keepDuck, patch, type Feel } from "./presets.ts";
import { KEYS_VOICES } from "./studio/keys-voice.ts";
import { BOX_BASS, MONO_BASS } from "./studio/mono-bass.ts";

export interface Sound { name: string; group: "Bass" | "Lead" | "Keys and pads" | "Minimal" | "Plucked and struck" | "Brass"; params: number[] }

// How each sound is played, on top of its patch: per-note drift (a few cents and a little envelope speed, a new draw
// every note), and slow movement (a free sine under a third of a hertz on the cutoff, or the FM depth) on the keys,
// pads and leads whose LFO did nothing. Wobbles, growls, the sub and the blip stay exact. The classic keys carry their
// own, in keys-voice.ts.
const FEEL: Record<string, Feel> = {
  "808 bass": { drift: 0.1 }, Reese: { drift: 0.2 }, "Ladder bass": { drift: 0.15 }, "Acid line": { drift: 0.1 },
  "Folded bass": { drift: 0.1 },
  Screech: { drift: 0.2 }, "Supersaw lead": { drift: 0.3, move: [0.23, 0.03] }, "Ladder lead": { drift: 0.3 },
  "Chorus pad": { drift: 0.35 }, "Supersaw pad": { drift: 0.3 }, "PWM strings": { drift: 0.35 },
  "Poly brass": { drift: 0.35, move: [0.19, 0.04] }, "Jet pad": { drift: 0.3, move: [0.13, 0.04] },
  "Phased keys": { drift: 0.3, move: [0.29, 0.035] }, "Chorus keys": { drift: 0.3, move: [0.25, 0.04] },
  "Minimal stab": { drift: 0.15 }, "Dub chord": { drift: 0.25 },
};

const S = (name: string, group: Sound["group"], params: number[]): Sound => ({ name, group, params: feel(params, FEEL[name]) });

interface ModelSpec {
  /** Seconds the note rings while held (op 1's decay) and once let go (op 1's release). */
  ring: number; damp: number;
  /** The pick's or mallet's brightness (CUTOFF), and how long the top rings (RES), 0..1. */
  bright: number; top: number;
  /** String: where it's plucked, 0 at the bridge to 1 the middle (DETUNE). Bar: a free bar, not a tuned one (WAVE). */
  pick?: number; free?: boolean;
  noise?: [level: number, decay: number, tone: number];
  vel?: number; velTone?: number; gain?: number; send?: number; chorus?: number;
}

/** A physical model (params.ts MODE 2 the plucked string, 3 the struck bar). */
function model(mode: 2 | 3, m: ModelSpec): number[] {
  const p = patch({ ops: { 0: [1, 1, 0.001, m.ring, 0, m.damp] }, noise: m.noise, vel: m.vel ?? 0.7, velTone: m.velTone ?? 0.4,
    gain: m.gain ?? 0.6, send: m.send ?? 0.35, chorus: m.chorus });
  p[P.MODE] = mode; p[P.CUTOFF] = m.bright; p[P.RES] = m.top; p[P.DETUNE] = m.pick ?? 0.3; p[P.WAVE] = m.free ? 1 : 0;
  return p;
}

export const SOUNDS: Sound[] = [
  // half-time bass: ladder or vowel filters on a tempo-locked LFO that restarts each note
  // the 808 bass: a sine at the key's pitch with a punch of pitch drop and a second harmonic for grit, ringing out
  S("808 bass", "Bass", patch({
    ops: { 0: [1, 1, 0.001, 2, 0.15, 0.3], 1: [1, 0.15, 0.001, 1.2, 0.05, 0.3] },
    pitch: [7, 0.05], noise: [0.06, 0.004, 0.8], vel: 0.4, velTone: 0.25, gain: 0.85, send: 0 })),
  // the trap slide: the analog voice's sine sub (an octave under the key) through drive, gliding note to note
  S("808 glide", "Bass", patch({
    ops: { 0: [1, 1, 0.001, 2, 0.2, 0.3] },
    analog: { detune: 0, sub: 1, cutoff: 0.2, res: 0, glide: 0.08, drive: 0.6, fenv: [0, 0.001, 0.1] },
    pitch: [5, 0.04], vel: 0.4, velTone: 0.25, gain: 0.8, send: 0 })),
  S("Wobble bass", "Bass", patch({
    ops: { 0: [1, 1, 0.003, 0.5, 0.9, 0.08] },
    analog: { detune: 0.25, sub: 0.6, cutoff: 0.32, res: 0.55, lfo: [2, 0.55, 0], drive: 0.45,
      filter: 1, sync: 5, lfoShape: 0, retrig: true, fenv: [0, 0.001, 0.1] },
    velTone: 0.25, gain: 0.5, send: 0 })),
  S("Talking growl", "Bass", patch({
    ops: { 0: [1, 1, 0.003, 0.4, 0.9, 0.06] },
    analog: { detune: 0.45, sub: 0.45, cutoff: 0.35, res: 0.7, lfo: [2, 0.5, 0], drive: 0.85,
      filter: 2, wave: 0.35, sync: 7, lfoShape: 1, retrig: true, fenv: [0.15, 0.001, 0.12] },
    velTone: 0.25, gain: 0.7, send: 0 })),
  S("Reese", "Bass", patch({
    ops: { 0: [1, 1, 0.01, 1, 0.9, 0.15] },
    analog: { detune: 0.95, sub: 0.45, cutoff: 0.45, res: 0.2, lfo: [0.15, 0.08, 0], drive: 0.35, filter: 1, fenv: [0, 0.001, 0.1] },
    velTone: 0.25, gain: 0.45, send: 0 })),
  S("FM growl", "Bass", patch({
    ops: { 0: [1, 1, 0.002, 0.6, 0.85, 0.08], 1: [1, 0.7, 0.002, 0.5, 0.6, 0.08], 2: [2, 0.4, 0.002, 0.4, 0.3, 0.08] },
    fb: 0.35, lfo: { depth: 0.8, sync: 6, shape: 2, retrig: true }, velTone: 0.25, gain: 0.4, send: 0 })),
  S("Ladder bass", "Bass", patch({
    ops: { 0: [1, 1, 0.002, 0.35, 0.5, 0.08] },
    analog: { detune: 0.12, sub: 0.35, cutoff: 0.3, res: 0.6, fenv: [0.45, 0.001, 0.25], glide: 0.04, drive: 0.25, filter: 1 },
    velTone: 0.25, gain: 0.5, send: 0 })),
  S("Acid line", "Bass", patch({
    ops: { 0: [1, 1, 0.002, 0.3, 0.4, 0.05] },
    analog: { detune: 0, sub: 0, cutoff: 0.35, res: 0.85, fenv: [0.5, 0.001, 0.18], glide: 0.06, drive: 0.5, filter: 3, wave: 0 },
    vel: 0.7, velTone: 0.5, gain: 0.4, send: 0.1 })),
  // a wavefolder before the ladder: the wave turns back on itself as the knob comes up
  S("Folded bass", "Bass", patch({
    ops: { 0: [1, 1, 0.002, 0.4, 0.7, 0.08] },
    analog: { detune: 0.1, sub: 0.5, cutoff: 0.5, res: 0.35, fenv: [0.2, 0.001, 0.2], drive: 0.2, filter: 1, lfo: [2, 0, 0], sync: 3 },
    fold: 0.45, velTone: 0.25, gain: 0.45, send: 0 })),
  S("Sub", "Bass", patch({
    ops: { 0: [1, 1, 0.004, 1, 1, 0.1] },
    analog: { detune: 0, sub: 1, cutoff: 0.18, res: 0, filter: 1, fenv: [0, 0.001, 0.1] },
    gain: 0.55, send: 0 })),
  // leads
  S("Screech", "Lead", patch({
    ops: { 0: [1, 1, 0.005, 0.5, 0.8, 0.12] },
    analog: { detune: 0.6, sub: 0, cutoff: 0.62, res: 0.75, lfo: [6, 0.3, 0.15], drive: 0.9, filter: 2, wave: 0.6, pwm: 0.5, sync: 7 },
    velTone: 0.25, gain: 0.3, send: 0.4 })),
  // seven saws (the supersaw): the big 90s trance lead and pad
  S("Supersaw lead", "Lead", patch({
    ops: { 0: [1, 1, 0.005, 0.8, 0.8, 0.3] },
    analog: { detune: 0.45, sub: 0.1, cutoff: 0.72, res: 0.1, fenv: [0.15, 0.005, 0.5] },
    supersaw: 0.6, chorus: 1, velTone: 0.25, gain: 0.3, send: 0.5 })),
  S("Ladder lead", "Lead", patch({
    ops: { 0: [1, 1, 0.01, 0.6, 0.75, 0.25] },
    analog: { detune: 0.2, sub: 0.2, cutoff: 0.55, res: 0.45, fenv: [0.25, 0.01, 0.4], lfo: [5.5, 0, 0.25], glide: 0.05, drive: 0.3, filter: 1 },
    velTone: 0.25, gain: 0.35, send: 0.4 })),
  // the 80s polysynth: pulses with PWM into the chorus
  S("Chorus pad", "Keys and pads", patch({
    ops: { 0: [1, 0.85, 0.6, 2, 0.85, 1.5] },
    analog: { detune: 0.1, sub: 0.2, cutoff: 0.55, res: 0.15, lfo: [0.4, 0.04, 0], wave: 0.7, pwm: 0.6, fenv: [0.1, 0.8, 2] },
    chorus: 2, velTone: 0.25, gain: 0.3, send: 0.6 })),
  S("Supersaw pad", "Keys and pads", patch({
    ops: { 0: [1, 0.85, 0.5, 2, 0.85, 1.4] },
    analog: { detune: 0.3, sub: 0.1, cutoff: 0.6, res: 0.1, lfo: [0.3, 0.05, 0], fenv: [0.1, 0.6, 2] },
    supersaw: 0.8, chorus: 2, velTone: 0.25, gain: 0.25, send: 0.65 })),
  S("PWM strings", "Keys and pads", patch({
    ops: { 0: [1, 0.85, 0.35, 2, 0.8, 0.9] },
    analog: { detune: 0.15, sub: 0, cutoff: 0.62, res: 0.1, lfo: [0.7, 0, 0.1], wave: 1, pwm: 0.75, fenv: [0.05, 0.3, 1.5] },
    chorus: 1, velTone: 0.25, gain: 0.3, send: 0.5 })),
  S("Poly brass", "Keys and pads", patch({
    ops: { 0: [1, 0.9, 0.04, 0.8, 0.75, 0.3] },
    analog: { detune: 0.2, sub: 0, cutoff: 0.45, res: 0.15, fenv: [0.3, 0.06, 0.5], drive: 0.15 },
    chorus: 1, velTone: 0.25, gain: 0.3, send: 0.35 })),
  // the jet and the swirl: a flanged pad and phased keys
  S("Jet pad", "Keys and pads", patch({
    ops: { 0: [1, 0.85, 0.4, 2, 0.85, 1.2] },
    analog: { detune: 0.2, sub: 0.1, cutoff: 0.7, res: 0.1, fenv: [0.1, 0.5, 2] },
    chorus: 4, velTone: 0.25, gain: 0.3, send: 0.5 })),
  S("Phased keys", "Keys and pads", patch({
    ops: { 0: [1, 1, 0.002, 1, 0.4, 0.4] },
    analog: { detune: 0.1, sub: 0.15, cutoff: 0.6, res: 0.15, fenv: [0.25, 0.002, 0.5], wave: 0.4 },
    chorus: 5, vel: 0.7, velTone: 0.25, gain: 0.35, send: 0.4 })),
  S("Chorus keys", "Keys and pads", patch({
    ops: { 0: [1, 1, 0.002, 1.2, 0.3, 0.4] },
    analog: { detune: 0.08, sub: 0.15, cutoff: 0.48, res: 0.2, fenv: [0.35, 0.002, 0.6], wave: 0.5 },
    chorus: 3, vel: 0.7, velTone: 0.4, gain: 0.35, send: 0.4 })),
  // minimal: short, dry and percussive, built to be filtered live
  S("Minimal stab", "Minimal", patch({
    ops: { 0: [1, 1, 0.001, 0.18, 0, 0.08] },
    analog: { detune: 0.15, sub: 0, cutoff: 0.55, res: 0.5, fenv: [0.3, 0.001, 0.15], wave: 0.5, filter: 1 },
    chorus: 2, velTone: 0.25, gain: 0.6, send: 0.5 })),
  S("Blip", "Minimal", patch({
    ops: { 0: [1, 1, 0.001, 0.12, 0, 0.05], 1: [2, 0.5, 0.001, 0.05, 0, 0.03] },
    velTone: 0.25, gain: 0.35, send: 0.55 })),
  S("Dub chord", "Minimal", patch({
    ops: { 0: [1, 1, 0.002, 0.3, 0, 0.15] },
    analog: { detune: 0.2, sub: 0, cutoff: 0.5, res: 0.3, fenv: [0.2, 0.001, 0.2], wave: 0.3 },
    chorus: 1, velTone: 0.25, gain: 0.3, send: 0.85 })),
  // physical models: a string that's plucked and a bar that's struck, ringing as the real ones do
  S("Nylon guitar", "Plucked and struck", model(2, { ring: 3, damp: 0.15, bright: 0.35, top: 0.2, pick: 0.25, noise: [0.04, 0.01, 0.6] })),
  S("Steel guitar", "Plucked and struck", model(2, { ring: 5, damp: 0.2, bright: 0.6, top: 0.75, pick: 0.15, noise: [0.03, 0.006, 0.9] })),
  S("Harp", "Plucked and struck", model(2, { ring: 6, damp: 1.5, bright: 0.4, top: 0.45, pick: 0.5, send: 0.5 })),
  S("Synth pluck", "Plucked and struck", model(2, { ring: 0.8, damp: 0.1, bright: 0.85, top: 0.9, pick: 0.1, chorus: 1, gain: 0.5, send: 0.5 })),
  S("Marimba", "Plucked and struck", model(3, { ring: 1.2, damp: 0.4, bright: 0.35, top: 0.1, noise: [0.08, 0.008, 0.3], velTone: 0.5 })),
  S("Vibraphone", "Plucked and struck", model(3, { ring: 4, damp: 0.5, bright: 0.4, top: 0.9, chorus: 7, send: 0.4 })),
  S("Glockenspiel", "Plucked and struck", model(3, { ring: 3, damp: 1, bright: 0.6, top: 0.9, free: true, noise: [0.05, 0.004, 0.9], gain: 0.45 })),
  // blown brass (src/engine/brass.ts): play harder and it opens up, hold it and the vibrato comes in
  S("Trumpets", "Brass", brass({ hard: 0.6, bell: 0, section: 0.5, low: 0.45, gain: 0.4 })),
  S("Solo trumpet", "Brass", brass({ hard: 0.55, bell: 0, breath: 0.6, gain: 0.42 })),
  S("French horns", "Brass", brass({ hard: 0.45, bell: 0.45, section: 0.4, attack: 0.08, crack: 0.3, vibrato: [4.8, 0.14], release: 0.35, gain: 0.5, send: 0.6 })),
  S("Low brass", "Brass", brass({ hard: 0.62, bell: 1, section: 0.35, low: 0.5, attack: 0.065, vibrato: [4.6, 0.1], gain: 0.4 })),
  // the classics that stand in the jam room (src/studio/keys-voice.ts, mono-bass.ts), to put on any track
  S("Analog poly", "Keys and pads", KEYS_VOICES["wood-poly"]),
  S("FM electric piano", "Keys and pads", KEYS_VOICES["fm-slab"]),
  S("Tine piano", "Keys and pads", KEYS_VOICES["tine-ep"]),
  S("Drawbar organ", "Keys and pads", KEYS_VOICES.drawbar),
  S("Combo organ", "Keys and pads", KEYS_VOICES.combo),
  S("String machine", "Keys and pads", KEYS_VOICES.strings),
  S("Big mono bass", "Bass", MONO_BASS),
  S("Bass-line box", "Bass", BOX_BASS),
];

/** A sound on a track: its patch, with the track's pan and sidechain kept. */
export function loadSound(params: number[], s: Sound): number[] {
  const next = s.params.slice();
  next[P.PAN] = params[P.PAN];
  return keepDuck(params, next);
}
