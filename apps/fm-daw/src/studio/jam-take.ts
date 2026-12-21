// Jam and Record in the jam room: one room, QDAW always running behind it. Jam is the default: play, nothing to set up.
// The room keeps a rolling tape of every note anyone plays (yours and the live line's, each on the shared clock), so
// Keep that lands what was just played as a take even with Record off. Record marks a start (after a bar's count-in)
// and Stop lands everything played since. Either way the take goes into the sesh's groove, the project QDAW opens,
// on the track each player sat at. No DOM: the page feeds it and the tests drive it.
import { BEATS_PER_BAR, MAX_BARS, apply, loopBeats, type Lane, type Note, type Op, type Project } from "../project.ts";
import { MAX_CLIPS, clipsOf, type Clip } from "../take.ts";

/**
 * How far back the tape reaches. Notes, not audio: a held note is about 80 bytes, so even a busy room (a note every
 * 12 ms for 5 minutes, TAPE_NOTES) stays near 2 MB. Five minutes of a player's input as audio at TAKE_RATE would be
 * 14 MB each, which is why guitars and mics keep R's one-loop take instead.
 */
export const TAPE_MINUTES = 5;
/** The most notes the tape holds; past it the oldest go. */
export const TAPE_NOTES = 24_000;
/** The most notes one track's op carries, so it stays under the socket's 256 KB message (about 37 bytes a note). */
export const NOTE_CAP = 5_000;
/** The shortest note a take writes, in beats: a tap that let go at once still sounds. */
const MIN_LEN = 1 / 16;
/** Count-in before Record's first bar: one bar of clicks. */
export const COUNT_IN = BEATS_PER_BAR;

/**
 * A note someone played, `on` to `off` in beats on the shared clock; `off` null while it's held. `who`: peer, 0 you.
 * `kept`: it's in a take already (a Keep or a Record, here or by someone else), so no later one lands it twice.
 */
export interface Hit { who: number; track: number; midi: number; vel: number; on: number; off: number | null; kept?: true }

/** The rolling tape: every note heard in the room, oldest first, back TAPE_MINUTES. */
export class NoteTape {
  hits: Hit[] = [];
  down(who: number, track: number, midi: number, vel: number, beat: number) {
    this.hits.push({ who, track, midi, vel, on: beat, off: null });
    if (this.hits.length > TAPE_NOTES) this.hits.splice(0, this.hits.length - TAPE_NOTES);
  }
  up(who: number, track: number, midi: number, beat: number) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (h.who === who && h.track === track && h.midi === midi && h.off === null) { h.off = Math.max(beat, h.on); return; }
    }
  }
  /** Lets go of notes that ended more than TAPE_MINUTES ago at `bpm`. */
  trim(beat: number, bpm: number) {
    const keep = beat - TAPE_MINUTES * bpm; // minutes × beats a minute
    let n = 0;
    while (n < this.hits.length && (this.hits[n].off ?? Infinity) < keep) n++;
    if (n) this.hits.splice(0, n);
  }
  /** The notes started from `from` up to `to` that no take has yet: what Jam played before a Record is still there to keep. */
  between(from: number, to: number): Hit[] { return this.hits.filter((h) => !h.kept && h.on >= from && h.on < to); }
  /** The notes started from `from` up to `to` are in a take now. */
  land(from: number, to: number) { for (const h of this.hits) if (h.on >= from && h.on < to) h.kept = true; }
}

/** Record's first beat: the bar after a whole bar's count-in from `beat`. */
export const recordStart = (beat: number) => Math.ceil((beat + COUNT_IN) / BEATS_PER_BAR) * BEATS_PER_BAR;

/** What landing a take does to the sesh: the ops, in order, and what it made. */
export interface Landed { ops: Op[]; tracks: number[]; notes: number; bars: number; grew: boolean }

const tileNotes = (notes: readonly Note[], L: number, k: number): Note[] => Array.from({ length: k }, (_, i) => notes.map((n) => ({ ...n, s: n.s + i * L }))).flat();
const tileLanes = (lanes: readonly Lane[], L: number, k: number): Lane[] =>
  lanes.map((l) => ({ i: l.i, pts: Array.from({ length: k }, (_, i) => l.pts.map(([b, v]): [number, number] => [b + i * L, v])).flat() }));
