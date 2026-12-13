// The trailer's score (#7534): a Qollab Studio project made from a cut of the scene list (scenes.ts), played by the
// app's own sounds (src/sounds.ts, the drum kit in src/presets.ts) and rendered offline by its own engine
// (src/engine/offline.ts). Solemn, in D minor at the scene list's tempo: low drones and a slow-rising pulse from the
// first beat, and each layer as it fills the screen adds one voice (VOICES, in order). A horn takes up the theme
// partway in. The player in the studio swells: very wide high strings come in, split hard left and right, over an airy
// noise build whose filter opens and whose wobble speeds up, with a drum roll into the drop. The Desert Gathering
// opens out wide into D major: the horn theme on top, brass fanfare stabs, and one held overture chord to end.
// Under it all, the low drone is a wobble bass: clean at first, then impacts (a hit and a wobble) every 8 beats from
// the fourth layer, every 4 from the sixth with the wobble's speed switching every half beat, a pitch dive and the
// keys chopped into stutters at each phrase's end, glitch-hop style, and half-time and heavy at the drop. The drums
// build the same way: a fat stacked clap and hats come in with the impacts and thicken, the build rolls the clap
// faster and higher into the drop, and white noise sweeps up into each new section and trails off after it lands,
// the biggest into the drop, with half a beat of air before it hits.
// Every note is placed from the cut's cues, so a re-cut layer re-times the music.
//
// The engine plays 12 tracks (TRACKS in engine/params.ts), so every track here is one of those 12: a track that
// isn't sounds nothing.
import { LANE_BEND, LANE_STUTTER, P, TRACKS } from "../../engine/params.ts";
import { demoProject, KIT } from "../../presets.ts";
import type { Lane, Note, Project, TrackDoc } from "../../project.ts";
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
const NAMES = ["pulse", "clap", "wob", "noise", "bells", "arp", "hats", "brass", "horn", "highL", "highR", "air"] as const;
type TrackName = (typeof NAMES)[number];
if (NAMES.length > TRACKS) throw new Error(`trailer score: ${NAMES.length} tracks, the engine plays ${TRACKS}`);
const SOURCES: Record<TrackName, { sound?: string; kit?: string; gain: number; pan?: number; send?: number; set?: [number, number][] }> = {
  pulse: { kit: "Kick", gain: 0.8 },
  // the clap: each hit is three claps a few milliseconds apart at slightly different pitches (CLAP below), so it's fat
  clap: { kit: "Clap", gain: 0.62, pan: 0, send: 0.45 },
  hats: { kit: "Hat", gain: 0.3, pan: 0.2, send: 0.2 },
  // the low end: a wobble bass, its filter LFO locked to the tempo and switched by the build (WOB below)
  wob: { sound: "Wobble bass", gain: 0.42, set: [[P.LFO_CUT, 0], [P.LFO_RETRIG, 0]] },
  // white noise: an oscillator too low to hear under a full noise source, its low end cut, its filter and level
  // swept by the whooshes (WHOOSH below)
  noise: { sound: "Supersaw pad", gain: 0.34, send: 0.8, set: [[P.NOISE, 1], [P.NOISE_TONE, 1], [P.SUPER, 0], [P.LOCUT, 0.3], [P.LFO_CUT, 0], [P.CUTOFF, 0.3]] },
  bells: { sound: "Tine piano", gain: 0.28, pan: 0.25, send: 0.8 },
  arp: { sound: "Phased keys", gain: 0.22, pan: -0.3, send: 0.6 },
  // the brass section: opened up bright and biting, for the held chords and the fanfare's stabs
  brass: { sound: "Poly brass", gain: 0.26, send: 0.5, set: [[P.CUTOFF, 0.68], [P.FENV_AMT, 0.4], [P.DRIVE, 0.3]] },
  // the horn: the same brass, darker and rounder, a slow vibrato, far back in the hall
  horn: { sound: "Poly brass", gain: 0.34, pan: 0.1, send: 0.8, set: [[P.CUTOFF, 0.5], [P.FENV_AMT, 0.2], [P.LFO_RATE, 4.8], [P.LFO_PITCH, 0.12], [P.GLIDE, 0.04]] },
  // the high strings, a viola-like line split hard left and right: each side plays its own notes, a breath apart
  highL: { sound: "PWM strings", gain: 0.24, pan: -0.95, send: 0.85, set: [[P.DETUNE, 0.25], [P.CUTOFF, 0.7]] },
  highR: { sound: "PWM strings", gain: 0.24, pan: 0.95, send: 0.85, set: [[P.DETUNE, 0.3], [P.CUTOFF, 0.7]] },
  // the air: the pad under it all, then in the build a supersaw with breath (noise) in its filter, its cutoff wobbled
  // by a tempo-locked LFO, then the wide pad at the Event
  air: { sound: "Supersaw pad", gain: 0.24, send: 0.9, set: [[P.NOISE, 0], [P.NOISE_TONE, 0.7], [P.LFO_CUT, 0], [P.LFO_SHAPE, 0], [P.LFO_SYNC, 3]] },
};

