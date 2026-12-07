// Explore toy `toy-led` (#7361, "The one-way gate"): a battery, a 220 Ω resistor and a red LED in one loop. Turn the
// LED the right way round and push past about 1.8 V: current flows and it lights. Turn it the wrong way round and it
// stays dark at any push the slider gives (up to 4.5 V, three AA cells, under what a red LED takes backwards). The
// current is Q Amp's own solver on the real loop with the red LED Q Amp models (toy-kit.ts `diodeTable`), not a
// made-up curve. Electrons (teal) creep round as fast as the current lets them: not to scale, and the picture says so.
// Presets: data-flip="0|1" (default 0), data-push (volts, 0 to 4.5, default 3).
import { choice, dataNumber, dataPick, ELECTRON, HOLE, legendItem, LOOK, note, palette, setReadout, slider } from "./figure-ui.ts";
import { si } from "./figure-maths.ts";
import { alongLoop, diodeTable, say, seeded, toyFrame, toyHeight } from "./toy-kit.ts";

const MAX = 4.5, OHMS = 220, FULL = 0.012;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let flip = (dataPick(el, "flip", ["0", "1"] as const) ?? "0") === "1";
  let push = dataNumber(el, "push", 0, MAX) ?? 3;
  const pal = palette(), rnd = seeded(3);
  const across = { right: diodeTable("series", "led", 0, MAX, { ohms: OHMS, steps: 180 }), wrong: diodeTable("series", "led", 0, MAX, { ohms: OHMS, steps: 180, flip: true }) };
  const amps = () => Math.max(0, (push - (flip ? across.wrong : across.right)(push)) / OHMS);
  const dots = Array.from({ length: 40 }, (_, i) => ({ s: (i + rnd() * 0.6) / 40, a: rnd() * 6.28 }));

  const { f, redraw } = toyFrame(el, {
    name: "A battery, a resistor and a red LED in one loop",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { const k = Math.min(1, amps() / FULL); for (const d of dots) d.s = (d.s + k * 0.07 * dt) % 1; },
    draw: ({ ctx: g, w, h }, sec) => {
      const x0 = w * 0.14, x1 = w * (w < 500 ? 0.68 : 0.8), y0 = h * 0.22, y1 = h * 0.8, ym = (y0 + y1) / 2;
      const bt = ym - h * 0.11, bb = ym + h * 0.11, lit = Math.min(1, amps() / FULL);
      const loop: [number, number][] = [[x0, bb], [x0, y1], [x1, y1], [x1, y0], [x0, y0], [x0, bt]];
      g.strokeStyle = LOOK.top; g.lineWidth = 8; g.lineJoin = "round";
      g.beginPath(); g.moveTo(x0, bt); g.lineTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1); g.lineTo(x0, y1); g.lineTo(x0, bb); g.stroke();
      for (const d of dots) {
        const [x, y] = alongLoop(loop, d.s);
        if (x === x0 && y > bt - 4 && y < bb + 4) continue;
        g.fillStyle = ELECTRON;
        g.beginPath(); g.arc(x + Math.cos(d.a + sec * 8) * 2, y + Math.sin(d.a * 1.7 + sec * 10) * 2, 3.4, 0, 6.283); g.fill();
      }
      // the resistor on the top wire: a zigzag that holds the current down
      const rx = (x0 + x1) / 2, rw = Math.min(70, w * 0.18);
      g.fillStyle = pal.bg; g.fillRect(rx - rw / 2 - 4, y0 - 12, rw + 8, 24);
      g.strokeStyle = pal.text; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(rx - rw / 2, y0);
      for (let k = 1; k < 8; k++) g.lineTo(rx - rw / 2 + (k * rw) / 8, y0 + (k % 2 ? -9 : 9));
      g.lineTo(rx + rw / 2, y0); g.stroke();
      say(g, `resistor ${OHMS} Ω`, rx, y0 - 24, { color: pal.text });
      // the LED on the right wire: an arrow (the way current may go) and a bar (where it stops)
      const s = 15, dir = flip ? -1 : 1;
      if (lit > 0.01) {
        const grad = g.createRadialGradient(x1, ym, 2, x1, ym, 70);
        grad.addColorStop(0, `rgba(255, 80, 70, ${0.85 * lit})`); grad.addColorStop(1, "rgba(255, 80, 70, 0)");
        g.fillStyle = grad; g.beginPath(); g.arc(x1, ym, 70, 0, 6.283); g.fill();
      }
      g.fillStyle = lit > 0.01 ? `rgb(255, ${Math.round(90 + 60 * lit)}, ${Math.round(80 + 40 * lit)})` : LOOK.line;
      g.strokeStyle = pal.text; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x1 - s, ym - dir * s * 0.8); g.lineTo(x1 + s, ym - dir * s * 0.8); g.lineTo(x1, ym + dir * s * 0.8); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(x1 - s, ym + dir * s * 0.8); g.lineTo(x1 + s, ym + dir * s * 0.8); g.stroke();
      say(g, "LED", x1 + s + 8, ym - 9, { color: pal.text, align: "left" });
      say(g, flip ? "wrong way" : "right way", x1 + s + 8, ym + 9, { px: 12, color: pal.soft, align: "left" });
      // the battery: + on top
      const bw = 26;
      g.fillStyle = pal.panel; g.strokeStyle = pal.soft; g.lineWidth = 2;
      g.beginPath(); g.roundRect(x0 - bw / 2, bt, bw, bb - bt, 6); g.fill(); g.stroke();
      g.fillStyle = HOLE; g.fillRect(x0 - bw / 2 + 3, bt + 3, bw - 6, (bb - bt) / 2 - 3);
      g.fillStyle = ELECTRON; g.fillRect(x0 - bw / 2 + 3, ym, bw - 6, (bb - bt) / 2 - 3);
      say(g, "+", x0, bt + (bb - bt) / 4, { px: 18, weight: 700, color: pal.bg });
      say(g, "−", x0, bb - (bb - bt) / 4, { px: 18, weight: 700, color: pal.bg });
      say(g, `${push.toFixed(1)} V`, x0 + bw / 2 + 8, ym, { color: pal.text, align: "left" });
      say(g, lit > 0.01 ? "current flows: the LED lights" : flip ? "the gate is shut: almost no current" : "not enough push to open the gate yet", (x0 + x1) / 2, y1 + (h - y1) / 2, { px: 13, color: pal.soft });
    },
  });
  legendItem(f, ELECTRON, "dot", "electron");
  legendItem(f, HOLE, "band", "battery + end");
  const read = () => {
    const i = amps();
    setReadout(f, [["Push", `${push.toFixed(1)} V`], ["Current", i < 1e-6 ? "almost none" : si(i, "A")], ["LED", i / FULL > 0.01 ? "lit" : "dark"]]);
  };
  choice(f, "LED", [{ id: "0", words: "Right way round" }, { id: "1", words: "Wrong way round" }], flip ? "1" : "0", (id) => { flip = id === "1"; read(); redraw(); });
  slider(f, { label: "Push", min: 0, max: MAX, step: 0.1, value: push, show: (v) => `${v.toFixed(1)} V`, onInput: (v) => { push = v; read(); redraw(); } });
  note(f, "The arrow on the LED shows the way current is counted, from + to −; the electrons themselves move the other way. Not to scale: real electrons are far too small to see, and far more of them move.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
