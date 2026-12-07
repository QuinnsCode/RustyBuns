// The Circuit basics figures (#7358) on Learn's shared frame (figure-ui.ts): one call builds the picture, a dot
// legend and one slider for each control, then draws `draw(frame, seconds)` each animation frame, or once when
// `still` and again on each change. Plus the two canvas helpers these figures use: text and an arrow.
import { ELECTRON, figureCanvas, figureFrame, frameLoop, legendItem, slider } from "./figure-ui.ts";

export const COLOR = { clay: "#b5774a", pine: ELECTRON, ink: "#f4f1ea", dim: "#8b9096", line: "rgba(244,241,234,.16)" } as const;

export interface Control { name: string; min: number; max: number; step: number; value: number; show: (v: number) => string }
export interface LegendItem { color: string; text: string }
export interface Frame {
  g: CanvasRenderingContext2D;
  /** The canvas's size in CSS pixels. */
  w: number; h: number;
  /** Each control's value, in the order given. */
  values: number[];
}

/** Builds the figure in `el` and returns its dispose function. `height` is the canvas height for a width (CSS px). */
export function mountFrame(el: HTMLElement, o: { label: string; legend: readonly LegendItem[]; controls: readonly Control[]; still: boolean; height?: (w: number) => number; draw: (f: Frame, sec: number) => void }): () => void {
  const f = figureFrame(el, o.label);
  const values = o.controls.map((c) => c.value);
  let sec = 0;
  const { redraw } = figureCanvas(f, o.label, o.height ?? ((w) => Math.min(380, Math.max(240, w * 0.5))), (cv) => o.draw({ g: cv.ctx, w: cv.w, h: cv.h, values }, sec));
  for (const item of o.legend) legendItem(f, item.color, "dot", item.text);
  for (const [i, ctl] of o.controls.entries()) {
    slider(f, { label: ctl.name, min: ctl.min, max: ctl.max, step: ctl.step, value: ctl.value, show: ctl.show, onInput: (v) => { values[i] = v; if (o.still) redraw(); } });
  }
  redraw();
  frameLoop(f, o.still, (dt) => { sec += dt; redraw(); });
  el.dataset.figure = "on";
  return f.dispose;
}

/** Text on the canvas. */
export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, o: { color?: string; size?: number; weight?: number; align?: CanvasTextAlign } = {}) {
  g.fillStyle = o.color ?? COLOR.ink;
  g.font = `${o.weight ?? 600} ${o.size ?? 13}px system-ui, sans-serif`;
  g.textAlign = o.align ?? "center";
  g.fillText(s, x, y);
}

/** A straight arrow from (x0, y0) to (x1, y1). */
export function arrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - Math.cos(a) * 10, y1 - Math.sin(a) * 10); g.stroke();
  g.beginPath(); g.moveTo(x1, y1);
  g.lineTo(x1 - Math.cos(a - 0.45) * 13, y1 - Math.sin(a - 0.45) * 13);
  g.lineTo(x1 - Math.cos(a + 0.45) * 13, y1 - Math.sin(a + 0.45) * 13);
  g.closePath(); g.fill();
}
