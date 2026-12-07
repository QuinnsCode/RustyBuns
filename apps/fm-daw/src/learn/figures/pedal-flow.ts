// Figure `pedal-flow` (the pedal-floor lesson's wonder): Q Dist, one of the pedals on Q Amp's floor, as its blocks in
// the order the signal meets them (circuits/q-dist.tsx): the input (the op-amp's + pin, 1 MΩ to the bias: its
// buffer), the gain, the clipping diodes, the tone filter and the Level pot. A glowing line runs through them, and each
// block shows the wave there, from our solver (pedal-maths.ts, `distNet`: the board Q Amp plays). In a row on a wide screen, a column on a phone.
import { DIODES } from "./figure-maths.ts";
import { ELECTRON, HOLE, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";
import { DIST_RG, PERIOD, distNet, distRf, levelShare, nonInverting, runNodes, stageNodes } from "./pedal-maths.ts";
import { block, wave } from "./pedal-ui.ts";

const BLOCKS = [
  { name: "Input", says: "+ pin, 1 MΩ" },
  { name: "Gain", says: "op-amp" },
  { name: "Clip", says: `2 × ${DIODES.si.part}` },
  { name: "Tone", says: "10 kΩ, 10 nF" },
  { name: "Level", says: "500 kΩ pot" },
] as const;

export function mount(el: HTMLElement, { still }: { still: boolean }): () => void {
  const f = figureFrame(el, "Q Dist's blocks in order, with the wave after each one");
  const pal = palette();
  legendItem(f, HOLE, "line", "the wave above zero (positive)");
  legendItem(f, ELECTRON, "line", "below zero (negative)");
  legendItem(f, HOLE, "dot", "the signal moving through");
  let peak = 0.05, drive = 5, level = 7, t = 0, waves: Float32Array[] = [], peaks: number[] = [];
  const draw = ({ ctx, w, h }: Canvas) => {
    const row = w >= 560, n = BLOCKS.length, gap = 14;
    const bw = row ? (w - gap * (n + 1)) / n : w - 2 * gap, bh = row ? h - 40 : (h - gap * (n + 1)) / n;
    const at = (k: number) => (row ? { x: gap + k * (bw + gap), y: 20 } : { x: gap, y: gap + k * (bh + gap) });
    // the line through the blocks, and the pulse on it
    const pulse = (t * n) % n;
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 3;
    ctx.beginPath();
    BLOCKS.forEach((_, k) => { const p = at(k), x = p.x + bw / 2, y = p.y + bh / 2; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
    BLOCKS.forEach((b, k) => {
      const p = at(k), lit = still ? 0 : Math.max(0, 1 - Math.abs(pulse - k));
      block(ctx, pal, p.x, p.y, bw, bh, b.name, lit);
      font(ctx, 11);
      ctx.fillStyle = pal.soft;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.says, p.x + bw / 2, p.y + 29);
      const wy = p.y + 40, wh = bh - 66, mid = wy + wh / 2, wv = waves[k];
      if (wv && wh > 10) wave(ctx, { x0: p.x + 8, x1: p.x + bw - 8, mid, half: wh * 0.45, scale: Math.max(peaks[k]!, 1e-3) * 1.05, n: PERIOD * 2, at: (i) => wv[i % PERIOD]!, width: 2 });
      font(ctx, 12, 600);
      ctx.fillStyle = pal.text;
      ctx.fillText(`${(peaks[k] ?? 0) >= 1 ? peaks[k]!.toFixed(2) + " V" : ((peaks[k] ?? 0) * 1000).toFixed(0) + " mV"}`, p.x + bw / 2, p.y + bh - 12);
    });
    if (!still) {
      const k = Math.floor(pulse), u = pulse - k, a = at(k), b = at(Math.min(n - 1, k + 1));
      const x = a.x + bw / 2 + (b.x - a.x) * u, y = a.y + bh / 2 + (b.y - a.y) * u;
      ctx.save();
      ctx.shadowColor = HOLE;
      ctx.shadowBlur = 16;
      ctx.fillStyle = HOLE;
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  };
  const { redraw } = figureCanvas(f, "Q Dist's five blocks, each with its wave", (w) => (w >= 560 ? 230 : 640), draw);
  const show = () => {
    const net = distNet(drive), at = stageNodes(net), share = levelShare(level);
    const [plus, out, clip, tone] = runNodes(net, peak, [at.plus, at.out, at.clip, at.tone]);
    const lvl = tone!.map((v) => v * share);
    waves = [plus!, out!, clip!, tone!, lvl];
    peaks = waves.map((wv) => wv.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
    setReadout(f, [["Gain", `1 + ${(distRf(drive) / 1e3).toFixed(0)}k/1k = ${nonInverting(distRf(drive), DIST_RG).toFixed(0)}`], ["Asks for", `${(nonInverting(distRf(drive), DIST_RG) * peak).toFixed(2)} V`], ["Level pot passes", `${(share * 100).toFixed(1)}%`]]);
    redraw();
  };
  slider(f, { label: "Input", min: 5, max: 300, step: 5, value: peak * 1000, show: (v) => `${v} mV peak`, onInput: (v) => { peak = v / 1000; show(); } });
  slider(f, { label: "Drive", min: 0, max: 10, step: 0.5, value: drive, show: (v) => v.toFixed(1), onInput: (v) => { drive = v; show(); } });
  slider(f, { label: "Level", min: 0, max: 10, step: 0.5, value: level, show: (v) => v.toFixed(1), onInput: (v) => { level = v; show(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Each wave is scaled to its own box; its peak is under it. Q Dist has no separate buffer: its op-amp's + pin, with 1 MΩ to the bias, is the high-impedance input. Simplification: the Level pot is read as a plain share, with nothing after it.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (step) => { const dt = Math.max(0, step); t = (t + dt * 0.12) % 1; redraw(); });
  return f.dispose;
}
