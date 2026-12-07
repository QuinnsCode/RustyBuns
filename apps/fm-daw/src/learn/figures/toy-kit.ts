// What Explore's toys (#7361) share, on top of the one figure frame (figure-ui.ts): big buttons a finger can hit, a
// picture that grows with the page, a "not to scale" note, a seeded random so a still frame is the same each time, and
// a diode circuit settled by Q Amp's own solver (packages/gear `Circuit`), so the toys show what the real parts do.
import { Circuit } from "@rustybuns/gear/circuit";
import { DIODES, type DiodeId } from "./figure-maths.ts";
import { figureCanvas, figureFrame, font, frameLoop, note, type Canvas, type Frame } from "./figure-ui.ts";

const CSS = `
.lf-toy .lf-seg button { min-height: 44px; padding: 8px 16px; font-size: 15px; }
.lf-toy .lf-row input[type=range] { height: 32px; }
.lf-toy .lf-read { font-size: 14px; }
`;

/** A toy: the frame, one canvas `height(w)` tall that `draw` paints each frame (once when `still`, and after `redraw`). */
// Not figure-ui's `drawnFigure`: that one builds sliders only and hands back nothing but dispose, and a toy needs the
// frame itself for its rows of big buttons, a readout and a legend that change, and a tick for the state it moves.
export function toyFrame(el: HTMLElement, o: { name: string; still: boolean; height: (w: number) => number; draw: (c: Canvas, sec: number) => void; tick?: (dt: number) => void }) {
  const f = figureFrame(el, o.name);
  f.root.classList.add("lf-toy");
  const style = document.createElement("style");
  style.textContent = CSS;
  f.root.append(style);
  let sec = 0;
  const { c, redraw } = figureCanvas(f, o.name, o.height, (cv) => o.draw(cv, sec));
  // nothing on the picture is dragged, so a finger on it still scrolls the page
  c.canvas.style.touchAction = "auto";
  frameLoop(f, o.still, (dt) => { sec += dt; o.tick?.(dt); redraw(); });
  return { f, c, redraw };
}

/** The usual toy height: tall on a phone, wide and short on a desk. */
export const toyHeight = (w: number) => Math.round(Math.min(380, Math.max(240, w < 560 ? w * 0.82 : w * 0.46)));

/** A seeded random from 0 to 1. */
export function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Text in the page's face on a canvas. */
export function say(g: CanvasRenderingContext2D, text: string, x: number, y: number, o: { px?: number; weight?: number; color: string; align?: CanvasTextAlign; base?: CanvasTextBaseline }) {
  font(g, o.px ?? 13, o.weight ?? 600);
  g.fillStyle = o.color;
  g.textAlign = o.align ?? "center";
  g.textBaseline = o.base ?? "middle";
  g.fillText(text, x, y);
}

/**
 * A table of a diode circuit's output for inputs from `lo` to `hi` volts, each point settled by Q Amp's solver:
 *  - "clip": the drive pedal's clipper, 1 kΩ into two diodes back to back to ground (as in the `diode-clip` figure);
 *  - "series": a battery, 220 Ω and one diode the right way round (or `flip`ped) to ground: the LED on a breadboard.
 * Returns `at(v)`, the voltage across the diode(s) at input `v`, read between the points.
 */
