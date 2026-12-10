// The trailer's score (#7534): a Qollab Studio project made from a cut of the scene list (scenes.ts), played by the
// app's own sounds (src/sounds.ts, the drum kit in src/presets.ts) and rendered offline by its own engine
// (src/engine/offline.ts).
//
// Minimal dub, half-time, in D minor at the scene list's tempo: a cosmic pad and a few far-off stars on the title,
// then a kick heartbeat on the one, a rim on the three thrown into the tape delay, a deep sub, and two growls that
// sweep across the stereo field in opposite directions. It builds down, not up: each layer adds little and takes
// something away (PLAN says who plays where), while the sound gets deeper, wider and stranger: the growls sweep wider
// and faster, fold harder and dive in pitch at the end of phrases, and everything goes further into the delay. The
// wubs stay slow (one a bar at most, slower in the swell). At the player in the studio the drums fall away and only
// the growls, the sub and the pad drift; the Desert Gathering brings the beat back with the growls sweeping all over
// the room, and the end is the pad on D major with one star and the growls falling away into the space.
// Played loose: swing, every note a little off the grid. The last two beats of every sixteen the drums and sub drop
// out and the delay tails carry it.
// Every note is placed from the cut's cues, so a re-cut layer re-times the music.
//
// The engine plays 12 tracks (TRACKS in engine/params.ts), so every track here is one of those 12: a track that
// isn't sounds nothing.
import { LANE_BEND, P, TRACKS } from "../../engine/params.ts";
import { demoProject, KIT } from "../../presets.ts";
import type { Lane, Note, Project, TrackDoc } from "../../project.ts";
import { SOUNDS } from "../../sounds.ts";
import { MAX_CLIPS, TAKE_RATE, type Clip } from "../../take.ts";
import { BPM, cues, timeline, type Cut } from "./scenes.ts";

/** A chord: three notes around the middle of the keyboard. */
type Chord = readonly [number, number, number];
const Dm: Chord = [50, 53, 57], Bb: Chord = [46, 50, 53], Gm: Chord = [43, 46, 50], C: Chord = [48, 52, 55], D: Chord = [50, 54, 57];
/** Dub sits on one chord: two bars of D minor, a bar of Bb, a bar of G minor, eight beats each. */
const WALK: readonly Chord[] = [Dm, Dm, Bb, Gm];
/** The studio holds its breath on Bb and C, four beats each. */
const SWELL: readonly Chord[] = [Bb, C];

