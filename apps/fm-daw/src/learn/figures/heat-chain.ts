// The rails-heat lesson's wonder (#7358): the heat from one output transistor flowing from its silicon through its
// case, a pad and the heatsink to the air, as a chain of thermal resistances, each step's temperature read out as you
// turn the heat up. θjc 0.7 °C/W and θcs 0.2 °C/W are typical of a TO-3P power transistor on a thin pad (typical, not
// one part's sheet). Canvas 2D. Start the heat with data-watts (0 to 60).
import { temperatures } from "./amp-maths.ts";
import { dataNumber, dot, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

const JC = 0.7, CS = 0.2, T_MAX = 150;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "Heat flowing from a transistor's junction through its case and a heatsink to the air, with the temperature at each step");
  const pal = palette();
  let watts = dataNumber(el, "watts", 0, 60) ?? 20, sa = 1.2, air = 40, t = 0;
  legendItem(f, pal.hole, "dot", "heat flowing out (clay: hot)");
  legendItem(f, pal.electron, "band", "cool, near the air's temperature (teal)");
  legendItem(f, pal.soft, "box", "a thermal resistance, °C/W");

  const heatColor = (temp: number) => {
    const k = Math.min(1, Math.max(0, (temp - 20) / 130));
    const mix = (a: string, b: string) => { const p = (s: string, i: number) => parseInt(s.slice(1 + 2 * i, 3 + 2 * i), 16); return `rgb(${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k)).join(",")})`; };
    return mix(pal.electron, pal.hole);
  };
  const draw = ({ ctx, w, h }: Canvas) => {
    const T = temperatures(watts, air, { jc: JC, cs: CS, sa });
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
    // four nodes left to right (top to bottom on a phone), three resistances between
    const nodes: [string, number][] = [["junction", T.junction], ["case", T.kase], ["heatsink", T.sink], ["air", T.air]];
    const steps: [string, number][] = [["θjc", JC], ["θcs", CS], ["θsa", sa]];
    const narrow = w < 520, n = nodes.length;
    const pos = (i: number) => (narrow ? { x: w * 0.3, y: 34 + (i * (h - 68)) / (n - 1) } : { x: 60 + (i * (w - 120)) / (n - 1), y: h * 0.5 });
    // heat dots travel the chain, faster with more watts
    for (let i = 0; i < n - 1; i++) {
      const a = pos(i), b = pos(i + 1);
      ctx.strokeStyle = pal.line; ctx.lineWidth = 10; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const count = Math.round(watts / 6);
      for (let k = 0; k < count; k++) {
        const s = (t * (0.3 + watts / 60) + k / Math.max(count, 1)) % 1;
        dot(ctx, a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s, 3, pal.hole);
      }
      // the resistance, a box at the middle
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [name, th] = steps[i]!;
      ctx.fillStyle = pal.panel; ctx.strokeStyle = pal.soft; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(mx - 34, my - 13, 68, 26, 6); ctx.fill(); ctx.stroke();
      font(ctx, 12, 600); ctx.fillStyle = pal.text; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(`${name} ${th.toFixed(1)}`, mx, my);
      font(ctx, 11); ctx.fillStyle = pal.soft;
      ctx.fillText(`ΔT ${(watts * th).toFixed(1)} °C`, narrow ? mx + 92 : mx, narrow ? my : my + 26);
    }
    nodes.forEach(([name, temp], i) => {
      const p = pos(i), hot = name === "junction" && temp > T_MAX;
      ctx.fillStyle = heatColor(temp);
      ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, Math.PI * 2); ctx.fill();
      if (hot) { ctx.strokeStyle = pal.text; ctx.lineWidth = 3; ctx.stroke(); }
      font(ctx, 12, 600); ctx.fillStyle = pal.text; ctx.textAlign = narrow ? "right" : "center"; ctx.textBaseline = "middle";
      const lx = narrow ? p.x - 30 : p.x, ly = narrow ? p.y : p.y - 38;
      ctx.fillText(name, lx, ly - (narrow ? 8 : 0));
      ctx.fillText(`${temp.toFixed(1)} °C`, lx, ly + (narrow ? 8 : 0) - (narrow ? 0 : -76));
    });
    if (T.junction > T_MAX) {
      font(ctx, 12, 600); ctx.fillStyle = pal.text; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(`over ${T_MAX} °C: the silicon is past its limit`, 10, 8);
    }
  };
  const { redraw } = figureCanvas(f, "A chain from junction to case to heatsink to air, each joined by a thermal resistance, the temperatures written at each", (w) => (w < 520 ? Math.max(340, w * 1.1) : w * 0.36), draw);
  const show = () => {
    const T = temperatures(watts, air, { jc: JC, cs: CS, sa }), total = JC + CS + sa;
    setReadout(f, [["heat", `${watts.toFixed(0)} W`], ["θ total", `${total.toFixed(1)} °C/W`], ["junction", `${T.air} + ${watts.toFixed(0)} × ${total.toFixed(1)} = ${T.junction.toFixed(1)} °C`]]);
    redraw();
  };
  slider(f, { label: "Heat", min: 0, max: 60, step: 1, value: watts, show: (v) => `${v} W`, onInput: (v) => { watts = v; show(); } });
  slider(f, { label: "Heatsink θsa", min: 0.3, max: 4, step: 0.1, value: sa, show: (v) => `${v.toFixed(1)} °C/W`, onInput: (v) => { sa = v; show(); } });
  slider(f, { label: "Air", min: 20, max: 50, step: 1, value: air, show: (v) => `${v} °C`, onInput: (v) => { air = v; show(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Steady state: the temperatures once the heat has settled, a few minutes after a change. θjc and θcs are typical values, not one part's.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (dt) => { t = (t + dt) % 1000; redraw(); });
  return f.dispose;
};
