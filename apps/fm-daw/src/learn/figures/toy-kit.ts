// What Explore's toys (#7361) share, on top of the one figure frame (figure-ui.ts): big buttons a finger can hit, a
// picture that grows with the page, a "not to scale" note, a seeded random so a still frame is the same each time, and
// a diode circuit settled by Q Amp's own solver (packages/gear `Circuit`), so the toys show what the real parts do.
import { Circuit } from "@rustybuns/gear/circuit";
import type { Board, Pad, Trace } from "./board-data.ts";
import { DIODES, type DiodeId } from "./figure-maths.ts";
import { ELECTRON, figureCanvas, figureFrame, fit, font, frameLoop, HOLE, LOOK, note, type Canvas, type Frame, type Palette } from "./figure-ui.ts";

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
  const run = frameLoop(f, o.still, (dt) => { sec += dt; o.tick?.(dt); redraw(); });
  return { f, c, redraw, run };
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

/** Text that wraps to `maxW`, its last line on `y` (lines stack upward), or its first line on `y` with `down`. */
export function sayWrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, o: { px?: number; weight?: number; color: string; align?: CanvasTextAlign; down?: boolean }) {
  const px = o.px ?? 13;
  font(g, px, o.weight ?? 600);
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= maxW) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const lh = px * 1.25, top = o.down ? y : y - (lines.length - 1) * lh;
  const { down: _down, ...look } = o;
  lines.forEach((l, i) => say(g, l, x, top + i * lh, { ...look, px }));
  return lines.length * lh;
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

/** A lamp at (x, y), radius r, glowing from 0 (dark) to 1 (full), with its name above it. */
export function lamp(g: CanvasRenderingContext2D, pal: Palette, x: number, y: number, r: number, glow: number, name = "lamp") {
  const k = Math.min(1, Math.max(0, glow));
  if (k > 0) {
    const grad = g.createRadialGradient(x, y, r * 0.2, x, y, r * 3.2);
    grad.addColorStop(0, `${pal.lamp}e6`);
    grad.addColorStop(1, `${pal.lamp}00`);
    g.globalAlpha = k;
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r * 3.2, 0, 6.283); g.fill();
    g.globalAlpha = 1;
  }
  g.fillStyle = pal.panel;
  g.strokeStyle = pal.soft;
  g.lineWidth = 2;
  g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  if (k > 0) { g.globalAlpha = k; g.fillStyle = pal.lamp; g.fill(); g.globalAlpha = 1; }
  g.stroke();
  g.beginPath(); g.moveTo(x - r * 0.6, y + r * 0.2); g.lineTo(x - r * 0.2, y - r * 0.4); g.lineTo(x + r * 0.2, y + r * 0.2); g.lineTo(x + r * 0.6, y - r * 0.4); g.stroke();
  if (name) say(g, name, x, y - r - 12, { color: pal.text });
}

/** A battery standing up at x from `top` to `bottom`: + (gold) on top, − (teal) below (the other way when `flip`),
 *  `words` to its right. */
export function battery(g: CanvasRenderingContext2D, pal: Palette, x: number, top: number, bottom: number, words: string, flip = false) {
  const bw = 26, mid = (top + bottom) / 2;
  g.fillStyle = pal.panel;
  g.strokeStyle = pal.soft;
  g.lineWidth = 2;
  g.beginPath(); g.roundRect(x - bw / 2, top, bw, bottom - top, 6); g.fill(); g.stroke();
  g.fillStyle = flip ? ELECTRON : HOLE; g.fillRect(x - bw / 2 + 3, top + 3, bw - 6, (bottom - top) / 2 - 3);
  g.fillStyle = flip ? HOLE : ELECTRON; g.fillRect(x - bw / 2 + 3, mid, bw - 6, (bottom - top) / 2 - 3);
  say(g, flip ? "−" : "+", x, top + (bottom - top) / 4, { px: 18, weight: 700, color: pal.bg });
  say(g, flip ? "+" : "−", x, bottom - (bottom - top) / 4, { px: 18, weight: 700, color: pal.bg });
  if (words) say(g, words, x + bw / 2 + 8, mid, { color: pal.text, align: "left" });
}

