// Figure `mix-comp` (the "What a compressor does" lesson): the drums through a plain compressor (mix-maths.ts `squeeze`).
// One plot is its rule, level in against level out; the other is the loop's level before and after, with what is taken
// off hanging from the top. The pictures and the log sliders are shared with `mix-comp-two`.
import type { MountFigure } from "./index.ts";
import { choice, dot, font, gridX, gridY, legendItem, note, slider, type Canvas, type Frame, type Palette, type Plot } from "./figure-ui.ts";
import { COLOR, mixBench, signed } from "./mix-bench.ts";
import { dbOf, measure, mixdown, squeeze, squeezedTo, turned, type Mix, type Squeeze } from "./mix-maths.ts";

export const TAKEN = "#e2674a";
const FLOOR = -60, COLS = 480;
/** What a figure draws of one squeeze: the loop's level in COLS steps before and after, and the most taken off in each. */
export interface Levels { before: number[]; after: number[]; down: number[] }
const steps = (n: number, top: (from: number, to: number) => number) => Array.from({ length: COLS }, (_, c) => top(Math.floor((c * n) / COLS), Math.floor(((c + 1) * n) / COLS)));
const levels = ({ l, r }: Mix) => steps(l.length, (a, b) => { let pk = 0; for (let i = a; i < b; i++) pk = Math.max(pk, Math.abs(l[i]!), Math.abs(r[i]!)); return Math.max(FLOOR, dbOf(pk)); });
export const levelsOf = (before: Mix, after: Mix, down: Float32Array): Levels => ({
  before: levels(before), after: levels(after), down: steps(down.length, (a, b) => { let most = 0; for (let i = a; i < b; i++) most = Math.max(most, down[i]!); return most; }),
});

const yOf = (p: Plot) => (db: number) => p.y1 - ((Math.max(FLOOR, Math.min(0, db)) - FLOOR) / -FLOOR) * (p.y1 - p.y0);
function heading({ ctx }: Canvas, p: Plot, pal: Palette, words: string) {
  font(ctx, 12, 600); ctx.fillStyle = pal.soft; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(words, p.x0, p.y0 - 7);
}
function threshold({ ctx }: Canvas, p: Plot, pal: Palette, db: number) {
  ctx.strokeStyle = pal.text; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(p.x0, yOf(p)(db)); ctx.lineTo(p.x1, yOf(p)(db)); ctx.stroke(); ctx.setLineDash([]);
}

