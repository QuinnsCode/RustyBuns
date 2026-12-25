// What Learn's figures (#7381) share: the frame (a picture, its legend, a readout, real controls under it), colours on
// the house dark, a canvas that keeps its size and pixel ratio, and a frame loop that stops. Each figure's `mount`
// builds one `figureFrame` and returns its `dispose`, which takes every node, listener and loop away again.
import { token } from "../../tokens.ts";

/** Teal is negative charge (electrons), gold positive (holes): the colours of the 3D models (LEARN_COLORS in
 *  packages/models/src/atoms.ts), so a 2D figure and a 3D one agree. */
export const ELECTRON = "#2fbf9f";
export const HOLE = "#ffb000";
/** Electrons as dots: a lighter teal, so they read over the teal N-type silicon they cross. */
export const SPARK = "#a6f7e3";
/** A lit lamp's warm light (the Explore toys). */
export const LAMP = "#ffd696";

/** The colours a drawing needs, read from the page's tokens (a person's scheme on top) when it mounts. */
export function palette() {
  return { bg: token("--qs-bg"), panel: token("--qs-panel"), line: token("--qs-line"), text: token("--qs-text"), soft: token("--qs-soft"), main: token("--qs-main"), electron: ELECTRON, hole: HOLE, lamp: LAMP };
}
export type Palette = ReturnType<typeof palette>;

const CSS = `
.lf { font: 14px/1.4 var(--q-thin, system-ui, sans-serif); color: var(--qs-text, #eef1f2); background: var(--qs-panel, #191c1f);
  border: 1px solid var(--qs-line, #2a2f33); border-radius: 14px; padding: 12px; display: grid; gap: 10px; min-width: 0; max-width: 100%; box-sizing: border-box; }
.lf-pic { position: relative; width: 100%; min-width: 0; }
.lf-pic canvas { display: block; width: 100%; touch-action: none; border-radius: 10px; background: var(--qs-bg, #111315); }
.lf-pic canvas:focus-visible { outline: 2px solid var(--qs-main, #ffb000); outline-offset: 2px; }
.lf-legend { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; color: var(--qs-soft, #99a2a7); margin: 0; padding: 0; list-style: none; }
.lf-legend li { display: flex; align-items: center; gap: 6px; border: 0; padding: 0; margin: 0; background: none; }
.lf-legend li::before, .lf-legend li::after { content: none; }
.lf-legend svg { flex: none; }
.lf-read { font: 600 13px/1.4 var(--q-thin, system-ui, sans-serif); font-variant-numeric: tabular-nums; display: flex; flex-wrap: wrap; gap: 2px 16px; }
.lf-read span { border: 0; padding: 0; margin: 0; }
.lf-read b { font-weight: 400; color: var(--qs-soft, #99a2a7); margin-right: 4px; }
.lf-ctl { display: grid; gap: 8px; }
.lf-row { display: grid; grid-template-columns: minmax(84px, max-content) 1fr minmax(72px, max-content); align-items: center; gap: 10px; }
.lf-row label { font-weight: 600; font-size: 13px; }
.lf-row output { font-variant-numeric: tabular-nums; font-size: 13px; text-align: right; }
.lf-row input[type=range] { width: 100%; min-width: 0; accent-color: var(--qs-main, #ffb000); }
.lf-seg { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.lf-seg > span { font-weight: 600; font-size: 13px; margin-right: 4px; }
.lf button { font: 600 13px var(--q-thin, system-ui, sans-serif); color: var(--qs-text, #eef1f2); background: var(--qs-bg, #111315);
  border: 1px solid var(--qs-line, #2a2f33); border-radius: 999px; padding: 5px 12px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.lf button[aria-pressed=true] { background: var(--qs-main, #ffb000); color: var(--qs-on-main, #111315); border-color: var(--qs-main, #ffb000); }
.lf button:focus-visible { outline: 2px solid var(--qs-main, #ffb000); outline-offset: 2px; }
.lf [hidden] { display: none !important; }
.lf-note { font-size: 12px; color: var(--qs-soft, #99a2a7); margin: 0; }
.lf-fill { height: clamp(240px, 56vw, 440px); border-radius: 10px; overflow: hidden; background: #0b0e14; }
.lf-fill canvas { position: absolute; inset: 0; height: 100%; border-radius: 0; background: none; touch-action: auto; }
.lf-tag { position: absolute; transform: translate(-50%, -50%); pointer-events: none; font-weight: 700; font-size: 12px; white-space: nowrap; text-shadow: 0 1px 4px #000; }
/* a finger needs 44 px to hit: pickers and sliders grow on a touch screen, the mouse keeps the slim ones */
@media (pointer: coarse) { .lf button { min-height: 44px; } .lf-row input[type=range] { height: 44px; margin: 0; } }
@media (max-width: 420px) { .lf { padding: 10px; } .lf-row { grid-template-columns: 1fr minmax(64px, max-content); } .lf-row input[type=range] { grid-column: 1 / -1; grid-row: 2; } }
`;