/** A resistor lying along a wire at (x, y), `w` wide: a zigzag in a rounded body, warm (gold) as `heat` goes from 0
 *  to 1, with `words` above it. */
export function resistor(g: CanvasRenderingContext2D, pal: Palette, x: number, y: number, w: number, heat: number, words: string) {
  g.fillStyle = pal.panel; g.strokeStyle = pal.soft; g.lineWidth = 2;
  g.beginPath(); g.roundRect(x - w / 2, y - 14, w, 28, 8); g.fill();
  if (heat > 0) { g.globalAlpha = Math.min(1, heat); g.fillStyle = HOLE; g.fill(); g.globalAlpha = 1; }
  g.stroke();
  g.strokeStyle = pal.text; g.beginPath();
  for (let i = 0; i <= 8; i++) {
    const px = x - w / 2 + 10 + (i / 8) * (w - 20), py = y + (i === 0 || i === 8 ? 0 : i % 2 ? -7 : 7);
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.stroke();
  say(g, words, x, y - 30, { color: pal.text });
}

/** Wire: a thick copper line through `pts`, each run a [from, to] pair. */
export function wires(g: CanvasRenderingContext2D, runs: readonly (readonly [number, number])[][]) {
  g.strokeStyle = LOOK.top;
  g.lineWidth = 10;
  g.lineJoin = "round";
  g.lineCap = "round";
  g.beginPath();
  for (const run of runs) run.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.lineCap = "butt";
}

/** An electron: a teal dot. */
export function electron(g: CanvasRenderingContext2D, x: number, y: number, r = 3.6) {
  g.fillStyle = ELECTRON;
  g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
}

/** An arrow from (x0, y0) to (x1, y1) in `color`, for the way current is counted. */
export function arrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string) {
  const a = Math.atan2(y1 - y0, x1 - x0), hd = 9;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - hd * Math.cos(a - 0.45), y1 - hd * Math.sin(a - 0.45)); g.lineTo(x1 - hd * Math.cos(a + 0.45), y1 - hd * Math.sin(a + 0.45)); g.closePath(); g.fill();
}

/** Electrons evenly spaced `gap` apart along an open path `pts`, moved `off` px along it (off grows: they go from the
 *  first point toward the last). Even spacing means one leaving the end and one coming in at the start look like flow. */
export function flowDots(g: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], off: number, gap = 22, r = 3.6) {
  const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i]![0], q[1] - pts[i]![1]));
  const total = lens.reduce((a, b) => a + b, 0);
  for (let d = ((off % gap) + gap) % gap; d < total; d += gap) {
    let at = d, i = 0;
    while (i < lens.length - 1 && at > lens[i]!) at -= lens[i++]!;
    const p = pts[i]!, q = pts[i + 1]!, k = lens[i] ? at / lens[i]! : 0;
    electron(g, p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, r);
  }
}

/** A scope's memory (`trace`) drawn oldest first in the box x0..x1, y0..y1, from `lo` (bottom) to `hi` (top), with its zero line. */
export function traceLine(g: CanvasRenderingContext2D, pal: Palette, mem: Memory, box: { x0: number; y0: number; x1: number; y1: number }, lo: number, hi: number, color: string) {
  const y = (v: number) => box.y1 - ((v - lo) / (hi - lo)) * (box.y1 - box.y0);
  g.fillStyle = pal.bg;
  g.strokeStyle = pal.line;
  g.lineWidth = 1;
  g.beginPath(); g.roundRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, 8); g.fill(); g.stroke();
  g.strokeStyle = pal.soft;
  g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(box.x0 + 4, y(0)); g.lineTo(box.x1 - 4, y(0)); g.stroke();
  g.setLineDash([]);
  g.strokeStyle = color;
  g.lineWidth = 2.5;
  g.beginPath();
  for (let i = 0; i < mem.n; i++) { const x = box.x0 + 4 + (i / (mem.n - 1)) * (box.x1 - box.x0 - 8), v = mem.at(i); if (i) g.lineTo(x, y(v)); else g.moveTo(x, y(v)); }
  g.stroke();
  return y;
}

