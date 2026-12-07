// The frame the board lessons' figures share (#7360): a canvas that fills the figure, a bar under it with one labelled
// range input for each control (its value and unit beside it), and a legend. The figure draws; this sizes the canvas,
// redraws on resize and on input, runs the clock when it may move, and frees all of it on dispose.

export interface Control { label: string; min: number; max: number; step: number; value: number; show: (v: number) => string }
export interface Key { color: string; text: string; line?: boolean }
export interface Frame {
  g: CanvasRenderingContext2D;
  /** The canvas size in CSS pixels. */
  w: number; h: number;
  /** Each control's value now, in the order given. */
  values: number[];
  /** Sets a control from the figure's own clock (its slider moves too). */
  set: (i: number, v: number) => void;
}
export interface FrameOptions {
  label: string;
  controls: Control[];
  legend: Key[];
  /** Draws one frame. `sec` is the clock (0 when still). */
  draw: (f: Frame, sec: number) => void;
  still: boolean;
  /** The picture's smallest height in px on a phone (default 250). */
  minHeight?: number;
}

export const LOOK = {
  sky: "#0b0e14", board: "#15382b", ink: "#f4f1ea", dim: "#8b9096", line: "#2a3038",
  clay: "#b5774a", clayLit: "#e0a476", pine: "#2fb79c", top: "#c98a4b", bottom: "#5b8fd6", silk: "#f3f1e8", hole: "#05070a",
};

export function mountFrame(el: HTMLElement, o: FrameOptions): () => void {
  const wrap = document.createElement("div");
  // "lf": the figure brings its own frame, so the page lets it size its box (the picture, then the bar under it).
  wrap.className = "lf";
  wrap.style.cssText = "display:grid;grid-template-columns:minmax(0,1fr)";
  const view = document.createElement("div");
  const big = el.classList.contains("lc-big");
  view.style.cssText = `position:relative;height:${big ? `clamp(${o.minHeight ?? 250}px, 58vw, 440px)` : "230px"}`;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", o.label);
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  view.append(canvas);
  const bar = document.createElement("div");
  bar.style.cssText = "display:grid;gap:4px 14px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));padding:8px 12px;background:rgba(11,14,20,.88);font:600 13px system-ui,sans-serif;color:" + LOOK.ink;
  let paint = () => {};
  const values = o.controls.map((c) => c.value), inputs: HTMLInputElement[] = [], outs: HTMLOutputElement[] = [];
  o.controls.forEach((c, i) => {
    const lab = document.createElement("label");
    lab.style.cssText = "display:grid;grid-template-columns:auto 1fr;align-items:center;gap:0 8px";
    const name = document.createElement("span"), out = document.createElement("output"), input = document.createElement("input");
    name.textContent = c.label;
    out.style.cssText = "justify-self:end;color:" + LOOK.clayLit;
    Object.assign(input, { type: "range", min: String(c.min), max: String(c.max), step: String(c.step), value: String(c.value) });
    input.setAttribute("aria-label", c.label);
    input.style.cssText = `grid-column:1/-1;width:100%;min-width:0;height:28px;accent-color:${LOOK.clay}`;
    input.addEventListener("input", () => { values[i] = Number(input.value); out.textContent = c.show(values[i]); paint(); });
    out.textContent = c.show(c.value);
    lab.append(name, out, input);
    bar.append(lab);
    inputs.push(input); outs.push(out);
  });
  const legend = document.createElement("div");
  legend.style.cssText = "grid-column:1/-1;display:flex;flex-wrap:wrap;gap:2px 14px;font-weight:500;font-size:12px;color:" + LOOK.dim;
  for (const k of o.legend) {
    const item = document.createElement("span"), sw = document.createElement("i");
    sw.style.cssText = `display:inline-block;width:14px;height:${k.line ? 3 : 10}px;border-radius:2px;margin-right:6px;vertical-align:${k.line ? 3 : 0}px;background:${k.color}`;
    item.append(sw, k.text);
    legend.append(item);
  }
  bar.append(legend);
  wrap.append(view, bar);
  el.append(wrap);
  el.dataset.figure = "on";

  const g = canvas.getContext("2d");
  if (!g) { wrap.remove(); return () => {}; }
  const f: Frame = { g, w: 1, h: 1, values, set: (i, v) => { values[i] = v; inputs[i].value = String(v); outs[i].textContent = o.controls[i].show(v); } };
  let raf = 0, t0 = performance.now(), sec = 0;
  const size = () => {
    const r = view.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
    f.w = Math.max(1, r.width); f.h = Math.max(1, r.height);
    canvas.width = Math.round(f.w * k); canvas.height = Math.round(f.h * k);
    g.setTransform(k, 0, 0, k, 0, 0);
  };
  paint = () => { f.g.clearRect(0, 0, f.w, f.h); o.draw(f, sec); };
  // a frame can be stamped a little before the mount, so the clock never goes below 0
  const tick = (now: number) => { sec = Math.max(0, (now - t0) / 1000); paint(); raf = requestAnimationFrame(tick); };
  const ro = new ResizeObserver(() => { size(); paint(); });
  ro.observe(view);
  size();
  if (o.still) paint(); else raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); wrap.remove(); el.dataset.figure = "off"; t0 = 0; };
}

/** Fits a box in millimetres ([left, bottom, right, top], Y up) into a rectangle of the canvas: mm → px. */
export function fit(box: readonly [number, number, number, number], x: number, y: number, w: number, h: number) {
  const s = Math.min(w / (box[2] - box[0]), h / (box[3] - box[1]));
  const ox = x + (w - (box[2] - box[0]) * s) / 2, oy = y + (h - (box[3] - box[1]) * s) / 2;
  return { s, px: (mx: number) => ox + (mx - box[0]) * s, py: (my: number) => oy + (box[3] - my) * s };
}
