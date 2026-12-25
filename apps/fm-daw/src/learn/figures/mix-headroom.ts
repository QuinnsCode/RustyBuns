// Figure `mix-headroom` (the "Level and headroom" lesson): the four parts added up against full scale. One slider turns
// every track, one turns the master after the sum. Past full scale the wave's top is cut flat, as a converter cuts it,
// and drawn in clay; the dashed lines are full scale, the soft band the RMS average.
import type { MountFigure } from "./index.ts";
import { ELECTRON, font, legendItem, note, slider } from "./figure-ui.ts";
import { mixBench, signed } from "./mix-bench.ts";
import { clipped, gainOf, measure, mixdown, PARTS, turned, type Mix } from "./mix-maths.ts";

const HOT = "#e2674a", TOP = 1.35;

export const mount: MountFigure = (el, opts) => {
  let parts = 4, tracks = 0, master = 0, sum: Mix | null = null;
  const b = mixBench(el, opts, {
    name: "A mix's wave against full scale: turn the tracks up until it clips, then bring the master down", play: "Play the mix",
    height: (w) => Math.max(230, Math.min(340, w * 0.44)),
    mix: ({ stems }) => {
      sum = turned(mixdown(stems, Object.fromEntries(PARTS.slice(0, parts).map(({ id }) => [id, { db: tracks }]))), master);
      return clipped(sum).mix;
    },
    read: (_, m) => {
      const before = measure(sum ?? m), after = measure(m), { over } = clipped(sum ?? m);
      return [["Peak", `${before.peak.toFixed(1)} dB against full scale`], ["Headroom", before.peak > 0 ? "none" : `${(-before.peak).toFixed(1)} dB`],
        ["Average (RMS)", `${after.rms.toFixed(1)} dBFS`], ["Peak over average", `${(after.peak - after.rms).toFixed(1)} dB`], ["Clipped", over ? `${(over * 100).toFixed(2)}% of the time` : "never"]];
    },
    draw: ({ ctx, w, h }, _, m, at) => {
      const whole = sum ?? m, x0 = 58, x1 = w - 8, mid = h / 2, y = (v: number) => mid - (Math.max(-TOP, Math.min(TOP, v)) / TOP) * (h / 2 - 8);
      const { rms } = measure(m), avg = gainOf(rms), n = whole.l.length, cols = Math.max(1, Math.floor(x1 - x0));
      ctx.fillStyle = "rgba(47,191,159,.22)"; ctx.fillRect(x0, y(avg), x1 - x0, y(-avg) - y(avg));
      for (let c = 0; c < cols; c++) {
        let lo = 0, hi = 0;
        for (let i = Math.floor((c * n) / cols); i < Math.floor(((c + 1) * n) / cols); i++) { const v = whole.l[i]!; if (v < lo) lo = v; if (v > hi) hi = v; }
        ctx.fillStyle = ELECTRON; ctx.fillRect(x0 + c, y(Math.min(1, hi)), 1, Math.max(1, y(Math.max(-1, lo)) - y(Math.min(1, hi))));
        ctx.fillStyle = HOT;
        if (hi > 1) ctx.fillRect(x0 + c - 1, y(hi), 3, y(1) - y(hi));
        if (lo < -1) ctx.fillRect(x0 + c - 1, y(-1), 3, y(lo) - y(-1));
      }
      ctx.strokeStyle = b.pal.text; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]);
      for (const v of [1, -1]) { ctx.beginPath(); ctx.moveTo(x0, y(v)); ctx.lineTo(x1, y(v)); ctx.stroke(); }
      ctx.setLineDash([]);
      font(ctx, 11); ctx.fillStyle = b.pal.soft; ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (const [v, t] of [[1, "0 dBFS"], [0.5, "−6"], [0, "silence"], [-0.5, "−6"], [-1, "0 dBFS"]] as const) ctx.fillText(t, x0 - 6, y(v));
      if (at !== null) { ctx.fillStyle = b.pal.text; ctx.fillRect(x0 + at * (x1 - x0), 4, 1.5, h - 8); }
    },
  });
  legendItem(b.f, ELECTRON, "band", "the mix, left side");
  legendItem(b.f, HOT, "band", "past full scale: cut off flat");
  legendItem(b.f, b.pal.text, "dash", "full scale, 0 dBFS");
  legendItem(b.f, "rgba(47,191,159,.4)", "band", "the average (RMS)");
  slider(b.f, { label: "Parts playing", min: 1, max: 4, step: 1, value: parts, show: (v) => PARTS.slice(0, v).map((p) => p.words.toLowerCase()).join(", "), onInput: (v) => { parts = v; b.again(); } });
  slider(b.f, { label: "Every track", min: -18, max: 12, step: 1, value: tracks, show: (v) => signed(v, 0), onInput: (v) => { tracks = v; b.again(); } });
  slider(b.f, { label: "Master", min: -18, max: 0, step: 1, value: master, show: (v) => signed(v, 0), onInput: (v) => { master = v; b.again(); } });
  note(b.f, "The sum is kept whole until the very end, as in QDAW, so turning the master down brings the tops back. This figure has no limiter, so you hear the clipping itself.");
  return b.dispose;
};
