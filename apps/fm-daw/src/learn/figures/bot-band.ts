// `bot-jam`'s band (the Tour's "Wait, is that your robot?", #7509), with no page in it, so the worker that renders the
// loops (bot-jam-worker.ts) and the figure share it: the seats, the grooves by id, your pads, the band's project (the
// demo beat with a drum-machine groove on its drums) and one seat of it rendered by the desk's own engine.
import { Bad, int, obj, oneOf, type Guard, type Of } from "@rustybuns/util/guard";
import { GROOVES, LANES, laneNotes, type Groove } from "../../drums.ts";
import { TsEngine } from "../../engine/engine.ts";
import { renderProject } from "../../engine/offline.ts";
import { demoProject } from "../../presets.ts";
import { loopBeats, type Note, type Project } from "../../project.ts";

export const SEATS = [
  { id: "robot", words: "Robot" },
  { id: "friend", words: "Friend" },
  { id: "you", words: "You" },
] as const;
export type SeatId = (typeof SEATS)[number]["id"];

/** Each groove in drums.ts by a short id, in the order the desk lists them. */
export const GROOVE_IDS = ["liquid", "late", "half", "break", "steppers", "floor"] as const;
export type GrooveId = (typeof GROOVE_IDS)[number];
export const grooveOf = (id: GrooveId): Groove => GROOVES[GROOVE_IDS.indexOf(id)] ?? GROOVES[0]!;

/** The loop: two bars of four beats. */
export const BARS = 2;
/** Your five pads: A minor pentatonic from A3 (MIDI numbers). */
export const PADS = [
  { m: 57, words: "A" }, { m: 60, words: "C" }, { m: 62, words: "D" }, { m: 64, words: "E" }, { m: 67, words: "G" },
] as const;
/** The bass track in the demo beat (presets.ts KIT): after the five drum lanes. */
export const BASS = LANES;
/** A loose phrase, as a person taps it: near the eighths, never on them (beats, pads). */
export const DEMO: readonly Note[] = [
  [0.07, 0], [0.62, 1], [1.13, 2], [1.42, 3], [2.08, 4], [2.91, 3], [3.55, 1], [4.04, 0], [4.6, 2], [5.12, 3], [6.06, 4], [6.58, 3], [7.1, 1],
].map(([s, i]) => ({ s: s!, l: 0.5, m: PADS[i!]!.m, v: 0.9 }));

/** The band's project: the demo beat at two bars, the groove on its drums, no reverb (so the loop seams cleanly). */
export function bandProject(g: Groove): Project {
  const base = demoProject();
  const groove = GROOVES.includes(g) ? g : GROOVES[0]!;
  let lane = 0;
  const tracks = base.tracks.map((t) => (t.kind === "drum" && lane < LANES ? { ...t, notes: laneNotes(groove, lane++, BARS, t.root) } : t));
  return { ...base, bars: BARS, bpm: groove.bpm, swing: groove.swing, space: 0, tracks };
}

/** One seat of the band, one loop of it, rendered by the desk's engine: interleaved stereo at `sr`. */
export function bakeSeat(p: Project, seat: "robot" | "friend", sr: number): Float32Array {
  const heard = (i: number) => (seat === "robot" ? i < LANES : i === BASS);
  const solo = { ...p, tracks: p.tracks.map((t, i) => ({ ...t, solo: false, mute: !heard(i) })) };
  return renderProject(new TsEngine(sr), solo, sr, (loopBeats(p) * 60) / p.bpm, 0.5);
}

/** How far each note starts from the nearest `grid` line, in beats, on average (0 with no notes). */
export function offGrid(notes: readonly Note[], grid: number): number {
  if (!notes.length) return 0;
  return notes.reduce((s, n) => s + Math.abs(n.s - Math.round(n.s / grid) * grid), 0) / notes.length;
}

/** The figure asks the worker for a groove's two loops at the sound's rate. */
export const BotAsk = obj({ id: int(0, Number.MAX_SAFE_INTEGER), groove: oneOf(GROOVE_IDS), rate: int(8000, 192000) });
export type BotAsk = Of<typeof BotAsk>;
const samples: Guard<Float32Array<ArrayBuffer>> = (v) => {
  if (!(v instanceof Float32Array)) throw new Bad("samples, as a Float32Array");
  return new Float32Array(v);
};
/** The worker's answer: the robot's loop and the friend's, each interleaved stereo. */
export const BotReply = obj({ id: int(0, Number.MAX_SAFE_INTEGER), groove: oneOf(GROOVE_IDS), robot: samples, friend: samples });
export type BotReply = Of<typeof BotReply>;

/** Both loops of a groove, as the worker sends them. */
export function bakeBand(ask: BotAsk): BotReply {
  const p = bandProject(grooveOf(ask.groove)), copy = (a: Float32Array) => new Float32Array(a);
  return { id: ask.id, groove: ask.groove, robot: copy(bakeSeat(p, "robot", ask.rate)), friend: copy(bakeSeat(p, "friend", ask.rate)) };
}
