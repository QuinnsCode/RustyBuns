// The frame the Circuit basics figures (#7358) share: a canvas on top, a legend, and one labelled range input for each
// control, its value and unit beside it. It sizes the canvas to the screen, runs the frame loop (or draws one still
// frame when `still`, and again on each change), and frees all of it on dispose. Two control columns from 360 px up.
const CLAY = "#b5774a";
export const COLOR = { clay: CLAY, pine: "#2fb79c", ink: "#f4f1ea", dim: "#8b9096", line: "rgba(244,241,234,.16)", wire: "#3a2a1f" } as const;

export interface Control { name: string; min: number; max: number; step: number; value: number; show: (v: number) => string }
export interface LegendItem { color: string; text: string }
export interface Frame {
  g: CanvasRenderingContext2D;
  /** The canvas's size in CSS pixels. */
  w: number; h: number;
  /** Each control's value, in the order given. */
  values: number[];
}

/** Draws `draw(frame, seconds)` each animation frame (or once, still); returns the dispose function. */
export function mountFrame(el: HTMLElement, o: { label: string; legend: readonly LegendItem[]; controls: readonly Control[]; still: boolean; height?: string; draw: (f: Frame, sec: number) => void }): () => void {
  const oldHeight = el.style.height;
  el.style.height = "auto";
  const box = document.createElement("div");
  box.style.cssText = "display:grid;grid-template-columns:minmax(0,1fr);gap:10px;padding:0 0 14px";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", o.label);
  canvas.style.cssText = "display:block;width:100%;height:" + (o.height ?? "clamp(240px,52vw,380px)");
  const legend = document.createElement("ul");
  legend.style.cssText = "list-style:none;margin:0;padding:0 14px;display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;color:" + COLOR.ink;
  for (const item of o.legend) {
    const li = document.createElement("li"), dot = document.createElement("span");
    li.style.cssText = "display:inline-flex;align-items:center;gap:6px";
    dot.style.cssText = `width:12px;height:12px;border-radius:50%;flex:none;background:${item.color}`;
    li.append(dot, item.text);
    legend.append(li);
  }
  const controls = document.createElement("div");
  controls.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 16px;padding:0 14px";
  const values = o.controls.map((c) => c.value);
  for (const [i, c] of o.controls.entries()) {
    const label = document.createElement("label"), top = document.createElement("span"), out = document.createElement("output"), input = document.createElement("input");
    label.style.cssText = "display:grid;gap:2px;font-size:14px;font-weight:600;color:" + COLOR.ink;
    top.style.cssText = "display:flex;justify-content:space-between;gap:8px";
    out.style.cssText = `font-variant-numeric:tabular-nums;color:${CLAY};white-space:nowrap`;
    input.type = "range"; input.min = String(c.min); input.max = String(c.max); input.step = String(c.step); input.value = String(c.value);
    input.style.cssText = `width:100%;height:32px;margin:0;accent-color:${CLAY}`;
    input.dataset.control = c.name;
    const show = () => { out.textContent = c.show(values[i]!); };
    input.addEventListener("input", () => { values[i] = input.valueAsNumber; show(); if (o.still) paint(0); });
    show();
    top.append(c.name, out);
    label.append(top, input);
    controls.append(label);
  }
  box.append(canvas, legend, controls);
  el.append(box);

  const g = canvas.getContext("2d");
  const frame: Frame | null = g ? { g, w: 1, h: 1, values } : null;
  const size = () => {
    if (!frame) return;
    const r = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
    frame.w = Math.max(1, r.width); frame.h = Math.max(1, r.height);
    canvas.width = Math.round(frame.w * k); canvas.height = Math.round(frame.h * k);
    frame.g.setTransform(k, 0, 0, k, 0, 0);
  };
  const paint = (sec: number) => { if (frame) { frame.g.clearRect(0, 0, frame.w, frame.h); o.draw(frame, sec); } };
  let raf = 0;
  const t0 = performance.now();
  const tick = (now: number) => { paint((now - t0) / 1000); raf = requestAnimationFrame(tick); };
  const ro = new ResizeObserver(() => { size(); if (o.still) paint(0); });
  ro.observe(canvas);
  size();
  if (o.still) paint(0); else raf = requestAnimationFrame(tick);
  el.dataset.figure = "on";
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    // keep the space the figure took, so the page doesn't jump when it is freed off screen
    el.style.minHeight = `${el.offsetHeight}px`;
    box.remove();
    el.style.height = oldHeight;
  };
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

/** A number with a unit, scaled to µ, m, k or M so it reads at a glance: si(0.00149, "A") is "1.49 mA". */
export function si(x: number, unit: string, digits = 3): string {
  const a = Math.abs(x);
  const [k, p] = a === 0 ? [1, ""] : a >= 1e6 ? [1e-6, "M"] : a >= 1e3 ? [1e-3, "k"] : a >= 1 ? [1, ""] : a >= 1e-3 ? [1e3, "m"] : [1e6, "µ"];
  return `${Number((x * k).toPrecision(digits))} ${p}${unit}`;
}