/** The loop's level over time: before (thin line), after (filled), and what is taken off, hanging from the top on the same scale. */
export function levelPicture(c: Canvas, p: Plot, pal: Palette, o: { levels: Levels; color: string; threshold: number; at: number | null }) {
  const { ctx } = c, y = yOf(p), x = (i: number) => p.x0 + (i / (COLS - 1)) * (p.x1 - p.x0);
  heading(c, p, pal, "Level over two bars (dBFS)");
  for (const d of [0, -20, -40, -60]) gridY(c, p, pal, y(d), String(d).replace("-", "−"));
  const line = (of: readonly number[], to: (db: number) => number) => { ctx.beginPath(); of.forEach((d, i) => { if (i) ctx.lineTo(x(i), to(d)); else ctx.moveTo(x(i), to(d)); }); };
  const fill = (of: readonly number[], to: (db: number) => number, base: number, color: string, alpha: number) => {
    line(of, to); ctx.lineTo(p.x1, base); ctx.lineTo(p.x0, base); ctx.closePath(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = 1;
  };
  fill(o.levels.after, y, p.y1, o.color, 0.45);
  line(o.levels.before, y); ctx.strokeStyle = pal.text; ctx.lineWidth = 1; ctx.stroke();
  const hang = (db: number) => y(-db);
  fill(o.levels.down, hang, p.y0, TAKEN, 0.55);
  threshold(c, p, pal, o.threshold);
  if (o.at !== null) { ctx.fillStyle = pal.text; ctx.fillRect(p.x0 + o.at * (p.x1 - p.x0), p.y0, 1.5, p.y1 - p.y0); }
}

/** A slider whose steps are even to the ear: each is the same number of times longer. */
export function timeSlider(f: Frame, o: { label: string; from: number; to: number; ms: number; onInput: (ms: number) => void }) {
  const ms = (v: number) => o.from * (o.to / o.from) ** (v / 60);
  return slider(f, { label: o.label, min: 0, max: 60, step: 1, value: Math.round((60 * Math.log(o.ms / o.from)) / Math.log(o.to / o.from)), show: (v) => { const t = ms(v); return t < 1 ? `${t.toFixed(1)} ms` : t < 1000 ? `${Number(t.toPrecision(2))} ms` : "1 s"; }, onInput: (v) => o.onInput(ms(v)) });
}
export const dbWords = (v: number) => `${v} dBFS`.replace("-", "−");

export const mount: MountFigure = (el, opts) => {
  const set: Squeeze = { threshold: -20, ratio: 4, attackMs: 10, releaseMs: 100 };
  let up = 0, on = true, before: Mix | null = null, most = 0, seen: Levels | null = null;
  const b = mixBench(el, opts, {
    name: "A compressor on the drums: its rule, and the level before and after", play: "Play the drums",
    height: (w) => (w < 600 ? 470 : Math.min(340, w * 0.42)),
    mix: ({ stems }) => {
      before = mixdown(stems, { drums: { db: 0 } });
      const { mix, down } = squeeze(before, set), after = on ? turned(mix, up) : before;
      most = on ? down.reduce((a, v) => Math.max(a, v), 0) : 0;
      seen = levelsOf(before, after, on ? down : new Float32Array(down.length));
      return after;
    },
    read: (_, m) => {
      const was = measure(before ?? m), is = measure(m);
      return [["Most taken off", `${most.toFixed(1)} dB`], ["Peak", `${was.peak.toFixed(1)} → ${is.peak.toFixed(1)} dBFS`], ["Average (RMS)", `${was.rms.toFixed(1)} → ${is.rms.toFixed(1)} dBFS`],
        ["Peak over average", `${(was.peak - was.rms).toFixed(1)} → ${(is.peak - is.rms).toFixed(1)} dB`]];
    },
    draw: (c, _, __, at) => {
      if (!seen) return;
      const tall = c.w < 600, side = tall ? 190 : c.h - 58;
      const rule: Plot = { x0: 40, y0: 24, x1: 40 + side, y1: 24 + side }, time: Plot = tall ? { x0: 40, y0: 24 + side + 62, x1: c.w - 10, y1: c.h - 10 } : { x0: rule.x1 + 54, y0: 24, x1: c.w - 10, y1: rule.y1 };
      const { ctx } = c, y = yOf(rule), x = (db: number) => rule.x0 + ((db - FLOOR) / -FLOOR) * side, out = (db: number) => (on ? squeezedTo(db, set) + up : db);
      heading(c, rule, b.pal, "Out, for each level in (dBFS)");
      for (const d of [0, -20, -40, -60]) { const t = String(d).replace("-", "−"); gridX(c, rule, b.pal, x(d), t); gridY(c, rule, b.pal, y(d), t); }
      ctx.strokeStyle = b.pal.soft; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(x(FLOOR), y(FLOOR)); ctx.lineTo(x(0), y(0)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = COLOR.drums; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x(FLOOR), y(out(FLOOR))); ctx.lineTo(x(set.threshold), y(out(set.threshold))); ctx.lineTo(x(0), y(out(0))); ctx.stroke();
      if (at !== null) { const now = seen.before[Math.floor(at * COLS)] ?? FLOOR; dot(ctx, x(now), y(out(now)), 6, COLOR.drums); }
      levelPicture(c, time, b.pal, { levels: seen, color: COLOR.drums, threshold: set.threshold, at });
    },
  });
  legendItem(b.f, b.pal.text, "line", "the drums before");
  legendItem(b.f, COLOR.drums, "band", "the drums after");
  legendItem(b.f, TAKEN, "band", "taken off, from the top down");
  legendItem(b.f, b.pal.text, "dash", "threshold");
  slider(b.f, { label: "Threshold", min: -40, max: 0, step: 1, value: set.threshold, show: dbWords, onInput: (v) => { set.threshold = v; b.again(); } });
  slider(b.f, { label: "Ratio", min: 1, max: 20, step: 1, value: set.ratio, show: (v) => `${v}:1`, onInput: (v) => { set.ratio = v; b.again(); } });
  timeSlider(b.f, { label: "Attack", from: 0.1, to: 100, ms: set.attackMs, onInput: (v) => { set.attackMs = v; b.again(); } });
  timeSlider(b.f, { label: "Release", from: 10, to: 1000, ms: set.releaseMs, onInput: (v) => { set.releaseMs = v; b.again(); } });
  slider(b.f, { label: "Make-up", min: 0, max: 18, step: 1, value: up, show: (v) => signed(v, 0), onInput: (v) => { up = v; b.again(); } });
  choice(b.f, "Compressor", [{ id: "on", words: "On" }, { id: "off", words: "Off" }] as const, "on", (id) => { on = id === "on"; b.again(); });
  note(b.f, "This compressor is the lesson's own small calculation, made to show all four controls. The one on our desk, the Leveler, sets them for you.");
  return b.dispose;
};
