// Figure `pedal-parts` (the Tour's "Build the pedal you played", #7509): Q Dist's own parts list, the kit's bom.csv
// read the way Circuit Lab's build sheet reads it (kit.ts: readBom, partsOf, bomLines), so the sockets and part names are
// the ones you would order. Pick a kind of part and the board (q-dist.ts) lights every pad it goes in; the list under
// it says how many, what value, and where. Presets as data attributes:
// data-kind="res|cap|semi|chip|pot|off" (default res).
import bom from "../../../circuits/q-dist/bom.csv?raw";
import { bomLines, partsOf, readBom, type BomLine } from "../../kit/kit.ts";
import type { MountFigure } from "./index.ts";
import { choice, dataPick, LOOK, legendItem, note, palette, setReadout } from "./figure-ui.ts";
import { qDist } from "./q-dist.ts";
import { boardView, say, toyFrame, toyHeight } from "./toy-kit.ts";

const KINDS = [
  { id: "res", words: "Resistors", has: (p: string) => p === "Resistor" },
  { id: "cap", words: "Capacitors", has: (p: string) => p.includes("capacitor") },
  { id: "semi", words: "Diodes, LED", has: (p: string) => p === "Diode" || p === "LED" },
  { id: "chip", words: "Op-amp", has: (p: string) => p === "Op-amp" || p === "Chip" || p === "Transistor" },
  { id: "pot", words: "Knobs", has: (p: string) => p === "Pot" || p === "Trimmer" },
] as const;
type KindId = (typeof KINDS)[number]["id"] | "off";
const OFF = { id: "off", words: "Jacks, switch" } as const;

/** The parts as the build sheet lists them, and each line's kind ("off" for what isn't one of KINDS: jacks, the switch). */
export function partLines(): (BomLine & { kind: KindId })[] {
  return bomLines(partsOf(readBom(bom), "dist")).map((l) => ({ ...l, kind: KINDS.find((k) => k.has(l.part))?.id ?? "off" }));
}

export const mount: MountFigure = (el, opts) => {
  const { board } = qDist(), lines = partLines(), all = lines.reduce((n, l) => n + l.count, 0);
  let kind: KindId = dataPick(el, "kind", [...KINDS.map((k) => k.id), OFF.id]) ?? "res";
  const pal = palette();
  const mine = () => lines.filter((l) => l.kind === kind);
  const refs = () => new Set(mine().flatMap((l) => l.refs));

  const { f, redraw } = toyFrame(el, {
    name: "Q Dist's real board with the pads of one kind of part lit, and its parts list",
    still: opts.still,
    height: toyHeight,
    draw: ({ ctx: g, w, h }, sec) => {
      const v = boardView(board, 12, 26, w - 24, h - 36, 1), lit = refs(), pulse = 0.75 + 0.25 * Math.sin(sec * 3);
      g.fillStyle = LOOK.board; g.fillRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h);
      board.traces.forEach((tr) => v.trace(g, tr, "rgba(216,178,92,0.22)"));
      for (const p of board.pads) {
        const on = lit.has(p.name.split(".")[0] ?? "");
        g.globalAlpha = on ? pulse : 1;
        v.pad(g, p, on ? LOOK.goldLit : LOOK.dim, LOOK.hole);
        if (on) { const [x, y] = v.at(p.x, p.y); g.strokeStyle = LOOK.goldLit; g.lineWidth = 2; g.beginPath(); g.arc(x, y, Math.max(7, p.w * v.s), 0, 6.283); g.stroke(); }
        g.globalAlpha = 1;
      }
      const n = mine().reduce((s, l) => s + l.count, 0);
      say(g, `${n} of ${all} parts: ${[...KINDS, OFF].find((k) => k.id === kind)?.words ?? ""}`, 12, 13, { px: 13, weight: 700, color: pal.text, align: "left" });
    },
  });

  const list = document.createElement("ul");
  list.className = "pp-list";
  const style = document.createElement("style");
  style.textContent = `.pp-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 13px; }
.pp-list li { display: flex; flex-wrap: wrap; gap: 2px 10px; padding: 6px 8px; border-radius: 8px; background: rgba(255,255,255,0.04); }
.pp-list b { min-width: 2.5em; } .pp-list .pp-refs { color: var(--qs-soft, #99a2a7); font-family: ui-monospace, monospace; font-size: 12px; overflow-wrap: anywhere; }`;
  f.controls.append(style);
  const fill = () => {
    list.replaceChildren(...mine().map((l) => {
      const li = document.createElement("li"), n = document.createElement("b"), what = document.createElement("span"), at = document.createElement("span");
      n.textContent = `${l.count} ×`;
      what.textContent = `${l.value.toLowerCase().includes(l.part.toLowerCase()) ? l.value : `${l.value ? `${l.value} ` : ""}${l.part.toLowerCase()}`}${l.socketed ? ", in a socket" : ""}`;
      at.className = "pp-refs"; at.textContent = l.refs.join(" ");
      li.append(n, what, at);
      return li;
    }));
    const socks = lines.filter((l) => l.socketed).flatMap((l) => l.refs);
    setReadout(f, [["Parts ", String(all)], ["Lines to buy ", String(lines.length)], ["In sockets ", socks.join(", ") || "none"]]);
    el.dataset.kind = kind;
  };
  choice(f, "Show", [...KINDS, OFF].map((k) => ({ id: k.id, words: k.words })), kind, (id) => { kind = id; fill(); redraw(); });
  f.controls.append(list);
  legendItem(f, LOOK.goldLit, "dot", "where these parts go");
  note(f, "This is the kit's own bom.csv. Parts in sockets push in and pull out, so you can swap them later without the iron.");
  fill();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
};