/**
 * Q Dist's real board (q-dist.ts) fitted into a rectangle of a toy, for the making-boards toys: millimetres → px, and
 * `flip` from 1 (seen from above) through 0 (edge on) to −1 (turned over, seen from below: left and right swap).
 * Thin copper is drawn at least `min` px wide so it shows; everything else is at the board's own scale.
 */
export function boardView(board: Board, x: number, y: number, w: number, h: number, flip = 1, min = 1.2) {
  const f = fit(board.box, x, y, w, h), mid = f.px((board.box[0] + board.box[2]) / 2);
  const at = (mx: number, my: number): [number, number] => [mid + (f.px(mx) - mid) * flip, f.py(my)];
  const [l, t] = at(board.box[0], board.box[3]), [r, b] = at(board.box[2], board.box[1]);
  return {
    s: f.s, at,
    /** The board's edge (Q Dist's outline is a plain rectangle). */
    rect: { x: Math.min(l, r), y: t, w: Math.abs(r - l), h: b - t },
    /** A trace, drawn `upto` of the way along its length (0 to 1). */
    trace(g: CanvasRenderingContext2D, tr: Trace, color: string, upto = 1) {
      if (upto <= 0) return;
      g.strokeStyle = color; g.lineWidth = Math.max(min, tr.w * f.s); g.lineCap = "round"; g.lineJoin = "round";
      let left = upto * traceLength(tr);
      g.beginPath();
      tr.pts.forEach(([px, py], i) => {
        const p = at(px, py);
        if (!i) { g.moveTo(p[0], p[1]); return; }
        if (left <= 0) return;
        const [qx, qy] = tr.pts[i - 1]!, seg = Math.hypot(px - qx, py - qy), k = seg ? Math.min(1, left / seg) : 1, q = at(qx + (px - qx) * k, qy + (py - qy) * k);
        g.lineTo(q[0], q[1]);
        left -= seg;
      });
      g.stroke();
    },
    /** A pad: its copper (square for pin 1) with its drilled hole. */
    pad(g: CanvasRenderingContext2D, p: Pad, color: string, hole: string) {
      const [px, py] = at(p.x, p.y), r = Math.max(1.6, (p.w / 2) * f.s), sx = r * Math.abs(flip);
      g.fillStyle = color;
      if (p.square) g.fillRect(px - sx, py - r, sx * 2, r * 2); else { g.beginPath(); g.ellipse(px, py, Math.max(0.1, sx), r, 0, 0, 6.283); g.fill(); }
      g.fillStyle = hole; g.beginPath(); g.ellipse(px, py, Math.max(0.1, Math.max(0.6, (p.drill / 2) * f.s) * Math.abs(flip)), Math.max(0.6, (p.drill / 2) * f.s), 0, 0, 6.283); g.fill();
    },
  };
}

/** A trace's length in millimetres. */
export const traceLength = (tr: Trace) => tr.pts.reduce((s, [x, y], i) => (i ? s + Math.hypot(x - tr.pts[i - 1]![0], y - tr.pts[i - 1]![1]) : s), 0);

/** The shortest set of straight lines that joins every point (a net's pads, the way a layout tool draws what is left to route). */
export function joinLines(pts: readonly [number, number][]): [number, number][][] {
  if (pts.length < 2) return [];
  const inTree = [0], out: [number, number][][] = [];
  while (inTree.length < pts.length) {
    let best: [number, number, number] = [-1, -1, Infinity];
    for (const i of inTree) pts.forEach((q, j) => {
      if (inTree.includes(j)) return;
      const p = pts[i]!, d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < best[2]) best = [i, j, d];
    });
    inTree.push(best[1]);
    out.push([pts[best[0]]!, pts[best[1]]!]);
  }
  return out;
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
    n,
    /** Runs it a whole memory long; or, given `byAge`, sets each value to `byAge(seconds ago)`. */
    fill(byAge?: (ago: number) => number) { for (let i = 0; i < n; i++) if (byAge) buf[(head + i) % n] = byAge((n - 1 - i) * step); else one(); },
    /** The value `i` steps after the oldest (0 is the oldest, n − 1 the newest). */
    at: (i: number) => buf[(head + Math.max(0, Math.min(n - 1, Math.round(i)))) % n]!,
    /** The value from `ago` seconds back (0 is now). */
    ago: (sec: number) => buf[(head + n - 1 - Math.max(0, Math.min(n - 1, Math.round(sec / step)))) % n]!,
  };
}