/** The tracks, one sound each. `sound` names one of src/sounds.ts; `kit` one of the drum kit's. */
const NAMES = ["kick", "rim", "sub", "growlL", "growlR", "dub", "cosmos", "stars", "bongo", "noise", "voice"] as const;
type TrackName = (typeof NAMES)[number];
if (NAMES.length > TRACKS) throw new Error(`trailer score: ${NAMES.length} tracks, the engine plays ${TRACKS}`);
const KICK = NAMES.indexOf("kick") + 1;
/** The growls' wub when it runs free, in the swell (LFO_SYNC 0): about one every seven seconds. */
const FREE_WUB = 0.14;
// Every part keeps to its own band (LOCUT and HICUT: 20 Hz * 2^(10 * x) from the bottom, the same from the top for
// 1 - x), so nothing sits on top of anything else: the sub alone under 190 Hz, the growls 160 Hz to 4 kHz, the
// pad, the stars and the stabs thinned to their tops, the rest left to the delay.
const SOURCES: Record<TrackName, { sound?: string; kit?: string; gain: number; pan?: number; send?: number; set?: [number, number][] }> = {
  kick: { kit: "Kick", gain: 0.78, send: 0, set: [[P.HICUT, 0.3]] },
  // the rim: a clap tuned up and tight, thrown into the tape delay (its send jumps for the throws, SEND below)
  rim: { kit: "Clap", gain: 0.3, pan: 0.05, send: 0.7, set: [[P.LOCUT, 0.35]] },
  // the sub: a sine an octave down through the ladder, nothing above 190 Hz, ducking under the kick
  sub: { sound: "Sub", gain: 0.62, set: [[P.HICUT, 0.68], [P.DUCK_FROM, KICK], [P.DUCK, 0.55]] },
  // the growls: both through the vowel filter, so they talk, with high resonance, hard drive and a wavefolder for
  // grit; their LFOs slow (a bar a wub at most) sweep the vowel "oo" to "ah"; swept left and right by PAN lanes in
  // opposite directions, folding harder as the cut goes on, the low end left to the sub
  growlL: { sound: "Wobble bass", gain: 0.3, send: 0.35, set: [[P.FILTER, 2], [P.LFO_SYNC, 1], [P.LFO_RATE, FREE_WUB], [P.LFO_RETRIG, 0], [P.LFO_SHAPE, 0], [P.LFO_CUT, 0.2], [P.RES, 0.7], [P.CUTOFF, 0.42], [P.DRIVE, 0.75], [P.SUB, 0], [P.LOCUT, 0.3], [P.HICUT, 0.22], [P.DUCK_FROM, KICK], [P.DUCK, 0.3]] },
  growlR: { sound: "Talking growl", gain: 0.26, send: 0.4, set: [[P.LFO_SYNC, 1], [P.LFO_RATE, FREE_WUB], [P.LFO_RETRIG, 0], [P.LFO_SHAPE, 0], [P.LFO_CUT, 0.35], [P.RES, 0.78], [P.DRIVE, 0.9], [P.SUB, 0], [P.LOCUT, 0.35], [P.HICUT, 0.18], [P.DUCK_FROM, KICK], [P.DUCK, 0.3]] },
  // the dub chord: one short stab now and then, a thin mid band, all of it in the delay
  dub: { sound: "Dub chord", gain: 0.3, pan: -0.15, send: 1, set: [[P.LOCUT, 0.42], [P.HICUT, 0.3]] },
  // the cosmos: a flanged pad, held, high up and thin, its top end opening slowly
  cosmos: { sound: "Jet pad", gain: 0.42, send: 0.8, set: [[P.LOCUT, 0.45]] },
  // the stars: single bell notes, far apart, each somewhere else in the field
  stars: { sound: "Tine piano", gain: 0.3, send: 0.95, set: [[P.LOCUT, 0.55]] },
  // hand drums, a little left, in the room
  bongo: { kit: "Tom", gain: 0.3, pan: -0.35, send: 0.6, set: [[P.LOCUT, 0.38]] },
  // white noise: an oscillator too low to hear under a full noise source, swept by the whooshes (WHOOSH below)
  noise: { sound: "Supersaw pad", gain: 0.24, send: 0.85, set: [[P.NOISE, 1], [P.NOISE_TONE, 1], [P.SUPER, 0], [P.LOCUT, 0.3], [P.LFO_CUT, 0], [P.CUTOFF, 0.3]] },
  // the cut-up voice rides here, as clips, deep in the delay
  voice: { sound: "Supersaw pad", gain: 0.5, send: 0.9, set: [[P.LOCUT, 0.4]] },
};

/**
 * Who plays where, by the layer's place in the cut (0 the first layer it reaches, 1 the next...): not everything
 * plays all the time. Before the first layer (the title) only the cosmos and the stars play; under the end card only
 * the cosmos, one star and the growls falling away.
 */
const PLAN: Record<Exclude<TrackName, "noise" | "voice">, readonly number[]> = {
  cosmos: [0, 1, 2, 3, 4, 7, 8],
  stars: [0, 1, 2, 4, 7, 8],
  sub: [1, 2, 3, 4, 5, 6, 7, 8],
  kick: [1, 2, 3, 4, 5, 6, 8],
  rim: [2, 3, 4, 5, 6, 8],
  growlL: [3, 4, 5, 6, 7, 8],
  growlR: [5, 6, 7, 8],
  dub: [4, 5, 8],
  bongo: [6, 8],
};