/** What plays in one four-beat chord, from beat `s`, as loud as `v` (0 to 1): a voice's ostinato. */
type Part = (ch: Chord, s: number, v: number) => Note[];
const n = (s: number, l: number, m: number, v: number): Note => ({ s, l, m, v: Math.min(1, Math.max(0.05, v)) });

/** The voices the layers bring in, one per layer, in the order the cut reaches them, each on one or more tracks. */
export const VOICES: readonly { name: string; tracks: readonly TrackName[]; part: Part }[] = [
  // high bells, one a beat: root, fifth, octave, fifth
  { name: "bells", tracks: ["bells"], part: (c, s, v) => [c[0] + 24, c[2] + 24, c[0] + 36, c[2] + 24].map((m, i) => n(s + i, 0.9, m, v * 0.8)) },
  // the arpeggio, in eighths, up and down the chord
  { name: "arpeggio", tracks: ["arp"], part: (c, s, v) => [0, 1, 2, 3, 2, 1, 2, 1].map((k, i) => n(s + i / 2, 0.45, (k === 3 ? c[0] + 12 : c[k]!) + 12, v * (i % 2 ? 0.6 : 0.8))) },
  // a pluck on the off-beats, two octaves up, a counter to the arpeggio, on the bells
  { name: "plucks", tracks: ["bells"], part: (c, s, v) => [2, 1, 2, 0].map((k, i) => n(s + i + 0.5, 0.25, c[k]! + 24, v * 0.5)) },
  // a ripple of triplets falling through the chord, an octave up, on the arpeggio's keys
  { name: "ripple", tracks: ["arp"], part: (c, s, v) => Array.from({ length: 12 }, (_, i) => n(s + i / 3, 0.3, [c[2], c[1], c[0]][i % 3]! + 12 + (i < 6 ? 12 : 0), v * 0.4)) },
  // brass: the chord held, low
  { name: "brass", tracks: ["brass"], part: (c, s, v) => [c[0] - 12, c[0], c[1], c[2]].map((m) => n(s, 3.8, m, v * 0.55)) },
  // strings: a slow line, the third then the fifth, on both high string sides (so it sits in the middle)
  { name: "strings", tracks: ["highL", "highR"], part: (c, s, v) => [n(s, 2, c[1] + 12, v * 0.6), n(s + 2, 1.9, c[2] + 12, v * 0.55)] },
];

/** One fat clap: three claps stacked, a few milliseconds apart, a little apart in pitch. */
const CLAP = (b: number, g: number): Note[] => [[0, 0], [0.012, -3], [0.027, 4]].map(([d, p]) => n(b + d!, 0.3, 60 + p!, g));

/**
 * The horn's theme, four bars that ride whatever chord is under them, so it fits the walk, the swell and the major:
 * up a fifth to the octave, a step back down, climbing again, and an open end on the fifth. [beat, length, note].
 */
