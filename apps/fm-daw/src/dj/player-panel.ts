// A QDJ deck's face, a club media player (panel.ts puts two of them either side of the Qone mixer): the screen (name,
// tempo, key, time, the whole track to click and jump), the big jog wheel, a big CUE and a big PLAY/PAUSE, the
// VINYL/CD switch, sync, four hot cues, beat loops, LOOP IN / OUT / RELOOP (OUT again while it loops: the jog moves the
// out point, clockwise longer), beat jumps, and the tempo column: the tempo range (a drop-down, 6 to 100 per cent),
// MT (master tempo, the key held) right over the fader, the fader, and the START, BRAKE and WEIGHT knobs (how long play
// takes to come up to speed and pause to stop, as a turntable's motor and brake, and how far a flicked platter spins on).
// Each control is a signal in a slot the deck layout places (surface.ts, surface-face.ts: Edit layout moves them).
// The buttons are icons, the words in their tooltips. `Jog` drives the deck
// from the wheel (player.ts has its arithmetic): pointer, touch, a scroll on the wheel, or a MIDI jog (midi.ts).
// The wheel is drawn as two rings with a gap between: the top platter, which turns with the record in VINYL, and
// the side ring; the screen in its middle shows the position marker (a turn every 1.8 s) and how far in the track is.
import { clock, LOOPS, PITCH_RANGES } from "./analyze.ts";
import { knob } from "./mixer-panel.ts";
import type { DeckView, Press } from "./booth.ts";
import type { Decks, Side } from "./engine.ts";
import { BEND_HOLD_MS, bendOf, BRAKE_MAX_S, FLICK_WINDOW_MS, flickSpeed, jogAct, partAt, PLATTER_R, rampS, RING_IN, START_MAX_S, TURN_S, turnBetween, type JogMode, type JogPart } from "./player.ts";
import scratchWorkletUrl from "./scratch-worklet.ts?worker&url";
import { button, el, slider, svg } from "./dom.ts";
import { FROM_LABEL } from "./tags.ts";
import { FAST_TIMES, holdBend, tapShift, type Prefs } from "./prefs.ts";
import { mountSurface, type LayoutKeeper } from "./surface-face.ts";
import type { SignalId } from "./surface.ts";

type Deck = Decks["decks"][number];

const ICON = {
  upload: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>'),
  play: svg('<polygon points="6 3 20 12 6 21 6 3"/>'),
  pause: svg('<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>'),
  sync: svg('<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>'),
  back: svg('<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>'),
  nudgeBack: svg('<path d="m15 18-6-6 6-6"/>'),
  nudgeOn: svg('<path d="m9 18 6-6-6-6"/>'),
  fastBack: svg('<polygon points="11 19 2 12 11 5 11 19"/><polygon points="22 19 13 12 22 5 22 19"/>'),
  fastOn: svg('<polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/>'),
  fwd: svg('<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>'),
  // LOOP IN and OUT as the two ends of a loop, RELOOP the loop's arrows; VINYL a record with its grooves, CD a bare disc
  loopIn: svg('<path d="M9 4H5v16h4"/><path d="m13 8 4 4-4 4"/><path d="M9 12h8"/>'),
  loopOut: svg('<path d="M15 4h4v16h-4"/><path d="m11 8-4 4 4 4"/><path d="M15 12H7"/>'),
  reloop: svg('<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'),
  vinyl: svg('<circle cx="12" cy="12" r="10"/><path d="M6 12c0-1.7.7-3.2 1.8-4.2"/><circle cx="12" cy="12" r="2"/><path d="M18 12c0 1.7-.7 3.2-1.8 4.2"/>'),
  cd: svg('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/>'),
};
/** Deck A fire, deck B blue (the waveforms' colours in panel.ts). */
const LOOK = { deck: ["#ff9a3c", "#4aa8ff"] as const, cue: "#ffd23c" };
/** The WEIGHT knob's start: past halfway to LIGHT, so a flick runs on loose (left of it settles sooner, right spins on longer). */
const WEIGHT_START = 0.6;
/** Seconds of track either side of the platter's place sent to the scratch voice at a time. */
const WINDOW_S = 12;

const ready = new WeakMap<BaseAudioContext, Promise<void>>();
/** The scratch voice's worklet, added once per audio context. */
function scratchModule(ctx: AudioContext): Promise<void> {
  let p = ready.get(ctx);
  if (!p) { p = ctx.audioWorklet.addModule(scratchWorkletUrl); ready.set(ctx, p); }
  return p;
}

