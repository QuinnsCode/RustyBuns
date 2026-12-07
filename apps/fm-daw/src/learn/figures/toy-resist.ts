// Explore toy `toy-resist` (#7421, "What a resistor does"): a battery, a resistor and a meter in one loop. Pick a
// resistor (100 Ω, 330 Ω or 1 kΩ) and a push (0 to 9 V, in AA cells): the flow the meter reads is the push over the
// resistance, the same all the way round the loop, and the resistor warms with the power it turns to heat. A bigger
// resistor lets the same push drive less current. The electrons (teal) creep round as fast as the current lets them;
// not to scale, and the picture says so. Presets: data-ohms="100|330|1000" (default 330), data-push (volts, default 4.5).
import { choice, dataNumber, dataPick, ELECTRON, HOLE, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { battery, flowDots, say, toyFrame, toyHeight, wires } from "./toy-kit.ts";

const MAX = 9, SIZES = ["100", "330", "1000"] as const, SPEED = 60;
const ohmsText = (r: number) => (r >= 1000 ? `${r / 1000} kΩ` : `${r} Ω`);

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let size: (typeof SIZES)[number] = dataPick(el, "ohms", SIZES) ?? "330";
  let push = dataNumber(el, "push", 0, MAX) ?? 4.5;
  const pal = palette(), full = MAX / 100, ohms = () => Number(size), amps = () => push / ohms();
  let off = 0, needle = amps() / full;

  const { f, redraw } = toyFrame(el, {
    name: "A battery, a resistor and a meter in one loop",
    still: opts.still,
    height: toyHeight,
    // the needle swings to the new reading, it doesn't jump
    tick: (dt) => { off += (amps() / full) * SPEED * dt; needle += (amps() / full - needle) * Math.min(1, dt * 5); },
    draw: ({ ctx: g, w, h }) => {
      const x0 = w * 0.14, x1 = w * 0.84, y0 = h * 0.26, y1 = h * 0.8, ym = (y0 + y1) / 2;
      const bt = ym - h * 0.11, bb = ym + h * 0.11, mr = Math.min(w, h) * 0.1, rx = (x0 + x1) / 2, rw = Math.min(110, w * 0.24);
      wires(g, [[[x0, bt], [x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, bb]]]);
      flowDots(g, [[x0, bb], [x0, y1], [x1, y1], [x1, y0], [x0, y0], [x0, bt]], off);
      // the resistor: warm with the heat it makes, up to 0.81 W
      const heat = (push * amps()) / (MAX * full);
      g.fillStyle = pal.panel; g.strokeStyle = pal.soft; g.lineWidth = 2;
      g.beginPath(); g.roundRect(rx - rw / 2, y0 - 14, rw, 28, 8); g.fill();
      g.globalAlpha = Math.min(1, heat); g.fillStyle = HOLE; g.fill(); g.globalAlpha = 1;
      g.stroke();
      g.strokeStyle = pal.text; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 8; i++) { const x = rx - rw / 2 + 10 + (i / 8) * (rw - 20), y = y0 + (i % 2 ? -7 : 7) * (i === 0 || i === 8 ? 0 : 1); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      say(g, `resistor ${ohmsText(ohms())}`, rx, y0 - 30, { color: pal.text });
      battery(g, pal, x0, bt, bb, `battery ${push.toFixed(1)} V`);
      // the meter: a dial on the right side of the loop, full scale 90 mA
      g.fillStyle = pal.bg; g.strokeStyle = pal.soft; g.lineWidth = 2;
      g.beginPath(); g.arc(x1, ym, mr, 0, 6.283); g.fill(); g.stroke();
      g.strokeStyle = pal.line; g.lineWidth = 4;
      g.beginPath(); g.arc(x1, ym + mr * 0.25, mr * 0.7, -Math.PI * 0.85, -Math.PI * 0.15); g.stroke();
      const a = -Math.PI * 0.85 + Math.min(1, Math.max(0, needle)) * Math.PI * 0.7;
      g.strokeStyle = HOLE; g.lineWidth = 3; g.lineCap = "round";
      g.beginPath(); g.moveTo(x1, ym + mr * 0.25); g.lineTo(x1 + Math.cos(a) * mr * 0.75, ym + mr * 0.25 + Math.sin(a) * mr * 0.75); g.stroke();
      g.lineCap = "butt";
      say(g, "meter", x1 - mr - 8, ym - 9, { color: pal.text, align: "right" });
      say(g, `${(amps() * 1000).toFixed(1)} mA`, x1 - mr - 8, ym + 9, { px: 13, weight: 700, color: pal.text, align: "right" });
      say(g, push === 0 ? "no push: no flow" : "the same flow all the way round", (x0 + x1) / 2, y1 - 22, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, ELECTRON, "dot", "electron (− charge)");
  legendItem(f, HOLE, "band", "warm: the resistor turns some energy to heat");
  const read = () => setReadout(f, [["Resistor", ohmsText(ohms())], ["Push", `${push.toFixed(1)} V`], ["Flow", `${(amps() * 1000).toFixed(1)} mA`]]);
  choice(f, "Resistor", SIZES.map((id) => ({ id, words: ohmsText(Number(id)) })), size, (id) => { size = id; read(); redraw(); });
  slider(f, { label: "Push", min: 0, max: MAX, step: 1.5, value: push, show: (v) => `${v.toFixed(1)} V · ${Math.round(v / 1.5)} AA`, onInput: (v) => { push = v; read(); redraw(); } });
  note(f, "Not to scale: real electrons are far too small to see and creep far more slowly. A real resistor is about the size of a grain of rice.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