export interface Frame {
  /** The figure's host: the element the lesson page mounted it in (its `data-figure` is the state `qlearn.state()` reads). */
  host: HTMLElement;
  root: HTMLElement;
  pic: HTMLElement;
  legend: HTMLUListElement;
  readout: HTMLElement;
  controls: HTMLElement;
  /** Runs `fn` at dispose. */
  onDispose: (fn: () => void) => void;
  dispose: () => void;
}

/** The frame a figure lives in, appended to `el`. `name` is its accessible name. */
export function figureFrame(el: HTMLElement, name: string): Frame {
  const root = document.createElement("figure");
  root.className = "lf";
  root.setAttribute("aria-label", name);
  const style = document.createElement("style");
  style.textContent = CSS;
  const pic = document.createElement("div"), legend = document.createElement("ul"), readout = document.createElement("div"), controls = document.createElement("div");
  pic.className = "lf-pic";
  legend.className = "lf-legend";
  legend.setAttribute("aria-label", "Legend");
  readout.className = "lf-read";
  readout.setAttribute("aria-live", "polite");
  controls.className = "lf-ctl";
  // plain (data-plain="1", an Explore page's picture): no readout, so no formula or symbol reaches a young lesson
  if (el.dataset.plain === "1") readout.hidden = true;
  root.append(style, pic, legend, readout, controls);
  root.style.margin = "0";
  el.append(root);
  // a mounted frame is a figure on screen: qlearn.state() reads this, and a figure that forgot to say so read "off"
  el.dataset.figure = "on";
  // the lesson page sizes a host whose direct child is .lf to fit it: the picture and its controls set the height
  const undo: (() => void)[] = [];
  let gone = false;
  return {
    host: el, root, pic, legend, readout, controls,
    onDispose: (fn) => { undo.push(fn); },
    dispose: () => {
      if (gone) return;
      gone = true;
      for (const fn of undo.reverse()) fn();
      root.remove();
    },
  };
}

export type Mark = "line" | "dash" | "dot" | "ring" | "band" | "box" | "plus" | "minus";
const SVG = "http://www.w3.org/2000/svg";

/** One legend entry: a small picture of the mark and its words. */
export function legendItem(f: Frame, color: string, mark: Mark, words: string) {
  const li = document.createElement("li"), svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", "22");
  svg.setAttribute("height", "12");
  svg.setAttribute("aria-hidden", "true");
  const shape = (tag: string, attrs: Record<string, string>) => {
    const s = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
    svg.append(s);
  };
  if (mark === "line" || mark === "dash") shape("line", { x1: "1", y1: "6", x2: "21", y2: "6", stroke: color, "stroke-width": "2.5", ...(mark === "dash" ? { "stroke-dasharray": "4 3" } : {}) });
  else if (mark === "dot") shape("circle", { cx: "11", cy: "6", r: "4", fill: color });
  else if (mark === "ring") shape("circle", { cx: "11", cy: "6", r: "3.5", fill: "none", stroke: color, "stroke-width": "2" });
  else if (mark === "band") shape("rect", { x: "1", y: "2", width: "20", height: "8", rx: "2", fill: color });
  else if (mark === "box") shape("rect", { x: "1.75", y: "2.75", width: "18.5", height: "6.5", rx: "2", fill: "none", stroke: color, "stroke-width": "1.5" });
  else {
    shape("line", { x1: "6", y1: "6", x2: "16", y2: "6", stroke: color, "stroke-width": "2.5" });
    if (mark === "plus") shape("line", { x1: "11", y1: "1", x2: "11", y2: "11", stroke: color, "stroke-width": "2.5" });
  }
  li.append(svg, words);
  f.legend.append(li);
  return li;
}

