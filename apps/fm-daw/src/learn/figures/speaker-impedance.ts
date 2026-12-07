// The speaker-load lesson's wonder (#7358): a speaker's impedance curve drawn as you sweep the frequency, with its
// resonance peak, its floor near the nominal rating and the rise at the top from the voice coil's inductance; then two
// cabinets wired in series and in parallel. The drivers' Fs, Qts and Re are the speaker plans' real drivers
// (packages/gear/src/plans.ts, DRIVERS); Qms = 5 and Le = 0.5 mH are assumed, typical values (the plans don't list
// them). Canvas 2D. Start the wiring with data-wiring="one" | "series" | "parallel".
import { DRIVERS } from "@rustybuns/gear";
import { impedance, inParallel, inSeries, qesOf, type SpeakerModel } from "./amp-maths.ts";
import { si } from "./figure-maths.ts";
import { axisNames, choice, dataPick, dot, figureCanvas, figureFrame, frameLoop, gridX, gridY, legendItem, palette, plotArea, setReadout, slider, type Canvas } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

const QMS = 5, LE = 0.5e-3, F_LO = 20, F_HI = 20000;
const WOOFERS = ["whizzer-full-8", "alu-midbass-4", "ref-sub-12"] as const;
const WIRINGS = ["one", "series", "parallel"] as const;
type Wiring = (typeof WIRINGS)[number];

/** The model of a driver from the plans, with the assumed Qms and Le. */
export function modelOf(id: (typeof WOOFERS)[number]): SpeakerModel & { name: string } {
  const d = DRIVERS.find((x) => x.id === id);
  if (!d) throw new Error(`no driver ${id}`);
  return { name: d.name, re: d.re, fs: d.fs, qes: qesOf(d.qts, QMS), qms: QMS, le: LE };
}
/** Two identical speakers, as the amp sees them. */
export const wired = (z: number, w: Wiring) => (w === "one" ? z : w === "series" ? inSeries(z, z) : inParallel(z, z));

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A speaker's impedance against frequency, swept from 20 Hz to 20 kHz, one speaker or two in series or parallel");
  const pal = palette();
  let id: (typeof WOOFERS)[number] = "whizzer-full-8", wiring: Wiring = dataPick(el, "wiring", WIRINGS) ?? "one", sweep = still ? 1 : 0, at = 0.46;
  legendItem(f, pal.hole, "line", "|Z|, the impedance the amp sees (clay)");
  legendItem(f, pal.electron, "dash", "the voice coil's DC resistance, Re (teal)");
  legendItem(f, pal.text, "dot", "the frequency you picked");

  const fOf = (s: number) => F_LO * (F_HI / F_LO) ** s;
  const draw = (c: Canvas) => {
    const { ctx, w, h } = c, p = plotArea(c, { l: 48, r: 12, t: 14, b: 40 }), m = modelOf(id);
    const zMax = wiring === "series" ? 260 : 140, yOf = (z: number) => p.y1 - (Math.log10(Math.max(z, 1)) / Math.log10(zMax)) * (p.y1 - p.y0);
    const xOf = (s: number) => p.x0 + s * (p.x1 - p.x0), sOf = (fr: number) => Math.log(fr / F_LO) / Math.log(F_HI / F_LO);
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
    for (const fr of [20, 100, 1000, 10000, 20000]) gridX(c, p, pal, xOf(sOf(fr)), fr === F_HI ? "" : si(fr, "Hz", 2).replace(" ", ""));
    for (const z of [2, 4, 8, 16, 32, 64, 128]) if (z < zMax) gridY(c, p, pal, yOf(z), `${z}`, z === 8);
    axisNames(c, p, pal, "frequency (log)", "|Z| (Ω, log)");
    ctx.setLineDash([5, 4]); ctx.strokeStyle = pal.electron; ctx.lineWidth = 1.5;
    const re = wired(m.re, wiring);
    ctx.beginPath(); ctx.moveTo(p.x0, yOf(re)); ctx.lineTo(p.x1, yOf(re)); ctx.stroke(); ctx.setLineDash([]);
    // the curve, drawn as far as the sweep has got
    ctx.strokeStyle = pal.hole; ctx.lineWidth = 2.5; ctx.beginPath();
    const end = Math.round(sweep * 400);
    for (let i = 0; i <= end; i++) { const s = i / 400, y = yOf(wired(impedance(m, fOf(s)), wiring)); i ? ctx.lineTo(xOf(s), y) : ctx.moveTo(xOf(s), y); }
    ctx.stroke();
    const pick = Math.min(at, sweep);
    dot(ctx, xOf(pick), yOf(wired(impedance(m, fOf(pick)), wiring)), 5, pal.text);
  };
  const { redraw } = figureCanvas(f, "An impedance curve: a peak at the cone's resonance, a floor near the rating, a rise at high frequencies", (w) => (w < 520 ? w * 0.8 : w * 0.42), draw);
  const show = () => {
    const m = modelOf(id), fr = fOf(at), z = impedance(m, fr);
    setReadout(f, [["speaker", m.name], ["at", si(fr, "Hz")], ["one speaker", `${z.toFixed(1)} Ω`], [wiring === "one" ? "the amp sees" : `two in ${wiring}`, `${wired(z, wiring).toFixed(1)} Ω`], ["peak at Fs", `${m.fs} Hz, ${impedance(m, m.fs).toFixed(0)} Ω`]]);
    redraw();
  };
  choice(f, "Speaker", WOOFERS.map((x) => ({ id: x, words: modelOf(x).name.split(" ")[0]! })), id, (x) => { id = x; show(); });
  choice(f, "Wiring", [{ id: "one", words: "One" }, { id: "series", words: "Two in series" }, { id: "parallel", words: "Two in parallel" }], wiring, (x) => { wiring = x; show(); });
  slider(f, { label: "Frequency", min: 0, max: 1, step: 0.005, value: at, show: (v) => si(fOf(v), "Hz"), onInput: (v) => { at = v; sweep = Math.max(sweep, v); show(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Fs, Qts and Re are the speaker plans' drivers; Qms 5 and Le 0.5 mH are assumed. A speaker in free air: a box moves the peak.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (dt) => { if (sweep >= 1) return; sweep = Math.min(1, sweep + dt / 4); redraw(); });
  return f.dispose;
};
