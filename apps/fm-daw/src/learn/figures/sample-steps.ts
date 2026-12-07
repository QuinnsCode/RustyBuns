// The adc-dac lesson's wonder (#7360): a smooth tone sampled into steps. Each dot is one sample; the clay staircase is
// each sample rounded to one of 2^N levels and held until the next, as a DAC puts it out before its smoothing filter.
// Drag the sample rate, the tone and the bit depth: count the steps, and push the tone above half the sample rate to
// watch it fold down. The dashed line is the tone the samples really describe: the alias. Time is slowed: the picture
// shows 24 sample periods, sliding by one window every 6 s.
import { aliasOf, quantise, snrDb, stepV } from "./boards-b-maths.ts";
import { axisNames, ELECTRON, figureCanvas, figureFrame, font, frameLoop, gridY, HOLE, legendItem, palette, plotArea, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

/** The figure's converter works over 0 to 3.3 V, as the lesson's example does. */
const VREF = 3.3, WINDOW = 24;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A tone sampled and quantised: the samples, the stepped output, and the alias a tone above half the sample rate folds down to");
  const pal = palette();
  let fs = 48000, tone = 5000, bits = 3, t0 = 0;

  const { redraw } = figureCanvas(f, "The tone, its samples and its steps", (w) => (w < 520 ? w * 0.95 : w * 0.45), (c) => {
    const g = c.ctx, p = plotArea(c, { l: 56, r: 12, t: 14, b: 40 }), span = WINDOW / fs;
    g.fillStyle = pal.bg; g.fillRect(0, 0, c.w, c.h);
    const X = (t: number) => p.x0 + ((t - t0) / span) * (p.x1 - p.x0), Y = (v: number) => p.y1 - ((v + 1) / 2) * (p.y1 - p.y0);
    const wave = (t: number) => 0.9 * Math.sin(2 * Math.PI * tone * t);
    // the levels, if there are few enough to count
    const levels = 2 ** bits;
    if (levels <= 32) for (let k = 0; k <= levels; k++) { const v = -1 + (2 * k) / levels; g.strokeStyle = pal.line; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x0, Y(v)); g.lineTo(p.x1, Y(v)); g.stroke(); }
    gridY(c, p, pal, Y(1), `${VREF} V`); gridY(c, p, pal, Y(0), `${(VREF / 2).toFixed(2)} V`); gridY(c, p, pal, Y(-1), "0 V");
    axisNames(c, p, pal, `time: ${WINDOW} samples = ${((WINDOW / fs) * 1e6).toFixed(0)} µs`, "volts");
    // the smooth tone
    g.strokeStyle = pal.soft; g.lineWidth = 1.5; g.beginPath();
    for (let i = 0; i <= 600; i++) { const t = t0 + (i / 600) * span; if (i) g.lineTo(X(t), Y(wave(t))); else g.moveTo(X(t), Y(wave(t))); }
    g.stroke();
    // the alias: the lowest tone through the same samples, drawn when it is not the tone itself
    const m = Math.round(tone / fs), folded = tone - m * fs;
    if (m !== 0) {
      g.strokeStyle = ELECTRON; g.setLineDash([6, 4]); g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 600; i++) { const t = t0 + (i / 600) * span, v = 0.9 * Math.sin(2 * Math.PI * folded * t); if (i) g.lineTo(X(t), Y(v)); else g.moveTo(X(t), Y(v)); }
      g.stroke(); g.setLineDash([]);
    }
    // the held, quantised steps and the sample dots
    const n0 = Math.ceil(t0 * fs);
    g.strokeStyle = HOLE; g.lineWidth = 2.5; g.beginPath();
    for (let n = n0 - 1; n <= n0 + WINDOW; n++) {
      const t = n / fs, q = quantise(wave(t), bits), xa = Math.max(p.x0, X(t)), xb = Math.min(p.x1, X(t + 1 / fs));
      if (xb <= xa) continue;
      if (n === n0 - 1) g.moveTo(xa, Y(q)); else g.lineTo(xa, Y(q));
      g.lineTo(xb, Y(q));
    }
    g.stroke();
    for (let n = n0; n < n0 + WINDOW; n++) { const t = n / fs; g.fillStyle = pal.text; g.beginPath(); g.arc(X(t), Y(wave(t)), 3, 0, 7); g.fill(); }
    font(g, 11, 600); g.fillStyle = pal.soft; g.textAlign = "right";
    g.fillText(tone > fs / 2 ? `above fs/2: heard as ${(aliasOf(tone, fs) / 1000).toFixed(1)} kHz` : "below fs/2: kept", p.x1, p.y0 + 10);
    g.textAlign = "left";
  });
  legendItem(f, pal.soft, "line", "the tone going in");
  legendItem(f, pal.text, "dot", "a sample");
  legendItem(f, HOLE, "line", "rounded to a level and held");
  legendItem(f, ELECTRON, "dash", "the alias the samples describe");
  const show = () => setReadout(f, [
    ["half the rate", `${(fs / 2000).toFixed(1)} kHz`], ["heard as", `${(aliasOf(tone, fs) / 1000).toFixed(1)} kHz`],
    ["levels", `2^${bits} = ${2 ** bits}`], ["step", `${(stepV(VREF, bits) * 1000).toFixed(bits > 9 ? 2 : 1)} mV`], ["best SNR", `${snrDb(bits).toFixed(1)} dB`],
  ]);
  const on = () => { redraw(); show(); };
  slider(f, { label: "Sample rate", min: 8000, max: 48000, step: 100, value: fs, show: (v) => `${(v / 1000).toFixed(1)} kHz`, onInput: (v) => { fs = v; on(); } });
  slider(f, { label: "Tone", min: 100, max: 30000, step: 100, value: tone, show: (v) => `${(v / 1000).toFixed(1)} kHz`, onInput: (v) => { tone = v; on(); } });
  slider(f, { label: "Bits", min: 1, max: 12, step: 1, value: bits, show: (v) => `${v} bits`, onInput: (v) => { bits = v; on(); } });
  on();
  // the window slides on by itself: t0 grows by one window every 6 s
  frameLoop(f, still, (dt) => { t0 += (dt / 6) * (WINDOW / fs); redraw(); });
  return f.dispose;
};