/** A small note under the controls. */
export function note(f: Frame, text: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.className = "lf-note";
  p.textContent = text;
  f.controls.append(p);
  return p;
}

/** Sets the readout to `pairs` of a name and a value. */
export function setReadout(f: Frame, pairs: [string, string][]) {
  f.readout.replaceChildren(...pairs.map(([k, v]) => {
    const s = document.createElement("span"), b = document.createElement("b");
    b.textContent = k;
    s.append(b, v);
    return s;
  }));
}

let ids = 0;

export interface SliderOpts {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  /** What the value reads as, beside the slider and to a screen reader. */
  show: (v: number) => string;
  onInput: (v: number) => void;
}

/** A labelled range input with its value beside it: the keyboard's way to move a figure. */
export function slider(f: Frame, o: SliderOpts): HTMLInputElement {
  const row = document.createElement("div"), label = document.createElement("label"), input = document.createElement("input"), out = document.createElement("output");
  row.className = "lf-row";
  input.type = "range";
  input.id = `lf-${++ids}`;
  label.htmlFor = input.id;
  label.textContent = o.label;
  Object.assign(input, { min: String(o.min), max: String(o.max), step: String(o.step), value: String(o.value) });
  const show = () => { const t = o.show(Number(input.value)); out.textContent = t; input.setAttribute("aria-valuetext", t); };
  const on = () => { show(); o.onInput(Number(input.value)); };
  input.addEventListener("input", on);
  f.onDispose(() => input.removeEventListener("input", on));
  show();
  row.append(label, input, out);
  f.controls.append(row);
  return input;
}

/** A row of buttons, one pressed at a time. Returns the row. */
export function choice<T extends string>(f: Frame, label: string, options: readonly { id: T; words: string }[], value: T, onPick: (id: T) => void): HTMLElement {
  const row = document.createElement("div"), name = document.createElement("span");
  row.className = "lf-seg";
  row.setAttribute("role", "group");
  name.textContent = label;
  row.setAttribute("aria-label", label);
  row.append(name);
  const buttons = options.map((o) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = o.words;
    b.dataset.id = o.id;
    const on = () => { press(o.id); onPick(o.id); };
    b.addEventListener("click", on);
    f.onDispose(() => b.removeEventListener("click", on));
    row.append(b);
    return b;
  });
  const press = (id: T) => { for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.id === id)); };
  press(value);
  f.controls.append(row);
  return row;
}

export interface Canvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** The drawing size in CSS pixels (the context is scaled to the pixel ratio). */
  w: number;
  h: number;
}

/**
 * A canvas in the frame's picture, as wide as the frame and `aspect(width)` tall, redrawn by `draw` whenever its size
 * changes. Call the returned `redraw` after a change.
 */
