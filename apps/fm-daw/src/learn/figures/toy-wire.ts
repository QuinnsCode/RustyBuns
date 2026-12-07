// Explore toy `toy-wire` (#7361, "What is electricity?"): a battery, a lamp and a switch in one loop of wire, full of
// free electrons (teal). Close the switch and they all start to creep round together, out of the battery's − end and
// back in at its + end, and the lamp lights; open it and the flow stops all the way round, though each electron keeps
// jiggling. The Push slider adds AA cells, 1.5 V each: more push, faster creep, a brighter lamp. Not to scale, and the
// picture says so. Presets as data attributes: data-on="0|1" (default 1), data-push (volts, 0 to 9, default 4.5).
import { choice, dataNumber, dataPick, ELECTRON, HOLE, legendItem, LOOK, note, palette, setReadout, slider } from "./figure-ui.ts";
import { alongLoop, say, seeded, toyFrame, toyHeight } from "./toy-kit.ts";

const MAX = 9, N = 44;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let on = (dataPick(el, "on", ["0", "1"] as const) ?? "1") === "1";
  let push = dataNumber(el, "push", 0, MAX) ?? 4.5;
  const pal = palette(), rnd = seeded(11);
  const dots = Array.from({ length: N }, (_, i) => ({ s: (i + rnd() * 0.6) / N, a: rnd() * 6.28 }));
  const flow = () => (on ? push / MAX : 0);

  const { f, redraw } = toyFrame(el, {
    name: "A battery, a lamp and a switch in one loop of wire full of electrons",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { for (const d of dots) d.s = (d.s + flow() * 0.07 * dt) % 1; },
    draw: ({ ctx: g, w, h }, sec) => {
      const x0 = w * 0.14, x1 = w * 0.86, y0 = h * 0.24, y1 = h * 0.8, ym = (y0 + y1) / 2;
      const bt = ym - h * 0.11, bb = ym + h * 0.11, r = Math.min(w, h) * 0.07;
      // the loop: − end of the battery, down, along the bottom, up past the switch, along the top past the lamp, into +
      const loop: [number, number][] = [[x0, bb], [x0, y1], [x1, y1], [x1, y0], [x0, y0], [x0, bt]];
      g.strokeStyle = LOOK.top;
      g.lineWidth = 10;
      g.lineJoin = "round";
      g.beginPath();
      g.moveTo(x0, bt); g.lineTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, ym - 16);
      g.moveTo(x1, ym + 16); g.lineTo(x1, y1); g.lineTo(x0, y1); g.lineTo(x0, bb);
      g.stroke();
      // the lamp: glows as the flow grows (its power goes as the square of the push)
      const lx = (x0 + x1) / 2, glow = flow() ** 2;
      if (glow > 0) {
        const grad = g.createRadialGradient(lx, y0, r * 0.2, lx, y0, r * 3.2);
        grad.addColorStop(0, `rgba(255, 214, 150, ${0.9 * glow})`);
        grad.addColorStop(1, "rgba(255, 214, 150, 0)");
        g.fillStyle = grad;
        g.beginPath(); g.arc(lx, y0, r * 3.2, 0, 6.283); g.fill();
      }
      g.fillStyle = glow > 0 ? `rgb(${Math.round(60 + 195 * glow)}, ${Math.round(60 + 160 * glow)}, ${Math.round(60 + 90 * glow)})` : pal.panel;
      g.strokeStyle = pal.soft;
      g.lineWidth = 2;
      g.beginPath(); g.arc(lx, y0, r, 0, 6.283); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(lx - r * 0.6, y0 + r * 0.2); g.lineTo(lx - r * 0.2, y0 - r * 0.4); g.lineTo(lx + r * 0.2, y0 + r * 0.2); g.lineTo(lx + r * 0.6, y0 - r * 0.4); g.stroke();
      say(g, "lamp", lx, y0 - r - 12, { color: pal.text });
      // the free electrons, each jiggling as it creeps (hidden inside the battery)
      for (const d of dots) {
        const [x, y] = alongLoop(loop, d.s);
        if (x === x0 && y > bt - 4 && y < bb + 4) continue;
        // the switch off: the gap has no wire, so no electron sits in it
        if (!on && x === x1 && Math.abs(y - ym) < 22) continue;
        const jx = Math.cos(d.a + sec * 8) * 2.5, jy = Math.sin(d.a * 1.7 + sec * 10) * 2.5;
        g.fillStyle = ELECTRON;
        g.beginPath(); g.arc(x + jx, y + jy, 3.6, 0, 6.283); g.fill();
      }
      // the battery: + (clay) on top, − (teal) below
      const bw = 26;
      g.fillStyle = pal.panel;
      g.strokeStyle = pal.soft;
      g.lineWidth = 2;
      g.beginPath(); g.roundRect(x0 - bw / 2, bt, bw, bb - bt, 6); g.fill(); g.stroke();
      g.fillStyle = HOLE; g.fillRect(x0 - bw / 2 + 3, bt + 3, bw - 6, (bb - bt) / 2 - 3);
      g.fillStyle = ELECTRON; g.fillRect(x0 - bw / 2 + 3, ym, bw - 6, (bb - bt) / 2 - 3);
      say(g, "+", x0, bt + (bb - bt) / 4, { px: 18, weight: 700, color: pal.bg });
      say(g, "−", x0, bb - (bb - bt) / 4, { px: 18, weight: 700, color: pal.bg });
      say(g, `battery ${push.toFixed(1)} V`, x0 + bw / 2 + 8, ym, { color: pal.text, align: "left" });
      // the switch: a lever across the gap, closed or lifted
      g.strokeStyle = pal.text;
      g.lineWidth = 5;
      g.lineCap = "round";
      g.beginPath(); g.moveTo(x1, ym + 16);
      if (on) g.lineTo(x1, ym - 16); else g.lineTo(x1 - 22, ym - 12);
      g.stroke();
      g.lineCap = "butt";
      say(g, on ? "switch on" : "switch off", x1 - 30, ym + 2, { color: pal.text, align: "right" });
      say(g, on && push > 0 ? "electrons creep this way →" : "electrons only jiggle: no flow", (x0 + x1) / 2, y1 - 22, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, ELECTRON, "dot", "free electron (− charge)");
  legendItem(f, HOLE, "band", "battery + end");
  const read = () => setReadout(f, [["Push", `${push.toFixed(1)} V`], ["Flow", !on ? "none: the loop has a gap" : push === 0 ? "none: no push" : push <= 3 ? "small" : push <= 6 ? "medium" : "big"]]);
  choice(f, "Switch", [{ id: "0", words: "Off" }, { id: "1", words: "On" }], on ? "1" : "0", (id) => { on = id === "1"; read(); redraw(); });
  slider(f, { label: "Push", min: 0, max: MAX, step: 1.5, value: push, show: (v) => `${v.toFixed(1)} V · ${Math.round(v / 1.5)} AA`, onInput: (v) => { push = v; read(); redraw(); } });
  note(f, "Not to scale: real electrons are far too small to see, a wire holds far more of them, and they creep far more slowly than this.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