const THEME: readonly ((c: Chord) => [number, number, number][])[] = [
  (c) => [[0, 1.5, c[0] + 12], [1.5, 0.5, c[2] + 12], [2, 2, c[0] + 24]],
  (c) => [[0, 1, c[2] + 12], [1, 1, c[1] + 12], [2, 2, c[0] + 12]],
  (c) => [[0, 1.5, c[0] + 12], [1.5, 0.5, c[1] + 12], [2, 1, c[2] + 12], [3, 1, c[0] + 24]],
  (c) => [[0, 2.5, c[2] + 12], [2.5, 0.5, c[1] + 12], [3, 1, c[2] + 12]],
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
  // a cut that opens out resolves home: its last chord is D major, under the overture ending
  if (at.some((c) => c.layer.music === "wide") && out.length) out[out.length - 1] = D;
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
  for (const [i, x] of src.set ?? []) p[i] = x;
  return p;
};

/** The whole score for a cut, as a project: its length is the cut's, plus a tail for the last chord to ring out. */
export function score(cut: Cut): Project {
  const { beats } = timeline(cut), at = cues(cut), slots = chords(cut, beats);
  const notes = Object.fromEntries(NAMES.map((k) => [k, [] as Note[]])) as Record<TrackName, Note[]>;
  const swell = at.find((c) => c.layer.music === "swell"), wide = at.find((c) => c.layer.music === "wide");
  const last = beats - cut.outro;
  // the horn comes in with the fourth layer, a quiet first telling in the minor, and is full by the Event
  const hornAt = at[Math.min(3, at.length - 1)]?.at ?? 0;
  // the wobble impacts start with the fourth layer too, and come twice as often from the sixth
  const impactAt = hornAt, denseAt = at[Math.min(5, at.length - 1)]?.at ?? hornAt;
  /** How loud the cut is at beat `b`: it rises slowly the whole way, climbs through the Studio, is full at the Event. */
  const level = (b: number) => {
    let v = 0.3 + 0.45 * (b / beats);
    if (swell && b >= swell.at) v += 0.25 * Math.min(1, (b - swell.at) / swell.layer.beats);
    if (b > last) v *= Math.max(0.35, 1 - (b - last) / (cut.outro * 1.6));
    return Math.min(1, v);
  };
  const end = Math.max(last, beats - 4);
  slots.forEach((c, i) => {
    const s = i * 4, v = level(s), open = !!wide && s >= wide.at, building = !!swell && s >= swell.at && s < swell.at + swell.layer.beats && !open;
    // the low end, from the first beat: the root held under it all until the impacts take it over
    if (s < impactAt) notes.wob.push(n(s, 3.95, c[0] - 24, 0.2 + 0.6 * (s / beats)));
    else if (open && s < end) notes.wob.push(n(s, 1.4, c[0] - 24, 1), n(s + 1.5, 0.9, c[0] - 24, 0.8), n(s + 2.5, 1.4, c[0] - 12, 0.9));
    else if (s < end) {
      // an impact on every 8 beats at first, every 4 later, every 2 in the build; between them the drone holds on
      const every = building ? 2 : s >= denseAt ? 4 : 8;
      for (let k = 0; k < 4; k += Math.min(4, every)) if ((s + k - impactAt) % every === 0) notes.pulse.push(n(s + k, 1.2, 26, v), n(s + k, 1.2, 33, v * 0.8));
      notes.wob.push(...(building ? [0, 1, 2, 3].map((k) => n(s + k, 0.95, c[0] - (k % 2 ? 12 : 24), 0.9)) : [n(s, 3.95, c[0] - 24, 0.9)]));
    }
    // the pad: the chord held, until the build takes the air over
    if (!building && !open) notes.air.push(...c.map((m) => n(s, 3.95, m, v * 0.55)));
    // the clap and hats: in with the impacts, half-time and sparse, then on two and four with sixteenth hats, then
    // half-time and huge at the drop; the build is the clap roll's (below), with the hats in eighths
    if (s >= impactAt && s < end) {
      if (open) {
        notes.clap.push(...CLAP(s + 2, 1));
        for (let k = 0; k < 16; k++) notes.hats.push(n(s + k / 4, 0.1, 76, v * (k % 4 === 2 ? 0.9 : k % 2 ? 0.4 : 0.6)));
      } else if (building) {
        for (let k = 0; k < 8; k++) if (!wide || s + k / 2 < wide.at - 2) notes.hats.push(n(s + k / 2, 0.1, 76, v * (k % 2 ? 0.8 : 0.45)));
      } else if (s >= denseAt) {
        notes.clap.push(...CLAP(s + 1, v), ...CLAP(s + 3, v));
        for (let k = 0; k < 16; k++) notes.hats.push(n(s + k / 4, 0.1, 76, v * (k % 4 === 2 ? 0.85 : k % 2 ? 0.3 : 0.5)));
      } else {
        notes.clap.push(...CLAP(s + 2, v * 0.75));
        for (let k = 0; k < 4; k++) notes.hats.push(n(s + k + 0.5, 0.1, 76, v * 0.5));
      }
    }
    // the pulse: one soft beat a bar at first, every beat later, louder as it goes
    for (let k = 0; k < 4; k++) if (k === 0 || s > beats * 0.3 || (k === 2 && s > beats * 0.15)) notes.pulse.push(n(s + k, 0.5, 33, v * (k ? 0.55 : 0.8) * (0.4 + 0.6 * (s / beats))));
    // each voice from the layer that brought it in
    VOICES.forEach((voice, k) => { const cue = at[k]; if (cue && s >= cue.at) for (const t of voice.tracks) notes[t].push(...voice.part(c, s, v)); });
    // the horn's theme, bar by bar over the chords, louder each time round; the last slot is the overture's, not the theme's
    if (s >= hornAt && s < end) {
      const bar = Math.floor((s - hornAt) / 4) % THEME.length, hv = Math.min(1, v * (open ? 1.1 : 0.75));
      notes.horn.push(...THEME[bar]!(c).map(([o, l, m]) => n(s + o, l * 0.97, m, hv)));
      // at the Event the high strings double the theme an octave up, the right a breath behind, as wide as it gets
      if (open) for (const [o, l, m] of THEME[bar]!(c)) { notes.highL.push(n(s + o, l * 0.97, m + 12, hv * 0.8)); notes.highR.push(n(s + o + 0.06, l * 0.95, m + 12, hv * 0.8)); }
    }
    // the high strings over the Studio: two lines, the left one moving, the right one held a sixteenth behind,
    // so the two sides never quite line up and the sound spreads wide
    if (building) {
      const hv = v * (0.55 + 0.35 * ((s - swell.at) / swell.layer.beats));
      notes.highL.push(n(s, 1.95, c[2] + 24, hv), n(s + 2, 1.95, c[0] + 36, hv * 0.9));
      notes.highR.push(n(s + 0.06, 3.85, c[1] + 24, hv * 0.85));
    }
    // the air over the Studio, on a cut that opens out: the chord spread wide with breath in it, the build
    if (building && wide) notes.air.push(...[c[0], c[2], c[1] + 12, c[0] + 24].map((m) => n(s, 3.97, m, 0.4 + 0.6 * ((s - swell.at) / swell.layer.beats))));
    // the Event: the minor turns major, the air becomes a wide pad over three octaves, the fanfare stabs on the one
    // and a triplet pickup into the next chord, and the big drums land on its first beat
    if (open && s < end) {
      notes.air.push(...[c[0] - 12, c[0], c[2], c[1] + 12, c[2] + 12, c[0] + 24].map((m) => n(s, 3.95, m, v * 0.75)));
      const stab = (b: number, l: number, g: number) => [c[0] + 12, c[1] + 12, c[2] + 12, c[0] + 24].map((m) => n(b, l, m, v * g));
      notes.brass.push(...stab(s, 0.6, 1), ...stab(s + 3, 0.22, 0.7), ...stab(s + 3 + 1 / 3, 0.22, 0.75), ...stab(s + 3 + 2 / 3, 0.22, 0.85));
      if (s === wide.at) notes.pulse.push(n(s, 1.5, 26, 1), n(s, 1.5, 33, 1));
    }
  });
  // the build: a clap roll in quarters, then eighths, sixteenths and thirty-seconds, rising in pitch and loudness,
  // that stops half a beat before the drop so it lands into a breath of air
  if (swell && wide) for (let b = swell.at; b < wide.at - 0.5;) {
    const f = (b - swell.at) / (wide.at - swell.at);
    notes.clap.push(n(b, 0.2, 60 + Math.round(f * 9), 0.35 + 0.65 * f));
    b += b < wide.at - 8 ? 1 : b < wide.at - 4 ? 0.5 : b < wide.at - 2 ? 0.25 : 0.125;
  }
  // the very end: one held D in the bells, as everything else lets go
  notes.bells.push(n(last + cut.outro - 2, 2, 74, 0.5));
  // the overture ending, on a cut that opens out: the whole brass on one held D major chord, the horn on the
  // tonic, the strings at the top of it either side, the wide pad, and the big drums under it
  if (wide) {
    notes.brass.push(...[38, 50, 54, 57, 62, 66, 69].map((m) => n(end, 3.9, m, 1)));
    notes.horn.push(n(end, 3.9, 62, 1));
    notes.highL.push(n(end, 3.9, 74, 0.85)); notes.highR.push(n(end + 0.06, 3.85, 78, 0.85));
    notes.air.push(...[38, 50, 57, 66, 69, 74].map((m) => n(end, 3.95, m, 0.8)));
    notes.pulse.push(n(end, 1.5, 26, 1), n(end, 1.5, 33, 1));
    notes.clap.push(...CLAP(end, 1));
  }
  // the build is on every track's level (these sounds barely follow velocity): a third at the start, climbing the
  // whole way, a step up through the Studio, all of it at the Event, eased back down under the end card
  const rise = (b: number) => {
    let g = 0.3 + 0.45 * Math.min(1, b / last);
    if (swell && b >= swell.at) g += 0.25 * Math.min(1, (b - swell.at) / swell.layer.beats);
    return Math.min(1, g) * (b > last ? Math.max(0.5, 1 - (b - last) / (cut.outro * 2)) : 1);
  };
  const marks = [...new Set([0, ...at.map((c) => c.at), ...(swell ? [swell.at + swell.layer.beats] : []), last, beats])].sort((a, b) => a - b);
  // the air's build: its filter opens from dull to bright and its wobble speeds up (a quarter, an eighth, a
  // sixteenth, a thirty-second) as the breath in it grows; at the drop it jumps to a slow, clean, half-note sway
  const build: Lane[] = swell && wide ? [
    { i: P.CUTOFF, pts: [[0, 0.3], [swell.at, 0.3], [wide.at - 0.01, 0.88], [wide.at, 0.6], [beats, 0.6]] },
    { i: P.NOISE, pts: [[0, 0], [swell.at, 0.45], [wide.at - 0.01, 0.75], [wide.at, 0.05], [beats, 0.05]] },
    { i: P.LFO_CUT, pts: [[0, 0], [swell.at, 0.25], [wide.at - 0.01, 0.45], [wide.at, 0.08], [beats, 0.08]] },
    { i: P.LFO_SYNC, pts: [[0, 3], [swell.at, 3], [wide.at - 8, 5], [wide.at - 4, 7], [wide.at - 1, 8], [wide.at - 0.01, 8], [wide.at, 2], [beats, 2]] },
    // a slight pitch riser on the air into the drop: up three semitones over the build's last two bars, home on the drop
    { i: LANE_BEND, pts: [[0, 0], [wide.at - 8, 0], [wide.at - 0.01, 3], [wide.at, 0], [beats, 0]] },
  ] : [];
  // the whooshes: white noise that sweeps up into each new section (filter opening, louder) and trails off after it
  // lands (filter closing, quieter): small into the dense impacts, bigger into the Studio, the biggest into the drop
  // with a quarter beat of silence before it lands. [beat it lands on, beats up, beats down, how loud]
  const WHOOSH: [number, number, number, number][] = [
    ...(denseAt > impactAt ? [[denseAt, 2, 2, 0.45] as [number, number, number, number]] : []),
    ...(swell && swell.at > 0 ? [[swell.at, 4, 3, 0.65] as [number, number, number, number]] : []),
    ...(wide ? [[wide.at, 8, 8, 1] as [number, number, number, number]] : []),
  ].sort((x, y) => x[0] - y[0]);
  const nGain: [number, number][] = [[0, 0]], nCut: [number, number][] = [[0, 0.25]];
  for (const [b, up, down, g] of WHOOSH) {
    notes.noise.push(n(b - up, up - 0.25, 12, 1), n(b, down, 12, 1));
    nGain.push([b - up, 0], [b - 0.26, SOURCES.noise.gain * g], [b - 0.25, 0], [b - 0.01, 0], [b, SOURCES.noise.gain * g], [b + down, 0]);
    nCut.push([b - up, 0.25], [b - 0.26, 0.95], [b, 0.95], [b + down, 0.2]);
  }
  // the wobble's moves, beat by beat: [beat, wobble depth, LFO division (3 = 1/4 ... 8 = 1/32)]; each a jump
  const depth: [number, number][] = [[0, 0]], div: [number, number][] = [[0, 3]], bend: [number, number][] = [[0, 0]];
  const chop: [number, number][] = [[0, 0]];
  const jump = (lane: [number, number][], b: number, x: number) => { lane.push([b, lane[lane.length - 1]![1]], [b, x]); };
  /** The glitch switches: the wobble's speed every half beat, round this pattern; drastic, never two the same. */
  const SWITCH = [5, 7, 4, 8, 6, 3, 7, 5];
  for (let b = impactAt; b < end; b += 0.5) {
    const open = !!wide && b >= wide.at, building = !!swell && b >= swell.at && b < swell.at + swell.layer.beats && !open, dense = b >= denseAt || open;
    const inBar = (b - impactAt) % 8, k = Math.round((b - impactAt) * 2);
    if (open) { jump(depth, b, 0.6); jump(div, b, b % 4 < 2 ? 6 : SWITCH[k % SWITCH.length]!); }
    else if (building) { jump(depth, b, 0.4 + 0.3 * ((b - swell.at) / swell.layer.beats)); jump(div, b, b % 1 === 0 ? 7 : 8); }
    else if (dense) { jump(depth, b, inBar % 4 < 0.1 ? 0.6 : 0.45); jump(div, b, SWITCH[k % SWITCH.length]!); }
    else { jump(depth, b, inBar < 2 ? 0.55 : inBar < 4 ? 0.3 : 0.06); jump(div, b, inBar < 1 ? 3 : inBar < 2 ? 5 : 7); }
    // each 8-beat phrase's end, once the impacts are dense: the bass dives an octave, the keys chop into stutters
    if (dense && !open && inBar === 7) { jump(bend, b, 0); bend.push([b + 0.5, -12]); jump(chop, b, 0.25); }
    else if (dense && !open && inBar === 7.5) { jump(chop, b, 0.125); }
    else if (inBar === 0 || (open && b === wide.at)) { jump(bend, b, 0); jump(chop, b, 0); }
    // the build's last two beats chop finer and finer into the drop, which lets go of it
    if (building && wide && b >= wide.at - 2) jump(chop, b, b >= wide.at - 0.5 ? 0.0625 : b >= wide.at - 1 ? 0.125 : 0.25);
  }
  jump(depth, end, 0); jump(chop, end, 0); jump(bend, end, 0);
  const extra: Partial<Record<TrackName, Lane[]>> = {
    air: build,
    noise: [{ i: P.CUTOFF, pts: nCut }],
    wob: [{ i: P.LFO_CUT, pts: depth }, { i: P.LFO_SYNC, pts: div }, { i: LANE_BEND, pts: bend }],
    arp: [{ i: LANE_STUTTER, pts: chop }],
    bells: [{ i: LANE_STUTTER, pts: chop }],
  };
  const base = demoProject();
  const tracks: TrackDoc[] = NAMES.map((name) => {
    const src = SOURCES[name], kit = src.kit ? KIT.find((k) => k.name === src.kit) : undefined;
    return {
      name, kind: kit ? "drum" : "synth", root: kit?.root ?? 60, params: paramsOf(name),
      notes: notes[name].filter((x) => x.s < beats).sort((a, b) => a.s - b.s || a.m - b.m),
      auto: [{ i: P.GAIN, pts: name === "noise" ? nGain : marks.map((b): [number, number] => [b, src.gain * rise(b)]) }, ...(extra[name] ?? [])], mute: false, solo: false,
    };
  });
  // a tail past the cut so the last chord rings out instead of the loop coming round
  const bars = Math.ceil(beats / 4) + 2;
  return { ...base, bpm: BPM, swing: 0, space: 0.62, squash: 0.15, bars, tracks };
}
