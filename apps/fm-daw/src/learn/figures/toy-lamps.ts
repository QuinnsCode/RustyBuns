// Explore toy `toy-lamps` (#7421, "In a row or side by side"): a 3 V battery and lamps of 10 Ω each. One lamp: 300 mA
// through it, full brightness. Two in a row: they share the push (1.5 V each), so 150 mA flows and each gives a
// quarter of the light. Two side by side: each has its own path with the full 3 V across it, so each glows as bright
// as one alone, and the battery gives 600 mA, twice as much. The electrons (teal) move as fast as each wire's current;
// not to scale, and the picture says so. Preset: data-way="one|row|side" (default row).
import { choice, dataPick, ELECTRON, legendItem, note, palette, setReadout } from "./figure-ui.ts";
import { battery, flowDots, lamp, say, toyFrame, toyHeight, wires } from "./toy-kit.ts";

const WAYS = ["one", "row", "side"] as const, VOLTS = 3, LAMP = 10, SPEED = 30;
type Way = (typeof WAYS)[number];
/** Each lamp's current and the battery's, in amps. */
const amps = (way: Way) => (way === "one" ? { lamp: VOLTS / LAMP, total: VOLTS / LAMP } : way === "row" ? { lamp: VOLTS / (2 * LAMP), total: VOLTS / (2 * LAMP) } : { lamp: VOLTS / LAMP, total: (2 * VOLTS) / LAMP });
const SAY: Record<Way, string> = {
  one: "one lamp: its full brightness",
  row: "in a row: they share the push, so each is dim",
  side: "side by side: each gets the full push",
};

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let way: Way = dataPick(el, "way", WAYS) ?? "row";
  const pal = palette();
  let off = 0, offBranch = 0;

  const { f, redraw } = toyFrame(el, {
    name: "A battery and one lamp, two lamps in a row, or two side by side",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { const a = amps(way); off += (a.total / 0.3) * SPEED * dt; offBranch += (a.lamp / 0.3) * SPEED * dt; },
    draw: ({ ctx: g, w, h }) => {
      const x0 = w * 0.12, x1 = w * 0.88, y0 = h * 0.2, y1 = h * 0.84, ym = (y0 + y1) / 2 + h * 0.06;
      const bt = ym - h * 0.1, bb = ym + h * 0.1, r = Math.min(w, h) * 0.055, xa = x0 + (x1 - x0) * 0.28, xb = x0 + (x1 - x0) * 0.72, yb = y0 + (y1 - y0) * 0.38;
      const a = amps(way), glow = (a.lamp / (VOLTS / LAMP)) ** 2;
      const loop: [number, number][] = [[x0, bb], [x0, y1], [x1, y1], [x1, y0], [x0, y0], [x0, bt]];
      wires(g, way === "side" ? [loop, [[xa, y0], [xa, yb], [xb, yb], [xb, y0]]] : [loop]);
      if (way === "side") {
        flowDots(g, [[x0, bb], [x0, y1], [x1, y1], [x1, y0], [xb, y0]], off);
        flowDots(g, [[xb, y0], [xa, y0]], offBranch);
        flowDots(g, [[xb, y0], [xb, yb], [xa, yb], [xa, y0]], offBranch);
        flowDots(g, [[xa, y0], [x0, y0], [x0, bt]], off);
      } else flowDots(g, loop, off);
      const lamps: [number, number][] = way === "one" ? [[(x0 + x1) / 2, y0]] : way === "row" ? [[xa, y0], [xb, y0]] : [[(x0 + x1) / 2, y0], [(x0 + x1) / 2, yb]];
      lamps.forEach(([x, y], i) => lamp(g, pal, x, y, r, glow, way === "side" && i === 1 ? "" : "lamp"));
      battery(g, pal, x0, bt, bb, `${VOLTS} V`);
      say(g, SAY[way], (x0 + x1) / 2, y1 - 22, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, ELECTRON, "dot", "electron (− charge)");
  const ma = (x: number) => `${Math.round(x * 1000)} mA`;
  const read = () => {
    const a = amps(way);
    setReadout(f, [["Each lamp", `${(a.lamp * LAMP).toFixed(1)} V, ${ma(a.lamp)}`], ["From the battery", ma(a.total)]]);
  };
  choice(f, "Lamps", [{ id: "one", words: "One" }, { id: "row", words: "In a row" }, { id: "side", words: "Side by side" }], way, (id) => { way = id; read(); redraw(); });
  note(f, "Not to scale: real electrons are far too small to see and creep far more slowly. These lamps keep the same resistance however hot they get; a real lamp's goes up a lot as it heats.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
