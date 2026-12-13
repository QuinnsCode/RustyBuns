// Figure `headroom` (#7685): one TL072 stage with a gain of 10, run on our circuit solver twice: on the 9 V adapter and
// on 18 V from an ICL7660 doubling it (@rustybuns/gear/circuit boardSupply). Turn the input up: the 9 V wave flattens
// at about 7 V peak to peak, the 18 V one keeps going to about 16. 2D canvas, no three.js.
import { boardSupply, Circuit, type PowerSupply } from "@rustybuns/gear/circuit";
import type { MountFigure } from "./index.ts";
import { drawnFigure, ELECTRON, font, HOLE } from "./figure-ui.ts";

const RATE = 48_000, HZ = 500, N = RATE / HZ;
const SIDES: { name: string; color: string; supply: PowerSupply }[] = [
  { name: "9 V adapter", color: HOLE, supply: { adapter: 9 } },
  { name: "18 V (ICL7660 doubler)", color: ELECTRON, supply: { adapter: 9, chip: "ICL7660", mode: "double", amps: 0.002 } },
];

/** One cycle out of the stage on `s`, after it has settled, for an input of `peak` volts. */
function cycle(s: PowerSupply, peak: number): number[] {
  const { rail } = boardSupply(s);
  const c = new Circuit({ input: "in", output: "out", parts: [
    { kind: "R", a: "in", b: "inv", ohms: 10_000 },
    { kind: "R", a: "inv", b: "out", ohms: 100_000 },
    { kind: "Opamp", plus: "gnd", minus: "inv", out: "out", rail, chip: "TL072" },
  ] }, RATE);
  c.settle(0);
  const wave: number[] = [];
  for (let i = 0; i < N * 3; i++) {
    const v = -c.step(peak * Math.sin((2 * Math.PI * i) / N)); // drawn turned back over: the stage inverts
    if (i >= N * 2) wave.push(v);
  }
  return wave;
}

export const mount: MountFigure = (el, { still }) => {
  let at = NaN, waves: number[][] = [];
  return drawnFigure(el, {
    label: "The same op-amp stage on 9 V and on 18 V: the 9 V one flattens first",
    controls: [{ label: "Input", min: 0.1, max: 1.2, step: 0.05, value: 0.6, show: (v) => `${v.toFixed(2)} V peak` }],
    legend: SIDES.map((s) => ({ color: s.color, text: s.name, mark: "line" as const })),
    still,
    height: (w) => Math.max(200, Math.min(320, w * 0.5)),
    draw: ({ g, w, h, values }, sec) => {
      const peak = values[0] ?? 0.6;
      if (peak !== at) { at = peak; waves = SIDES.map((s) => cycle(s.supply, peak)); }
      g.clearRect(0, 0, w, h);
      const pad = 44, top = 14, bottom = h - 46, mid = (top + bottom) / 2, y = (v: number) => mid - (v / 10) * ((bottom - top) / 2);
      font(g, 11);
      g.textAlign = "right";
      g.fillStyle = "#99a2a7";
      for (const v of [-8, -4, 0, 4, 8]) { g.fillText(`${v} V`, pad - 6, y(v) + 4); g.fillRect(pad, y(v), w - pad - 10, 0.5); }
      const shift = still ? 0 : Math.floor(sec * 40) % N;
      SIDES.forEach((s, k) => {
        const wave = waves[k] ?? [];
        g.strokeStyle = s.color;
        g.lineWidth = 2.5;
        g.beginPath();
        for (let i = 0; i <= N * 2; i++) {
          const x = pad + (i / (N * 2)) * (w - pad - 10), v = wave[(i + shift) % N] ?? 0;
          i ? g.lineTo(x, y(v)) : g.moveTo(x, y(v));
        }
        g.stroke();
        const pp = Math.max(...wave) - Math.min(...wave);
        font(g, 12, 600);
        g.textAlign = "left";
        g.fillStyle = s.color;
        g.fillText(`${s.name}: ${pp.toFixed(1)} V peak to peak`, pad + 4, h - 26 + k * 17);
      });
    },
  });
};
