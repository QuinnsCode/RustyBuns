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
  let fs = 48000, tone = 5000, bits = 3, phase = 0, off = 0;

  const { redraw } = figureCanvas(f, "The tone, its samples and its steps", (w) => (w < 520 ? w * 0.95 : w * 0.45), (c) => {
    const g = c.ctx, p = plotArea(c, { l: 56, r: 12, t: 14, b: 40 }), span = WINDOW / fs;
    g.fillStyle = pal.bg; g.fillRect(0, 0, c.w, c.h);
    const X = (tau: number) => p.x0 + (tau / span) * (p.x1 - p.x0), Y = (v: number) => p.y1 - ((v + 1) / 2) * (p.y1 - p.y0);
    // tau is the time from the window's left edge; the tone's phase there is kept running (phase), so a slider never
    // makes it jump
    const wave = (tau: number) => 0.9 * Math.sin(phase + 2 * Math.PI * tone * tau);
    // the levels, if there are few enough to count
    const levels = 2 ** bits;
    if (levels <= 32) for (let k = 0; k <= levels; k++) { const v = -1 + (2 * k) / levels; g.strokeStyle = pal.line; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x0, Y(v)); g.lineTo(p.x1, Y(v)); g.stroke(); }
    gridY(c, p, pal, Y(1), `${VREF} V`); gridY(c, p, pal, Y(0), `${(VREF / 2).toFixed(2)} V`); gridY(c, p, pal, Y(-1), "0 V");
    axisNames(c, p, pal, `time: ${WINDOW} samples = ${((WINDOW / fs) * 1e6).toFixed(0)} µs`, "volts");
    const curve = (fn: (tau: number) => number) => { g.beginPath(); for (let i = 0; i <= 600; i++) { const tau = (i / 600) * span; if (i) g.lineTo(X(tau), Y(fn(tau))); else g.moveTo(X(tau), Y(fn(tau))); } g.stroke(); };
    // the smooth tone
    g.strokeStyle = pal.soft; g.lineWidth = 1.5; curve(wave);
    // the samples sit at tau = (n + off) / fs. The alias is the lowest tone through the same samples: f − m·fs, its
    // phase moved by 2π·m·off so it meets them (2π·m·n is whole turns)
    const m = Math.round(tone / fs), folded = tone - m * fs, at = (n: number) => (n + off) / fs;
    if (m !== 0) {
      const psi = phase + 2 * Math.PI * m * off;
      g.strokeStyle = ELECTRON; g.setLineDash([6, 4]); g.lineWidth = 2; curve((tau) => 0.9 * Math.sin(psi + 2 * Math.PI * folded * tau)); g.setLineDash([]);
    }
    // the held, quantised steps and the sample dots
    g.strokeStyle = HOLE; g.lineWidth = 2.5; g.beginPath();
    for (let n = -1; n <= WINDOW; n++) {
      const q = quantise(wave(at(n)), bits), xa = Math.max(p.x0, X(at(n))), xb = Math.min(p.x1, X(at(n + 1)));
      if (xb <= xa) continue;
      if (n === -1) g.moveTo(xa, Y(q)); else g.lineTo(xa, Y(q));
      g.lineTo(xb, Y(q));
    }
    g.stroke();
    for (let n = 0; n < WINDOW; n++) { g.fillStyle = pal.text; g.beginPath(); g.arc(X(at(n)), Y(wave(at(n))), 3, 0, 7); g.fill(); }
    font(g, 11, 600); g.textAlign = "right";
    const fold = tone > fs / 2 ? `above fs/2: heard as ${(aliasOf(tone, fs) / 1000).toFixed(1)} kHz` : "below fs/2: kept", fw = g.measureText(fold).width;
    // a patch of the background under the words: they sit where the curve's peaks run
    g.fillStyle = pal.bg; g.fillRect(p.x1 - fw - 4, p.y0, fw + 4, 14);
    g.fillStyle = pal.soft; g.fillText(fold, p.x1, p.y0 + 10);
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
  // the window slides on by itself, one window every 6 s: the tone's phase at its left edge runs on by 2π·f·dt of that
  // slowed time, and the samples slide left by the same time
  frameLoop(f, still, (dt) => {
    const slow = (dt / 6) * (WINDOW / fs);
    phase = (phase + 2 * Math.PI * tone * slow) % (2 * Math.PI);
    off = (((off - slow * fs) % 1) + 1) % 1;
    redraw();
  });
  el.dataset.figure = "on";
  return f.dispose;
};
