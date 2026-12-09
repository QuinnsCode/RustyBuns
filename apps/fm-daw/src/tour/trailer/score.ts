// The trailer's score (#7534): a Qollab Studio project made from a cut of the scene list (scenes.ts), played by the
// app's own sounds (src/sounds.ts, the drum kit in src/presets.ts) and rendered offline by its own engine
// (src/engine/offline.ts). Solemn, in D minor at the scene list's tempo: low drones and a slow-rising pulse from the
// first beat, and each layer as it fills the screen adds one voice (VOICES, in order). The player in the studio swells; the Desert Gathering
// opens out wide into D major. Every note is placed from the cut's cues, so a re-cut layer re-times the music.
import { P } from "../../engine/params.ts";
import { demoProject, KIT } from "../../presets.ts";
import type { Note, Project, TrackDoc } from "../../project.ts";
import { SOUNDS } from "../../sounds.ts";
import { BPM, cues, timeline, type Cut } from "./scenes.ts";

/** A chord: three notes around the middle of the keyboard. One plays every four beats. */
type Chord = readonly [number, number, number];
const Dm: Chord = [50, 53, 57], Bb: Chord = [46, 50, 53], Gm: Chord = [43, 46, 50], A: Chord = [45, 49, 52], C: Chord = [48, 52, 55];
const D: Chord = [50, 54, 57], G: Chord = [43, 47, 50];
/** The walk under everything: i, VI, iv, V, round and round. */
const WALK: readonly Chord[] = [Dm, Bb, Gm, A];
/** Where it goes at the Studio (up, holding its breath) and at the Event (the minor lifts to major). */
const SWELL: readonly Chord[] = [Bb, C];
const WIDE: readonly Chord[] = [D, G, D, A];

/** The tracks, one sound each. `sound` names one of src/sounds.ts; `kit` one of the drum kit's. */
const TRACK = { pulse: 0, toms: 1, drone: 2, pad: 3, bells: 4, arp: 5, pluck: 6, bass: 7, ripple: 8, brass: 9, strings: 10, wide: 11 } as const;
type TrackName = keyof typeof TRACK;
const SOURCES: Record<TrackName, { sound?: string; kit?: string; gain: number; pan?: number; send?: number }> = {
  pulse: { kit: "Kick", gain: 0.8 },
  toms: { kit: "Tom", gain: 0.75, pan: 0, send: 0.35 },
  drone: { sound: "Sub", gain: 0.5 },
  pad: { sound: "String machine", gain: 0.26, send: 0.7 },
  bells: { sound: "Tine piano", gain: 0.3, pan: 0.25, send: 0.8 },
  arp: { sound: "Phased keys", gain: 0.24, pan: -0.3, send: 0.6 },
  pluck: { sound: "Blip", gain: 0.16, pan: 0.4, send: 0.9 },
  bass: { sound: "Big mono bass", gain: 0.34 },
  ripple: { sound: "Chorus keys", gain: 0.18, pan: -0.15, send: 0.7 },
  brass: { sound: "Poly brass", gain: 0.22, send: 0.6 },
  strings: { sound: "PWM strings", gain: 0.26, send: 0.7 },
  wide: { sound: "Supersaw pad", gain: 0.24, send: 0.9 },
};

/** What plays in one four-beat chord, from beat `s`, as loud as `v` (0 to 1): a voice's ostinato. */
type Part = (ch: Chord, s: number, v: number) => Note[];
const n = (s: number, l: number, m: number, v: number): Note => ({ s, l, m, v: Math.min(1, Math.max(0.05, v)) });

