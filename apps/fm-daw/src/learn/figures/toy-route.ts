// Explore toy `toy-route` (#7361, "Draw the copper"): Q Dist's real board with its parts' pads in place and no copper
// yet. Each net still to join is drawn as straight dashed lines between its pads. Slide "Copper" or press Play and the
// board's own traces are laid, net by net in the guitar signal's order (then power and ground), each growing along its
// real path; a net's straight lines go once all of its copper is down. Presets as data attributes: data-drawn (0 to 1,
// default 0.4), data-side="both|top|bottom" (default both).
import { choice, dataNumber, dataPick, LOOK, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { qDist } from "./q-dist.ts";
import { boardView, joinLines, say, sayWrap, toyFrame, toyHeight, traceLength } from "./toy-kit.ts";

/** The nets in the order the toy lays them: the signal from input to output by a pin on each, then the rest. */
const FIRST = ["J1.TIP", "C1.pin1", "U1.INP", "U1.OUT", "R4.pin2", "R5.pin2", "C4.pin2", "RV2.pin2", "J2.TIP"];
const SIDES = ["both", "top", "bottom"] as const;
const SPEED = 0.08;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  const { board, nets, traceNet } = qDist();
  let drawn = dataNumber(el, "drawn", 0, 1) ?? 0.4;
  let side = dataPick(el, "side", SIDES) ?? "both";
  let playing = false;
  const pal = palette();
  const first = FIRST.map((pin) => nets.findIndex((n) => n.pins.includes(pin))).filter((i, k, a) => i >= 0 && a.indexOf(i) === k);
  const order = [...first, ...nets.map((_, i) => i).filter((i) => !first.includes(i))];
  // every trace's start and length along the whole laying, in that order
  const plan = order.flatMap((n) => board.traces.map((tr, i) => ({ tr, i, n })).filter((t) => traceNet[t.i] === n));
  const total = plan.reduce((s, t) => s + traceLength(t.tr), 0);
  let at = 0;
  const runs = plan.map((t) => { const len = traceLength(t.tr), start = at; at += len; return { ...t, start, len }; });
  const netEnd = new Map<number, number>();
  for (const r of runs) netEnd.set(r.n, r.start + r.len);
  const padsOf = nets.map((n) => board.pads.filter((p) => n.pins.includes(p.name)));
  const joined = () => nets.filter((_, i) => (netEnd.get(i) ?? 0) <= drawn * total + 1e-6).length;

  const { f, redraw } = toyFrame(el, {
    name: "Q Dist's real board, its copper laid net by net; straight lines show the nets still to join",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => {
      if (!playing) return;
      drawn = Math.min(1, drawn + SPEED * dt);
      if (drawn >= 1) { playing = false; play.querySelector<HTMLButtonElement>('button[data-id="stop"]')?.click(); }
      sync();
    },
    draw: ({ ctx: g, w, h }) => {
      const v = boardView(board, 12, 26, w - 24, h - 66, 1), len = drawn * total;
      g.fillStyle = LOOK.board; g.fillRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h);
      // bottom copper first, so the top lies over it
      for (const layer of ["bottom", "top"] as const) {
        if (side !== "both" && side !== layer) continue;
        for (const r of runs) if (r.tr.layer === layer) v.trace(g, r.tr, layer === "top" ? LOOK.top : LOOK.bottom, (len - r.start) / r.len);
      }
      for (const p of board.pads) v.pad(g, p, LOOK.pad, LOOK.hole);
      // what is still to join
      g.strokeStyle = pal.text; g.lineWidth = 1.2; g.setLineDash([4, 4]); g.globalAlpha = 0.75;
      nets.forEach((_, i) => {
        if ((netEnd.get(i) ?? 0) <= len + 1e-6) return;
        for (const [a, b] of joinLines(padsOf[i]!.map((p) => v.at(p.x, p.y)))) { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      });
      g.setLineDash([]); g.globalAlpha = 1;
      const done = joined();
      say(g, `Q Dist: ${done} of ${nets.length} nets joined by copper`, 12, 13, { px: 13, weight: 700, color: pal.text, align: "left" });
      sayWrap(g, done === nets.length ? "every net joined, and no two nets touch" : "dashed lines: nets with copper still to lay", w / 2, h - 10, w - 24, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, LOOK.top, "line", "top copper");
  legendItem(f, LOOK.bottom, "line", "bottom copper");
  legendItem(f, LOOK.pad, "dot", "pad");
  legendItem(f, pal.text, "dash", "still to join");
  const read = () => setReadout(f, [["Copper laid", `${Math.round(drawn * 100)} %`], ["Nets joined", `${joined()} of ${nets.length}`]]);
  const play = choice(f, "Lay copper", [{ id: "stop", words: "Stop" }, { id: "play", words: "Play" }], "stop", (id) => {
    if (id === "play" && drawn >= 1) drawn = 0;
    playing = id === "play" && !opts.still;
    if (id === "play" && opts.still) { drawn = 1; sync(); }
    redraw();
  });
  const input = slider(f, { label: "Copper", min: 0, max: 1, step: 0.01, value: drawn, show: (x) => `${Math.round(x * 100)} %`, onInput: (x) => { drawn = x; read(); redraw(); } });
  choice(f, "Side", [{ id: "both", words: "Both" }, { id: "top", words: "Top" }, { id: "bottom", words: "Bottom" }], side, (id) => { side = id; redraw(); });
  const sync = () => {
    input.value = String(drawn);
    const out = input.parentElement?.querySelector("output"), t = `${Math.round(drawn * 100)} %`;
    if (out) out.textContent = t;
    input.setAttribute("aria-valuetext", t);
    read();
  };
  note(f, "The real board is 58 by 68 mm. Pads and copper are where they really are; thin copper is drawn a little wider so it shows. A real tool can lay the copper in any order.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
