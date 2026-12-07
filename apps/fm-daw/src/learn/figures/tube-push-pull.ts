// The tube-output-stage lesson's wonder (#7358): two power tubes pulling in turn on the ends of a centre-tapped output
// transformer, B+ on the tap, and the speaker on the secondary: high voltage and small current on one side, low voltage
// and large current on the other. The numbers are Q Amp's power stage (packages/gear/src/circuit/power.ts): B+ 450 V,
// 4300 Ω plate to plate for one pair on the 8 Ω tap, a pair for a 50 W head and two for 100 W. Canvas 2D.
// Start it with data-pairs="1" or "2".
import { B_PLUS } from "@rustybuns/gear/circuit";
import { sinePower, turnsRatio } from "./amp-maths.ts";
import { choice, dataPick, dot, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

/** Q Amp's plate-to-plate load for one pair on its 8 Ω tap (power.ts keeps ZAA and TAP to itself, so they are copied here). */
const ZAA = 4300, TAP = 8;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "Two power tubes in push-pull on a centre-tapped output transformer driving a speaker");
  const pal = palette();
  let pairs = dataPick(el, "pairs", ["1", "2"] as const) === "1" ? 1 : 2, watts = 50, t = 0.1;
  legendItem(f, pal.electron, "dot", "electrons, cathode to plate (teal)");
  legendItem(f, pal.hole, "line", "the high-voltage side, B+ (clay)");
  legendItem(f, pal.text, "line", "the speaker side");

  const numbers = () => {
    const zp = ZAA / pairs, n = turnsRatio(zp, TAP), s = sinePower(watts, TAP);
    return { zp, n, s, vp: s.vRms * n, ip: s.iRms / n };
  };
  const coil = (ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number, right: boolean, color: string) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
    const turns = 6, r = (y1 - y0) / turns / 2;
    for (let i = 0; i < turns; i++) ctx.arc(x, y0 + r * (2 * i + 1), r, -Math.PI / 2, Math.PI / 2, !right);
    ctx.stroke();
  };
  const draw = ({ ctx, w, h }: Canvas) => {
    const { n, s, vp, ip } = numbers(), swing = Math.sin(2 * Math.PI * t), k = Math.sqrt(watts / 100);
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
    const narrow = w < 520, tx = w * 0.18, px = narrow ? w * 0.46 : w * 0.45, spx = narrow ? w * 0.84 : w * 0.78;
    const top = 40, bot = h - 40, mid = (top + bot) / 2, rp = (bot - top) / 12, rs = (bot - top) * 0.4 / 12;
    const core = px + rp + 6, sx = core + 10 + rs;
    // each tube's share: class AB, a little idle and its half of the wave
    const share = [0.12 + Math.max(0, swing) * k, 0.12 + Math.max(0, -swing) * k];
    [top + 30, bot - 30].forEach((ty, i) => {
      ctx.fillStyle = pal.panel; ctx.strokeStyle = pal.soft; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(tx - 24, ty - 34, 48, 68, 18); ctx.fill(); ctx.stroke();
      // cathode at the bottom of the bulb, plate at the top; electrons climb
      ctx.fillStyle = pal.soft; ctx.fillRect(tx - 14, ty + 18, 28, 4); ctx.fillRect(tx - 16, ty - 24, 32, 5);
      // a fixed number of electrons, brighter the more current the tube passes, so they never re-space mid-cycle
      const count = 8;
      ctx.globalAlpha = 0.2 + 0.8 * Math.min(1, share[i]!);
      for (let d = 0; d < count; d++) { const p = (t * 3 + d / count) % 1; dot(ctx, tx - 10 + ((d * 7) % 20), ty + 16 - p * 38, 2.5, pal.electron); }
      ctx.globalAlpha = 1;
      font(ctx, 11, 600); ctx.fillStyle = pal.soft; ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(i === 0 ? "pushes" : "pulls", tx, ty + 36);
      // plate wire to the coil's end
      const end = i === 0 ? top : bot;
      ctx.strokeStyle = pal.hole; ctx.lineWidth = 1 + share[i]! * 4; ctx.beginPath(); ctx.moveTo(tx + 16, ty - 22); ctx.lineTo(tx + 34, ty - 22); ctx.lineTo(tx + 34, end); ctx.lineTo(px, end); ctx.stroke();
    });
    coil(ctx, px, top, bot, true, pal.hole);
    // the core between the coils
    ctx.fillStyle = pal.line; ctx.fillRect(core, top, 6, bot - top);
    coil(ctx, sx, top + (bot - top) * 0.3, bot - (bot - top) * 0.3, false, pal.text);
    // the centre tap to B+
    ctx.strokeStyle = pal.hole; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, mid); ctx.lineTo(px - (narrow ? 34 : 60), mid); ctx.stroke();
    font(ctx, 12, 600); ctx.fillStyle = pal.hole; ctx.textAlign = "right"; ctx.textBaseline = "middle";
    ctx.fillText(`B+ ${B_PLUS} V`, px - (narrow ? 36 : 64), mid);
    // the speaker: wires, a magnet and a cone that moves with the wave
    const sy0 = top + (bot - top) * 0.3, sy1 = bot - (bot - top) * 0.3, cone = swing * k * 6;
    ctx.strokeStyle = pal.text; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(sx, sy0); ctx.lineTo(spx - 14, sy0); ctx.lineTo(spx - 14, mid - 10); ctx.moveTo(sx, sy1); ctx.lineTo(spx - 14, sy1); ctx.lineTo(spx - 14, mid + 10); ctx.stroke();
    ctx.fillStyle = pal.soft; ctx.fillRect(spx - 14, mid - 12, 12, 24);
    ctx.strokeStyle = pal.text; ctx.lineWidth = 2.5; ctx.beginPath();
    ctx.moveTo(spx - 2 + cone, mid - 10); ctx.lineTo(spx + 22 + cone, mid - 36); ctx.moveTo(spx - 2 + cone, mid + 10); ctx.lineTo(spx + 22 + cone, mid + 36); ctx.moveTo(spx + 22 + cone, mid - 36); ctx.lineTo(spx + 22 + cone, mid + 36); ctx.stroke();
    font(ctx, 11, 600); ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = pal.soft;
    ctx.fillText(`${TAP} Ω`, spx + 6, mid + 42);
    // the two sides' numbers
    font(ctx, 12, 600); ctx.textBaseline = "top";
    ctx.fillStyle = pal.hole; ctx.textAlign = "left";
    ctx.fillText(`${vp.toFixed(0)} V, ${(ip * 1000).toFixed(0)} mA`, 8, 6);
    ctx.fillStyle = pal.text; ctx.textAlign = "right";
    ctx.fillText(`${s.vRms.toFixed(1)} V, ${s.iRms.toFixed(2)} A`, w - 8, 6);
    font(ctx, 11); ctx.fillStyle = pal.soft; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillText(`turns ${n.toFixed(1)} : 1   (RMS, plate to plate | at the speaker)`, w / 2, h - 6);
  };
  const { redraw } = figureCanvas(f, "Two tubes on a transformer's primary, the speaker on its secondary, with the volts and amps on each side", (w) => (w < 520 ? Math.max(320, w * 0.95) : w * 0.42), draw);
  const show = () => {
    const { zp, n, s, vp, ip } = numbers();
    setReadout(f, [["primary load", `${zp} Ω plate to plate`], ["turns", `√(${zp} / ${TAP}) = ${n.toFixed(2)}`], ["plates", `${vp.toFixed(0)} V × ${(ip * 1000).toFixed(0)} mA`], ["speaker", `${s.vRms.toFixed(1)} V × ${s.iRms.toFixed(2)} A`], ["power", `${watts} W both sides`]]);
    redraw();
  };
  const power = slider(f, { label: "Power", min: 1, max: 100, step: 1, value: watts, show: (v) => `${v} W`, onInput: (v) => { watts = Math.min(v, 50 * pairs); if (watts !== v) power.value = String(watts); show(); } });
  choice(f, "Tubes", [{ id: "1", words: "One pair, 50 W" }, { id: "2", words: "Two pairs, 100 W" }], pairs === 1 ? "1" : "2", (id) => { pairs = id === "1" ? 1 : 2; watts = Math.min(watts, 50 * pairs); power.value = String(watts); power.dispatchEvent(new Event("input")); });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "An ideal transformer: no losses, so the power is the same on both sides. Not a repair guide: a real tube amp holds lethal voltages.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (dt) => { t = (t + dt * 0.6) % 1; redraw(); });
  return f.dispose;
};
