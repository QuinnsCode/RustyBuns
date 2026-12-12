// The two drum machines everyone means: 808 and 909 kits, built on the same 4-op voice from the old machines' own
// circuit numbers (the voice can't load a sample, so these are the sounds, not recordings of them).
//
// 808: the kick is a ringing sine near 49 Hz that drops a few semitones in its first cycles; the snare two tones near
// 185 and 330 Hz under bright noise; the hats and cowbell come from six square waves at 205, 304, 370, 523, 540 and
// 800 Hz, the cowbell taking the top two and the hats the lot, high-passed; the clap is three noise bursts a few ms
// apart into a short tail. 909: a kick that sweeps down from about 250 Hz with a click on top, a noisier snare, and
// brighter, thinner metal. Each `ops` row is [ratio, level, attack, decay, sustain, release] (src/presets.ts).
import { patch } from "./presets.ts";
import type { DrumKit } from "./drums.ts";

type Drum = DrumKit["drums"][number];
const d = (name: string, root: number, params: number[]): Drum => ({ name, root, params });

// The 808's six squares over the lowest: 205.3, 304.4, 369.6, 522.7, 540, 800 Hz.
const SQ = [1, 1.483, 1.8, 2.546, 2.63, 3.897];

/** 808 hat: the squares as heavy FM (dense and metallic), noise for the sizzle, high-passed near 6 kHz. */
const hat808 = (decay: number) => patch({
  ops: { 0: [SQ[0], 1, 0.0005, decay, 0, decay], 1: [SQ[2], 1, 0.0005, decay * 1.5, 0, decay * 1.5],
         2: [SQ[3], 1, 0.0005, decay * 1.5, 0, decay * 1.5], 3: [SQ[5], 1, 0.0005, decay * 1.5, 0, decay * 1.5] },
  algo: 2, fb: 0.9, noise: [0.3, decay * 0.8, 1], locut: 0.82, gain: 0.45, pan: 0.25, vel: 0.7, send: 0.1 });

/** A clap from one voice: the noise hits at 0 ms, op 1 peaks at 6 ms, op 3 at 12 ms and rings out as the tail. */
const clap = (root: number, tail: number, locut: number, hicut: number) => patch({
  ops: { 0: [1, 0.9, 0.006, 0.025, 0, 0.025], 1: [2.37, 1, 0.0005, 0.05, 0, 0.05],
         2: [1, 1, 0.012, tail, 0, tail], 3: [1.41, 1, 0.0005, tail, 0, tail] },
  algo: 1, fb: 1, noise: [1, 0.03, 0.5], locut, hicut, gain: 0.9, pan: -0.15, vel: 0.6, send: 0.35 });

const KICK_808 = d("808 kick", 31, patch({
  ops: { 0: [1, 1, 0.0005, 0.9, 0, 0.9], 1: [1, 0.05, 0.0005, 0.03, 0, 0.03] },
  pitch: [6, 0.05], noise: [0.04, 0.004, 0.4], gain: 0.95, vel: 0.35, send: 0 }));
const SNARE_808 = d("808 snare", 54, patch({
  ops: { 0: [1, 1, 0.0005, 0.2, 0, 0.2], 1: [1, 0, 0.0005, 0.1, 0, 0.1], 2: [1.78, 0.7, 0.0005, 0.12, 0, 0.12] },
  algo: 1, pitch: [2, 0.015], noise: [0.25, 0.2, 0.75], locut: 0.2, gain: 0.75, vel: 0.6, send: 0.2 }));
const CLAP_808 = d("808 clap", 84, clap(84, 0.18, 0.5, 0.3));

export const KIT_808: DrumKit = {
  name: "808", drums: [
    KICK_808, SNARE_808, d("808 hat", 68, hat808(0.06)), CLAP_808,
    // the cowbell: the top two squares (540 and 800 Hz), odd harmonics from a modulator at twice each
    d("808 cowbell", 72, patch({
      ops: { 0: [1.032, 1, 0.0005, 0.35, 0, 0.35], 1: [2.064, 0.35, 0.0005, 0.08, 0, 0.08],
             2: [1.529, 0.8, 0.0005, 0.3, 0, 0.3], 3: [3.058, 0.35, 0.0005, 0.08, 0, 0.08] },
      algo: 1, locut: 0.5, gain: 0.5, pan: -0.35, vel: 0.6, send: 0.2 })),
  ],
};

/** The long boom trap leans on: two seconds of sine with a second harmonic riding it for grit. */
export const KIT_808_BOOM: DrumKit = {
  name: "808 boom", drums: [
    d("808 boom", 31, patch({
      ops: { 0: [1, 1, 0.0005, 2, 0, 2], 1: [1, 0.12, 0.0005, 1.2, 0, 1.2] },
      pitch: [9, 0.06], noise: [0.12, 0.004, 0.8], gain: 0.95, vel: 0.35, send: 0 })),
    SNARE_808, d("808 hat", 68, hat808(0.05)), CLAP_808, d("808 open hat", 68, hat808(0.45)),
  ],
};

export const KIT_909: DrumKit = {
  name: "909", drums: [
    d("909 kick", 33, patch({
      ops: { 0: [1, 1, 0.0005, 0.45, 0, 0.45], 1: [1, 0.3, 0.0005, 0.02, 0, 0.02] },
      pitch: [26, 0.06], noise: [0.3, 0.006, 1], gain: 0.95, vel: 0.4, send: 0 })),
    d("909 snare", 53, patch({
      ops: { 0: [1, 0.9, 0.0005, 0.14, 0, 0.14], 1: [1, 0.08, 0.0005, 0.02, 0, 0.02], 2: [1.9, 0.6, 0.0005, 0.08, 0, 0.08] },
      algo: 1, pitch: [5, 0.02], noise: [0.8, 0.26, 1], locut: 0.25, gain: 0.7, vel: 0.6, send: 0.2 })),
    d("909 hat", 70, patch({
      ops: { 0: [1, 1, 0.0005, 0.05, 0, 0.05], 1: [1.59, 1, 0.0005, 0.07, 0, 0.07],
             2: [2.14, 1, 0.0005, 0.07, 0, 0.07], 3: [2.83, 1, 0.0005, 0.07, 0, 0.07] },
      algo: 2, fb: 1, noise: [0.55, 0.045, 1], locut: 0.85, gain: 0.5, pan: 0.3, vel: 0.7, send: 0.1 })),
    d("909 clap", 88, clap(88, 0.25, 0.55, 0.22)),
    d("909 ride", 80, patch({
      ops: { 0: [1, 0.8, 0.0005, 1.4, 0, 1.4], 1: [2.76, 0.7, 0.0005, 1, 0, 1],
             2: [5.19, 0.6, 0.0005, 0.8, 0, 0.8], 3: [7.3, 0.6, 0.0005, 0.6, 0, 0.6] },
      fb: 0.4, noise: [0.2, 0.6, 1], locut: 0.78, gain: 0.4, pan: -0.4, vel: 0.6, send: 0.3 })),
  ],
};