/** The jog wheel on one deck: its mode, the platter held or not, and the nudge the ring gives. */
export class Jog {
  mode: JogMode = "vinyl";
  touched = false;
  bend = 1;
  /** The platter's feel, the WEIGHT knob: 0 HEAVY (a flick stops soon, as it always has) to 1 LIGHT (it spins on a long way). */
  weight = WEIGHT_START;
  private wasPlaying = false;
  /** Held while the deck was playing: let go, it plays on. */
  get heldPlaying() { return this.touched && this.wasPlaying; }
  private lastRing = 0;
  /** How long the ring's nudge holds once it stops: longer for turns that come over the live line in batches. */
  private hold = BEND_HOLD_MS;
  private tps = 0;
  /** The fast nudge held: back (−1), on (1), or not (0). */
  held: -1 | 0 | 1 = 0;
  private node: AudioWorkletNode | null = null;
  /** The stretch of the track the scratch voice holds. */
  private win: { track: unknown; start: number; end: number } | null = null;
  constructor(private readonly deck: Deck, ctx: AudioContext) {
    scratchModule(ctx).then(() => {
      this.node = new AudioWorkletNode(ctx, "q-scratch", { numberOfInputs: 0, outputChannelCount: [2] });
      this.node.connect(deck.into);
    }).catch(() => { /* no worklet: the platter still moves the track, silently */ });
  }
  setMode(m: JogMode) { if (this.touched) this.touch(false); this.unbend(); this.mode = m; }
  /**
   * The top platter touched or let go. VINYL: a touch holds the track (it stops under your hand); letting go plays on
   * if it was playing. `any`: a hand on the waveform, which holds it like a record in either mode.
   */
  touch(on: boolean, any = false) {
    const d = this.deck;
    if (on) {
      if ((this.mode !== "vinyl" && !any) || this.touched || !d.track || d.adjust) return;
      this.touched = true; this.wasPlaying = d.playing;
      d.pause(); this.unbend(); this.voice(d.pos());
      return;
    }
    if (!this.touched) return;
    this.touched = false;
    this.node?.port.postMessage({ on: false });
    if (this.wasPlaying) d.play();
  }
  /** A turn of `turns` (clockwise on) on a part of the wheel. `hold`: how long a nudge it gives lasts once the turns stop, ms. */
  turn(part: JogPart, turns: number, now = performance.now(), hold = BEND_HOLD_MS) {
    const d = this.deck, t = d.track;
    if (!t || !turns) return;
    if (d.adjust && d.loop) { d.adjustTurn(turns); return; }
    const act = jogAct(this.mode, part, turns, d.playing, this.touched);
    if (act.kind === "scratch") { const p = Math.min(t.buffer.duration, Math.max(0, d.pos() + act.ds)); d.seek(p); this.voice(p); }
    else if (act.kind === "step") d.seek(d.pos() + act.ds);
    else if (act.kind === "bend") {
      const dt = now - this.lastRing, inst = turns / (dt > 200 || dt < 4 ? 0.016 : dt / 1000);
      this.tps = this.tps * 0.5 + inst * 0.5;
      this.bend = bendOf(this.tps);
      d.nudge(this.bend);
      this.lastRing = now; this.hold = hold;
    }
  }
  /** The held track dragged `ds` seconds (a hand on the waveform): a scratch. */
  scrub(ds: number) {
    const t = this.deck.track;
    if (!this.touched || !t || !ds) return;
    const p = Math.min(t.buffer.duration, Math.max(0, this.deck.pos() + ds));
    this.deck.seek(p); this.voice(p);
  }
  /** A tap of the nudge: the track moves `nudgeMs` back or on, playing or not (one press, one move). */
  tapNudge(dir: -1 | 1, nudgeMs: number) { const d = this.deck; if (d.track && !this.touched) d.seek(d.pos() + tapShift(dir, nudgeMs)); }
  /** The fast nudge held (back or on) or let go (0): the deck drifts ten nudges a second while it's held. */
  holdNudge(dir: -1 | 0 | 1, nudgeMs: number) {
    if (dir === this.held) return;
    this.held = dir; this.tps = 0;
    this.bend = holdBend(dir, nudgeMs);
    this.deck.nudge(this.bend);
  }
  /** Each frame: the ring's nudge lets go once it stops moving (a held fast nudge stays). */
  tick(now: number) { if (!this.held && this.bend !== 1 && now - this.lastRing > this.hold) this.unbend(); }
  state() { return { mode: this.mode, touched: this.touched, bend: this.bend, held: this.held }; }
  private unbend() { this.tps = 0; this.held = 0; if (this.bend !== 1) { this.bend = 1; this.deck.nudge(1); } }
  /** The scratch voice to `pos`, sending it a fresh stretch of the track when the platter nears the edge of the last. */
  private voice(pos: number) {
    const n = this.node, t = this.deck.track;
    if (!n || !t) return;
    const w = this.win;
    if (!w || w.track !== t || (pos < w.start + 2 && w.start > 0) || (pos > w.end - 2 && w.end < t.buffer.duration)) {
      const b = t.buffer, start = Math.max(0, pos - WINDOW_S), end = Math.min(b.duration, pos + WINDOW_S);
      const i0 = Math.floor(start * b.sampleRate), i1 = Math.ceil(end * b.sampleRate);
      const chans = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c).slice(i0, i1));
      n.port.postMessage({ chans, start: i0 / b.sampleRate, rate: b.sampleRate }, chans.map((c) => c.buffer));
      this.win = { track: t, start, end };
    }
    n.port.postMessage({ to: pos });
  }
}