/** The voices the layers bring in, one per layer, in the order the cut reaches them. */
export const VOICES: readonly { name: string; track: TrackName; part: Part }[] = [
  // high bells, one a beat: root, fifth, octave, fifth
  { name: "bells", track: "bells", part: (c, s, v) => [c[0] + 24, c[2] + 24, c[0] + 36, c[2] + 24].map((m, i) => n(s + i, 0.9, m, v * 0.8)) },
  // the arpeggio, in eighths, up and down the chord
  { name: "arpeggio", track: "arp", part: (c, s, v) => [0, 1, 2, 3, 2, 1, 2, 1].map((k, i) => n(s + i / 2, 0.45, (k === 3 ? c[0] + 12 : c[k]!) + 12, v * (i % 2 ? 0.6 : 0.8))) },
  // a pluck on the off-beats, two octaves up, a counter to the arpeggio
  { name: "plucks", track: "pluck", part: (c, s, v) => [2, 1, 2, 0].map((k, i) => n(s + i + 0.5, 0.25, c[k]! + 24, v * 0.7)) },
  // the bass takes up the pulse: the root in long-short pairs
  { name: "bass", track: "bass", part: (c, s, v) => [0, 1.5, 2, 3.5].map((o, i) => n(s + o, i % 2 ? 0.4 : 1.3, c[0] - 12, v * (i % 2 ? 0.6 : 0.9))) },
  // a ripple of triplets falling through the chord, an octave up
  { name: "ripple", track: "ripple", part: (c, s, v) => Array.from({ length: 12 }, (_, i) => n(s + i / 3, 0.3, [c[2], c[1], c[0]][i % 3]! + 12 + (i < 6 ? 12 : 0), v * 0.55)) },
  // brass: the chord held, low
  { name: "brass", track: "brass", part: (c, s, v) => [c[0] - 12, c[0], c[1], c[2]].map((m) => n(s, 3.8, m, v * 0.7)) },
  // strings: a slow line over the top, the third then the fifth
  { name: "strings", track: "strings", part: (c, s, v) => [n(s, 2, c[1] + 12, v * 0.8), n(s + 2, 1.9, c[2] + 12, v * 0.75)] },
  // drums: a low tom on one and three, a roll into each next chord
  { name: "drums", track: "toms", part: (_c, s, v) => [n(s, 1, 41, v), n(s + 2, 1, 41, v * 0.75), n(s + 3.25, 0.2, 43, v * 0.45), n(s + 3.5, 0.2, 45, v * 0.55), n(s + 3.75, 0.2, 45, v * 0.65)] },
];

/** The chord at each four-beat slot of the cut. */
function chords(cut: Cut, beats: number): Chord[] {
  const at = cues(cut), out: Chord[] = [];
  for (let s = 0; s * 4 < beats; s++) {
    const b = s * 4, cue = [...at].reverse().find((c) => b >= c.at);
    const into = cue ? Math.floor((b - cue.at) / 4) : 0;
    if (cue?.layer.music === "swell") out.push(SWELL[into % SWELL.length]!);
    else if (cue?.layer.music === "wide" || (b >= timeline(cut).beats - cut.outro && at.some((c) => c.layer.music === "wide"))) out.push(WIDE[Math.min(into, WIDE.length - 1)] ?? D);
    else out.push(WALK[s % WALK.length]!);
  }
  return out;
}

const paramsOf = (name: TrackName): number[] => {
  const src = SOURCES[name];
  const base = src.kit ? KIT.find((k) => k.name === src.kit)?.params : SOUNDS.find((s) => s.name === src.sound)?.params;
  if (!base) throw new Error(`trailer score: no sound "${src.kit ?? src.sound}"`);
  const p = base.slice();
  p[P.GAIN] = src.gain;
  if (src.pan !== undefined) p[P.PAN] = src.pan;
  if (src.send !== undefined) p[P.SEND] = src.send;
  return p;
};

