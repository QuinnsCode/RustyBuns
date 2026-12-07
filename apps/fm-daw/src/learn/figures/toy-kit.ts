// What Explore's toys (#7361) share, on top of the one figure frame (figure-ui.ts): big buttons a finger can hit, a
// picture that grows with the page, a "not to scale" note, a seeded random so a still frame is the same each time, and
// a diode circuit settled by Q Amp's own solver (packages/gear `Circuit`), so the toys show what the real parts do.
import { Circuit } from "@rustybuns/gear/circuit";
import type { Board, Pad, Trace } from "./board-data.ts";
import { DIODES, type DiodeId } from "./figure-maths.ts";
import { figureCanvas, figureFrame, fit, font, frameLoop, type Canvas } from "./figure-ui.ts";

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