const n = (s: number, l: number, m: number, v: number): Note => ({ s, l, m, v: Math.min(1, Math.max(0.05, v)) });
/** A chord's root down low, never under the D that roots the key (so the sub stays a sub, not a rumble). */
const low = (c: Chord) => (c[0] - 24 < 26 ? c[0] - 12 : c[0] - 24);
/** The stars' notes: D minor pentatonic, high. */
const STARS = [74, 77, 79, 81, 84, 86, 89, 93];

/** The hand drums, bar `bar` from beat `s`: a few hits, every other bar almost nothing. [beat, high?, how loud]. */
const BONGO_BARS: readonly (readonly [number, boolean, number][])[] = [
  [[0.5, true, 0.5], [1.5, false, 0.7], [3.25, false, 0.35], [3.5, false, 0.55]],
  [[1.5, false, 0.6]],
  [[0.5, true, 0.45], [1.5, false, 0.7], [2.75, true, 0.3], [3 + 2 / 3, true, 0.45]],
  [[3.5, true, 0.45]],
];
const BONGO = (s: number, bar: number, v: number): Note[] => BONGO_BARS[bar % BONGO_BARS.length]!.map(([o, hi, g]) => n(s + o, 0.2, hi ? 74 : 69, v * g));

/**
 * The voice: a lead sung through the vowel filter (its cutoff sweeps the vowel), recorded as audio on its own
 * (voiceTake, below) and then cut up and laid back in on a track (chops, in score), the way a producer chops a
 * vocal. One note a beat, [note, vowel at the start, vowel at the end]: only D and A, which sit in D minor and the
 * swell's chords but Bb, where only the Ds are used.
 */
const SUNG: readonly [number, number, number][] = [[62, 0.2, 0.7], [69, 0.7, 0.3], [74, 0.3, 0.8], [62, 0.8, 0.25], [69, 0.25, 0.75], [74, 0.6, 0.2], [69, 0.3, 0.7], [62, 0.7, 0.35]];
/** The voice's take: its id, and its length in frames at TAKE_RATE (the sung beats and one more for the tail). */
export const VOICE_ID = "quantumvoice1";
export const VOICE_FRAMES = Math.round((SUNG.length + 1) * (60 / BPM) * TAKE_RATE);
const VOICE_BEAT = (60 / BPM) * TAKE_RATE;

/** The voice on its own, as a project to record: one track, the sung line with its vowels moving and a slow vibrato. */
export function voiceTake(): Project {
  const p = SOUNDS.find((x) => x.name === "Poly brass")!.params.slice();
  for (const [i, x] of [[P.FILTER, 2], [P.RES, 0.55], [P.CUTOFF, 0.4], [P.LFO_RATE, 5.4], [P.LFO_PITCH, 0.18], [P.GLIDE, 0.06], [P.GAIN, 0.6], [P.SEND, 0.35], [P.PAN, 0]] as const) p[i] = x;
  const cut: [number, number][] = SUNG.flatMap(([, a, b], k): [number, number][] => [[k, a], [k + 0.9, b]]);
  const track: TrackDoc = {
    name: "voice", kind: "synth", root: 60, params: p, mute: false, solo: false,
    notes: SUNG.map(([m], k) => n(k, 0.96, m, 0.9)),
    auto: [{ i: P.CUTOFF, pts: cut }],
  };
  return { ...demoProject(), bpm: BPM, swing: 0, space: 0.4, squash: 0, bars: Math.ceil((SUNG.length + 1) / 4), tracks: [track] };
}
/** A piece of the voice: `len` beats of it from sung beat `from` (plus `into` beats into that beat), laid at `beat`. */
const slice = (beat: number, from: number, len: number, into = 0): Clip => ({ id: VOICE_ID, beat, frames: VOICE_FRAMES, from: Math.round((from + into) * VOICE_BEAT), to: Math.round((from + into + len) * VOICE_BEAT) });
/** The sung beats on D (fit every chord) and on A (not over Bb). */
const ON_D = [0, 2, 3, 5, 7], ON_A = [1, 4, 6];

