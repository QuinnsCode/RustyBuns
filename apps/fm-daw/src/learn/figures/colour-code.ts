// Figure `colour-code`: read a resistor's stripes. A resistor drawn as the real part (a beige carbon-film body for
// 4 bands, a blue metal-film one for 5, tinned leads), every band named in words above it and its meaning below,
// because red, brown and orange look alike to many eyes. Under it, the whole chart: each colour's word on its own
// paint, its digit, multiplier and tolerance, the rows this resistor uses marked. Pick a value (E24, 1 Ω to 10 MΩ),
// 4 or 5 bands, and a tolerance. Presets: data-ohms (default 10000), data-bands="4|5".
import { band, BANDS, bandsFor, css, meaning, role, type BandColour } from "../../circuit/colour-code.ts";
import { E24 } from "../../circuit/e-series.ts";
import { choice, dataNumber, dataPick, figureCanvas, figureFrame, note, palette, setReadout, slider } from "./figure-ui.ts";
import { say } from "./toy-kit.ts";

const STEPS = E24.length * 7; // 1 Ω up to 10 MΩ
const valueAt = (i: number) => Number((E24[i % E24.length]! * 10 ** (Math.floor(i / E24.length) - 1)).toPrecision(3));
const stepOf = (r: number) => { let best = 0; for (let i = 0; i <= STEPS; i++) if (Math.abs(Math.log(valueAt(i) / r)) < Math.abs(Math.log(valueAt(best) / r))) best = i; return best; };
/** Ohms in words: 4.7 kΩ, 470 Ω, 1 MΩ. */
export const ohmsText = (r: number) => (r >= 1e6 ? `${Number((r / 1e6).toPrecision(3))} MΩ` : r >= 1e3 ? `${Number((r / 1e3).toPrecision(3))} kΩ` : `${Number(r.toPrecision(3))} Ω`);
const TOLS = ["gold", "silver", "brown", "red"] as const;

