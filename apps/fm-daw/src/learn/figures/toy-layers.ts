// Explore toy `toy-layers` (#7361, "A board is a sandwich"): Q Dist's real board with its two copper layers. Show the
// top copper, the bottom copper or both, and turn the board over: it swings round its middle (left and right swap, as
// they do in your hands) and the side facing you comes to the front. The vias, the plated holes that join the two
// layers, are ringed. Presets as data attributes: data-side="both|top|bottom" (default both), data-from="above|below"
// (default above), data-ground="0|1" (light the ground net, default 0).
import { choice, dataPick, LOOK, legendItem, note, palette, setReadout } from "./figure-ui.ts";
import { qDist } from "./q-dist.ts";
import { boardView, say, sayWrap, toyFrame, toyHeight } from "./toy-kit.ts";

const SIDES = ["both", "top", "bottom"] as const;
const FROM = ["above", "below"] as const;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  const { board, nets, traceNet } = qDist();
  const gnd = nets.findIndex((n) => n.name === "GND"), gndPins = new Set(nets[gnd]?.pins ?? []);
  let ground = (dataPick(el, "ground", ["0", "1"] as const) ?? "0") === "1";
  let side = dataPick(el, "side", SIDES) ?? "both";
  let from = dataPick(el, "from", FROM) ?? "above";
  // the turn: 1 seen from above, −1 from below, moved by the clock so the board swings over
  let turn = from === "above" ? 1 : -1;
  const pal = palette();

  const { f, redraw } = toyFrame(el, {
    name: "Q Dist's real board with its top and bottom copper and the vias that join them; it can be turned over",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { const want = from === "above" ? 1 : -1; turn += Math.max(-dt * 2.5, Math.min(dt * 2.5, want - turn)); },
    draw: ({ ctx: g, w, h }) => {
      const flip = Math.cos(((1 - turn) / 2) * Math.PI), v = boardView(board, 12, 26, w - 24, h - 66, flip);
      g.fillStyle = LOOK.board; g.fillRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h);
      // the far layer first, so the one facing you lies over it
      const facing = flip >= 0 ? "top" : "bottom", order = facing === "top" ? (["bottom", "top"] as const) : (["top", "bottom"] as const);
      for (const layer of order) {
        if (side !== "both" && side !== layer) continue;
        const near = layer === facing;
        g.globalAlpha = near || side !== "both" ? 1 : 0.45;
        board.traces.forEach((tr, i) => { if (tr.layer === layer) v.trace(g, tr, ground && traceNet[i] === gnd ? LOOK.silk : layer === "top" ? LOOK.top : LOOK.bottom); });
      }
      g.globalAlpha = 1;
      for (const p of board.pads) v.pad(g, p, LOOK.pad, LOOK.hole);
      if (ground) { g.strokeStyle = LOOK.silk; g.lineWidth = 2; for (const p of board.pads) if (gndPins.has(p.name)) { const [x, y] = v.at(p.x, p.y); g.beginPath(); g.ellipse(x, y, Math.max(0.5, 7 * Math.abs(flip)), 7, 0, 0, 6.283); g.stroke(); } }
      for (const via of board.vias) {
        const [x, y] = v.at(via.x, via.y);
        g.strokeStyle = LOOK.pine; g.lineWidth = 2;
        g.beginPath(); g.ellipse(x, y, Math.max(0.5, 5 * Math.abs(flip)), 5, 0, 0, 6.283); g.stroke();
      }
      say(g, flip >= 0 ? "Q Dist, seen from above" : "Q Dist, turned over: seen from below", 12, 13, { px: 13, weight: 700, color: pal.text, align: "left" });
      const what = ground
        ? side === "both" ? "The ground net is lit: traces on both sides, not a plane." : `The ground net is lit, on the ${side} side only.`
        : side === "both" ? "Two layers of copper; the rings are vias joining them." : `Only the ${side} copper is shown.`;
      sayWrap(g, (flip < 0 ? "Turned over, left and right swap. " : "") + what, w / 2, h - 10, w - 24, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, LOOK.top, "line", "top copper");
  legendItem(f, LOOK.bottom, "line", "bottom copper");
  legendItem(f, LOOK.pine, "ring", "via");
  legendItem(f, LOOK.silk, "line", "the ground net, when lit");
  legendItem(f, LOOK.pad, "dot", "pad (through both sides)");
  const read = () => setReadout(f, [["Seen from", from], ["Copper layers", "2: top and bottom"], ["Vias", String(board.vias.length)]]);
  choice(f, "Show", [{ id: "both", words: "Both" }, { id: "top", words: "Top" }, { id: "bottom", words: "Bottom" }], side, (id) => { side = id; redraw(); });
  choice(f, "Ground", [{ id: "0", words: "Plain" }, { id: "1", words: "Light it" }], ground ? "1" : "0", (id) => { ground = id === "1"; redraw(); });
  choice(f, "Look from", [{ id: "above", words: "Above" }, { id: "below", words: "Below" }], from, (id) => { from = id; if (opts.still) turn = id === "above" ? 1 : -1; read(); redraw(); });
  note(f, "The real board is 58 by 68 mm and 1.6 mm thick. Pads, copper and vias are where they really are; thin copper and the via rings are drawn bigger so they show.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