export function figureCanvas(f: Frame, label: string, aspect: (w: number) => number, draw: (c: Canvas) => void): { c: Canvas; redraw: () => void } {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  f.pic.append(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  const c: Canvas = { canvas, ctx, w: 0, h: 0 };
  const size = () => {
    const w = Math.max(240, Math.round(f.pic.clientWidth || 600)), h = Math.round(aspect(w)), r = Math.min(window.devicePixelRatio || 1, 2);
    if (w === c.w && h === c.h && canvas.width === Math.round(w * r)) return false;
    c.w = w;
    c.h = h;
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
    canvas.style.height = `${h}px`;
    ctx.setTransform(r, 0, 0, r, 0, 0);
    return true;
  };
  const redraw = () => { size(); ctx.clearRect(0, 0, c.w, c.h); draw(c); };
  const ro = new ResizeObserver(() => { if (size()) redraw(); });
  ro.observe(f.pic);
  f.onDispose(() => ro.disconnect());
  size();
  return { c, redraw };
}

/**
 * Calls `step(now)` every animation frame while `el` is on screen and `run` last said true; `stop()` ends it for good.
 * Battery: a figure scrolled out of view draws nothing until it comes back. Without IntersectionObserver it is on screen.
 */
export function screenLoop(el: Element, step: (now: number) => void, on = true): { run: (on: boolean) => void; stop: () => void } {
  let raf = 0, seen = typeof IntersectionObserver === "undefined", done = false;
  const sync = () => {
    const want = on && seen && !done;
    if (want && !raf) raf = requestAnimationFrame(go);
    else if (!want && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  const go = (now: number) => { raf = 0; step(now); sync(); };
  const io = seen ? null : new IntersectionObserver((es) => { seen = es[es.length - 1]?.isIntersecting ?? seen; sync(); });
  io?.observe(el);
  sync();
  return { run: (o) => { on = o; sync(); }, stop: () => { done = true; io?.disconnect(); sync(); } };
}

/** A frame loop calling `tick(seconds since the last)` while on screen, until dispose. A `still` one runs only while the switch
 *  it hands back is on: sound the reader started needs its clock, Reduce Motion or not. */
export function frameLoop(f: Frame, still: boolean, tick: (dt: number) => void) {
  let last = performance.now();
  const loop = screenLoop(f.host, (now) => {
    // a frame can be stamped a little before the loop began, so a step is never below 0; back on screen, at most 0.1 s
    tick(Math.min(Math.max(0, (now - last) / 1000), 0.1));
    last = now;
  }, !still);
  f.onDispose(loop.stop);
  return (on: boolean) => loop.run(on || !still);
}

/** A number from a data attribute, or undefined if it is missing or not a number from `lo` to `hi`. */
export function dataNumber(el: HTMLElement, key: string, lo: number, hi: number): number | undefined {
  const raw = el.dataset[key];
  if (raw === undefined || raw.trim() === "") return undefined;
  const v = Number(raw);
  return Number.isFinite(v) && v >= lo && v <= hi ? v : undefined;
}

/** One of `list` from a data attribute, or undefined. */
export function dataPick<T extends string>(el: HTMLElement, key: string, list: readonly T[]): T | undefined {
  const raw = el.dataset[key];
  return list.find((x) => x === raw);
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing helpers

/** A plot area inside the canvas, with room for axis labels. */
export interface Plot { x0: number; y0: number; x1: number; y1: number }

export function plotArea(c: Canvas, pad = { l: 56, r: 14, t: 14, b: 44 }): Plot {
  return { x0: pad.l, y0: pad.t, x1: c.w - pad.r, y1: c.h - pad.b };
}

let face = "";
/** The page's body face (`--q-thin` on Learn), read from its computed style once: canvas text wears the letters the words around it do. */
export function bodyFace(): string {
  if (!face) face = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  return face;
}

/** Sets canvas text to the page's body face at `px` and `weight`. */
export function font(ctx: CanvasRenderingContext2D, px: number, weight = 400) {
  ctx.font = `${weight} ${px}px ${bodyFace()}`;
}

/** The axes' names, units in brackets: the x one under the plot, the y one turned up its left side. */
export function axisNames(c: Canvas, p: Plot, pal: Palette, x: string, y: string) {
  const { ctx } = c;
  font(ctx, 12, 600);
  ctx.fillStyle = pal.soft;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(x, (p.x0 + p.x1) / 2, c.h - 6);
  ctx.save();
  ctx.translate(13, (p.y0 + p.y1) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  ctx.fillText(y, 0, 0);
  ctx.restore();
}

/** A tick label and a faint grid line. */
export function gridX(c: Canvas, p: Plot, pal: Palette, x: number, label: string, strong = false) {
  const { ctx } = c;
  ctx.strokeStyle = strong ? pal.soft : pal.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(Math.round(x) + 0.5, p.y0);
  ctx.lineTo(Math.round(x) + 0.5, p.y1);
  ctx.stroke();
  if (!label) return;
  font(ctx, 11);
  ctx.fillStyle = pal.soft;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(label, x, p.y1 + 5);
}

export function gridY(c: Canvas, p: Plot, pal: Palette, y: number, label: string, strong = false) {
  const { ctx } = c;
  ctx.strokeStyle = strong ? pal.soft : pal.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(p.x0, Math.round(y) + 0.5);
  ctx.lineTo(p.x1, Math.round(y) + 0.5);
  ctx.stroke();
  if (!label) return;
  font(ctx, 11);
  ctx.fillStyle = pal.soft;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(label, p.x0 - 6, y);
}

/** A hole: a ring, the way the 3D models draw one. */
export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, r * 0.45);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** The figure's contract (the lesson frame's registry loads a file and calls this). */
export type Mount = (el: HTMLElement, opts: { still: boolean }) => () => void;

// ---------------------------------------------------------------------------------------------------------------
// A drawn figure: one canvas, a slider per control, a legend, and `draw` each frame (or once when still, and on input)

export interface Control { label: string; min: number; max: number; step: number; value: number; show: (v: number) => string }
export interface Key { color: string; text: string; mark?: Mark }
/** What `draw` gets: the canvas, its size in CSS px, each control's value, and `set` to move a control from the figure's own clock. */
export interface Drawing { g: CanvasRenderingContext2D; w: number; h: number; values: number[]; set: (i: number, v: number) => void }

/** Builds the figure in `el` and returns its dispose. `height(w)` is the canvas height for a width, in CSS px. */
export function drawnFigure(el: HTMLElement, o: { label: string; controls: readonly Control[]; legend: readonly Key[]; still: boolean; height: (w: number) => number; draw: (d: Drawing, sec: number) => void }): () => void {
  const f = figureFrame(el, o.label);
  const values = o.controls.map((c) => c.value), inputs: HTMLInputElement[] = [];
  const set = (i: number, v: number) => {
    const input = inputs[i], c = o.controls[i];
    values[i] = v;
    if (!input || !c) return;
    input.value = String(v);
    const t = c.show(v), out = input.parentElement?.querySelector("output");
    if (out) out.textContent = t;
    input.setAttribute("aria-valuetext", t);
  };
  let sec = 0;
  const { c, redraw } = figureCanvas(f, o.label, o.height, (cv) => o.draw({ g: cv.ctx, w: cv.w, h: cv.h, values, set }, sec));
  // nothing here is dragged, so a finger on the picture still scrolls the page
  c.canvas.style.touchAction = "auto";
  for (const k of o.legend) legendItem(f, k.color, k.mark ?? "dot", k.text);
  o.controls.forEach((ctl, i) => inputs.push(slider(f, { ...ctl, onInput: (v) => { values[i] = v; redraw(); } })));
  redraw();
  frameLoop(f, o.still, (dt) => { sec += dt; redraw(); });
  el.dataset.figure = "on";
  return f.dispose;
}

/** The board lessons' colours: the night sky, board green, ink, copper on each side, silkscreen and a drilled hole. */
export const LOOK = {
  sky: "#0b0e14", board: "#15382b", ink: "#f4f1ea", dim: "#8b9096", line: "#2a3038",
  gold: "#ffb000", goldLit: "#ffd23f", pine: "#2fb79c", top: "#c98a4b", bottom: "#5b8fd6", silk: "#f3f1e8", hole: "#05070a",
  /** A pad's tinned copper, the board's cut edge and a hole to drill, as the fab-file figures draw them. */
  pad: "#d8b25c", edge: "#e8d9a8", drill: "#ff8f6b",
};

/** A board figure's height: as a lesson's wonder (lc-big) 58 % of the window's width, from `min` to 440 px; in a step 230 px. */
export const boardHeight = (el: HTMLElement, min = 250) => () => (el.classList.contains("lc-big") ? Math.min(440, Math.max(min, 0.58 * innerWidth)) : 230);

/** Fits a box in millimetres ([left, bottom, right, top], Y up) into a rectangle of the canvas: mm → px. */
export function fit(box: readonly [number, number, number, number], x: number, y: number, w: number, h: number) {
  const s = Math.min(w / (box[2] - box[0]), h / (box[3] - box[1]));
  const ox = x + (w - (box[2] - box[0]) * s) / 2, oy = y + (h - (box[3] - box[1]) * s) / 2;
  return { s, px: (mx: number) => ox + (mx - box[0]) * s, py: (my: number) => oy + (box[3] - my) * s };
}