export type Memory = ReturnType<typeof trace>;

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
 * TOY_LOUD or less out of the speakers), and returns what stops them; a sound that ends by itself calls `done` then,
 * so the button goes back to Play. Keep every tone it makes at full level below about 4 kHz. Every toy that makes a
 * sound uses this and nothing else. The host's `data-sound` says "on" or "off".
 */
export function toySound(f: Frame, words: string, build: (ctx: AudioContext, out: AudioNode, done: () => void) => () => void) {
  if (typeof AudioContext === "undefined") {
    note(f, "This browser has no Web Audio.");
    return { live: () => null, stop: () => {}, quiet: (_: boolean) => {} };
  }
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
    const c = ctx;
    // a figure scrolled away closes its sound, and a start still waiting for the speakers is then refused: that one is fine
    c.resume().catch((e: unknown) => { if (c.state !== "closed") throw e; });
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    glide(ctx, out.gain, TOY_LOUD);
    const mine = out;
    stop = build(ctx, out, () => { if (out === mine && stop) me.end(); });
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
  const hush = note(f, "Nothing to hear at this setting.");
  hush.style.display = "none";
  f.onDispose(() => {
    b.removeEventListener("click", press);
    const c = ctx;
    end(() => { void c?.close(); });
  });
  show();
  return {
    /** The running context while the sound is on, for a toy to glide its settings. */
    live: () => (stop && ctx ? ctx : null),
    /** Fades the sound out, if it is on. */
    stop: () => { if (stop) me.end(); },
    /** Says there is nothing to hear at a near-silent setting, so nobody turns their volume up to find it. */
    quiet: (q: boolean) => { hush.style.display = q ? "" : "none"; },
  };
}

/**
 * A path from `input` to `dest` through one filter (or a plain wire for null) that can change while the sound plays:
 * the new path fades in while the old one fades out, so a change of setting never clicks.
 */
export function swapPath(ctx: AudioContext, input: AudioNode, dest: AudioNode) {
  let path: { gain: GainNode; first: AudioNode } | null = null;
  const drop = (p: { gain: GainNode; first: AudioNode }) => {
    try { input.disconnect(p.first); } catch { /* the input was already let go (the sound stopped) */ }
    p.first.disconnect(); p.gain.disconnect();
  };
  return {
    set(node: AudioNode | null) {
      const old = path, gain = ctx.createGain();
      gain.gain.value = old ? 0 : 1;
      input.connect(node ?? gain);
      if (node) node.connect(gain);
      gain.connect(dest);
      path = { gain, first: node ?? gain };
      if (!old) return;
      glide(ctx, gain.gain, 1);
      glide(ctx, old.gain.gain, 0);
      setTimeout(() => drop(old), 250);
    },
    end() { if (path) drop(path); path = null; },
  };
}

/** A tone's overtone sizes (index 1 is the note itself) scaled so the wave they add up to peaks at 1. */
export function toneParts(sizes: readonly number[]): Float32Array {
  const parts = Float32Array.from(sizes);
  let peak = 0;
  for (let i = 0; i < 2048; i++) {
    const p = (i / 2048) * 2 * Math.PI;
    let v = 0;
    for (let k = 1; k < sizes.length; k++) v += sizes[k]! * Math.sin(k * p);
    peak = Math.max(peak, Math.abs(v));
  }
  for (let k = 0; k < parts.length; k++) parts[k] = parts[k]! / (peak || 1);
  return parts;
}

/** A tone with these overtone sizes, peaking at 1 (`toneParts`), for an OscillatorNode. */
export function toneWave(ctx: AudioContext, sizes: readonly number[]): PeriodicWave {
  return ctx.createPeriodicWave(new Float32Array(sizes.length), toneParts(sizes), { disableNormalization: true });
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
