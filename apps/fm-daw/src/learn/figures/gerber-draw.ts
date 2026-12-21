// The fab-files lesson's wonder (#7360): Q Dist's own fab files, read one command at a time, each drawing what it says
// as it is read: the outline, the top and bottom copper, the solder mask, the silkscreen, then the drill file's holes.
// Beside the drawing, the file's text runs past with the command being read lit. Reading is Circuit Lab's own reader
// (../../kit/gerber.ts), fed the file up to the command the slider is on, so what you see is what a fab's viewer sees.
import edge from "../../../circuits/q-dist/gerbers/Edge_Cuts.gbr?raw";
import fcu from "../../../circuits/q-dist/gerbers/F_Cu.gbr?raw";
import bcu from "../../../circuits/q-dist/gerbers/B_Cu.gbr?raw";
import fmask from "../../../circuits/q-dist/gerbers/F_Mask.gbr?raw";
import fsilk from "../../../circuits/q-dist/gerbers/F_SilkScreen.gbr?raw";
import drill from "../../../circuits/q-dist/gerbers/drill-L1-L2.drl?raw";
import { outline, readDrill, readGerber, type Layer } from "../../kit/gerber.ts";
import { boardHeight, drawnFigure, fit, font, LOOK, type Drawing } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

interface File { name: string; say: string; text: string; color: string; drill?: boolean }
const FILES: File[] = [
  { name: "Edge_Cuts.gbr", say: "the outline: where the board is cut", text: edge, color: LOOK.edge },
  { name: "F_Cu.gbr", say: "top copper", text: fcu, color: LOOK.top },
  { name: "B_Cu.gbr", say: "bottom copper", text: bcu, color: LOOK.bottom },
  { name: "F_Mask.gbr", say: "top solder mask: the openings", text: fmask, color: "#3fbf7f" },
  { name: "F_SilkScreen.gbr", say: "top silkscreen: the white print", text: fsilk, color: LOOK.silk },
  { name: "drill-L1-L2.drl", say: "the drill file (Excellon): every hole", text: drill, color: LOOK.drill, drill: true },
];
/** Each file cut into the commands a reader takes one at a time: a Gerber's words end in * (or sit between % signs),
 *  a drill file's are its lines. `end` is where the command ends in the text. */
const words = (f: File) => f.drill
  ? [...f.text.matchAll(/[^\n]+\n?/g)].flatMap((m) => { const text = m[0].trim(); return text ? [{ text, end: (m.index ?? 0) + m[0].length }] : []; })
  : [...f.text.matchAll(/%[^%]*%|[^%*\n]+\*/g)].map((m) => ({ text: m[0].replace(/\s+/g, " ").trim(), end: (m.index ?? 0) + m[0].length }));
const WORDS = FILES.map(words);
const box = outline(readGerber(edge)) ?? [-29, -34, 29, 34];

