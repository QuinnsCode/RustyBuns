// Explore toy `toy-nets` (#7361, "Draw a circuit"): Q Dist's real board (q-dist.ts) with every pad dim. Pick a net
// and its pads light up, joined by straight lines that say only "these pins are joined", not where the copper runs.
// Turn the copper on and that net's own traces come in, the way they really go round the other parts. Presets as data
// attributes: data-net="IN|GND|V9|TONE|OUT" (default IN), data-copper="0|1" (default 0).
import { choice, dataPick, font, LOOK, legendItem, note, palette, setReadout } from "./figure-ui.ts";
import { qDist } from "./q-dist.ts";
import { boardView, joinLines, say, sayWrap, toyFrame, toyHeight } from "./toy-kit.ts";

const NETS = [
  { id: "IN", words: "In", what: "the guitar's signal, in through the footswitch" },
  { id: "GND", words: "Ground", what: "the zero that every voltage on the board is measured from" },
  { id: "V9", words: "9 V", what: "the 9 V supply, from the power socket through a diode that guards against a supply plugged in the wrong way round" },
  { id: "TONE", words: "Tone", what: "the signal after the clipping diodes and the tone filter" },
  { id: "OUT", words: "Out", what: "the signal going out to the footswitch" },
] as const;
/** What a part is called in the picture: the connectors by what they are, the rest by their own names. */
const PART: Readonly<Record<string, string>> = { J1: "in jack", J2: "out jack", J3: "power socket", J4: "footswitch", RV1: "RV1 Drive", RV2: "RV2 Level" };
type NetId = (typeof NETS)[number]["id"];
const IDS = NETS.map((n) => n.id);

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  const { board, nets, traceNet } = qDist();
  let pick: NetId = dataPick(el, "net", IDS) ?? "IN";
  let copper = (dataPick(el, "copper", ["0", "1"] as const) ?? "0") === "1";
  // how far each look has come in: 0 to 1, moved by the clock so nothing jumps
  let lit = opts.still ? 1 : 0, shown = copper ? 1 : 0;
  const pal = palette();
  const netIx = () => nets.findIndex((n) => n.name === pick);
  const words = () => NETS.find((n) => n.id === pick) ?? NETS[0];

  const { f, redraw } = toyFrame(el, {
    name: "Q Dist's real board: the pads of the net you pick light up, joined by straight lines, and its copper can be shown",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { lit = Math.min(1, lit + dt * 2.5); shown += Math.max(-dt * 3, Math.min(dt * 3, (copper ? 1 : 0) - shown)); },
    draw: ({ ctx: g, w, h }) => {
      const v = boardView(board, 12, 26, w - 24, h - 66, 1);
      g.fillStyle = LOOK.board; g.fillRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h);
      const n = nets[netIx()], on = new Set(n?.pins ?? []);
      // this net's copper, fading in or out
      if (shown > 0.01) {
        g.globalAlpha = shown;
        board.traces.forEach((tr, i) => { if (traceNet[i] === netIx()) v.trace(g, tr, LOOK.goldLit); });
        g.globalAlpha = 1;
      }
      for (const p of board.pads) v.pad(g, p, on.has(p.name) ? LOOK.goldLit : LOOK.dim, LOOK.hole);
      g.strokeStyle = LOOK.goldLit; g.lineWidth = 2;
      for (const p of board.pads) if (on.has(p.name)) { const [x, y] = v.at(p.x, p.y); g.beginPath(); g.arc(x, y, 7, 0, 6.283); g.stroke(); }
      // each lit part named once, by its first pin on the net (a net of many pins is left to the count)
      if (on.size <= 6) {
        const named = new Set<string>();
        for (const p of board.pads) {
          const ref = p.name.split(".")[0] ?? "";
          if (!on.has(p.name) || named.has(ref)) continue;
          named.add(ref);
          const [x, y] = v.at(p.x, p.y), tag = PART[ref] ?? ref;
          font(g, 12, 700);
          const tw = g.measureText(tag).width + 8, lx = Math.min(w - tw / 2 - 4, Math.max(tw / 2 + 4, x));
          // above the pad, unless that would sit on the heading: then below it
          g.fillStyle = "rgba(11,14,20,.8)";
          const ty = y - 18 < 30 ? y + 18 : y - 18;
          g.fillRect(lx - tw / 2, ty - 9, tw, 17);
          say(g, tag, lx, ty, { px: 12, weight: 700, color: LOOK.goldLit });
        }
      }
      // straight lines: which pads are joined, drawn in as the pick comes in
      const pts = board.pads.filter((p) => on.has(p.name)).map((p) => v.at(p.x, p.y));
      g.strokeStyle = pal.text; g.lineWidth = 1.6; g.setLineDash([5, 4]);
      g.globalAlpha = (1 - shown * 0.6) * lit;
      for (const [a, b] of joinLines(pts)) {
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0] + (b[0] - a[0]) * lit, a[1] + (b[1] - a[1]) * lit); g.stroke();
      }
      g.setLineDash([]); g.globalAlpha = 1;
      say(g, `Q Dist's board, the net ${pick}: ${on.size} pins`, 12, 13, { px: 13, weight: 700, color: pal.text, align: "left" });
      sayWrap(g, shown > 0.5 ? "copper: the way this net really runs" : "straight lines: which pins are joined, not where the copper goes", w / 2, h - 10, w - 24, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, LOOK.goldLit, "dot", "a pad on the net you picked");
  legendItem(f, pal.text, "dash", "joined (a straight line, not copper)");
  legendItem(f, LOOK.goldLit, "line", "that net's copper");
  const read = () => setReadout(f, [["Net", pick], ["It carries", words().what], ["Pins on it", String(nets[netIx()]?.pins.length ?? 0)], ["Nets on the board", String(nets.length)]]);
  choice(f, "Net", NETS.map((n) => ({ id: n.id, words: n.words })), pick, (id) => { pick = id; lit = opts.still ? 1 : 0; read(); redraw(); });
  choice(f, "Copper", [{ id: "0", words: "Hide" }, { id: "1", words: "Show" }], copper ? "1" : "0", (id) => { copper = id === "1"; if (opts.still) shown = copper ? 1 : 0; redraw(); });
  note(f, "The real board is 58 by 68 mm. The pads and copper are where they really are; thin copper is drawn a little wider so it shows.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
