// What Explore's toys (#7361) share, on top of the one figure frame (figure-ui.ts): big buttons a finger can hit, a
// picture that grows with the page, a "not to scale" note, a seeded random so a still frame is the same each time, and
// a diode circuit settled by Q Amp's own solver (packages/gear `Circuit`), so the toys show what the real parts do.
import { Circuit } from "@rustybuns/gear/circuit";
import { DIODES, type DiodeId } from "./figure-maths.ts";
import { figureCanvas, figureFrame, frameLoop, type Canvas, type Frame } from "./figure-ui.ts";

const CSS = `
.lf-toy .lf-seg button { min-height: 44px; padding: 8px 16px; font-size: 15px; }
.lf-toy .lf-row input[type=range] { height: 32px; }
.lf-toy .lf-read { font-size: 14px; }
`;

/** A toy: the frame, one canvas `height(w)` tall that `draw` paints each frame (once when `still`, and after `redraw`). */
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

/** The note under a toy that says what is not to scale. */
export function scaleNote(f: Frame, text: string) {
  const p = document.createElement("p");
  p.className = "lf-note";
  p.textContent = text;
  f.controls.append(p);
}

/** A seeded random from 0 to 1. */
export function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Text in the page's face on a canvas. */
export function say(g: CanvasRenderingContext2D, text: string, x: number, y: number, o: { px?: number; weight?: number; color: string; align?: CanvasTextAlign; base?: CanvasTextBaseline }) {
  g.font = `${o.weight ?? 600} ${o.px ?? 13}px ${getComputedStyle(document.body).fontFamily || "system-ui, sans-serif"}`;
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
