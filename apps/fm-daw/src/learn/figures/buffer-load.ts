// Figure `buffer-load` (the buffers-gain lesson's wonder): a pickup is a weak source. It drives the guitar's 3 m of
// cable to the first pedal, then more cable and a load. With no buffer the pickup drives all of it: a low load makes
// the wave sag, and a long cable turns its treble down. Switch the buffer on and the pickup only sees 3 m and 1 MΩ;
// the buffer's 100 Ω drives the rest, and the wave stands back up. The note is a 1 kHz sine with its 3rd and 5th
// harmonics, so the dulling shows in its shape; below, the gain from 20 Hz to 20 kHz (pedal-maths.ts, `chainAt`).
import { E12, partValues, si } from "./figure-maths.ts";
import { ELECTRON, HOLE, axisNames, choice, figureCanvas, figureFrame, frameLoop, gridX, gridY, legendItem, palette, plotArea, setReadout, slider, type Canvas } from "./figure-ui.ts";
import { dbVolts as db } from "./ee-maths.ts";
import { FIRST_CABLE_M, chainAt, chainPeak, logFreqs, pickupResonance } from "./pedal-maths.ts";
import { cableFarads } from "../../amp/pickup.ts";
import { F_TICKS, logX, wave } from "./pedal-ui.ts";

const LOADS = partValues(E12, 4.7e3, 1e6);
/** The note: harmonic number and its share of the fundamental. */
const NOTE = [[1, 1], [3, 0.45], [5, 0.3]] as const;
const FREQS = logFreqs(80), DB_LO = -24, DB_HI = 12;

export function mount(el: HTMLElement, { still }: { still: boolean }): () => void {
  const f = figureFrame(el, "A pickup driving a cable and a load, with and without a buffer");
  const pal = palette();
  legendItem(f, HOLE, "line", "the wave above zero (positive)");
  legendItem(f, ELECTRON, "line", "below zero (negative)");
  legendItem(f, pal.soft, "dash", "the pickup's own voltage, unloaded");
  let buffer = false, load = 10e3, metres = 6, t = 0;
  const gainAt = (fr: number, b = buffer) => chainAt(fr, metres, load, b);
  // the phase each harmonic is shifted by is left out: the amplitude is what sags
  const note = (x: number, scaleBy: (h: number) => number) => NOTE.reduce((s, [h, a]) => s + a * scaleBy(h) * Math.sin(2 * Math.PI * h * x), 0);

  const draw = (c: Canvas) => {
    const { ctx, w, h } = c, topH = h * 0.42, mid = topH / 2 + 6, n = 240;
    wave(ctx, { x0: 8, x1: w - 8, mid, half: topH * 0.36, scale: 1.4, n, at: (i) => note(i / n * 2 + t, () => 1), dash: pal.soft, width: 1.5 });
    wave(ctx, { x0: 8, x1: w - 8, mid, half: topH * 0.36, scale: 1.4, n, at: (i) => note(i / n * 2 + t, (hn) => gainAt(1000 * hn)) });
    const p = plotArea(c, { l: 50, r: 12, t: topH + 14, b: 40 });
    const px = (fr: number) => logX(fr, 20, 20000, p.x0, p.x1), py = (d: number) => p.y0 + ((DB_HI - d) / (DB_HI - DB_LO)) * (p.y1 - p.y0);
    for (const [fr, label] of F_TICKS) gridX(c, p, pal, px(fr), label);
    for (const d of [12, 6, 0, -6, -12, -18, -24]) gridY(c, p, pal, py(d), `${d}`, d === 0);
    axisNames(c, p, pal, "frequency (Hz)", "gain (dB)");
    for (const [b, color, width] of [[!buffer, pal.soft, 1.5], [buffer, HOLE, 3]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      FREQS.forEach((fr, i) => { const y = py(Math.min(DB_HI, Math.max(DB_LO, db(gainAt(fr, b))))); i ? ctx.lineTo(px(fr), y) : ctx.moveTo(px(fr), y); });
      ctx.stroke();
    }
  };
  const { redraw } = figureCanvas(f, "The note at the load over the pickup's own, and the gain from 20 Hz to 20 kHz", (w) => Math.max(320, Math.min(460, w * 0.66)), draw);
  const show = () => {
    const m = FIRST_CABLE_M + (buffer ? 0 : metres), pf = cableFarads(m), peak = chainPeak(metres, load, buffer);
    setReadout(f, [
      ["Pickup drives", `${buffer ? FIRST_CABLE_M : FIRST_CABLE_M + metres} m (${si(pf, "F")}) and ${buffer ? "1 MΩ" : si(load, "Ω")}`],
      ["Level at 100 Hz", `${db(gainAt(100)).toFixed(1)} dB`],
      ["At 5 kHz", `${db(gainAt(5000)).toFixed(1)} dB`],
      ["Bright peak", peak ? `${peak.db >= 0 ? "+" : ""}${peak.db.toFixed(1)} dB at ${si(peak.hz, "Hz")}` : `none (f₀ ${si(pickupResonance(m), "Hz")} is damped flat)`],
    ]);
    redraw();
  };
  choice(f, "Buffer", [{ id: "off", words: "No buffer" }, { id: "on", words: "Buffer" }] as const, "off", (id) => { buffer = id === "on"; show(); });
  slider(f, { label: "Load", min: 0, max: LOADS.length - 1, step: 1, value: LOADS.indexOf(load), show: (k) => si(LOADS[k]!, "Ω"), onInput: (k) => { load = LOADS[k]!; show(); } });
  slider(f, { label: "Cable after", min: 1, max: 20, step: 1, value: metres, show: (v) => `${v} m`, onInput: (v) => { metres = v; show(); } });
  const tip = document.createElement("p");
  tip.className = "lf-note";
  tip.textContent = "The pickup is its coil, 7 kΩ and 2.5 H (a typical single-coil), with the guitar's own 250 kΩ volume and tone pots across it and 100 pF of cable a metre plus 150 pF in the pickup and jack (Q Amp's values). The buffer has 1 MΩ in (Q Dist's R1) and 100 Ω out. Simplification: the note's harmonics keep their phase, so only how big each one is changes.";
  f.controls.append(tip);
  show();
  frameLoop(f, still, (step) => { const dt = Math.max(0, step); t = (t + dt * 0.5) % 1; redraw(); });
  return f.dispose;
}
