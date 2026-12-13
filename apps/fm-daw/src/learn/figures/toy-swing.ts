// Explore toy `toy-swing` (#7421, "Push and flow"): a loop with a source of push and a lamp. A steady push (like a
// battery) drives the electrons (teal) one way round, the lamp glowing steadily; a swinging push (like the signal from
// a guitar) rocks them back and forth, the lamp flickering at each peak. Two arrows show the way current is counted
// (gold, + to −) and the way the electrons really go (teal, the other way), flipping when the push does, and a trace
// under it draws the push over the last few seconds. The swing is slowed right down and the note says so. Presets:
// data-kind="steady|swing" (default steady), data-push (volts, 0 to 9, default 4.5).
import { choice, dataNumber, dataPick, ELECTRON, HOLE, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { arrow, battery, flowDots, lamp, say, toyFrame, toyHeight, trace, traceLine, wires } from "./toy-kit.ts";

const MAX = 9, SWING_HZ = 0.4, SPEED = 54;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let swing = (dataPick(el, "kind", ["steady", "swing"] as const) ?? "steady") === "swing";
  let push = dataNumber(el, "push", 0, MAX) ?? 4.5;
  const pal = palette();
  // the swing starts at its top, so the push carries on from where a steady one was; a still frame shows that top
  let ph = Math.PI / 2, off = 0;
  const now = (p = ph) => (swing ? push * Math.sin(p) : push);
  const past = trace(160, 1 / 30, () => now());
  past.fill((ago) => now(ph - 2 * Math.PI * SWING_HZ * ago));

  const { f, redraw } = toyFrame(el, {
    name: "A loop with a source of push and a lamp: a steady push or a swinging one",
    still: opts.still,
    height: (w) => toyHeight(w) + 60,
    tick: (dt) => { if (swing) ph += 2 * Math.PI * SWING_HZ * dt; off += (now() / MAX) * SPEED * dt; past.advance(dt); },
    draw: ({ ctx: g, w, h }) => {
      const v = now(), x0 = w * 0.14, x1 = w * 0.86, y0 = h * 0.16, y1 = h * 0.6, ym = (y0 + y1) / 2;
      const st = ym - h * 0.09, sb = ym + h * 0.09, r = Math.min(w, h) * 0.06, lx = (x0 + x1) / 2;
      wires(g, [[[x0, st], [x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, sb]]]);
      lamp(g, pal, lx, y0, r, (Math.abs(v) / MAX) ** 2);
      // electrons leave the source's − end: the bottom one when the push is up, the top one when it is down
      flowDots(g, [[x0, sb], [x0, y1], [x1, y1], [x1, y0], [x0, y0], [x0, st]], off);
      // the source: its top end is + while the push is up, − while it is down
      const up = v >= 0;
      battery(g, pal, x0, st, sb, "", !up);
      say(g, `push ${v >= 0 ? "" : "−"}${Math.abs(v).toFixed(1)} V`, x0 + 21, ym, { color: pal.text, align: "left" });
      // the two arrows, inside the loop along its right side: counted current and the electrons, always opposite
      if (Math.abs(v) > 0.15) {
        const ax = x1 - 26, a = ym - 26, b = ym + 26;
        arrow(g, ax, up ? a : b, ax, up ? b : a, HOLE);
        arrow(g, ax - 18, up ? b : a, ax - 18, up ? a : b, ELECTRON);
      }
      say(g, push === 0 ? "no push: the electrons stay put" : swing ? "swinging push: the electrons rock back and forth" : "steady push: the electrons go one way round", lx, y1 + 22, { px: 12, color: pal.soft });
      // the push over the last few seconds
      traceLine(g, pal, past, { x0: 12, y0: h * 0.77 + 12, x1: w - 12, y1: h - 8 }, -MAX * 1.5, MAX * 1.5, HOLE);
      say(g, "push over the last few seconds (now is on the right)", w / 2, h * 0.77 + 2, { px: 11, color: pal.soft });
    },
  });
  legendItem(f, ELECTRON, "dot", "electron (− charge)");
  legendItem(f, HOLE, "line", "current, counted from + to −");
  legendItem(f, ELECTRON, "line", "the way the electrons go");
  const read = () => setReadout(f, [["Push", push === 0 ? "none" : swing ? `swinging, up to ${push.toFixed(1)} V each way` : `steady, ${push.toFixed(1)} V`], ["Flow", push === 0 ? "none" : swing ? "back and forth" : "one way round"]]);
  choice(f, "Push", [{ id: "steady", words: "Steady" }, { id: "swing", words: "Swinging" }], swing ? "swing" : "steady", (id) => { swing = id === "swing"; ph = Math.PI / 2; read(); redraw(); });
  slider(f, { label: "Size", min: 0, max: MAX, step: 0.5, value: push, show: (v) => `${v.toFixed(1)} V`, onInput: (v) => { push = v; read(); redraw(); } });
  note(f, "Not to scale: real electrons are far too small to see and creep far more slowly. The swing is slowed right down: a guitar's signal swings back and forth from about 80 to over a thousand times a second, and is far smaller than this.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