export function diodeTable(kind: "clip" | "series", id: DiodeId, lo: number, hi: number, o: { flip?: boolean; ohms?: number; steps?: number } = {}) {
  const d = DIODES[id], steps = o.steps ?? 400, ohms = o.ohms ?? (kind === "clip" ? 1000 : 220);
  const diodes = kind === "clip"
    ? [{ kind: "D" as const, a: "out", k: "gnd", is: d.is, n: d.n }, { kind: "D" as const, a: "gnd", k: "out", is: d.is, n: d.n }]
    : [o.flip ? { kind: "D" as const, a: "gnd", k: "out", is: d.is, n: d.n } : { kind: "D" as const, a: "out", k: "gnd", is: d.is, n: d.n }];
  const c = new Circuit({ parts: [{ kind: "R", a: "in", b: "out", ohms }, ...diodes], input: "in", output: "out" }, 48000);
  const t = new Float64Array(steps + 1);
  for (let i = 0; i <= steps; i++) t[i] = c.settle(lo + ((hi - lo) * i) / steps);
  return (v: number) => {
    const k = ((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * steps, i = Math.min(steps - 1, Math.floor(k));
    return t[i]! + (t[i + 1]! - t[i]!) * (k - i);
  };
}

/** A point on a closed path of straight runs (corners in order), at `s` from 0 to 1 of the way round. */
export function alongLoop(corners: readonly [number, number][], s: number): [number, number] {
  const lens = corners.map((p, i) => { const q = corners[(i + 1) % corners.length]!; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
  let at = (((s % 1) + 1) % 1) * lens.reduce((a, b) => a + b, 0);
  for (let i = 0; i < corners.length; i++) {
    const len = lens[i]!, p = corners[i]!, q = corners[(i + 1) % corners.length]!;
    if (at <= len) { const k = len ? at / len : 0; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }
    at -= len;
  }
  return corners[0]!;
}

/**
 * A scope's memory (#7422): the last `n` values of a signal, one every `step` seconds of the signal's own time, oldest
 * first. `advance(dt)` moves that time on, calling `next()` once a step, so a toy that changes what `next` makes sees
 * the change come in at the newest end and move along: nothing already drawn jumps. `fill()` runs it a whole memory
 * long, for the first frame and the still one.
 */
export function trace(n: number, step: number, next: () => number) {
  const buf = new Float32Array(n);
  let head = 0, acc = 0;
  const one = () => { buf[head] = next(); head = (head + 1) % n; };
  return {
    advance(dt: number) { acc += dt; while (acc >= step) { acc -= step; one(); } },
    fill() { for (let i = 0; i < n; i++) one(); },
    /** The value `i` steps after the oldest (0 is the oldest, n − 1 the newest). */
    at: (i: number) => buf[(head + Math.max(0, Math.min(n - 1, Math.round(i)))) % n]!,
    /** The value from `ago` seconds back (0 is now). */
    ago: (sec: number) => buf[(head + n - 1 - Math.max(0, Math.min(n - 1, Math.round(sec / step)))) % n]!,
  };
}

// lucide (ISC): play, square
const PLAY = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>';
const STOP = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="5" y="5" rx="2"/></svg>';
/** The loudest a toy plays, as slice 1's squash toy does. */
export const TOY_LOUD = 0.3;
/** A glide's time constant (seconds): fast enough to feel instant, slow enough that nothing clicks. */
const FADE = 0.03;
/** How long a stop fades out before its sound is cut and its context closed (seconds). */
const FADE_OUT = 0.03;

/** Moves an audio setting to `v` smoothly (no click), from wherever it is now. */
export function glide(ctx: AudioContext, p: AudioParam, v: number) {
  p.cancelScheduledValues(ctx.currentTime);
  p.setValueAtTime(p.value, ctx.currentTime);
  p.setTargetAtTime(v, ctx.currentTime, FADE);
}

/** Ramps `p` to silence over FADE_OUT, then calls `done` once the ramp is over (a little after, to be sure). */
function fadeAway(ctx: AudioContext, p: AudioParam, done: () => void) {
  p.cancelScheduledValues(ctx.currentTime);
  p.setValueAtTime(p.value, ctx.currentTime);
  p.linearRampToValueAtTime(0, ctx.currentTime + FADE_OUT);
  setTimeout(done, FADE_OUT * 1000 + 40);
}

/** The one toy sound playing on the page, if any: starting another fades it out first, so two never stack. */
let playing: { end: () => void } | null = null;

/**
 * A toy's sound (#7422), safe by how it is made: silent until its button is pressed; it fades in and out, so it never
 * clicks; it is never louder than TOY_LOUD, and only one toy sounds at a time on the page (starting one fades out any
 * other); the same button stops it; dispose fades it out and then closes its AudioContext. A note under the button
 * says to start with the volume low. `build(ctx, out)` connects its sources to `out`, peaking at 1 or less there (so at
 * TOY_LOUD or less out of the speakers), and returns what stops them. Keep every tone it makes at full level below
 * about 4 kHz. The host's `data-sound` says "on" or "off".
 */
export function toySound(f: Frame, words: string, build: (ctx: AudioContext, out: AudioNode) => () => void) {
  let ctx: AudioContext | null = null, out: GainNode | null = null, stop: (() => void) | null = null;
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.play = "";
  const show = () => {
    b.setAttribute("aria-pressed", String(stop !== null));
    b.innerHTML = stop ? STOP : PLAY;
    b.append(stop ? "Stop" : words);
    f.host.dataset.sound = stop ? "on" : "off";
  };
  const me = { end: () => { end(); show(); } };
  const start = () => {
    playing?.end();
    playing = me;
    ctx ??= new AudioContext();
    void ctx.resume();
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    glide(ctx, out.gain, TOY_LOUD);
    stop = build(ctx, out);
  };
  /** Fades the sound out, then stops it; `then` runs after (dispose closes the context there). */
  const end = (then?: () => void) => {
    if (playing === me) playing = null;
    if (!ctx || !out || !stop) { then?.(); return; }
    const g = out, s = stop;
    stop = null;
    fadeAway(ctx, g.gain, () => { try { s(); } catch { /* already stopped */ } g.disconnect(); then?.(); });
  };
  const press = () => { if (stop) end(); else start(); show(); };
  b.addEventListener("click", press);
  const row = document.createElement("div");
  row.className = "lf-seg";
  row.append(b);
  f.controls.append(row);
  note(f, "Start with your volume low.");
  f.onDispose(() => {
    b.removeEventListener("click", press);
    const c = ctx;
    end(() => { void c?.close(); });
  });
  show();
  /** The running context while the sound is on, for a toy to glide its settings. */
  return { live: () => (stop && ctx ? ctx : null) };
}

/** A tone with these overtone sizes (index 1 is the note itself), scaled so its peak is 1, for an OscillatorNode. */
export function toneWave(ctx: AudioContext, sizes: readonly number[]): PeriodicWave {
  const real = new Float32Array(sizes.length), imag = Float32Array.from(sizes);
  let peak = 0;
  for (let i = 0; i < 2048; i++) {
    const p = (i / 2048) * 2 * Math.PI;
    let v = 0;
    for (let k = 1; k < sizes.length; k++) v += sizes[k]! * Math.sin(k * p);
    peak = Math.max(peak, Math.abs(v));
  }
  for (let k = 0; k < imag.length; k++) imag[k] = imag[k]! / (peak || 1);
  return ctx.createPeriodicWave(real, imag, { disableNormalization: true });
}

/**
 * Bits of air (#7422) in the box from (x0, y0) to (x1, y1): columns of dots 7 px apart, each column moved `swing` px
 * times `push(its home x)`. Columns, not a scatter, so the pressed and thinned bands of a sound wave can be seen. Keep
 * `swing` well under a sixth of the shortest wave drawn, so no column passes the next.
 */
export function airDots(g: CanvasRenderingContext2D, color: string, x0: number, y0: number, x1: number, y1: number, swing: number, push: (x: number) => number) {
  const cols = Math.max(8, Math.round((x1 - x0) / 7)), rows = Math.max(3, Math.round((y1 - y0) / 11)), rand = seeded(5);
  g.fillStyle = color;
  for (let i = 0; i < cols; i++) {
    const home = x0 + ((i + 0.5) / cols) * (x1 - x0), x = home + push(home) * swing;
    for (let j = 0; j < rows; j++) {
      const y = y0 + ((j + rand()) / rows) * (y1 - y0), jig = (rand() - 0.5) * 2.4;
      g.beginPath(); g.arc(x + jig, y, 2, 0, 2 * Math.PI); g.fill();
    }
  }
}

/** A guitar-like wave (#7422): a note and two of its overtones. These are its sizes for `toneWave`. */
export const GUITAR = [0, 1, 0.45, 0.2] as const;
const guitarRaw = (p: number) => Math.sin(p) + 0.45 * Math.sin(2 * p) + 0.2 * Math.sin(3 * p);
let guitarPeak = 0;
for (let i = 0; i < 2000; i++) guitarPeak = Math.max(guitarPeak, Math.abs(guitarRaw((i / 2000) * 2 * Math.PI)));
/** The same guitar-like wave as `GUITAR`, at phase `p`, for drawing, scaled so its peak is 1. */
export const guitarAt = (p: number) => guitarRaw(p) / guitarPeak;