const tileClips = (clips: readonly Clip[], L: number, k: number): Clip[] => Array.from({ length: k }, (_, i) => clips.map((c) => ({ ...c, beat: c.beat + i * L }))).flat().slice(0, MAX_CLIPS);

/**
 * The ops that land `hits` (played up to beat `to`) in the sesh, as QDAW would have recorded them: each note on the
 * track it was played on, over that track's own notes. The take starts at the top of the loop it began in, so it sits
 * where the groove was. A take longer than the loop grows the loop to whole copies of it (up to MAX_BARS, keeping the
 * newest), and every track's notes, moves and clips repeat into the new length, so the groove sounds as it did. Song
 * mode is left first (its notes stay where they are). A string says why nothing lands.
 */
export function takeOps(p0: Project, hits: readonly Hit[], to: number): Landed | string {
  const played = hits.filter((h) => p0.tracks[h.track] && h.on < to);
  if (!played.length) return "Nothing played yet to keep";
  const ops: Op[] = [];
  let p = p0;
  const step = (op: Op) => { ops.push(op); p = apply(p, op); };
  if (p.song) step({ t: "song", chain: null });
  const L = loopBeats(p), bars0 = p.bars;
  const end = Math.min(to, Math.max(...played.map((h) => h.off ?? to)));
  let start = Math.floor(Math.min(...played.map((h) => h.on)) / L) * L;
  let k = Math.max(1, Math.ceil((end - start) / L));
  const most = Math.max(1, Math.floor(MAX_BARS / bars0));
  if (k > most) { start += (k - most) * L; k = most; }
  if (k > 1) {
    const was = p.tracks;
    step({ t: "global", bars: bars0 * k });
    was.forEach((t, track) => {
      if (t.notes.length) step({ t: "notes", track, notes: tileNotes(t.notes, L, k).slice(0, NOTE_CAP) });
      if (t.auto?.length) step({ t: "auto", track, lanes: tileLanes(t.auto, L, k) });
      const c = clipsOf(t);
      if (c.length) step({ t: "clips", track, clips: tileClips(c, L, k) });
    });
    if (p0.eqAuto?.length) step({ t: "eqAuto", lanes: tileLanes(p0.eqAuto, L, k) });
  }
  const span = k * L, by = new Map<number, Note[]>();
  for (const h of played) {
    if (h.on < start) continue;
    const s = h.on - start, l = Math.max(MIN_LEN, Math.min(h.off ?? end, start + span) - h.on);
    by.set(h.track, [...(by.get(h.track) ?? []), { s, l: Math.min(l, span - s), m: h.midi, v: Math.min(1, Math.max(0.05, h.vel)) }]);
  }
  if (!by.size) return "Nothing played yet to keep";
  let notes = 0;
  for (const [track, ns] of by) { notes += ns.length; step({ t: "notes", track, notes: [...p.tracks[track].notes, ...ns].slice(-NOTE_CAP) }); }
  return { ops, tracks: [...by.keys()].sort((a, b) => a - b), notes, bars: p.bars, grew: k > 1 };
}

/** QDAW's page for sesh `room`, carrying `back` (the room's own path and query) for its Back to the room. */
export const dawHref = (room: string, back: string, track = -1) => `/?room=${encodeURIComponent(room)}&back=${encodeURIComponent(back)}${track >= 0 ? `&track=${track}` : ""}`;
/** The track QDAW was asked to open on (?track=, the one you sat at), or null when there's no such track. */
export function trackAsked(search: string, tracks: number): number | null {
  const t = new URLSearchParams(search).get("track");
  return t && /^\d{1,3}$/.test(t) && Number(t) < tracks ? Number(t) : null;
}
/** The room QDAW's page was opened from (?back=), or null: only a jam room's path on this site, never another address. */
export function backToRoom(search: string): string | null {
  const back = new URLSearchParams(search).get("back");
  return back && /^\/jam\.html\?[\w%=&.+-]*$/.test(back) ? back : null;
}