const CSS = `
.lf-cc { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.lf-cc th { text-align: left; font-weight: 600; color: var(--qs-soft, #99a2a7); padding: 4px 6px; }
.lf-cc td { padding: 3px 6px; border-top: 1px solid var(--qs-line, #2a2f33); }
.lf-cc td:first-child { padding: 3px 0; }
.lf-cc .sw { display: block; border-radius: 6px; padding: 3px 8px; font-weight: 700; box-shadow: inset 0 0 0 1px #0004; }
.lf-cc tr[aria-current=true] td { background: color-mix(in srgb, var(--qs-main, #ffb000) 16%, transparent); }
.lf-cc tr[aria-current=true] td:last-child::after { content: " ◂ " attr(data-use); color: var(--qs-text, #eef1f2); font-weight: 600; white-space: nowrap; }
.lf-cc-words { font-weight: 700; font-size: 14px; }
`;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  void opts; // a still picture already: nothing moves
  const f = figureFrame(el, "A resistor's colour bands, each named in words, and the colour code chart");
  const style = document.createElement("style");
  style.textContent = CSS;
  f.root.append(style);
  const pal = palette();
  let step = stepOf(dataNumber(el, "ohms", 0.1, 1e8) ?? 1e4);
  let count: 4 | 5 = dataPick(el, "bands", ["4", "5"] as const) === "5" ? 5 : 4;
  let tol: BandColour = count === 5 ? "brown" : "gold";
  const bands = () => bandsFor(valueAt(step), tol, count) ?? [];

  const { redraw } = figureCanvas(f, "A resistor with its colour bands named", (w) => Math.round(Math.min(260, Math.max(210, w * 0.42))), ({ ctx: g, w, h }) => {
    const bs = bands(), bodyW = Math.min(w * 0.7, 420), bodyH = Math.max(34, bodyW * 0.2), cx = w / 2, cy = h * 0.47;
    const x0 = cx - bodyW / 2, top = cy - bodyH / 2;
    // the leads: tinned copper, out to the edges
    const lead = g.createLinearGradient(0, cy - 3, 0, cy + 3);
    lead.addColorStop(0, "#e4e7ea"); lead.addColorStop(0.5, "#9aa0a6"); lead.addColorStop(1, "#6d7378");
    g.fillStyle = lead; g.fillRect(8, cy - 2.5, w - 16, 5);
    // the body: a dog bone, the ends swell where the caps sit
    const metal = count === 5, paint = metal ? "#5b8fc7" : "#d9c7a3", cap = bodyW * 0.17;
    g.fillStyle = paint;
    g.beginPath();
    g.roundRect(x0, top - bodyH * 0.08, cap, bodyH * 1.16, bodyH * 0.45);
    g.roundRect(x0 + bodyW - cap, top - bodyH * 0.08, cap, bodyH * 1.16, bodyH * 0.45);
    g.rect(x0 + cap * 0.5, top + bodyH * 0.06, bodyW - cap, bodyH * 0.88);
    g.fill();
    // the bands, spaced as on a real part: digits together from the left end, the tolerance apart at the right
    const xs = metal ? [0.14, 0.27, 0.4, 0.53, 0.84] : [0.16, 0.31, 0.46, 0.84];
    const bw = bodyW * 0.075;
    bs.forEach((name, i) => {
      const x = x0 + xs[i]! * bodyW, onCap = xs[i]! < 0.17 || xs[i]! > 0.83, grow = onCap ? 1.16 : 0.88;
      g.fillStyle = css(band(name));
      g.fillRect(x - bw / 2, cy - (bodyH * grow) / 2, bw, bodyH * grow);
    });
    // lacquer: a light along the top, shade underneath, over body and bands alike
    const shine = g.createLinearGradient(0, top - bodyH * 0.1, 0, top + bodyH * 1.1);
    shine.addColorStop(0, "#ffffff10"); shine.addColorStop(0.22, "#ffffff70"); shine.addColorStop(0.4, "#ffffff00"); shine.addColorStop(0.8, "#00000030"); shine.addColorStop(1, "#00000070");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = shine; g.fillRect(x0 - 2, top - bodyH * 0.2, bodyW + 4, bodyH * 1.4);
    g.globalCompositeOperation = "source-over";
    // each band named: the colour word above, what it means below, staggered so neighbours never touch
    bs.forEach((name, i) => {
      const x = x0 + xs[i]! * bodyW, up = i % 2 ? 20 : 4, b = band(name);
      const yWord = top - bodyH * 0.1 - 14 - up, yMean = top + bodyH * 1.1 + 14 + up;
      g.strokeStyle = pal.soft; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, yWord + 7); g.lineTo(x, top - bodyH * 0.1); g.moveTo(x, top + bodyH * 1.1); g.lineTo(x, yMean - 7); g.stroke();
      say(g, name, x, yWord, { px: 12, weight: 700, color: pal.text });
      say(g, meaning(b, role(i, bs.length)), x, yMean, { px: 12, weight: 600, color: pal.soft });
    });
    say(g, `${ohmsText(valueAt(step))} ±${band(tol).tolerance} %`, cx, h - 14, { px: 15, weight: 700, color: pal.text });
  });

  // the chart: every colour as a word on its paint, the rows this resistor uses marked with the band they are
  const table = document.createElement("table");
  table.className = "lf-cc";
  table.innerHTML = "<thead><tr><th>Colour</th><th>Digit</th><th>Multiplier</th><th>Tolerance</th></tr></thead>";
  const body = document.createElement("tbody");
  const rows = BANDS.map((b) => {
    const tr = document.createElement("tr"), sw = document.createElement("span");
    sw.className = "sw"; sw.textContent = b.name; sw.style.background = css(b); sw.style.color = b.ink;
    const cells = [b.digit === null ? "–" : String(b.digit), meaning(b, "power"), b.tolerance === null ? "–" : meaning(b, "tolerance")];
    const first = document.createElement("td"); first.append(sw);
    tr.append(first, ...cells.map((t) => Object.assign(document.createElement("td"), { textContent: t })));
    tr.dataset.colour = b.name;
    body.append(tr);
    return tr;
  });
  table.append(body);

  const words = document.createElement("p");
  words.className = "lf-cc-words";
  const read = () => {
    const bs = bands();
    words.textContent = bs.join(" · ");
    setReadout(f, [["Value", ohmsText(valueAt(step))], ["Tolerance", `±${band(tol).tolerance} %`], ["Bands", String(count)]]);
    for (const tr of rows) {
      const use = bs.map((n, i) => (n === tr.dataset.colour ? `band ${i + 1}` : "")).filter(Boolean);
      tr.setAttribute("aria-current", String(use.length > 0));
      tr.lastElementChild!.setAttribute("data-use", use.join(", "));
    }
    redraw();
  };
  f.controls.append(words);
  slider(f, { label: "Value", min: 0, max: STEPS, step: 1, value: step, show: (v) => ohmsText(valueAt(v)), onInput: (v) => { step = v; read(); } });
  choice(f, "Bands", [{ id: "4", words: "4 bands" }, { id: "5", words: "5 bands" }], String(count) as "4" | "5", (id) => { count = id === "5" ? 5 : 4; read(); });
  choice(f, "Tolerance", TOLS.map((id) => ({ id, words: `${id} ±${band(id).tolerance} %` })), tol as (typeof TOLS)[number], (id) => { tol = id; read(); });
  note(f, "Read from the end where the bands bunch up; the tolerance band sits apart at the other end. Values come in steps (E24), so only those are made.");
  f.controls.append(table);
  read();
  return f.dispose;
}
