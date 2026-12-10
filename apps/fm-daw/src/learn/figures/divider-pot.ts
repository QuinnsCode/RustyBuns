// The series-parallel lesson's wonder (#7358): a 500 kΩ volume pot is two resistors in series, split by the wiper, so
// it is a voltage divider. Turn the knob and the output wave shrinks; lower the next stage's input resistance and it
// loads the divider, so the wave shrinks more. Canvas 2D.
import { dbVolts, potDivider } from "./ee-maths.ts";
import { COLOR, mountFrame, text } from "./ee-kit.ts";
import { si } from "./figure-maths.ts";
import type { MountFigure } from "./index.ts";

const POT = 500e3;
/** The load slider, 0 to 100, as 10 kΩ to 1 MΩ on a log scale. */
export const loadOhms = (s: number) => 10 ** (4 + (2 * s) / 100);

export const mount: MountFigure = (el, { still }) => mountFrame(el, {
  still,
  label: "A 500 kΩ pot drawn as two resistors split by the wiper, with the next stage's input as a load. Beside it the input wave and the smaller output wave.",
  legend: [{ color: COLOR.dim, text: "input wave, 1 V peak" }, { color: COLOR.pine, text: "output wave at the wiper" }, { color: COLOR.gold, text: "R1 (top) and R2 (bottom)" }],
  controls: [
    { name: "Knob", min: 0, max: 10, step: 0.1, value: 6, show: (x) => x.toFixed(1) },
    { name: "Next input", min: 0, max: 100, step: 1, value: 100, show: (x) => si(loadOhms(x), "Ω") },
  ],
  draw: ({ g, w, h, values }, sec) => {
    const [knob = 6, load = 100] = values;
    const rl = loadOhms(load), { ratio, r1, r2 } = potDivider(knob / 10, POT, rl);
    const t = still ? 0.15 : sec;

    // the pot: a tall resistor from Vin (top) to ground (bottom), the wiper an arrow from the right
    const narrow = w < 520, px = Math.min(110, w * 0.26), top = 34, bot = h - (narrow ? 56 : 34), len = bot - top, wy = bot - (knob / 10) * len;
    g.lineWidth = 10; g.lineCap = "butt";
    g.strokeStyle = COLOR.gold; g.beginPath(); g.moveTo(px, top); g.lineTo(px, wy); g.stroke();
    g.strokeStyle = "#7b5132"; g.beginPath(); g.moveTo(px, wy); g.lineTo(px, bot); g.stroke();
    g.lineWidth = 2; g.strokeStyle = COLOR.ink;
    g.beginPath(); g.moveTo(px - 14, bot + 6); g.lineTo(px + 14, bot + 6); g.moveTo(px - 8, bot + 11); g.lineTo(px + 8, bot + 11); g.stroke();
    text(g, "Vin", px, top - 10, { size: 13 });
    text(g, `R1 ${si(r1, "Ω")}`, px - 12, (top + wy) / 2 + 4, { align: "right", size: 12 });
    text(g, `R2 ${si(r2, "Ω")}`, px - 12, (wy + bot) / 2 + 4, { align: "right", size: 12 });
    // wiper and the load to ground
    const lx = px + Math.min(60, w * 0.13);
    g.strokeStyle = COLOR.pine; g.fillStyle = COLOR.pine; g.lineWidth = 2;
    g.beginPath(); g.moveTo(lx, wy); g.lineTo(px + 8, wy); g.stroke();
    g.beginPath(); g.moveTo(px + 6, wy); g.lineTo(px + 16, wy - 6); g.lineTo(px + 16, wy + 6); g.closePath(); g.fill();
    g.strokeStyle = COLOR.dim; g.beginPath(); g.moveTo(lx, wy); g.lineTo(lx, bot + 6); g.stroke();
    g.fillStyle = "#151a22"; g.fillRect(lx - 7, (wy + bot) / 2 - 16, 14, 32); g.strokeRect(lx - 7, (wy + bot) / 2 - 16, 14, 32);
    text(g, "load", lx + 10, (wy + bot) / 2 + 4, { align: "left", size: 11, color: COLOR.dim });
    text(g, "Vout", lx + 6, wy - 8, { align: "left", size: 12, color: COLOR.pine });

    // the waves: input and output on one axis
    const wx0 = lx + 56, wx1 = w - 14, mid = h / 2 - 6, amp = Math.min((h - 90) / 2, 110);
    g.strokeStyle = COLOR.line; g.lineWidth = 1; g.beginPath(); g.moveTo(wx0, mid); g.lineTo(wx1, mid); g.stroke();
    const wave = (k: number, color: string, width: number) => {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath();
      for (let i = 0; i <= 160; i++) {
        const x = wx0 + (i / 160) * (wx1 - wx0), y = mid - amp * k * Math.sin((i / 160) * 4 * Math.PI - t * 3);
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.stroke();
    };
    wave(1, COLOR.dim, 1.5);
    wave(ratio, COLOR.pine, 3);
    const db = ratio > 0 ? `${dbVolts(ratio).toFixed(1).replace("-", "−")} dB` : "silent";
    const tx = narrow ? w / 2 : (wx0 + wx1) / 2;
    text(g, `Vout / Vin = ${ratio.toFixed(3)}  (${db})`, tx, h - 12, { size: 13 });
    text(g, `${narrow ? "R2 with the load" : "R2 and the load in parallel"}: ${si(r2 === 0 ? 0 : (r2 * rl) / (r2 + rl), "Ω")}`, tx, 22, { size: 12, color: COLOR.dim });
  },
});
