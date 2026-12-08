// The Circuit basics figures (#7358) on Learn's shared frame (figure-ui.ts `drawnFigure`, with a dot legend and a
// canvas 240 to 380 px tall), plus the two canvas helpers these figures use: text and an arrow.
import { ELECTRON, drawnFigure, font } from "./figure-ui.ts";

export const COLOR = { clay: "#b5774a", pine: ELECTRON, ink: "#f4f1ea", dim: "#8b9096", line: "rgba(244,241,234,.16)" } as const;

export interface Control { name: string; min: number; max: number; step: number; value: number; show: (v: number) => string }
export interface LegendItem { color: string; text: string }
export interface Frame { g: CanvasRenderingContext2D; w: number; h: number; values: number[] }

/** Builds the figure in `el` and returns its dispose function. `height` is the canvas height for a width (CSS px). */
export function mountFrame(el: HTMLElement, o: { label: string; legend: readonly LegendItem[]; controls: readonly Control[]; still: boolean; height?: (w: number) => number; draw: (f: Frame, sec: number) => void }): () => void {
  return drawnFigure(el, { ...o, controls: o.controls.map((c) => ({ ...c, label: c.name })), height: o.height ?? ((w) => Math.min(380, Math.max(240, w * 0.5))) });
}

/** Text on the canvas. */
export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, o: { color?: string; size?: number; weight?: number; align?: CanvasTextAlign } = {}) {
  g.fillStyle = o.color ?? COLOR.ink;
  font(g, o.size ?? 13, o.weight ?? 600);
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
