// Explore toy `toy-beep` (#7435, "Test a board"): Q Dist's real board (q-dist.ts), power off, and a meter in continuity
// mode with its two probes on two pads. It beeps when copper joins them: the same net, read from the board's own
// netlist, so nothing is solved. Add a solder bridge across C5 and 9 V and ground become one: the meter beeps where it
// must not. The young twin of board-probe, which measures volts too. Presets as data attributes:
// data-pair="in|gnd|inout|short" (default in), data-bridge="0|1" (default 0).
import { choice, dataPick, LOOK, legendItem, note, palette, setReadout } from "./figure-ui.ts";
import { qDist } from "./q-dist.ts";
import { boardView, say, sayWrap, toyFrame, toyHeight } from "./toy-kit.ts";

const PAIRS = [
  { id: "in", words: "In, In", red: "C1.pin1", black: "R8.pin1" },
  { id: "gnd", words: "Ground, ground", red: "J1.SLEEVE", black: "J3.NEG" },
  { id: "inout", words: "In, Out", red: "C1.pin1", black: "RV2.pin2" },
  { id: "short", words: "9 V, ground", red: "C5.pin1", black: "C5.pin2" },
] as const;
type PairId = (typeof PAIRS)[number]["id"];
/** The bridge: a blob of solder joining C5's two pads, 2.5 mm apart, one on 9 V and one on ground. */
const BRIDGE = ["C5.pin1", "C5.pin2"] as const;
const RED = "#ef5b5b", BLACK = "#8f96a3", SOLDER = "#eef0f3";

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  const { board, nets, traceNet } = qDist();
  let pair: PairId = dataPick(el, "pair", PAIRS.map((p) => p.id)) ?? "in";
  let bridge = (dataPick(el, "bridge", ["0", "1"] as const) ?? "0") === "1";
  const pal = palette();
  const netOf = (pad: string) => nets.findIndex((n) => n.pins.includes(pad));
  const bridged = [netOf(BRIDGE[0]), netOf(BRIDGE[1])];
  /** A net's group: the bridge makes 9 V and ground one group, as the copper and solder really would. */
  const group = (net: number) => (bridge && bridged.includes(net) ? bridged[0]! : net);
  const now = () => PAIRS.find((p) => p.id === pair) ?? PAIRS[0];
  const ends = () => { const p = now(); return { r: group(netOf(p.red)), b: group(netOf(p.black)) }; };
  const beeps = () => { const e = ends(); return e.r >= 0 && e.r === e.b; };
  const nameOf = (pad: string) => nets[netOf(pad)]?.name ?? "?";

  const { f, redraw } = toyFrame(el, {
    name: "Q Dist's real board with a meter's two probes on two pads: the meter beeps when copper joins them",
    still: opts.still,
    height: toyHeight,
    draw: ({ ctx: g, w, h }, sec) => {
      const mw = Math.min(84, w * 0.22), v = boardView(board, 12, 28, w - mw - 30, h - 72, 1);
      g.fillStyle = LOOK.board; g.fillRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h);
      const e = ends(), colorOf = (net: number) => (group(net) === e.r ? LOOK.clayLit : group(net) === e.b ? LOOK.pine : null);
      // the copper of the nets the probes touch: the path the meter's small current would take
      board.traces.forEach((tr, i) => { const c = colorOf(traceNet[i] ?? -1); if (c) v.trace(g, tr, c); });
      for (const p of board.pads) v.pad(g, p, colorOf(netOf(p.name)) ?? LOOK.dim, LOOK.hole);
      // the meter, right of the board, and its two leads down to the probed pads
      const mx = Math.min(w - mw - 12, v.rect.x + v.rect.w + 24), my = 30, mh = Math.min(110, h * 0.4), on = beeps();
      g.fillStyle = "#1d2129"; g.strokeStyle = pal.soft; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(mx, my, mw, mh, 10); g.fill(); g.stroke();
      g.fillStyle = on ? "#23402f" : "#2a2f37"; g.fillRect(mx + 8, my + 10, mw - 16, 30);
      say(g, on ? "BEEP" : "silent", mx + mw / 2, my + 25, { px: on ? 16 : 13, weight: 700, color: on ? LOOK.pine : pal.soft });
      if (on) {
        // sound rings, moving out while it beeps
        g.strokeStyle = LOOK.pine; g.lineWidth = 2;
        for (let k = 0; k < 2; k++) {
          const t = (sec * 1.4 + k / 2) % 1;
          g.globalAlpha = 1 - t; g.beginPath(); g.arc(mx + mw / 2, my + 25, mw / 2 - 4 + t * 14, -0.6, 0.6); g.stroke();
          g.beginPath(); g.arc(mx + mw / 2, my + 25, mw / 2 - 4 + t * 14, Math.PI - 0.6, Math.PI + 0.6); g.stroke();
        }
        g.globalAlpha = 1;
      }
      say(g, "beep mode", mx + mw / 2, my + 54, { px: 11, color: pal.soft });
      const jacks: [string, number, string][] = [[now().red, mx + mw * 0.3, RED], [now().black, mx + mw * 0.7, BLACK]];
      for (const [pad, jx, col] of jacks) {
        const p = board.pads.find((q) => q.name === pad);
        if (!p) continue;
        const [px, py] = v.at(p.x, p.y), jy = my + mh - 14;
        g.strokeStyle = col; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(jx, jy); g.quadraticCurveTo(jx, Math.max(py, jy) + 40, px, py); g.stroke();
        g.fillStyle = col; g.beginPath(); g.arc(jx, jy, 5, 0, 6.283); g.fill();
        g.lineWidth = 2.5; g.beginPath(); g.arc(px, py, 7, 0, 6.283); g.stroke();
      }
      // the bridge last, over the probe tips, so it always shows
      if (bridge) {
        const [a, b] = BRIDGE.map((n) => board.pads.find((p) => p.name === n)!).map((p) => v.at(p.x, p.y));
        g.lineCap = "round";
        g.strokeStyle = LOOK.hole; g.lineWidth = Math.max(9, 2 * v.s);
        g.beginPath(); g.moveTo(a![0], a![1]); g.lineTo(b![0], b![1]); g.stroke();
        g.strokeStyle = SOLDER; g.lineWidth = Math.max(6, 1.6 * v.s);
        g.beginPath(); g.moveTo(a![0], a![1]); g.lineTo(b![0], b![1]); g.stroke();
      }
      say(g, `Power off. Probes on ${now().words}`, 12, 14, { px: 13, weight: 700, color: pal.text, align: "left" });
      sayWrap(g, on ? (pair === "short" ? "a short: 9 V joined to ground. Don't power it" : "copper joins the two pads: one net") : "no copper joins them: two nets", w / 2, h - 10, w - 24, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, RED, "line", "red probe, and its net in clay");
  legendItem(f, BLACK, "line", "black probe, and its net in teal");
  legendItem(f, SOLDER, "dot", "a solder bridge");
  const read = () => {
    const p = now(), on = beeps();
    const so = on ? (pair === "short" ? "A short. Clear the bridge before power" : "Joined, as the netlist says") : pair === "short" ? "Good: no short" : "Not joined, as the netlist says";
    setReadout(f, [["Meter", on ? "Beep" : "Silent"], ["Red on", `${p.red} (${nameOf(p.red)})`], ["Black on", `${p.black} (${nameOf(p.black)})`], ["So", so]]);
  };
  choice(f, "Probes on", PAIRS.map((p) => ({ id: p.id, words: p.words })), pair, (id) => { pair = id; read(); redraw(); });
  choice(f, "Solder bridge", [{ id: "0", words: "None" }, { id: "1", words: "Across C5" }], bridge ? "1" : "0", (id) => { bridge = id === "1"; read(); redraw(); });
  note(f, "The pads and copper are where they really are on the 58 by 68 mm board. Which pads are joined comes from Q Dist's own netlist.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
