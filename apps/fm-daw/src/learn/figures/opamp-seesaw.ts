// Figure `opamp-seesaw` (the op-amp lesson's wonder): an op-amp as a seesaw with a huge lever. Its two inputs are two
// heights (gold +, teal −) joined by a short beam; the op-amp's open-loop gain makes the beam's tiny tilt a long
// lever, whose tip is the output. The feedback resistors feed a share of the output back to the − input, so the
// output moves until the two inputs are level. Below, the input and output waves on our solver (packages/gear: its
// op-amp has A = 2 × 10⁵, 3 MHz and ±4 V rails), with the rails dashed. Sliders: Rf, Rg (Rin when inverting), the
// input's peak; a switch for non-inverting or inverting. 2D canvas.
import { E12, partValues, si } from "./figure-maths.ts";
import { ELECTRON, HOLE, choice, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";
import { OPAMP, PERIOD, bandwidth, inverting, nonInverting, opampNet, runNodes, type OpampWiring } from "./pedal-maths.ts";
import { wave } from "./pedal-ui.ts";

const RF = partValues(E12, 1e3, 1e6), RG = partValues(E12, 100, 100e3);
const idx = (list: number[], v: number) => list.reduce((b, x, i) => (Math.abs(Math.log(x / v)) < Math.abs(Math.log(list[b]! / v)) ? i : b), 0);

export function mount(el: HTMLElement, { still }: { still: boolean }): () => void {
  const f = figureFrame(el, "An op-amp as a seesaw: feedback holds its two inputs level while the output swings");
  const pal = palette();
  legendItem(f, HOLE, "dot", "+ input, and the wave above zero (positive)");
  legendItem(f, ELECTRON, "dot", "− input, and the wave below zero (negative)");
  legendItem(f, pal.soft, "dash", "the rails: ±4 V around the bias");
  let wiring: OpampWiring = "non", rf = 22e3, rg = 1e3, peak = 0.1, phase = 0;
  let waves = { out: new Float32Array(PERIOD), minus: new Float32Array(PERIOD) };
  const gain = () => (wiring === "non" ? nonInverting(rf, rg) : inverting(rf, rg));
  const vin = (i: number) => peak * Math.sin((2 * Math.PI * i) / PERIOD);
  const plus = (i: number) => (wiring === "non" ? vin(i) : 0);

  const draw = ({ ctx, w, h }: Canvas) => {
    const i = Math.floor(phase) % PERIOD, out = waves.out[i]!, minus = waves.minus[i]!, p = plus(i);
    // the seesaw: two posts in millivolts (× 1000 to the eye), the lever's tip in volts
    const top = 18, seeH = h * 0.46, mid = top + seeH / 2, inScale = Math.max(peak, 0.005) * 1.2, pxIn = (v: number) => mid - (v / inScale) * (seeH * 0.4);
    const xp = w * 0.12, xm = w * 0.24, tip = w * 0.9, pxOut = (v: number) => mid - (v / 5) * (seeH * 0.45);
    font(ctx, 12, 600);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("inputs (mV)", 8, top);
    ctx.textAlign = "right";
    ctx.fillText("output (V)", w - 8, top);
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(8, mid); ctx.lineTo(w - 8, mid); ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.soft;
    for (const r of [OPAMP.rail, -OPAMP.rail]) { ctx.beginPath(); ctx.moveTo(w * 0.62, pxOut(r)); ctx.lineTo(w - 8, pxOut(r)); ctx.stroke(); }
    ctx.setLineDash([]);
    // the pivot under the two inputs, and the lever from it to the output
    const pivotX = (xp + xm) / 2, pivotY = (pxIn(p) + pxIn(minus)) / 2;
    ctx.fillStyle = pal.soft;
    ctx.beginPath(); ctx.moveTo(pivotX, pivotY + 4); ctx.lineTo(pivotX - 9, pivotY + 20); ctx.lineTo(pivotX + 9, pivotY + 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(pivotX, pivotY); ctx.lineTo(tip, pxOut(out)); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(xp, pxIn(p)); ctx.lineTo(xm, pxIn(minus)); ctx.stroke();
    for (const [x, v, c, s] of [[xp, p, HOLE, "+"], [xm, minus, ELECTRON, "−"]] as const) {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(x, pxIn(v), 8, 0, Math.PI * 2); ctx.fill();
      font(ctx, 13, 700);
      ctx.fillStyle = pal.bg;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(s, x, pxIn(v) + 1);
    }
    ctx.fillStyle = out >= 0 ? HOLE : ELECTRON;
    ctx.beginPath(); ctx.arc(tip, pxOut(out), 9, 0, Math.PI * 2); ctx.fill();
    font(ctx, 12, 600);
    ctx.fillStyle = pal.text;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    // at the top rail on a short canvas (a phone) the number would sit on "output (V)": it stays under that line
    ctx.fillText(`${out >= 0 ? "+" : ""}${out.toFixed(2)} V`, tip - 14, Math.max(top + 12, pxOut(out) - 14));
    ctx.textAlign = "left";
    ctx.fillText(`+ ${(p * 1000).toFixed(1)} mV   − ${(minus * 1000).toFixed(1)} mV`, 8, top + seeH - 2);
    // the waves: input (scaled up to show) and output, one period, the cursor at now
    const wy = top + seeH + 18, wh = h - wy - 8, wm = wy + wh / 2, x0 = 8, x1 = w - 8;
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, wm); ctx.lineTo(x1, wm); ctx.stroke();
    wave(ctx, { x0, x1, mid: wm, half: wh * 0.42, scale: 5, n: PERIOD, at: (k) => waves.out[k % PERIOD]! });
    wave(ctx, { x0, x1, mid: wm, half: wh * 0.42, scale: 5, n: PERIOD, at: (k) => vin(k) * Math.min(10, 4 / Math.max(peak, 1e-3)), dash: pal.soft, width: 1.5 });
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.soft;
    for (const r of [OPAMP.rail, -OPAMP.rail]) { const y = wm - (r / 5) * wh * 0.42; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
    ctx.setLineDash([]);
    const cx = x0 + ((x1 - x0) * i) / PERIOD;
    ctx.fillStyle = pal.text;
    ctx.fillRect(cx - 0.5, wy, 1, wh);
  };
  const { redraw } = figureCanvas(f, "The seesaw of the two inputs and the output lever, then the input and output waves", (w) => Math.max(300, Math.min(440, w * 0.62)), draw);
  const show = () => {
    const [out, minus] = runNodes(opampNet(wiring, rf, rg), peak, ["out", "m"]);
    waves = { out: out!, minus: minus! };
    let top = 0, apart = 0;
    out!.forEach((v, i) => { top = Math.max(top, Math.abs(v)); apart = Math.max(apart, Math.abs(plus(i) - minus![i]!)); });
    const g = gain(), asks = Math.abs(g) * peak;
    setReadout(f, [
      ["Gain", wiring === "non" ? `1 + Rf/Rg = ${g.toFixed(1)}` : `−Rf/Rin = ${g.toFixed(1)}`],
      ["Asks for", `${asks.toFixed(2)} V`],
      ["Gets", `${top.toFixed(2)} V peak${asks > OPAMP.rail ? " (at the rail)" : ""}`],
      ["Inputs apart", `${si(apart, "V")} at most`],
      ["Bandwidth", si(bandwidth(nonInverting(rf, rg)), "Hz")],
    ]);
    redraw();
  };
  choice(f, "Wiring", [{ id: "non", words: "Non-inverting" }, { id: "inv", words: "Inverting" }] as const, wiring, (id) => { wiring = id; show(); });
  slider(f, { label: "Rf", min: 0, max: RF.length - 1, step: 1, value: idx(RF, rf), show: (k) => si(RF[k]!, "Ω"), onInput: (k) => { rf = RF[k]!; show(); } });
  slider(f, { label: "Rg / Rin", min: 0, max: RG.length - 1, step: 1, value: idx(RG, rg), show: (k) => si(RG[k]!, "Ω"), onInput: (k) => { rg = RG[k]!; show(); } });
  slider(f, { label: "Input", min: 5, max: 500, step: 5, value: peak * 1000, show: (v) => `${v} mV peak`, onInput: (v) => { peak = v / 1000; show(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "The inputs are drawn in millivolts, the output in volts: the lever is the open-loop gain, 200 000. The dashed input wave is scaled up to be seen. Simplification: the solver's op-amp swings to ±4 V; a TL071 on 9 V stops about 1.5 V short of each rail.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (step) => { const dt = Math.max(0, step); phase = (phase + dt * PERIOD * 0.25) % PERIOD; redraw(); });
  return f.dispose;
}
