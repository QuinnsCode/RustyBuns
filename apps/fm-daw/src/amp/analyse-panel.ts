// Q Amp's Analyse panel (#7570): a pedal's four plots at its knob as it is set now, with the player's parts.
// Frequency response, transfer curve, harmonics with THD, and THD against input level, solved in a worker
// (analyse-worker.ts, numbers from ../circuit/analyse.ts) and kept by pedal + knob + parts + level, so reopening
// is instant. Drawn on 2D canvases the way the Learn figures draw (learn/figures/clip-compare.ts): one accent
// colour (the house clay), grey axes, readable ticks; Q Amp is a dark page.
import "./analyse.css";
import { check } from "@rustybuns/util/guard";
import { LEVELS, SWING } from "../circuit/analyse.ts";
import { AnalyseAsk, AnalyseReply, askKey } from "./analyse-ask.ts";
import { h, iconButton } from "./dom.ts";

type Ask = Omit<AnalyseAsk, "id" | "level">;
type Result = NonNullable<AnalyseReply["result"]>;
export type PlotId = "response" | "transfer" | "harmonics" | "thd";

const PLOTS: { id: PlotId; title: string; alt: string }[] = [
  { id: "response", title: "Frequency response", alt: "Gain in dB and phase against frequency, 20 Hz to 20 kHz" },
  { id: "transfer", title: "Transfer curve", alt: "Output volts against input volts for a slow 5 V swing" },
  { id: "harmonics", title: "Harmonics", alt: "The first ten harmonics of a 1 kHz tone, in dB under the loudest" },
  { id: "thd", title: "THD against input level", alt: "Total harmonic distortion against input level, 10 mV to 5 V" },
];

/** Harmonics level slider: 10 mV to 5 V on a log dial, 0.5 V (a hot pickup) to start. */
const LO = Math.log10(LEVELS[0]!), HI = Math.log10(LEVELS[LEVELS.length - 1]!);
const volts = (v: number) => (v < 1 ? `${Math.round(v * 1000)} mV` : `${Number(v.toPrecision(2))} V`);
const hz = (f: number) => (f >= 1000 ? `${Number((f / 1000).toPrecision(2))}k` : `${Math.round(f)}`);
const pct = (x: number) => { const p = x * 100; return p >= 100 ? `${Math.round(p)}%` : p >= 1 ? `${p.toFixed(1)}%` : `${p.toFixed(2)}%`; };
const signed = (db: number) => `${db >= 0 ? "+" : "−"}${Math.abs(db).toFixed(1)}`;

export interface AnalysePanel {
  el: HTMLElement;
  /** Opens on `ask` (its name in the title, its knob in the note) and runs it if it isn't cached. */
  open(ask: Ask, name: string, note: string): Promise<void>;
  close(): void;
  /** What a probe or a test reads: which pedal, how many plots are drawn, the readouts. */
  state(): { open: boolean; pedal: string | null; busy: boolean; why: string; plots: PlotId[]; readouts: Record<PlotId, string> };
}