export const mount: MountFigure = (el, { still }) => {
  // read each layer once at each stop the slider lands on (a few hundred stops per file)
  const cache = new Map<string, Layer | { x: number; y: number; d: number }[]>();
  const readTo = (fi: number, upto: number) => {
    const key = `${fi}:${upto}`, hit = cache.get(key);
    if (hit) return hit;
    const f = FILES[fi], end = upto <= 0 ? 0 : WORDS[fi][Math.min(upto, WORDS[fi].length) - 1].end;
    const out = f.drill ? readDrill(f.text.slice(0, end)) : readGerber(f.text.slice(0, end));
    if (cache.size > 400) cache.clear();
    cache.set(key, out);
    return out;
  };
  let auto = !still, last = -1, lastFile = 0;

  const draw = (fr: Drawing, sec: number) => {
    const { g, w, h } = fr;
    if (auto) {
      if (last >= 0 && (Math.abs(fr.values[1] - last) > 1e-6 || Math.round(fr.values[0]) !== lastFile)) auto = false;
      else { const p = (sec / 7) % FILES.length; lastFile = Math.floor(p); fr.set(0, lastFile); last = Math.min(100, Math.round((p % 1) * 115)); fr.set(1, last); }
    }
    const fi = Math.round(fr.values[0]), pct = fr.values[1], all = WORDS[fi].length, upto = Math.round((all * pct) / 100);
    // on a phone a caption too wide for the canvas goes on two lines, split at its colon, and the drawing moves down
    const head = `${FILES[fi].name}: ${FILES[fi].say}`, cut = head.indexOf(": ");
    font(g, 13, 700);
    const two = g.measureText(head).width > w - 24, dy = two ? 16 : 0;
    const wide = w >= 560 && w > h * 1.2, textW = wide ? Math.min(300, w * 0.42) : w - 20, textH = wide ? h - 30 : Math.min(96, h * 0.36);
    const area = wide ? { x: textW + 22, y: 26, w: w - textW - 32, h: h - 34 } : { x: 10, y: 36 + dy, w: w - 20, h: h - textH - 52 - dy };
    const bf = fit(box, area.x, area.y, area.w, area.h);
    const at = (x: number, y: number): [number, number] => [bf.px(x), bf.py(y)];
    const [x0, y0] = at(box[0], box[3]), [x1, y1] = at(box[2], box[1]);
    g.fillStyle = "#101418"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    // the layers before this one, whole and dim; this one up to the command being read
    for (let i = 0; i <= fi; i++) {
      const done = i < fi, got = readTo(i, done ? WORDS[i].length : upto);
      g.globalAlpha = done ? 0.35 : 1;
      paint(g, got, FILES[i].color, bf.s, at);
    }
    g.globalAlpha = 1;
    g.fillStyle = LOOK.ink; font(g, 13, 700); g.textAlign = "left";
    g.fillText(two ? head.slice(0, cut + 1) : head, 12, 16);
    if (two) g.fillText(head.slice(cut + 2), 12, 32);
    // the text, the lit command in the middle
    const tx = wide ? 10 : 10, ty = wide ? 26 : h - textH - 10;
    g.fillStyle = "rgba(21,24,30,.92)"; g.beginPath(); g.roundRect(tx, ty, textW, textH, 8); g.fill();
    const lh = 14, rows = Math.max(3, Math.floor((textH - 10) / lh)), mid = Math.floor(rows / 2);
    g.font = "500 11px ui-monospace,Menlo,monospace";
    for (let r = 0; r < rows; r++) {
      const k = upto - 1 - mid + r;
      if (k < 0 || k >= all) continue;
      const s = WORDS[fi][k].text, max = Math.floor((textW - 16) / 6.7);
      g.fillStyle = r === mid ? LOOK.goldLit : LOOK.dim;
      g.fillText(s.length > max ? `${s.slice(0, max - 1)}…` : s, tx + 8, ty + 16 + r * lh);
    }
    g.textAlign = "right"; g.fillStyle = LOOK.dim; font(g, 11, 500);
    if (w >= 560) g.fillText(`command ${upto} of ${all} · ${box[2] - box[0]} × ${box[3] - box[1]} mm`, w - 12, 16);
    else { g.textAlign = "left"; g.fillText(`command ${upto} of ${all}`, 12, 30 + dy); }
  };
  return drawnFigure(el, {
    label: "Q Dist's fab files read one command at a time, each drawing as it is read: outline, top copper, bottom copper, solder mask, silkscreen, then the drill file's holes, with the file's text running beside it.",
    still, height: boardHeight(el, 380),
    controls: [
      { label: "File", min: 0, max: FILES.length - 1, step: 1, value: still ? 1 : 0, show: (v) => FILES[Math.round(v)].name },
      { label: "Read", min: 0, max: 100, step: 0.5, value: still ? 100 : 0, show: (v) => `${v.toFixed(0)} %` },
    ],
    legend: FILES.map((f) => ({ color: f.color, text: f.say.split(":")[0], mark: "band" })),
    draw,
  });
};

function paint(g: CanvasRenderingContext2D, got: Layer | { x: number; y: number; d: number }[], color: string, s: number, at: (x: number, y: number) => [number, number]) {
  g.fillStyle = color; g.strokeStyle = color; g.lineCap = "round"; g.lineJoin = "round";
  if (Array.isArray(got)) {
    for (const hole of got) { const [x, y] = at(hole.x, hole.y); g.beginPath(); g.arc(x, y, Math.max(1, (hole.d / 2) * s), 0, 6.283); g.fill(); }
    return;
  }
  for (const m of got.marks) {
    if (m.t === "line") {
      g.lineWidth = Math.max(0.8, m.w * s);
      g.beginPath(); m.pts.forEach(([x, y], i) => { const [px, py] = at(x, y); if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke();
    } else {
      const [x, y] = at(m.x, m.y), a = m.ap;
      if (a.shape === "C") { g.beginPath(); g.arc(x, y, Math.max(0.6, (a.d / 2) * s), 0, 6.283); g.fill(); }
      else { const pw = a.w * s, ph = a.h * s; g.beginPath(); g.roundRect(x - pw / 2, y - ph / 2, pw, ph, a.shape === "O" ? Math.min(pw, ph) / 2 : 0); g.fill(); }
    }
  }
}
