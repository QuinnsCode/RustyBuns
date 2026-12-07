// Figure `clip-hard-soft` (the clipping lesson's wonder): one 1 kHz sine rising into two diodes, two ways, on our
// solver (pedal-maths.ts): Q Dist (hard: op-amp gain, then the diodes to the bias) and Q Drive (soft: the diodes in the
// op-amp's feedback), side by side (stacked on a phone). Each shows its wave and its harmonics 1 to 9 as bars. One
// Input slider pushes both; each has its own Drive knob turned to the same place; the part picker swaps the diodes.
import { DIODES } from "./figure-maths.ts";
import { ELECTRON, HOLE, choice, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";
import { DIST_RG, DRIVE_RG, PERIOD, analyse, distNet, distRf, driveNet, driveRf, nonInverting, runNodes, stageNodes, type ClipDiode } from "./pedal-maths.ts";
import { bars, wave } from "./pedal-ui.ts";

const PARTS = [{ id: "si", words: "Silicon" }, { id: "ge", words: "Germanium" }, { id: "led", words: "Red LED" }] as const satisfies readonly { id: ClipDiode; words: string }[];

export function mount(el: HTMLElement, { still }: { still: boolean }): () => void {
  const f = figureFrame(el, "A sine into two diodes: hard clipping (diodes to the bias) and soft clipping (diodes in the feedback)");
  const pal = palette();
  legendItem(f, HOLE, "line", "the wave above zero (positive), and the odd harmonics");
  legendItem(f, ELECTRON, "line", "below zero (negative)");
  legendItem(f, pal.soft, "dash", "the sine that went in, scaled to fit");
  let peak = 0.05, drive = 4.45, part: ClipDiode = "si", shift = 0;
  type Side = { name: string; wave: Float32Array; a: ReturnType<typeof analyse> };
  let sides: Side[] = [];
  const draw = ({ ctx, w, h }: Canvas) => {
    const tall = w < 560, pw = tall ? w : w / 2, ph = tall ? h / 2 : h;
    sides.forEach((s, k) => {
      const x0 = (tall ? 0 : k * pw) + 10, y0 = tall ? k * ph : 0, x1 = x0 + pw - 20;
      font(ctx, 13, 700);
      ctx.fillStyle = pal.text;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(s.name, x0, y0 + 18);
      font(ctx, 12);
      ctx.fillStyle = pal.soft;
      ctx.fillText(`${s.a.peak.toFixed(2)} V peak, ${(s.a.thd * 100).toFixed(0)}% distortion`, x0, y0 + 34);
      const mid = y0 + 42 + ph * 0.2, half = ph * 0.16, scale = Math.max(s.a.peak, 0.05) * 1.1;
      ctx.fillStyle = pal.line;
      ctx.fillRect(x0, mid, x1 - x0, 1);
      wave(ctx, { x0, x1, mid, half, scale: 1, n: PERIOD * 2, at: (i) => Math.sin((2 * Math.PI * (i + shift)) / PERIOD), dash: pal.soft, width: 1.5 });
      wave(ctx, { x0, x1, mid, half, scale, n: PERIOD * 2, at: (i) => s.wave[Math.floor(i + shift) % PERIOD]! });
      bars(ctx, pal, s.a.db, x0 + 40, y0 + ph * 0.56, x1 - x0 - 40, ph * 0.34);
    });
  };
  const { redraw } = figureCanvas(f, "Each pedal's wave and its harmonics", (w) => (w < 560 ? Math.max(520, w * 1.5) : Math.max(320, Math.min(400, w * 0.42))), draw);
  const show = () => {
    const dn = distNet(drive, part), on = driveNet(drive, part);
    const [dist] = runNodes(dn, peak, [stageNodes(dn).clip]), [od] = runNodes(on, peak, [stageNodes(on).out]);
    sides = [
      { name: "Hard: Q Dist (diodes to the bias)", wave: dist!, a: analyse(dist!) },
      { name: "Soft: Q Drive (diodes in the feedback)", wave: od!, a: analyse(od!) },
    ];
    setReadout(f, [
      ["Q Dist gain", `1 + ${(distRf(drive) / 1e3).toFixed(0)}k/${DIST_RG / 1e3}k = ${nonInverting(distRf(drive), DIST_RG).toFixed(0)}`],
      ["Q Drive gain", `up to 1 + ${(driveRf(drive) / 1e3).toFixed(0)}k/${DRIVE_RG / 1e3}k = ${nonInverting(driveRf(drive), DRIVE_RG).toFixed(0)}`],
      ["Diode", `${DIODES[part].part}`],
    ]);
    redraw();
  };
  slider(f, { label: "Input", min: 5, max: 300, step: 5, value: peak * 1000, show: (v) => `${v} mV peak`, onInput: (v) => { peak = v / 1000; show(); } });
  slider(f, { label: "Drive", min: 0, max: 10, step: 0.05, value: drive, show: (v) => v.toFixed(2), onInput: (v) => { drive = v; show(); } });
  choice(f, "Diodes", PARTS, part, (id) => { part = id; show(); });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Q Drive's gain is \"up to\": its 47 nF in series with 4.7 kΩ lets the full gain through only well above 720 Hz, so at 1 kHz it is less. Bars are harmonics 1 to 9, in dB below the first. Simplification: the solver runs on ±4 V rails around the bias, as Q Amp does; Q Dist is read at its diodes, before its tone filter.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (step) => { const dt = Math.max(0, step); shift = (shift + dt * PERIOD * 0.4) % PERIOD; redraw(); });
  return f.dispose;
}
