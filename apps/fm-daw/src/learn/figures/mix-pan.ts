// Figure `mix-pan` (the "Pan and width" lesson): the parts from above, each where its pan puts it between two speakers
// (the desk's own pan law). The pad can also be made wide by playing its right side late; the graph under it is what
// that does to the pad on one speaker, where the two sides add up: a comb of holes. Stereo or one speaker, to hear it.
import type { MountFigure } from "./index.ts";
import { axisNames, choice, font, gridX, gridY, legendItem, note, slider, type Plot } from "./figure-ui.ts";
import { COLOR, mixBench, partWords, signed } from "./mix-bench.ts";
import { dbOf, measure, mixdown, mono, panGains, PARTS, type PartId } from "./mix-maths.ts";

const MOVES = ["bass", "keys", "pad"] as const;
/** A tone's level on one speaker when its right side is `ms` late, in dB against no delay. */
export const combDb = (hz: number, ms: number) => dbOf(Math.abs(Math.cos(Math.PI * hz * (ms / 1000))));
const HZ_TOP = 1000;

export const mount: MountFigure = (el, opts) => {
  const pan: Record<PartId, number> = { drums: 0, bass: 0, keys: 0, pad: 0 };
  let late = 0, ears: "stereo" | "mono" = "stereo";
  const b = mixBench(el, opts, {
    name: "Where each part sits between two speakers, and what a widening trick does on one speaker", play: "Play the mix",
    height: (w) => (w < 560 ? 430 : 300),
    mix: ({ stems }) => {
      const m = mixdown(stems, { drums: { db: -3 }, bass: { db: 0, pan: pan.bass }, keys: { db: 3, pan: pan.keys }, pad: { db: 6, pan: pan.pad, lateMs: late } });
      return ears === "mono" ? mono(m) : m;
    },
    read: ({ stems }) => {
      const pad = mixdown(stems, { pad: { db: 0, pan: pan.pad, lateMs: late } }), whole = measure(pad), [l, r] = panGains(pan.keys);
      return [["Keys left", dbOf(l) < -60 ? "off" : signed(dbOf(l))], ["Keys right", dbOf(r) < -60 ? "off" : signed(dbOf(r))],
        ["Pad's two sides alike", whole.alike.toFixed(2)], ["Pad on one speaker", signed(measure(mono(pad)).rms - whole.rms)]];
    },
    draw: (c) => {
      const { ctx, w, h } = c, tall = w < 560, fw = tall ? w : w * 0.52, fh = tall ? 230 : h, cx = fw / 2, cy = fh - 30, r = Math.min(fw / 2 - 34, fh - 74);
      ctx.strokeStyle = b.pal.line; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - r); ctx.stroke();
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      const one = ears === "mono";
      for (const side of [-1, 1]) {
        const x = one ? cx : cx + side * r;
        ctx.fillStyle = b.pal.soft; ctx.beginPath(); ctx.roundRect(x - 13, (one ? cy - r : cy) - 24, 26, 34, 4); ctx.fill();
        ctx.fillStyle = "#111315"; ctx.beginPath(); ctx.arc(x, (one ? cy - r : cy) - 3, 8, 0, 7); ctx.fill();
        if (!one) { font(ctx, 12, 700); ctx.fillStyle = b.pal.soft; ctx.fillText(side < 0 ? "Left" : "Right", x, cy + 26); }
      }
      font(ctx, 12, 700); ctx.fillStyle = b.pal.text; ctx.fillText("You", cx, cy + 26);
      ctx.beginPath(); ctx.arc(cx, cy + 4, 7, 0, 7); ctx.fill();
      PARTS.forEach(({ id, words }, i) => {
        // a quarter circle from the left speaker to straight ahead to the right one, each part on its own ring
        const a = one ? 0 : pan[id] * (Math.PI / 2) * 0.94, d = r * (0.34 + i * 0.17), x = cx + Math.sin(a) * d, y = cy - Math.cos(a) * d;
        ctx.globalAlpha = 0.9; ctx.fillStyle = COLOR[id];
        if (id === "pad" && late > 0 && !one) { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(x, y, Math.min(r * 0.8, 16 + late * 5), 11, a, 0, 7); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1; font(ctx, 12, 700); ctx.fillStyle = b.pal.text; ctx.textAlign = "left"; ctx.fillText(words, x + 15, y + 4); ctx.textAlign = "center";
      });
      // the pad on one speaker
      const p: Plot = tall ? { x0: 52, x1: w - 12, y0: fh + 28, y1: h - 42 } : { x0: fw + 54, x1: w - 12, y0: 32, y1: h - 42 };
      const Y = (d: number) => p.y0 + (Math.min(30, Math.max(0, -d)) / 30) * (p.y1 - p.y0), X = (hz: number) => p.x0 + (hz / HZ_TOP) * (p.x1 - p.x0);
      for (const d of [0, -10, -20, -30]) gridY(c, p, b.pal, Y(d), String(d));
      for (const hz of [0, 250, 500, 750, 1000]) gridX(c, p, b.pal, X(hz), String(hz));
      font(ctx, 12, 700); ctx.fillStyle = b.pal.text; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText("The pad on one speaker", p.x0, p.y0 - 10);
      const shift = p.x0 - 52;
      ctx.save(); ctx.translate(shift, 0); axisNames(c, { ...p, x0: 52, x1: p.x1 - shift }, b.pal, "frequency (Hz)", "level (dB)"); ctx.restore();
      ctx.strokeStyle = COLOR.pad; ctx.lineWidth = 2.5; ctx.beginPath();
      for (let k = 0; k <= 300; k++) { const hz = (k / 300) * HZ_TOP, y = Y(combDb(hz, late)); if (k) ctx.lineTo(X(hz), y); else ctx.moveTo(X(hz), y); }
      ctx.stroke();
    },
  });
  for (const { id, words } of PARTS) legendItem(b.f, COLOR[id], "dot", words);
  choice(b.f, "Listen on", [{ id: "stereo", words: "Two speakers" }, { id: "mono", words: "One speaker" }] as const, ears, (id) => { ears = id; b.again(); });
  const show = (v: number) => (v === 0 ? "middle" : `${v < 0 ? "left" : "right"} ${Math.round(Math.abs(v) * 100)}`);
  for (const id of MOVES) slider(b.f, { label: `${partWords(id)} pan`, min: -1, max: 1, step: 0.05, value: 0, show, onInput: (v) => { pan[id] = v; b.again(); } });
  slider(b.f, { label: "Pad's right side late", min: 0, max: 20, step: 0.5, value: 0, show: (v) => `${v} ms`, onInput: (v) => { late = v; b.again(); } });
  note(b.f, "Best on headphones or two speakers. On one small speaker or a phone, both choices sound alike.");
  return b.dispose;
};
