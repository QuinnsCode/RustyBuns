// What Explore's toys (#7361) share, on top of the one figure frame (figure-ui.ts): big buttons a finger can hit, a
// picture that grows with the page, a "not to scale" note, a seeded random so a still frame is the same each time, and
// a diode circuit settled by Q Amp's own solver (packages/gear `Circuit`), so the toys show what the real parts do.
import { Circuit } from "@rustybuns/gear/circuit";
import { DIODES, type DiodeId } from "./figure-maths.ts";
import { ELECTRON, figureCanvas, figureFrame, font, frameLoop, HOLE, LOOK, type Canvas, type Frame, type Palette } from "./figure-ui.ts";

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

/** A battery standing up at x from `top` to `bottom`: + (clay) on top, − (teal) below (the other way when `flip`),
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

/** A resistor lying along a wire at (x, y), `w` wide: a zigzag in a rounded body, warm (clay) as `heat` goes from 0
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

/** Play and Stop buttons in one row of the frame's controls; each click calls `play` or `stop`; freed on dispose. */
export function playButton(f: Frame, words: string, play: () => void, stop?: () => void): HTMLButtonElement {
  const row = document.createElement("div");
  row.className = "lf-seg";
  const button = (svg: string, text: string, fn: () => void, data: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset[data] = "";
    b.innerHTML = svg;
    b.append(text);
    b.addEventListener("click", fn);
    f.onDispose(() => b.removeEventListener("click", fn));
    row.append(b);
    return b;
  };
  // lucide (ISC): play, square
  const b = button('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>', words, play, "play");
  if (stop) button('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="5" y="5" rx="2"/></svg>', "Stop", stop, "stop");
  f.controls.append(row);
  return b;
}

/** Fades a sound's gain to nothing over about a tenth of a second, then stops its source: a sound never cuts off dead. */
export function fadeOut(ctx: AudioContext, gain: GainNode | null, src: AudioScheduledSourceNode | null) {
  if (!gain || !src) return;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.setTargetAtTime(0, t, 0.03);
  try { src.stop(t + 0.2); } catch { /* already over */ }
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

/** The last `n` values of something, one taken every `every` seconds of `add`'s dt: a trace that scrolls in real time. */
export function history(n: number, every: number, start = 0) {
  const vals = new Array<number>(n).fill(start);
  let acc = 0;
  return {
    vals,
    add: (dt: number, v: number) => { acc += dt; while (acc >= every) { acc -= every; vals.shift(); vals.push(v); } },
    fill: (fn: (ago: number) => number) => { for (let i = 0; i < n; i++) vals[i] = fn((n - 1 - i) * every); },
  };
}

/** A trace of `vals` (oldest first) in the box x0..x1, y0..y1, from `lo` (bottom) to `hi` (top), with its zero line. */
export function traceLine(g: CanvasRenderingContext2D, pal: Palette, vals: readonly number[], box: { x0: number; y0: number; x1: number; y1: number }, lo: number, hi: number, color: string) {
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
  vals.forEach((v, i) => { const x = box.x0 + 4 + (i / (vals.length - 1)) * (box.x1 - box.x0 - 8); if (i) g.lineTo(x, y(v)); else g.moveTo(x, y(v)); });
  g.stroke();
  return y;
}