/** What a player's face needs from the panel. */
export interface PlayerHost {
  side: Side;
  deck: Deck;
  jog: Jog;
  /** A press on this deck, here or sent to its player in the booth. */
  press(p: Press, x?: number): void;
  /** The top platter touched or let go, and a turn of the wheel: on this deck's Jog, or sent to its player in the booth. */
  touch(on: boolean): void;
  turn(part: JogPart, turns: number): void;
  /** The top platter let go with the hand still turning it `turnsPerSec` (clockwise on): a flick, it spins on by its WEIGHT. */
  fling(turnsPerSec: number): void;
  /** Someone else's deck on this side, as its screen shows it (null: yours or free). */
  theirs(): DeckView | null;
  /** A YouTube video on this deck (youtube.ts), as its screen shows it, with its hot cues (null: none). */
  tube(): (DeckView & { hot: readonly (number | null)[]; cueHeld: boolean }) | null;
  /** Draw the whole track on the screen's overview. */
  paintOverview(c: HTMLCanvasElement, v: DeckView | null): void;
  /** A file dropped on the player. */
  drop(f: File): void;
  /** The deck's upload button: pick a track from this computer onto it. */
  upload(): void;
  /** Quantize is on: loop points land on the beat. */
  quantize(): boolean;
  /** The DJ's settings (prefs.ts): the nudge amount and the locks. */
  prefs(): Prefs;
  /** A nudge on this deck: a tap (back or on), or the fast one held (0 lets go). */
  nudge(kind: "tap" | "hold", dir: -1 | 0 | 1): void;
  /** The deck layout both decks share (surface-face.ts). */
  layout: LayoutKeeper<SignalId>;
}

/** The tempo fader as a percent of its range: 0%, +3.2%, -12.0%, +100% (six characters at most). */
const pct = (s: { pitch: number; range: number }) => {
  const p = s.pitch * s.range;
  return p ? `${p > 0 ? "+" : ""}${p.toFixed(Math.abs(p) >= 99.95 ? 0 : 1)}%` : "0%";
};

