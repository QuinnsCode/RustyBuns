// Figure `clip-compare` (the soft-hard-clipping lesson's wonder): one 1 kHz sine through a 12AX7 stage and a BJT
// stage on our circuit solver (physics-c.ts), side by side (stacked on a phone): each output wave over its input, and
// its first nine harmonics as bars in dB. One drive slider pushes both equally hard: in dB from each stage's own 1%
// distortion point. 2D canvas, no three.js.
import type { MountFigure } from "./index.ts";
import { ELECTRON, figureFrame, font, HOLE, legendItem, note, setReadout, slider } from "./figure-ui.ts";
import { ONSET, STAGES, runStage, unit } from "./physics-c.ts";

const SIDES = [
  { id: "tube", name: "Tube stage (12AX7)", color: HOLE },
  { id: "bjt", name: "Transistor stage (BJT)", color: ELECTRON },
] as const;
const DB_FLOOR = -100;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "One sine through a tube stage and a transistor stage, with the harmonics each one adds");
  legendItem(f, HOLE, "dot", "tube stage's output");
  legendItem(f, ELECTRON, "dot", "transistor stage's output");
  legendItem(f, "#7d868c", "dot", "the sine that went in (dashed)");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Each stage's output wave over its input, and its harmonics as bars");
  f.pic.classList.add("lf-fill");
  f.pic.append(canvas);
  const ctx = canvas.getContext("2d");
  let drive = 6, runs = SIDES.map((s) => runStage(STAGES[s.id], ONSET[s.id] * 10 ** (drive / 20))), shift = 0, raf = 0;
  const draw = () => {
    if (!ctx) return;
    const w = f.pic.clientWidth, h = f.pic.clientHeight, r = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const tall = w < 560, pw = tall ? w : w / 2, ph = tall ? h / 2 : h;
    SIDES.forEach((side, k) => {
      const run = runs[k]!, x0 = tall ? 0 : k * pw, y0 = tall ? k * ph : 0, pad = 12;
      font(ctx, 13, 600);
      ctx.fillStyle = side.color;
      ctx.textAlign = "left";
      ctx.fillText(`${side.name}: ${(run.thd * 100).toFixed(run.thd < 0.1 ? 1 : 0)}% distortion`, x0 + pad, y0 + 18);
      // the wave: input dashed, output solid, both scaled to the panel (the output's real swing is in the readout)
      const wy = y0 + 28, wh = ph * 0.5 - 28, mid = wy + wh / 2, n = run.wave.length;
      let peak = 1e-9;
      for (const v of run.wave) peak = Math.max(peak, Math.abs(v));
      const sign = -1; // both stages invert: draw the output turned back over
      const xs = (i: number) => x0 + pad + ((i / (n * 2)) * (pw - pad * 2));
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "#7d868c";
      ctx.beginPath();
      for (let i = 0; i <= n * 2; i++) { const y = mid - Math.sin((2 * Math.PI * (i + shift)) / n) * wh * 0.45; i ? ctx.lineTo(xs(i), y) : ctx.moveTo(xs(i), y); }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = side.color;
      ctx.beginPath();
      for (let i = 0; i <= n * 2; i++) { const y = mid - ((sign * run.wave[Math.floor(i + shift) % n]!) / peak) * wh * 0.45; i ? ctx.lineTo(xs(i), y) : ctx.moveTo(xs(i), y); }
      ctx.stroke();
      // the bars: harmonics 1 to 9, 0 dB at the top, DB_FLOOR at the bottom
      const by = y0 + ph * 0.5 + 8, bh = ph * 0.5 - 30, bx = x0 + pad + 30, bw = pw - pad * 2 - 30, slot = bw / run.db.length;
      font(ctx, 11);
      ctx.fillStyle = "#99a2a7";
      ctx.textAlign = "right";
      for (const d of [0, -50, -100]) { const y = by + (d / DB_FLOOR) * bh; ctx.fillText(`${d} dB`, bx - 4, y + 4); ctx.fillRect(bx, y, bw, 0.5); }
      ctx.textAlign = "center";
      run.db.forEach((d, i) => {
        const level = Math.max(0, 1 - Math.max(d, DB_FLOOR) / DB_FLOOR), x = bx + i * slot + slot * 0.18;
        ctx.fillStyle = side.color;
        ctx.globalAlpha = i === 0 ? 1 : 0.85;
        ctx.fillRect(x, by + bh * (1 - level), slot * 0.64, bh * level);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#99a2a7";
        ctx.fillText(`${i + 1}`, x + slot * 0.32, by + bh + 14);
      });
    });
  };
  const show = () => {
    runs = SIDES.map((s) => runStage(STAGES[s.id], ONSET[s.id] * 10 ** (drive / 20)));
    setReadout(f, SIDES.flatMap((s, k) => [[s.id === "tube" ? "Tube in" : "Transistor in", unit(ONSET[s.id] * 10 ** (drive / 20), "V peak")], [s.id === "tube" ? "Tube gain" : "Transistor gain", unit(runs[k]!.gain, "×", 2)]] as [string, string][]));
    draw();
  };
  const ro = new ResizeObserver(draw);
  ro.observe(f.pic);
  f.onDispose(() => { ro.disconnect(); cancelAnimationFrame(raf); });
  if (!still) {
    const tick = () => { shift = (shift + 0.6) % 96; draw(); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }
  slider(f, { label: "Drive", min: -12, max: 24, step: 1, value: drive, show: (v) => `${v > 0 ? "+" : ""}${v} dB`, onInput: (v) => { drive = v; show(); } });
  note(f, "Drive is in dB from each stage's own 1% distortion point, so both are pushed equally hard (their input volts are in the readout). The bars are harmonics 1 to 9 of the 1 kHz note, in dB below the first. Both stages turn the wave upside down; it is drawn turned back. Simplification: the waves are scaled to fit, so read the true gain in the readout.");
  show();
  el.dataset.figure = "on";
  return f.dispose;
};
