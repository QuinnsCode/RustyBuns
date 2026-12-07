// Explore toy `toy-fill` (#7421, "A capacitor fills up"): a 9 V battery, a resistor and a 100 µF capacitor in a loop.
// Fill: the battery pushes electrons (teal) onto the bottom plate and pulls as many off the top one (left +, clay);
// none cross the gap. The flow is fast at first and slows as the full plates push back, stopping when they push as
// hard as the battery. Empty: the battery is swapped for a plain wire and the electrons go back round. The timing is
// real for these parts (4.7 kΩ: about half a second to fill most of the way; 22 kΩ: about two seconds), worked out
// step by step from the push left across the resistor; the drawing is not to scale and says so. A trace under it draws
// the push across the plates. Presets: data-ohms="4700|22000" (default 4700), data-mode="fill|empty" (default fill).
import { choice, dataPick, ELECTRON, HOLE, legendItem, note, palette, setReadout } from "./figure-ui.ts";
import { battery, flowDots, history, resistor, say, toyFrame, toyHeight, traceLine, wires } from "./toy-kit.ts";

const VOLTS = 9, FARADS = 100e-6, SIZES = ["4700", "22000"] as const, SPEED = 90, DOTS = 10;
const ohmsText = (r: string) => `${Number(r) / 1000} kΩ`;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let size: (typeof SIZES)[number] = dataPick(el, "ohms", SIZES) ?? "4700";
  let filling = (dataPick(el, "mode", ["fill", "empty"] as const) ?? "fill") === "fill";
  const pal = palette(), ohms = () => Number(size), most = VOLTS / Number(SIZES[0]);
  // a still frame: one resistor-times-capacitor into filling (or emptying)
  let v = opts.still ? (filling ? VOLTS * (1 - Math.exp(-1)) : VOLTS * Math.exp(-1)) : filling ? 0 : VOLTS, off = 0;
  const amps = () => ((filling ? VOLTS : 0) - v) / ohms();
  const past = history(240, 1 / 30, v);
  if (opts.still) past.fill((ago) => { const k = Math.max(0, 1 - ago / (ohms() * FARADS)); return filling ? VOLTS * (1 - Math.exp(-k)) : VOLTS * Math.exp(-k); });

  const { f, redraw } = toyFrame(el, {
    name: "A battery, a resistor and a capacitor in a loop, filling or emptying",
    still: opts.still,
    height: (w) => toyHeight(w) + 60,
    tick: (dt) => {
      // small steps, so the 0.47 s fill stays smooth however long a frame takes
      for (let s = 0; s < 4; s++) v += (amps() / FARADS) * (dt / 4);
      off += (amps() / most) * SPEED * dt;
      past.add(dt, v);
      read();
    },
    draw: ({ ctx: g, w, h }) => {
      const x0 = w * 0.14, x1 = w * 0.8, y0 = h * 0.16, y1 = h * 0.6, ym = (y0 + y1) / 2;
      const bt = ym - h * 0.08, bb = ym + h * 0.08, gap = 9, pw = Math.min(90, w * 0.2), rx = (x0 + x1) / 2, rw = Math.min(100, w * 0.22);
      wires(g, [[[x0, filling ? bt : bb], [x0, y0], [x1, y0], [x1, ym - gap]], [[x1, ym + gap], [x1, y1], [x0, y1], [x0, bb]]]);
      flowDots(g, [[x0, bb], [x0, y1], [x1, y1], [x1, ym + gap]], off);
      flowDots(g, [[x1, ym - gap], [x1, y0], [x0, y0], [x0, filling ? bt : bb]], off);
      resistor(g, pal, rx, y0, rw, 0, `resistor ${ohmsText(size)}`);
      // the capacitor: two plates and the gap between them
      g.fillStyle = pal.text;
      g.fillRect(x1 - pw / 2, ym - gap - 4, pw, 4);
      g.fillRect(x1 - pw / 2, ym + gap, pw, 4);
      const n = Math.round((v / VOLTS) * DOTS);
      for (let i = 0; i < n; i++) {
        const x = x1 - pw / 2 + 6 + (i / (DOTS - 1)) * (pw - 12);
        say(g, "+", x, ym - gap - 12, { px: 14, weight: 700, color: HOLE });
        g.fillStyle = ELECTRON; g.beginPath(); g.arc(x, ym + gap + 10, 3.4, 0, 6.283); g.fill();
      }
      say(g, "capacitor", x1 - 10, ym - gap - 30, { color: pal.text, align: "right" });
      if (filling) battery(g, pal, x0, bt, bb, "9 V");
      else say(g, "battery out: a plain wire", x0 + 12, ym, { px: 12, color: pal.soft, align: "left" });
      const caption = filling ? (v > VOLTS * 0.99 ? "full: the plates push back as hard as the battery" : "filling: fast at first, then slower") : v < 0.09 ? "empty" : "emptying: the electrons go back round";
      say(g, caption, w / 2, y1 + 22, { px: 12, color: pal.soft });
      traceLine(g, pal, past.vals, { x0: 12, y0: h * 0.77 + 12, x1: w - 12, y1: h - 8 }, -0.6, VOLTS * 1.45, HOLE);
      say(g, "push across the plates, the last 8 seconds", w / 2, h * 0.77 + 2, { px: 11, color: pal.soft });
    },
  });
  legendItem(f, ELECTRON, "dot", "electron (− charge)");
  legendItem(f, HOLE, "plus", "+ left where electrons were pulled off");
  // reduced motion: no frames run, so a change shows the last 8 s since it, the plates (nearly) settled
  const settle = () => {
    if (!opts.still) return;
    const from = v, to = filling ? VOLTS : 0, tau = ohms() * FARADS;
    past.fill((ago) => (ago > 7.9 ? from : to + (from - to) * Math.exp(-(7.9 - ago) / tau)));
    v = past.vals[past.vals.length - 1]!;
  };
  let said = "";
  const read = () => {
    const t = `${v.toFixed(1)} V|${(Math.abs(amps()) * 1000).toFixed(2)} mA`;
    if (t === said) return;
    said = t;
    setReadout(f, [["Across the plates", `${v.toFixed(1)} V`], ["Flow", `${(Math.abs(amps()) * 1000).toFixed(2)} mA`]]);
  };
  choice(f, "Battery", [{ id: "fill", words: "Fill" }, { id: "empty", words: "Empty" }], filling ? "fill" : "empty", (id) => { filling = id === "fill"; settle(); read(); redraw(); });
  choice(f, "Resistor", SIZES.map((id) => ({ id, words: ohmsText(id) })), size, (id) => { size = id; settle(); read(); redraw(); });
  note(f, "Not to scale: real electrons are far too small to see, and the plates hold far more of them. The timing is real: a 100 µF capacitor filling through these resistors takes this long.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
