// Explore toy `toy-films` (#7361, "Send it to the factory"): Q Dist's real board taken apart into the pictures a fab
// gets, one file at a time: the outline, the top copper, the bottom copper, and the drill file's holes. Pick one and it
// fades in alone; pick All and they stack back into the board. Each comes from the kit's own data (q-dist.ts): the
// outline from its Edge_Cuts Gerber, copper and pads from its board drawing, holes from every pad and via. Presets as
// data attributes: data-file="outline|top|bottom|holes|all" (default all).
import { choice, dataPick, LOOK, legendItem, note, palette, setReadout } from "./figure-ui.ts";
import { qDist } from "./q-dist.ts";
import { boardView, say, sayWrap, toyFrame, toyHeight } from "./toy-kit.ts";

const FILES = [
  { id: "outline", words: "Outline", file: "Edge_Cuts.gbr", what: "where the board is cut out" },
  { id: "top", words: "Top", file: "F_Cu.gbr", what: "the top copper, its pads and the via rings" },
  { id: "bottom", words: "Bottom", file: "B_Cu.gbr", what: "the bottom copper, its pads and the via rings" },
  { id: "holes", words: "Holes", file: "drill-L1-L2.drl", what: "every hole: its spot and its size" },
  { id: "all", words: "All", file: "All four files", what: "the board, put back together" },
] as const;
type FileId = (typeof FILES)[number]["id"];
const IDS = FILES.map((x) => x.id);
const COLOR = { outline: LOOK.edge, top: LOOK.top, bottom: LOOK.bottom, holes: LOOK.drill } as const;
const KEYS = ["outline", "top", "bottom", "holes"] as const;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  const { board } = qDist();
  let pick: FileId = dataPick(el, "file", IDS) ?? "all";
  // each file's picture fades toward shown or hidden with the clock
  const alpha = { outline: 0, top: 0, bottom: 0, holes: 0 };
  const want = (k: keyof typeof alpha) => (pick === "all" || pick === k ? 1 : 0);
  const settle = () => { for (const k of KEYS) alpha[k] = want(k); };
  settle();
  const pal = palette();
  const holes = board.pads.length + board.vias.length;
  const sizes = new Set([...board.pads.map((p) => p.drill), ...board.vias.map((x) => x.drill)]).size;

  const { f, redraw } = toyFrame(el, {
    name: "Q Dist's fab files one at a time: the outline, the top copper, the bottom copper and the holes, or all stacked",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { for (const k of KEYS) alpha[k] += Math.max(-dt * 3, Math.min(dt * 3, want(k) - alpha[k])); },
    draw: ({ ctx: g, w, h }) => {
      const v = boardView(board, 12, 26, w - 24, h - 66, 1);
      g.fillStyle = pal.bg; g.fillRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h);
      const layer = (k: "top" | "bottom") => {
        if (alpha[k] < 0.01) return;
        g.globalAlpha = alpha[k] * (pick === "all" && k === "bottom" ? 0.6 : 1);
        for (const tr of board.traces) if (tr.layer === k) v.trace(g, tr, COLOR[k]);
        for (const p of board.pads) v.pad(g, p, COLOR[k], pal.bg);
        // each via has a small copper ring on both layers
        g.fillStyle = COLOR[k];
        for (const x of board.vias) { const [px, py] = v.at(x.x, x.y); g.beginPath(); g.arc(px, py, Math.max(1.6, (x.d / 2) * v.s), 0, 6.283); g.fill(); }
      };
      layer("bottom");
      layer("top");
      if (alpha.holes > 0.01) {
        g.globalAlpha = alpha.holes; g.fillStyle = COLOR.holes;
        for (const p of board.pads) { const [x, y] = v.at(p.x, p.y); g.beginPath(); g.arc(x, y, Math.max(1.2, (p.drill / 2) * v.s), 0, 6.283); g.fill(); }
        for (const x of board.vias) { const [px, py] = v.at(x.x, x.y); g.beginPath(); g.arc(px, py, Math.max(1.2, (x.drill / 2) * v.s), 0, 6.283); g.fill(); }
      }
      if (alpha.outline > 0.01) {
        g.globalAlpha = alpha.outline; g.strokeStyle = COLOR.outline; g.lineWidth = 2;
        g.strokeRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h);
      }
      g.globalAlpha = 1;
      const x = FILES.find((y) => y.id === pick) ?? FILES[4];
      say(g, x.file, 12, 13, { px: 13, weight: 700, color: pal.text, align: "left" });
      sayWrap(g, pick === "all" ? "four files stacked: the board, put back together" : pick === "holes" ? "not a picture but a list, drawn here: every hole, its spot and its size" : `one file, one picture: ${x.what}`, w / 2, h - 10, w - 24, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, COLOR.outline, "box", "outline");
  legendItem(f, COLOR.top, "line", "top copper");
  legendItem(f, COLOR.bottom, "line", "bottom copper");
  legendItem(f, COLOR.holes, "dot", "hole to drill");
  const read = () => setReadout(f, [["File", (FILES.find((y) => y.id === pick) ?? FILES[4]).file], ["Holes to drill", `${holes}, in ${sizes} sizes`]]);
  choice(f, "File", FILES.map((x) => ({ id: x.id, words: x.words })), pick, (id) => { pick = id; if (opts.still) settle(); read(); redraw(); });
  note(f, "The real board is 58 by 68 mm; thin copper and the smallest holes are drawn a little bigger so they show. Q Dist's kit has more files than these four: the solder mask, the white print and others.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