/** A club media player's face for one deck: `box` to put on the page, `draw` each frame. */
export function playerFace(h: PlayerHost) {
  const { side, deck: d, jog } = h, letter = side ? "B" : "A";
  const box = el("div", { class: `dj-deck dj-${side ? "b" : "a"}` });
  // the track's name across the top: one too long for it scrolls slowly across and back, and the whole of it is the tooltip
  const nameRun = el("span", { class: "dj-name-run" }, letter);
  const name = el("div", { class: "dj-name" });
  name.append(nameRun);
  const fitName = () => {
    const over = name.scrollWidth - name.clientWidth;
    name.classList.toggle("long", over > 2);
    name.style.setProperty("--run", `${-Math.max(0, over)}px`);
    name.style.setProperty("--run-s", `${Math.max(6, over / 18 + 4).toFixed(1)}s`);
  };
  new ResizeObserver(fitName).observe(name);
  const setName = (text: string) => { if (nameRun.textContent === text) return; nameRun.textContent = text; name.title = text; fitName(); };
  // the info line: each reading in a zone of its own width, so none moves as the numbers change and the eye can
  // always come back to the same spot
  const info = el("div", { class: "dj-info" });
  const cell = (k: string, title: string) => el("span", { class: `dj-i dj-i-${k}`, title });
  const iBpm = cell("bpm", "Tempo, BPM"), iKey = cell("key", "Key"), iPos = cell("pos", "Played"), iLeft = cell("left", "Left to play");
  /** The readings, short: the tempo in BPM and the key in Camelot; where the tempo came from (a tag, a grid, by ear) and the key's name go in their tooltips. */
  const setInfo = (bpm: string, key: string, pos: string, left: string, from = "") => {
    iBpm.textContent = bpm; iKey.textContent = key.split(" ")[0] ?? ""; iKey.title = key ? `Key: ${key}` : "Key"; iPos.textContent = pos; iLeft.textContent = left;
    iBpm.title = from ? `Tempo, BPM: ${from}` : "Tempo, BPM";
  };
  const upload = button(ICON.upload, `Load a track onto deck ${letter} from this computer`, "dj-load");
  upload.addEventListener("click", () => h.upload());
  // a YouTube video's player sits here while one is on (the panel fills it)
  const video = el("div", { class: "dj-video" });
  video.hidden = true;
  // the overview: paused, click to put the track there or drag across it to scrub; playing, it only shows (so a
  // stray click mid-set can't throw the track somewhere)
  const overview = el("canvas", { class: "dj-over", width: "600", height: "56" });
  const playing = () => h.theirs()?.playing ?? h.tube()?.playing ?? d.playing;
  let scrub: { id: number; x: number } | null = null;
  const scrubTo = (e: PointerEvent) => {
    const r = overview.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    if (scrub && Math.abs(x - scrub.x) * r.width < 1) return;
    if (scrub) scrub.x = x;
    h.press("seek", x);
  };
  overview.addEventListener("pointerdown", (e) => {
    if (playing()) return;
    e.preventDefault();
    try { overview.setPointerCapture(e.pointerId); } catch { /* a pointer that has already gone */ }
    scrub = { id: e.pointerId, x: -1 };
    scrubTo(e);
  });
  overview.addEventListener("pointermove", (e) => { if (scrub?.id === e.pointerId) scrubTo(e); });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"] as const) overview.addEventListener(ev, (e) => { if (scrub?.id === e.pointerId) scrub = null; });
  let wasPlaying: boolean | null = null;
  /** The overview says what a press does: scrub while paused, nothing while playing. */
  const overviewMode = () => {
    const on = playing();
    if (on === wasPlaying) return;
    wasPlaying = on;
    if (on) scrub = null;
    overview.classList.toggle("live", on);
    const say = on ? `Deck ${letter}: the whole track (pause to scrub or jump)` : `Deck ${letter}: the whole track, click to jump or drag to scrub`;
    overview.title = say; overview.setAttribute("aria-label", say);
  };

  // the big two: cue and play
  const play = button(ICON.play, `Play / pause (${side ? "P" : "Q"})`, "dj-play");
  play.addEventListener("click", () => h.press("play"));
  // the icon is written only when it changes: a fresh SVG under the pointer between down and up is no click (#8079)
  let shown = false;
  const playIcon = (playing: boolean) => { if (playing !== shown) { shown = playing; play.innerHTML = playing ? ICON.pause : ICON.play; } };
  const cue = button("CUE", `Cue (${side ? "O" : "W"}): stopped, mark here and play while held, back to the mark on letting go; playing, back to the mark and stop`, "dj-cue");
  let held = false;
  cue.addEventListener("pointerdown", () => { held = true; h.press("cueDown"); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) cue.addEventListener(ev, () => { if (held) { held = false; h.press("cueUp"); } });
  const sync = button(ICON.sync, "Sync: match the other deck's tempo and beat", "dj-sync");
  sync.addEventListener("click", () => h.press("sync"));
  const back = button(ICON.back, "Jump back 4 beats"), fwd = button(ICON.fwd, "Jump on 4 beats");
  back.addEventListener("click", () => h.press("back")); fwd.addEventListener("click", () => h.press("fwd"));
  // the nudge: a tap moves the track a little (press again for more: it never repeats), the fast one is held
  const nudgeTitle = (dir: -1 | 1) => `Nudge ${dir < 0 ? "back" : "on"} ${h.prefs().nudgeMs} ms a press (press again for more; the amount is in Settings)`;
  const fastTitle = (dir: -1 | 1) => `Hold: ${FAST_TIMES}× nudge ${dir < 0 ? "back" : "on"}, the deck drifts while held`;
  const tapB = ([-1, 1] as const).map((dir) => {
    const b = button(dir < 0 ? ICON.nudgeBack : ICON.nudgeOn, nudgeTitle(dir), "dj-nudge");
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); h.nudge("tap", dir); });
    b.addEventListener("pointerenter", () => { b.title = nudgeTitle(dir); });
    return b;
  });
  const fastB = ([-1, 1] as const).map((dir) => {
    const b = button(dir < 0 ? ICON.fastBack : ICON.fastOn, fastTitle(dir), "dj-nudge dj-fast");
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); h.nudge("hold", dir); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => h.nudge("hold", 0));
    return b;
  });

  // the pads: hot cues and loops
  const hots = [0, 1, 2, 3].map((i) => {
    const b = button(String(i + 1), `Hot cue ${i + 1} (${side ? "7890"[i] : i + 1}): set it here, or jump to it; shift-click clears it`, "dj-hot");
    b.addEventListener("click", (e) => { if (e.shiftKey && !h.theirs()) d.clearHot(i); else h.press((["hot1", "hot2", "hot3", "hot4"] as const)[i]!); });
    return b;
  });
  // LOOP IN, LOOP OUT and RELOOP / EXIT, as a club player has them
  const inB = button(ICON.loopIn, "Loop in: mark where a loop starts (looping: the jog moves the in point; again, done)");
  const outB = button(ICON.loopOut, "Loop out: the loop ends here and plays round from IN (looping: the jog moves the out point, clockwise longer, back shorter; again, done)");
  const reB = button(ICON.reloop, "Reloop / exit: out of the loop and play on, or back into the last loop");
  inB.addEventListener("click", () => d.loopInPress(h.quantize()));
  outB.addEventListener("click", () => d.loopOutPress(h.quantize()));
  reB.addEventListener("click", () => d.reloop());
  const loopBs = LOOPS.filter((b) => b >= 0.5 && b <= 16).map((beats) => {
    const b = button(beats < 1 ? "½" : String(beats), `Loop ${beats} beat${beats === 1 ? "" : "s"} (again: off)`, "dj-loop");
    b.addEventListener("click", () => d.setLoop(d.loop?.beats === beats ? null : beats));
    return { b, beats };
  });

  // the jog wheel and its mode
  const wheel = el("canvas", { class: "dj-wheel", width: "360", height: "360", "aria-label": `Deck ${letter} jog wheel: VINYL, hold the top to stop and scratch, turn the side ring to nudge; CD, the wheel nudges` });
  const mode = button(ICON.vinyl, "Jog mode: VINYL (the top scratches, the side ring nudges) or CD (the whole wheel nudges)", "dj-mode on");
  mode.addEventListener("click", () => jog.setMode(jog.mode === "vinyl" ? "cd" : "vinyl"));
  // the hand on the wheel, and its last moves (turns so far, clockwise on) to read a flick's speed from as it lets go
  let grab: { id: number; part: JogPart; a: number; turns: number; trail: { t: number; x: number }[] } | null = null;
  const where = (e: PointerEvent) => {
    const r = wheel.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    return { r: Math.hypot(x, y) / (r.width / 2), a: Math.atan2(y, x) };
  };
  wheel.addEventListener("pointerdown", (e) => {
    if (grab || h.prefs().lockJog) return;
    const p = where(e), part = partAt(p.r);
    if (!part) return;
    e.preventDefault();
    try { wheel.setPointerCapture(e.pointerId); } catch { /* a pointer that has already gone */ }
    grab = { id: e.pointerId, part, a: p.a, turns: 0, trail: [{ t: e.timeStamp, x: 0 }] };
    if (part === "top") h.touch(true);
  });
  wheel.addEventListener("pointermove", (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    const a = where(e).a, turns = turnBetween(grab.a, a);
    h.turn(grab.part, turns);
    grab.a = a; grab.turns += turns;
    grab.trail.push({ t: e.timeStamp, x: grab.turns });
    while (grab.trail.length > 2 && e.timeStamp - grab.trail[0]!.t > FLICK_WINDOW_MS) grab.trail.shift();
  });
  const letGo = (e: PointerEvent) => {
    if (!grab || e.pointerId !== grab.id) return;
    if (grab.part === "top") h.fling(e.type === "pointerup" ? flickSpeed(grab.trail, e.timeStamp) : 0);
    grab = null;
  };
  wheel.addEventListener("pointerup", letGo);
  wheel.addEventListener("pointercancel", letGo);
  wheel.addEventListener("wheel", (e) => { e.preventDefault(); if (!h.prefs().lockJog) h.turn("ring", e.deltaY / 600); }, { passive: false });

  const pitch = slider(`Deck ${letter} pitch`, -1, 1, 0.001, 0, "dj-pitch");
  pitch.addEventListener("input", () => d.setPitch(Number(pitch.value)) /* a vertical range runs min at the top: slower up, faster toward you, as on a club player */);
  pitch.addEventListener("dblclick", () => { pitch.value = "0"; d.setPitch(0); });
  // the tempo range (one drop-down), master tempo right by the fader, the fader, and the motor's start, brake and weight
  const range = el("select", { class: "dj-range", title: `Deck ${letter} tempo range`, "aria-label": `Deck ${letter} tempo range` });
  range.append(...PITCH_RANGES.map((r) => el("option", { value: String(r) }, `±${r}%`)));
  range.addEventListener("change", () => d.setRange(Number(range.value)));
  const mt = button("MT", "Master tempo: the key stays put when the tempo moves (off: tempo and pitch together, as a record)", "dj-mt");
  mt.addEventListener("click", () => d.setKeylock(!d.keylock));
  const secs = (v: number) => (v < 0.05 ? "0 s" : `${v.toFixed(v < 1 ? 2 : 1)} s`);
  const startK = knob({ label: "START", title: `Deck ${letter} start: how long play takes to come up to speed, a turntable's motor (0 to ${START_MAX_S} s)`, min: 0, max: 1, reset: 0, size: "m", get: () => d.ramp.start, put: (v) => d.setRamp("start", v), show: (v) => secs(rampS(v, START_MAX_S)) });
  const brakeK = knob({ label: "BRAKE", title: `Deck ${letter} brake: how long pause takes to stop, the pitch falling with it (0 to ${BRAKE_MAX_S} s)`, min: 0, max: 1, reset: 0, size: "m", get: () => d.ramp.brake, put: (v) => d.setRamp("brake", v), show: (v) => secs(rampS(v, BRAKE_MAX_S)) });
  const weightK = knob({ label: "WEIGHT", title: `Deck ${letter} platter weight: HEAVY (left), a flick of the platter or the close-up settles soon; LIGHT (right), it runs on a long way. Playing, it eases back to play speed and plays on`, min: 0, max: 1, reset: WEIGHT_START, size: "m", get: () => jog.weight, put: (v) => { jog.weight = v; }, show: (v) => (v < 0.02 ? "HEAVY" : v > 0.98 ? "LIGHT" : `${Math.round(v * 100)}% light`) });
  // the tempo fader's percent, in a zone of its own width
  const pitchRead = el("output", { class: "dj-pitchread", title: `Deck ${letter} tempo fader` });
  // the platter's slot keeps the wheel round, with its sheen over it
  const jogRow = el("div", { class: "dj-jogrow" });
  jogRow.append(wheel);
  const times = el("div", { class: "dj-info dj-times" });
  times.append(iPos, iLeft);
  info.append(iBpm, iKey);
  // every control is a signal (surface.ts) in a slot of its own; the layout (the owner's by default, each DJ's own once
  // they edit it) says where each one sits. MIDI drives the same signals, wherever they sit.
  const dial = (k: { box: HTMLElement }) => k.box.querySelector<HTMLElement>(".mx-dial") ?? k.box;
  const loopId = (beats: number) => (beats < 1 ? "loop-half" : `loop-${beats}`) as SignalId;
  const placed: [SignalId, HTMLElement, HTMLElement?][] = [
    ["track-name", name], ["bpm-key", info], ["times", times], ["deck-letter", el("b", { class: "dj-letter", "aria-hidden": "true" }, letter)],
    ["overview", overview], ["upload", upload], ["sync", sync],
    ...loopBs.map(({ b, beats }): [SignalId, HTMLElement] => [loopId(beats), b]),
    ["jog-mode", mode], ["search-back", fastB[0]!], ["nudge-back", tapB[0]!], ["nudge-forward", tapB[1]!], ["search-forward", fastB[1]!],
    ["master-tempo", mt], ["loop-in", inB], ["loop-out", outB], ["reloop", reB],
    ["weight", weightK.box, dial(weightK)], ["tempo-range", range], ["start", startK.box, dial(startK)], ["brake", brakeK.box, dial(brakeK)],
    ["platter", jogRow, wheel], ["tempo", pitch], ["tempo-percent", pitchRead],
    ...hots.map((b, i): [SignalId, HTMLElement] => [`hot-cue-${i + 1}` as SignalId, b]),
    ["cue", cue], ["play", play], ["jump-back", back], ["jump-forward", fwd],
  ];
  const surface = mountSurface({ box, what: `deck ${letter}'s controls (both decks share it)`, keeper: h.layout, controls: new Map(placed.map(([id, node]) => [id, node])) });
  /** Each signal on this deck and the element a hand (or MIDI) drives for it. */
  const signals = placed.map(([signal, node, drives]) => ({ signal, side, el: drives ?? node }));
  box.append(surface.bar, surface.stage, video);
  box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("over"); });
  box.addEventListener("dragleave", () => box.classList.remove("over"));
  box.addEventListener("drop", (e) => { e.preventDefault(); box.classList.remove("over"); const f = e.dataTransfer?.files[0]; if (f) h.drop(f); });

  function drawWheel(pos: number, len: number, cuePos: number, live: boolean) {
    const g = wheel.getContext("2d"); if (!g) return;
    const S = wheel.width, c = S / 2, R = c - 3, col = LOOK.deck[side];
    g.clearRect(0, 0, S, S);
    // the side ring, ridged; lit while it nudges
    g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.arc(c, c, R * RING_IN, 0, Math.PI * 2, true);
    g.fillStyle = jog.bend !== 1 ? "#3a3f48" : "#262a30"; g.fill();
    g.strokeStyle = "#4a4f58"; g.lineWidth = 1.5;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      g.beginPath(); g.moveTo(c + Math.cos(a) * R * (RING_IN + 0.03), c + Math.sin(a) * R * (RING_IN + 0.03)); g.lineTo(c + Math.cos(a) * R * 0.97, c + Math.sin(a) * R * 0.97); g.stroke();
    }
    // the top platter: turns with the record in VINYL, its rim lit while held
    const spin = (pos / TURN_S) * Math.PI * 2 - Math.PI / 2;
    g.beginPath(); g.arc(c, c, R * PLATTER_R, 0, Math.PI * 2);
    g.fillStyle = jog.mode === "vinyl" ? "#1b1d22" : "#202328"; g.fill();
    g.lineWidth = 4; g.strokeStyle = jog.touched ? col : "#3a3e45"; g.stroke();
    if (jog.mode === "vinyl") {
      g.strokeStyle = "#2c3036"; g.lineWidth = 1;
      for (let k = 0.45; k < PLATTER_R; k += 0.06) { g.beginPath(); g.arc(c, c, R * k, 0, Math.PI * 2); g.stroke(); }
    }
    g.strokeStyle = "#8a8f99"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(c + Math.cos(spin) * R * 0.42, c + Math.sin(spin) * R * 0.42); g.lineTo(c + Math.cos(spin) * R * (PLATTER_R - 0.04), c + Math.sin(spin) * R * (PLATTER_R - 0.04)); g.stroke();
    // the screen in the middle: how far in (the arc), the cue, and the position marker
    const sr = R * 0.36;
    g.font = `600 ${Math.round(S * 0.06)}px "Exo 2", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.beginPath(); g.arc(c, c, sr, 0, Math.PI * 2); g.fillStyle = "#08090b"; g.fill();
    if (len > 0) {
      g.beginPath(); g.arc(c, c, sr - 5, -Math.PI / 2, -Math.PI / 2 + (pos / len) * Math.PI * 2);
      g.strokeStyle = live ? col : "#5b5f68"; g.lineWidth = 5; g.stroke();
      if (d.adjust) { g.fillStyle = "#ee6a1f"; g.fillText(d.adjust === "out" ? "LOOP OUT" : "LOOP IN", c, c - sr * 0.55); }
      const ca = (cuePos / TURN_S) * Math.PI * 2 - Math.PI / 2;
      g.fillStyle = LOOK.cue; g.beginPath(); g.arc(c + Math.cos(ca) * (sr - 16), c + Math.sin(ca) * (sr - 16), 4, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = "#f1efe9"; g.lineWidth = 4; g.lineCap = "round";
    g.beginPath(); g.moveTo(c + Math.cos(spin) * (sr * 0.25), c + Math.sin(spin) * (sr * 0.25)); g.lineTo(c + Math.cos(spin) * (sr - 12), c + Math.sin(spin) * (sr - 12)); g.stroke();
    g.fillStyle = "#c9ccd2";
    g.fillText(jog.mode === "vinyl" ? "VINYL" : "CD", c, c + sr * 0.55);
  }

  return {
    box,
    video,
    signals,
    /** Edit layout on this deck, on or off (and whether it is). */
    edit: surface.edit,
    editing: surface.editing,
    draw(now: number) {
      jog.tick(now);
      const theirs = h.theirs(), tube = theirs ? null : h.tube(), v = theirs ?? tube;
      box.classList.toggle("far", !!theirs);
      box.classList.toggle("tube", !!tube);
      overviewMode();
      if (mode.dataset.m !== jog.mode) { mode.dataset.m = jog.mode; mode.innerHTML = jog.mode === "vinyl" ? ICON.vinyl : ICON.cd; }
      mode.classList.toggle("on", jog.mode === "vinyl");
      const pr = h.prefs();
      pitch.disabled = pr.lockPitch; wheel.classList.toggle("locked", pr.lockJog);
      fastB.forEach((b, i) => b.classList.toggle("on", jog.held === (i ? 1 : -1)));
      if (tube) {
        // a YouTube video: its player on the deck, the pitch fader its speed, the cue and hot cues on its clock
        const s = d.state();
        setName(tube.name ?? "YouTube");
        setInfo("", "", clock(tube.pos), `-${clock(Math.max(0, tube.len - tube.pos))}`);
        pitchRead.textContent = pct(s);
        playIcon(tube.playing);
        play.classList.toggle("on", tube.playing);
        play.classList.toggle("ready", !tube.playing && !tube.cueHeld);
        cue.classList.toggle("on", tube.cueHeld);
        sync.classList.remove("on");
        if (document.activeElement !== range) range.value = String(s.range);
        if (document.activeElement !== pitch) pitch.value = String(s.pitch);
        hots.forEach((b, i) => b.classList.toggle("set", tube.hot[i] != null));
        h.paintOverview(overview, tube);
        drawWheel(tube.pos, tube.len, tube.cue, tube.playing);
        return;
      }
      if (v) {
        // someone else's deck: what they said, where it is now on the room's clock; their buttons go to them
        setName(`${v.name ?? ""}${v.who ? `  · ${v.who}` : ""}`);
        setInfo(`${v.bpm ?? "--"}`, v.key ?? "", clock(v.pos), `-${clock(v.len - v.pos)}`);
        pitchRead.textContent = "";
        playIcon(v.playing);
        play.classList.toggle("on", v.playing);
        play.classList.remove("ready");
        sync.classList.remove("on");
        h.paintOverview(overview, v);
        drawWheel(v.pos, v.len, v.cue, v.playing);
        return;
      }
      const s = d.state(), t = d.track;
      setName(s.name ?? "Drop a track here");
      if (t) setInfo(s.bpm == null ? "--" : s.bpm.toFixed(1), s.key ? `${s.key.camelot} ${s.key.name}` : "", clock(s.pos), `-${clock(s.length - s.pos)}`, t.from && s.bpm ? FROM_LABEL[t.from] : "");
      else setInfo("", "", "", "");
      pitchRead.textContent = pct(s);
      playIcon(s.playing);
      play.classList.toggle("on", s.playing);
      play.classList.toggle("ready", !!t && !s.playing && !d.cueHeld);
      cue.classList.toggle("on", d.cueHeld);
      sync.classList.toggle("on", s.synced);
      if (document.activeElement !== range) range.value = String(s.range);
      mt.classList.toggle("on", s.keylock);
      inB.classList.toggle("on", s.loopIn !== null || s.adjust === "in");
      outB.classList.toggle("on", !!s.loop);
      inB.classList.toggle("adj", s.adjust === "in"); outB.classList.toggle("adj", s.adjust === "out");
      reB.classList.toggle("on", !!s.loop);
      startK.draw(); brakeK.draw(); weightK.draw();
      if (document.activeElement !== pitch) pitch.value = String(s.pitch);
      hots.forEach((b, i) => b.classList.toggle("set", s.hot[i] != null));
      for (const { b, beats } of loopBs) b.classList.toggle("on", s.loop?.beats === beats);
      h.paintOverview(overview, null);
      drawWheel(s.pos, s.length, s.cue, s.playing || jog.touched);
    },
  };
}