/** The same number every time for the same inputs, 0 to 1: where a star falls, how loose a note is. */
const jit = (k: number, salt: number) => { const x = Math.sin(k * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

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
  const { beats } = timeline(cut), at = cues(cut);
  const notes = Object.fromEntries(NAMES.map((k) => [k, [] as Note[]])) as Record<TrackName, Note[]>;
  const swell = at.find((c) => c.layer.music === "swell"), wide = at.find((c) => c.layer.music === "wide");
  const last = beats - cut.outro, end = Math.max(last, beats - 4);
  /** Which layer of the cut beat `b` is in (-1 on the title), and how far through it (0 to 1). */
  const layerAt = (b: number) => at.findLastIndex((c) => b >= c.at);
  const through = (b: number) => {
    const i = layerAt(b), from = at[i]?.at ?? 0, to = at[i + 1]?.at ?? end;
    return Math.min(1, Math.max(0, (b - from) / Math.max(1, to - from)));
  };
  /** How far down the cut has gone, 0 at the title to 1 at the end: what makes it deeper, wider and stranger. */
  const depth = (b: number) => Math.min(1, Math.max(0, b / end));
  const plays = (name: keyof typeof PLAN, b: number) => b < end && (PLAN[name] as readonly number[]).includes(layerAt(b));
  const inSwell = (b: number) => !!swell && b >= swell.at && b < swell.at + swell.layer.beats && !(wide && b >= wide.at);
  const isWide = (b: number) => !!wide && b >= wide.at;
  const chordAt = (b: number): Chord => {
    if (b >= end) return D;
    if (inSwell(b)) return SWELL[Math.floor((b - swell!.at) / 4) % SWELL.length]!;
    if (isWide(b)) return [Dm, Bb, Dm][Math.floor((b - wide!.at) / 4)] ?? Dm;
    return WALK[Math.floor(b / 8) % WALK.length]!;
  };

  for (let s = 0; s < end; s += 4) {
    const c = chordAt(s), bar = s / 4, d = depth(s);
    // the cosmos: three open notes held two bars (a bar at the Event, where the chords move faster), over the title
    // before anything else; wider at the Event
    if ((s < (at[0]?.at ?? 0) || plays("cosmos", s)) && (s % 8 === 0 || isWide(s))) {
      const voicing = isWide(s) ? [c[0], c[2], c[1] + 12, c[0] + 24] : [c[0], c[2], c[1] + 12];
      notes.cosmos.push(...voicing.map((m) => n(s, isWide(s) ? 3.95 : 7.9, m, 0.6)));
    }
    // the stars: one every other bar, somewhere in it, high, never on the grid, the delay doing the rest
    if ((s < (at[0]?.at ?? 0) || plays("stars", s)) && bar % 2 === 0) {
      notes.stars.push(n(s + Math.floor(jit(bar, 11) * 8) / 2, 1.5, STARS[Math.floor(jit(bar, 5) * STARS.length)]!, 0.5));
    }
    // the kick: a heartbeat on the one, half-time; every fourth bar a skip on the and of two; the swell has none
    if (plays("kick", s)) {
      notes.kick.push(n(s, 0.9, 33, 0.9));
      if (bar % 4 === 3) notes.kick.push(n(s + 1.5, 0.6, 33, 0.55));
      if (isWide(s) && s === wide!.at) notes.kick.push(n(s, 1.5, 26, 1));
    }
    // the rim on the three: every other bar, every bar only at the Event; the delay fills the bar between
    if (plays("rim", s) && (isWide(s) || bar % 2 === 1)) notes.rim.push(n(s + 2, 0.25, 66, 0.8));
    // the sub: held at first, then a slow dub line (the one, the three), always the root
    if (plays("sub", s)) {
      const r = low(c);
      if (layerAt(s) < 3 || inSwell(s)) notes.sub.push(n(s, 3.9, r, 0.8));
      else notes.sub.push(n(s, 1.6, r, 0.9), n(s + 2.5, 1.3, bar % 2 ? r + 7 : r, 0.8));
    }
    // the growls: call and answer across the field, each two bars on and two off, together in the swell and at the Event
    const half = Math.floor(bar / 2) % 2;
    if (plays("growlL", s) && (half === 0 || inSwell(s) || isWide(s) || !plays("growlR", s))) notes.growlL.push(n(s, 3.9, c[0] - 12, 0.85));
    if (plays("growlR", s) && (half === 1 || inSwell(s) || isWide(s))) notes.growlR.push(n(s, 3.9, c[0] - 12 + (inSwell(s) ? 7 : 0), 0.85));
    // the dub chord: one stab every four bars on the and of two, the delay answering it the whole way
    if (plays("dub", s) && bar % 4 === 0) notes.dub.push(...[c[0] + 12, c[1] + 12, c[2] + 12].map((m) => n(s + 1.5, 0.3, m, 0.75)));
    // hand drums, from the pedal, every other bar
    if (plays("bongo", s) && bar % 2 === 0) notes.bongo.push(...BONGO(s, bar / 2, 0.6 + 0.3 * d));
  }

  // the end: one held D major in the cosmos, one star, a last kick and sub, and the growls falling away (bend below)
  notes.cosmos.push(...[38, 50, 57, 62, 66, 69].map((m) => n(end, 3.95, m, 0.7)));
  notes.stars.push(n(end + 1.5, 2.4, 86, 0.5));
  notes.kick.push(n(end, 1.5, 26, 0.9));
  notes.sub.push(n(end, 3, 26, 0.8));
  if (wide) { notes.growlL.push(n(end, 3.5, 38, 0.8)); notes.growlR.push(n(end, 3.5, 45, 0.8)); }

  // the breath: the last two beats of every sixteen from the third layer (not in the swell or at the Event) the drums,
  // the sub and the hand drums stop, and the delay tails carry it; the rim before each gap is thrown into the delay
  const throws: number[] = [];
  const DROP: readonly TrackName[] = ["kick", "rim", "sub", "bongo"];
  for (let w = (at[2]?.at ?? end) + 14; w + 2 <= end; w += 16) {
    if (inSwell(w) || inSwell(w + 1.9) || isWide(w + 1.9)) continue;
    for (const name of DROP) notes[name] = notes[name].flatMap((x) => x.s >= w && x.s < w + 2 ? [] : x.s < w && x.s + x.l > w ? [{ ...x, l: w - x.s }] : [x]);
    throws.push(w - 2);
  }

  // the cut-up voice, from the pedal on: one short phrase every sixteen beats, in triplets, then a long sung beat;
  // in the swell one long beat, alone, every eight; at the Event the whole line once through; on Bb only the pieces on D
  const pedalAt = at.find((c) => /pedal/i.test(c.layer.name))?.at;
  const pick = (b: number, k: number) => { const on = chordAt(b) === Bb ? ON_D : [...ON_D, ...ON_A]; return on[k % on.length]!; };
  const chops: Clip[] = [];
  if (pedalAt !== undefined) for (let b = pedalAt, r = 0; b + 8 <= end; b += 8, r++) {
    if (isWide(b)) { if (b === wide!.at) chops.push(slice(b + 2, 0, SUNG.length)); break; }
    if (inSwell(b)) { chops.push(slice(b + 4.5, pick(b + 4, r), 1.5)); continue; }
    if (r % 2) continue;
    const x = pick(b + 4, r);
    chops.push(slice(b + 4.5, x, 1 / 3), slice(b + 4.5 + 1 / 3, x, 1 / 3), slice(b + 5.5, pick(b + 5, r + 1), 1.2));
  }
  if (chops.length > MAX_CLIPS) throw new Error(`trailer score: ${chops.length} voice pieces, a track holds ${MAX_CLIPS}`);

  // the whooshes: white noise that sweeps up into a section and trails off after it lands: into the second growl,
  // into the swell, the longest into the Event. [beat it lands on, beats up, beats down, how loud]
  const growlRAt = at[PLAN.growlR[0]!]?.at;
  const WHOOSH = ([
    growlRAt !== undefined && growlRAt > 4 ? [growlRAt, 4, 4, 0.5] : undefined,
    swell && swell.at > 4 ? [swell.at, 6, 4, 0.7] : undefined,
    wide ? [wide.at, 8, 8, 1] : undefined,
  ].filter((x): x is number[] => !!x) as [number, number, number, number][]).sort((x, y) => x[0] - y[0]);
  const nGain: [number, number][] = [[0, 0]], nCut: [number, number][] = [[0, 0.25]];
  for (const [b, up, down, g] of WHOOSH) {
    notes.noise.push(n(b - up, up - 0.25, 12, 1), n(b, down, 12, 1));
    nGain.push([b - up, 0], [b - 0.26, SOURCES.noise.gain * g], [b - 0.25, 0], [b - 0.01, 0], [b, SOURCES.noise.gain * g], [b + down, 0]);
    nCut.push([b - up, 0.25], [b - 0.26, 0.95], [b, 0.95], [b + down, 0.2]);
  }

  const jump = (lane: [number, number][], b: number, x: number) => { lane.push([b, lane[lane.length - 1]![1]], [b, x]); };
  // the growls' sweep: across the field and back, the left one starting left, the right one starting right, slowly
  // (sixteen beats a round trip), wider every layer; faster in the swell (eight) and at the Event they cross on
  // different clocks (eight and six), as wide as it goes, so they go all over
  const panL: [number, number][] = [], panR: [number, number][] = [];
  const growlDepth: [number, number][] = [[0, 0.12]], growlRate: [number, number][] = [[0, 1]], fold: [number, number][] = [[0, 0]];
  const sendL: [number, number][] = [], sendR: [number, number][] = [];
  for (let b = 0, phL = 0, phR = 0; b <= beats; b += 0.5) {
    const w = 0.3 + 0.7 * depth(b), wl = isWide(b) ? 8 : inSwell(b) ? 8 : 16, wr = isWide(b) ? 6 : wl;
    panL.push([b, -w * Math.cos(phL)]); panR.push([b, w * Math.cos(phR)]);
    phL += (Math.PI * 2 * 0.5) / wl; phR += (Math.PI * 2 * 0.5) / wr;
    // the wub: one a bar, deeper across each layer; in the swell slower still (a wub every two bars, free-running)
    // and deepest; at the Event back to a bar
    if (b % 4 === 0) {
      const f = through(b), dd = inSwell(b) ? 0.55 : isWide(b) ? 0.5 : 0.15 + 0.3 * f + 0.1 * depth(b);
      growlDepth.push([b, dd]);
      if (b % 8 === 0) jump(growlRate, b, inSwell(b) ? 0 : 1);
      // the fold: some grit from the start, harder down the cut, the most in the swell
      fold.push([b, inSwell(b) ? 0.7 : 0.2 + 0.45 * depth(b)]);
      sendL.push([b, Math.min(0.85, SOURCES.growlL.send! + 0.45 * depth(b))]); sendR.push([b, Math.min(0.9, SOURCES.growlR.send! + 0.45 * depth(b))]);
    }
  }
  // the dives: from the pedal, the growl that is playing bends down an octave over the last beat of every sixteen, and
  // snaps back on the next; in the swell both sink slowly a fifth across it; at the end both fall away two octaves
  const bendL: [number, number][] = [[0, 0]], bendR: [number, number][] = [[0, 0]];
  if (pedalAt !== undefined) for (let w = pedalAt + 15; w + 1 <= end; w += 16) {
    if (inSwell(w)) continue;
    const lane = Math.floor((w - pedalAt) / 16) % 2 ? bendR : bendL;
    lane.push([w, 0], [w + 0.95, -12], [w + 1, 0]);
  }
  if (swell) for (const lane of [bendL, bendR]) lane.push([swell.at, 0], [swell.at + swell.layer.beats - 0.5, -7], [swell.at + swell.layer.beats, 0]);
  for (const lane of [bendL, bendR]) { lane.sort((p, q) => p[0] - q[0]); lane.push([end, 0], [end + 3.5, -12]); }

  // the rim's throws: its send jumps all the way for the hit before each breath, and the delay takes it away
  const rimSend: [number, number][] = [[0, SOURCES.rim.send!]];
  for (const t of throws.filter((t) => t + 2 > 0)) rimSend.push([t + 1.9, SOURCES.rim.send!], [t + 1.95, 1], [t + 2.6, 1], [t + 2.65, SOURCES.rim.send!]);
  // the stars: each one somewhere else, left or right, a little further out each time
  const starPan: [number, number][] = [[0, 0]];
  notes.stars.sort((a, b) => a.s - b.s).forEach((x, k) => jump(starPan, Math.max(0, x.s - 0.06), (k % 2 ? 1 : -1) * (0.3 + 0.6 * jit(k, 9)) * (0.5 + 0.5 * depth(x.s))));
  // the cosmos's top: closed, opening slowly the whole way down, and wide open at the Event
  const cosmosTop: [number, number][] = [[0, 0.4], [end, 0.05], [beats, 0.1]];
  // the voice's place: each phrase somewhere else in the field
  const voicePan: [number, number][] = [[0, 0]];
  chops.forEach((c, k) => jump(voicePan, Math.max(0, c.beat - 0.05), (k % 3 - 1) * 0.6));

  // every track's level: nearly level the whole way (it builds down, not up), eased back under the end card
  const rise = (b: number) => (0.82 + 0.18 * Math.min(1, b / last)) * (b > last ? Math.max(0.5, 1 - (b - last) / (cut.outro * 2)) : 1);
  const marks = [...new Set([0, ...at.map((c) => c.at), last, beats])].sort((a, b) => a - b);

  // played by hands, not a grid: every note a little early or late (drums a little, the rest more) and a little
  // louder or softer, always the same way for the same note
  const loose = (name: TrackName, xs: Note[]) => {
    if (name === "noise") return xs;
    const drum = !!SOURCES[name].kit, by = drum ? 0.012 : 0.025;
    return xs.map((x, k) => ({ ...x, s: Math.max(0, x.s + (jit(k, x.m) - 0.5) * 2 * by), v: Math.min(1, Math.max(0.05, x.v * (0.86 + 0.2 * jit(k, x.m + 7)))) }));
  };
  const extra: Partial<Record<TrackName, Lane[]>> = {
    noise: [{ i: P.CUTOFF, pts: nCut }],
    growlL: [{ i: P.PAN, pts: panL }, { i: P.LFO_CUT, pts: growlDepth }, { i: P.LFO_SYNC, pts: growlRate }, { i: P.FOLD, pts: fold }, { i: P.SEND, pts: sendL }, { i: LANE_BEND, pts: bendL }],
    growlR: [{ i: P.PAN, pts: panR }, { i: P.LFO_CUT, pts: growlDepth.map(([b, x]): [number, number] => [b, Math.min(1, x * 1.2)]) }, { i: P.LFO_SYNC, pts: growlRate }, { i: P.FOLD, pts: fold }, { i: P.SEND, pts: sendR }, { i: LANE_BEND, pts: bendR }],
    rim: [{ i: P.SEND, pts: rimSend }],
    stars: [{ i: P.PAN, pts: starPan }],
    cosmos: [{ i: P.HICUT, pts: cosmosTop }],
    voice: [{ i: P.PAN, pts: voicePan }],
  };
  const base = demoProject();
  const tracks: TrackDoc[] = NAMES.map((name) => {
    const src = SOURCES[name], kit = src.kit ? KIT.find((k) => k.name === src.kit) : undefined;
    return {
      name, kind: kit ? "drum" : "synth", root: kit?.root ?? 60, params: paramsOf(name),
      notes: loose(name, notes[name].filter((x) => x.s < beats)).sort((a, b) => a.s - b.s || a.m - b.m),
      auto: [{ i: P.GAIN, pts: name === "noise" ? nGain : marks.map((b): [number, number] => [b, src.gain * rise(b)]) }, ...(extra[name] ?? [])], mute: false, solo: false,
      ...(name === "voice" && chops.length ? { clips: chops.sort((a, b) => a.beat - b.beat) } : {}),
    };
  });
  // a tail past the cut so the last chord rings out; a little swing so the groove sits back; deep in the space
  const bars = Math.ceil(beats / 4) + 2;
  return { ...base, bpm: BPM, swing: 0.18, space: 0.9, squash: 0.1, bars, tracks };
}