export function analysePanel(): AnalysePanel {
  const el = h("section", "analyse");
  el.hidden = true;
  el.tabIndex = -1;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Analyse a pedal");
  const title = h("span", "analyse-title"), note = h("span", "analyse-note"), status = h("p", "analyse-status");
  const close = iconButton("x", "Close", () => api.close());
  el.addEventListener("keydown", (e) => { if (e.key === "Escape") api.close(); });

  const level = h("input");
  Object.assign(level, { type: "range", min: String(LO), max: String(HI), step: "0.01", value: String(Math.log10(0.5)) });
  level.setAttribute("aria-label", "Input level for the harmonics");
  const levelOut = h("output", "analyse-level", volts(0.5));
  level.addEventListener("input", () => { levelOut.textContent = volts(levelV()); });
  level.addEventListener("change", () => void run());
  const levelV = () => Number((10 ** Number(level.value)).toPrecision(2));

  const cards = PLOTS.map((p) => {
    const canvas = h("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", p.alt);
    const readout = h("p", "analyse-readout");
    const extra = p.id === "harmonics" ? [h("label", "analyse-slider", "1 kHz in at", level, levelOut)] : [];
    const card = h("figure", "analyse-card", h("figcaption", "", p.title), ...extra, h("div", "analyse-pic", canvas), readout);
    card.dataset.plot = p.id;
    return { ...p, canvas, readout, card };
  });
  el.append(h("div", "analyse-top", title, note, close), status, h("div", "analyse-grid", ...cards.map((c) => c.card)));

  // ---- the worker, and the cache ----
  let worker: Worker | null = null, asked = 0;
  const waiting = new Map<number, (r: AnalyseReply) => void>();
  const cache = new Map<string, Result>();
  const solve = (a: AnalyseAsk): Promise<AnalyseReply> => new Promise((done) => {
    if (!worker) {
      worker = new Worker(new URL("./analyse-worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<unknown>) => {
        const r = check(AnalyseReply, e.data);
        if (r) { waiting.get(r.id)?.(r); waiting.delete(r.id); }
      };
    }
    waiting.set(a.id, done);
    worker.postMessage(a);
  });

  let ask: Ask | null = null, shown: Result | null = null, busy = false, why = "";
  const drawn = new Set<PlotId>();
  async function run(): Promise<void> {
    if (!ask) return;
    const full = { ...ask, level: levelV() }, key = askKey(full);
    const hit = cache.get(key);
    if (hit) { shown = hit; why = ""; paint(); return; }
    const id = ++asked;
    busy = true; paint();
    const r = await solve({ ...full, id });
    if (id !== asked) return; // a newer ask is on its way
    busy = false;
    why = r.why ?? "";
    if (r.result) { cache.set(key, r.result); shown = r.result; }
    paint();
  }

  // ---- drawing ----
  const colours = () => {
    const css = getComputedStyle(el), v = (n: string, d: string) => css.getPropertyValue(n).trim() || d;
    return { accent: v("--qs-main", "#b5774a"), ink: v("--qs-text", "#eceef1"), dim: v("--qs-soft", "#9aa1ab"), line: v("--qs-line", "#2a2f36") };
  };
  function paint(): void {
    status.textContent = why ? `Won't run: ${why}` : busy ? "Solving the circuit…" : shown?.misses ? `The solver gave up on ${shown.misses} steps: read these with care.` : "";
    el.classList.toggle("busy", busy);
    drawn.clear();
    for (const c of cards) {
      c.readout.textContent = shown ? READOUT[c.id](shown) : "";
      if (shown && draw(c.canvas, c.id, shown)) drawn.add(c.id);
    }
  }
  function draw(canvas: HTMLCanvasElement, id: PlotId, r: Result): boolean {
    const ctx = canvas.getContext("2d"), box = canvas.parentElement;
    if (!ctx || !box) return false;
    const w = box.clientWidth, hgt = box.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    if (!w || !hgt) return false;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(hgt * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    PAINT[id](new Plot(ctx, w, hgt, colours()), r);
    return true;
  }
  const ro = new ResizeObserver(() => { if (!el.hidden && shown) paint(); });
  for (const c of cards) ro.observe(c.card);

  const api: AnalysePanel = {
    el,
    async open(a, name, n) {
      ask = a;
      title.textContent = `${name}, analysed`;
      note.textContent = n;
      el.hidden = false;
      el.focus();
      shown = null; why = "";
      await run();
    },
    close() { el.hidden = true; ask = null; },
    state: () => {
      const readouts: Record<PlotId, string> = { response: "", transfer: "", harmonics: "", thd: "" };
      for (const c of cards) readouts[c.id] = c.readout.textContent ?? "";
      return { open: !el.hidden, pedal: ask?.pedal ?? null, busy, why, plots: [...drawn], readouts };
    },
  };
  return api;
}

// ---- a small plot: axes, ticks, lines, bars ----

type Colours = { accent: string; ink: string; dim: string; line: string };
type Axis = { lo: number; hi: number; log?: boolean };

class Plot {
  readonly L = 46; readonly R: number; readonly T = 10; readonly B: number;
  x: Axis = { lo: 0, hi: 1 }; y: Axis = { lo: 0, hi: 1 };
  constructor(readonly ctx: CanvasRenderingContext2D, readonly w: number, readonly h: number, readonly c: Colours, right = 14) {
    this.R = w - right; this.B = h - 24;
  }
  private t(v: number, a: Axis) { return a.log ? (Math.log10(v) - Math.log10(a.lo)) / (Math.log10(a.hi) - Math.log10(a.lo)) : (v - a.lo) / (a.hi - a.lo); }
  px(v: number) { return this.L + this.t(v, this.x) * (this.R - this.L); }
  py(v: number, a = this.y) { return this.B - Math.min(Math.max(this.t(v, a), -0.02), 1.02) * (this.B - this.T); }
  font(size: number, weight = 500) { this.ctx.font = `${weight} ${size}px "IBM Plex Mono", ui-monospace, monospace`; }
  /** Grid lines and labels at `xs` and `ys`. */
  grid(xs: number[], xl: (v: number) => string, ys: number[], yl: (v: number) => string, xUnit = "", yUnit = "") {
    const { ctx, c } = this;
    ctx.lineWidth = 1;
    this.font(10);
    ctx.fillStyle = c.dim;
    ctx.strokeStyle = c.line;
    ctx.textAlign = "center";
    for (const v of xs) { const x = this.px(v); ctx.beginPath(); ctx.moveTo(x, this.T); ctx.lineTo(x, this.B); ctx.stroke(); ctx.fillText(xl(v), x, this.B + 14); }
    ctx.textAlign = "right";
    for (const v of ys) { const y = this.py(v); ctx.beginPath(); ctx.moveTo(this.L, y); ctx.lineTo(this.R, y); ctx.stroke(); ctx.fillText(yl(v), this.L - 5, y + 3); }
    ctx.textAlign = "left";
    if (yUnit) ctx.fillText(yUnit, 4, this.T + 3);
    ctx.textAlign = "right";
    if (xUnit) ctx.fillText(xUnit, this.R - 2, this.B - 4);
  }
  line(xs: readonly number[], ys: readonly number[], colour: string, width = 2.25, dash: number[] = [], a = this.y) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath(); ctx.rect(this.L, this.T - 2, this.R - this.L, this.B - this.T + 4); ctx.clip();
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineJoin = "round";
    ctx.beginPath();
    xs.forEach((x, i) => { const X = this.px(x), Y = this.py(ys[i]!, a); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
    ctx.stroke();
    ctx.restore();
  }
  dot(x: number, y: number, colour: string) {
    this.ctx.fillStyle = colour;
    this.ctx.beginPath(); this.ctx.arc(this.px(x), this.py(y), 4, 0, Math.PI * 2); this.ctx.fill();
  }
  label(text: string, x: number, y: number, colour: string, align: CanvasTextAlign = "left") {
    this.font(10, 600); this.ctx.fillStyle = colour; this.ctx.textAlign = align; this.ctx.fillText(text, x, y);
  }
}

const HZ_TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const niceStep = (span: number) => [1, 2, 5, 10, 20, 50, 100].find((s) => span / s <= 6) ?? 200;
const ticks = (lo: number, hi: number, step: number) => { const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(6))); return out; };

const PAINT: Record<PlotId, (p: Plot, r: Result) => void> = {
  response(p, { response: r }) {
    const top = Math.max(...r.db), lo = Math.max(Math.min(...r.db), top - 60);
    const step = niceStep(Math.max(top - lo, 12));
    p.x = { lo: 20, hi: 20000, log: true };
    p.y = { lo: Math.floor(lo / step) * step, hi: Math.ceil((top + 1) / step) * step };
    p.grid(HZ_TICKS, hz, ticks(p.y.lo, p.y.hi, step), (v) => `${v}`, "Hz", "dB");
    // Phase on its own scale, ±180° over the plot's height, faint and dashed: the gain is the line to read.
    p.line(r.hz, r.phase, p.c.dim, 1.25, [4, 4], { lo: -180, hi: 180 });
    p.line(r.hz, r.db, p.c.accent);
    p.label("gain", p.R - 4, p.T + 10, p.c.accent, "right");
    p.label("phase (dashed, ±180°)", p.R - 4, p.T + 22, p.c.dim, "right");
  },
  transfer(p, { transfer: t }) {
    const peak = Math.max(0.1, ...t.vout.map(Math.abs)) * 1.15;
    const step = peak > 6 ? 5 : peak > 2.5 ? 1 : peak > 1 ? 0.5 : peak > 0.4 ? 0.2 : 0.1;
    p.x = { lo: -SWING, hi: SWING }; p.y = { lo: -peak, hi: peak };
    p.grid(ticks(-SWING, SWING, 2.5), (v) => `${v}`, ticks(-peak, peak, step), (v) => `${Number(v.toFixed(2))}`, "V in", "V out");
    p.line(t.vin, t.vout, p.c.accent);
  },
  harmonics(p, { harmonics: hm }) {
    const FLOOR = -100;
    p.x = { lo: 0.5, hi: hm.db.length + 0.5 }; p.y = { lo: FLOOR, hi: 0 };
    p.grid([], () => "", [0, -20, -40, -60, -80, -100], (v) => `${v}`, "", "dB");
    const slot = (p.R - p.L) / hm.db.length;
    hm.db.forEach((d, i) => {
      const x = p.px(i + 1), y = p.py(Math.max(d, FLOOR));
      p.ctx.fillStyle = p.c.accent;
      p.ctx.globalAlpha = d === 0 ? 1 : 0.8;
      p.ctx.fillRect(x - slot * 0.32, y, slot * 0.64, p.B - y);
      p.ctx.globalAlpha = 1;
      p.font(10); p.ctx.fillStyle = p.c.dim; p.ctx.textAlign = "center";
      p.ctx.fillText(`H${i + 1}`, x, p.B + 14);
    });
  },
  thd(p, { thd, harmonics: hm }) {
    // Up to 1000%: past that (a pedal that doubles the pitch) the line runs along the top.
    const top = Math.min(Math.max(1, ...thd.thd) * 2, 10);
    p.x = { lo: thd.level[0]!, hi: thd.level[thd.level.length - 1]!, log: true };
    p.y = { lo: 1e-4, hi: top, log: true };
    const ys = [1e-4, 1e-3, 1e-2, 0.1, 1, 10, 100, 1000].filter((v) => v <= top);
    p.grid([0.01, 0.03, 0.1, 0.3, 1, 3], (v) => (v < 1 ? `${Math.round(v * 1000)}m` : `${v}`), ys, pct, "V peak", "THD");
    // 1%: about where a clean sound starts to sound dirty.
    p.line([p.x.lo, p.x.hi], [0.01, 0.01], p.c.dim, 1, [2, 4]);
    p.label("1%", p.R - 4, p.py(0.01) - 4, p.c.dim, "right");
    const clamp = (v: number) => Math.min(Math.max(v, 1e-4), top);
    p.line(thd.level, thd.thd.map(clamp), p.c.accent);
    p.dot(hm.level, clamp(hm.thd), p.c.ink);
  },
};

const READOUT: Record<PlotId, (r: Result) => string> = {
  response: ({ response: r }) => {
    const i = r.db.indexOf(Math.max(...r.db)), j = r.db.indexOf(Math.min(...r.db));
    return `Loudest ${signed(r.db[i]!)} dB at ${hz(r.hz[i]!)} Hz, quietest ${signed(r.db[j]!)} dB at ${hz(r.hz[j]!)} Hz.`;
  },
  transfer: ({ transfer: t }) => `A ${SWING} V sine at ${t.hz} Hz: the output tops out at ${Math.max(...t.vout).toFixed(2)} V and ${Math.min(...t.vout).toFixed(2)} V.`,
  harmonics: ({ harmonics: hm }) => {
    const top = hm.db.indexOf(0) + 1;
    return top > 1 ? `H${top} is louder than H1 at ${volts(hm.level)} in: the pitch has moved, so THD says little here.` : `THD ${pct(hm.thd)} at ${volts(hm.level)} in.`;
  },
  thd: ({ thd }) => {
    const i = thd.thd.findIndex((v) => v >= 0.01);
    return i < 0 ? "Under 1% all the way to 5 V: it stays clean." : i === 0 ? "Past 1% from the quietest input: it is always breaking up." : `Passes 1% at about ${volts(thd.level[i]!)} in.`;
  },
};