/** The whole score for a cut, as a project: its length is the cut's, plus a tail for the last chord to ring out. */
export function score(cut: Cut): Project {
  const { beats } = timeline(cut), at = cues(cut), slots = chords(cut, beats), notes: Record<TrackName, Note[]> = {
    pulse: [], toms: [], drone: [], pad: [], bells: [], arp: [], pluck: [], bass: [], ripple: [], brass: [], strings: [], wide: [],
  };
  const swell = at.find((c) => c.layer.music === "swell"), wide = at.find((c) => c.layer.music === "wide");
  const last = beats - cut.outro;
  /** How loud the cut is at beat `b`: it rises slowly the whole way, climbs through the Studio, is full at the Event. */
  const level = (b: number) => {
    let v = 0.3 + 0.45 * (b / beats);
    if (swell && b >= swell.at) v += 0.25 * Math.min(1, (b - swell.at) / swell.layer.beats);
    if (b > last) v *= Math.max(0.35, 1 - (b - last) / (cut.outro * 1.6));
    return Math.min(1, v);
  };
  slots.forEach((c, i) => {
    const s = i * 4, v = level(s), open = !!wide && s >= wide.at;
    // the drones, from the first beat: the root low and held, the chord on the pad
    notes.drone.push(n(s, 3.95, c[0] - 24, 0.2 + 0.6 * (s / beats)));
    notes.pad.push(...c.map((m) => n(s, 3.95, m, v * 0.55)));
    // the pulse: one soft beat a bar at first, every beat later, louder as it goes
    for (let k = 0; k < 4; k++) if (k === 0 || s > beats * 0.3 || (k === 2 && s > beats * 0.15)) notes.pulse.push(n(s + k, 0.5, 33, v * (k ? 0.55 : 0.8) * (0.4 + 0.6 * (s / beats))));
    // each voice from the layer that brought it in
    VOICES.forEach((voice, k) => { const cue = at[k]; if (cue && s >= cue.at) notes[voice.track].push(...voice.part(c, s, v)); });
    // the Studio: the strings and brass climb an octave as it swells
    if (swell && s >= swell.at && !open) notes.strings.push(n(s, 3.9, c[0] + 24, v * 0.6 * ((s - swell.at + 4) / swell.layer.beats)));
    // the Event: the minor turns major, a wide pad spread over three octaves, and the big drums land on its first beat
    if (open) {
      notes.wide.push(...[c[0] - 12, c[0], c[2], c[1] + 12, c[2] + 12, c[0] + 24].map((m) => n(s, 3.95, m, v * 0.75)));
      if (s === wide.at) notes.toms.push(n(s, 1.5, 38, 1), n(s, 1.5, 33, 1));
    }
  });
  // the very end: one held D in the bells, as everything else lets go
  notes.bells.push(n(last + cut.outro - 2, 2, 74, 0.5));
  // the build is on every track's level (these sounds barely follow velocity): a third at the start, climbing the
  // whole way, a step up through the Studio, all of it at the Event, eased back down under the end card
  const rise = (b: number) => {
    let g = 0.3 + 0.45 * Math.min(1, b / last);
    if (swell && b >= swell.at) g += 0.25 * Math.min(1, (b - swell.at) / swell.layer.beats);
    return Math.min(1, g) * (b > last ? Math.max(0.5, 1 - (b - last) / (cut.outro * 2)) : 1);
  };
  const marks = [...new Set([0, ...at.map((c) => c.at), ...(swell ? [swell.at + swell.layer.beats] : []), last, beats])].sort((a, b) => a - b);
  const base = demoProject();
  const tracks: TrackDoc[] = (Object.keys(TRACK) as TrackName[]).map((name) => {
    const src = SOURCES[name], kit = src.kit ? KIT.find((k) => k.name === src.kit) : undefined;
    return {
      name, kind: kit ? "drum" : "synth", root: kit?.root ?? 60, params: paramsOf(name),
      notes: notes[name].filter((x) => x.s < beats).sort((a, b) => a.s - b.s || a.m - b.m),
      auto: [{ i: P.GAIN, pts: marks.map((b): [number, number] => [b, src.gain * rise(b)]) }], mute: false, solo: false,
    };
  });
  // a tail past the cut so the last chord rings out instead of the loop coming round
  const bars = Math.ceil(beats / 4) + 2;
  return { ...base, bpm: BPM, swing: 0, space: 0.62, squash: 0.15, bars, tracks };
}
