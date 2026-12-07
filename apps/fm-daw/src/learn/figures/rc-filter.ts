// Figure `rc-filter` (#7381): a first-order RC filter you retune. R and C sliders step through the values sold (E12
// resistors, 100 Ω to 1 MΩ; E6 capacitors, 100 pF to 10 µF), the corner f = 1/(2πRC) is shown, and the gain in dB is
// drawn from 20 Hz to 20 kHz on a log axis with the −3 dB point marked and the −20 dB per decade slope drawn beside one
// decade. A switch makes it a high-pass. "Hear it" (only after a tap: no sound before) plays noise through a WebAudio
// IIR filter with the same corner: the RC filter itself, through the bilinear transform (figure-maths.ts, `rcIir`).
//
// Presets, so two lessons can start it differently, as data attributes on the element or in the options object:
//   <div data-r="4700" data-c="1e-7" data-kind="high"></div>           // or mount(el, { still, r: 4700, c: 1e-7, kind: "high" })
//   r: ohms (default 10 kΩ); c: farads (default 10 nF); kind: low | high (default low). Each snaps to the nearest part.
import { corner, E12, E6, partValues, rcIir, responseDb, si, type FilterKind } from "./figure-maths.ts";
import { axisNames, choice, dataNumber, dataPick, dot, figureCanvas, figureFrame, font, gridX, gridY, legendItem, palette, plotArea, setReadout, slider, type Canvas } from "./figure-ui.ts";

const F_LO = 20, F_HI = 20000, DB_LO = -42, DB_HI = 3;
const RS = partValues(E12, 100, 1e6), CS = partValues(E6, 1e-10, 1e-5);
const KINDS = ["low", "high"] as const satisfies readonly FilterKind[];
const F_TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

// lucide (ISC): volume-2, square
const SPEAKER = '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>';
const STOP = '<rect width="18" height="18" x="3" y="3" rx="2"/>';
const svg = (body: string) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export interface RcPreset { r?: number; c?: number; kind?: FilterKind }

/** The index of the value in `list` nearest `v` on a log scale. */
const nearest = (list: number[], v: number) => list.reduce((best, x, i) => (Math.abs(Math.log(x / v)) < Math.abs(Math.log(list[best]! / v)) ? i : best), 0);

export function mount(el: HTMLElement, opts: { still: boolean } & RcPreset): () => void {
  let ri = nearest(RS, opts.r ?? dataNumber(el, "r", 1, 1e8) ?? 1e4);
  let ci = nearest(CS, opts.c ?? dataNumber(el, "c", 1e-13, 1e-3) ?? 1e-8);
  let kind: FilterKind = opts.kind ?? dataPick(el, "kind", KINDS) ?? "low";
  const pal = palette();
  const f = figureFrame(el, "An RC filter's response");
  const R = () => RS[ri]!, C = () => CS[ci]!;

  const xOf = (c: Canvas, hz: number) => { const p = plotArea(c); return p.x0 + (Math.log10(hz / F_LO) / Math.log10(F_HI / F_LO)) * (p.x1 - p.x0); };
  const fOf = (c: Canvas, x: number) => { const p = plotArea(c); return F_LO * (F_HI / F_LO) ** ((x - p.x0) / (p.x1 - p.x0)); };
  const yOf = (c: Canvas, db: number) => { const p = plotArea(c); return p.y0 + ((DB_HI - db) / (DB_HI - DB_LO)) * (p.y1 - p.y0); };
  const hzText = (hz: number) => si(hz, "Hz");

  const draw = (c: Canvas) => {
    const { ctx } = c, p = plotArea(c), fc = corner(R(), C()), narrow = c.w < 520;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, c.w, c.h);
    for (const t of F_TICKS) gridX(c, p, pal, xOf(c, t), narrow && ![20, 100, 1000, 10000].includes(t) ? "" : t >= 1000 ? `${t / 1000}k` : `${t}`);
    for (let db = 0; db >= -40; db -= 10) gridY(c, p, pal, yOf(c, db), `${db}`, db === 0);
    axisNames(c, p, pal, "frequency (Hz, log scale)", "gain (dB)");

    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);
    ctx.clip();
    // the −20 dB per decade asymptote, dashed, on the side that falls
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const asym = (hz: number) => (kind === "low" ? -20 : 20) * Math.log10(hz / fc);
    const [a0, a1] = kind === "low" ? [Math.max(fc, F_LO), F_HI] : [F_LO, Math.min(fc, F_HI)];
    if (a1 > a0) { ctx.moveTo(xOf(c, a0), yOf(c, asym(a0))); ctx.lineTo(xOf(c, a1), yOf(c, asym(a1))); }
    ctx.stroke();
    ctx.setLineDash([]);
    // the response
    ctx.strokeStyle = pal.main;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = p.x0; x <= p.x1; x += 1) {
      const y = yOf(c, responseDb(fOf(c, x), R(), C(), kind));
      if (x === p.x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // one decade beside the slope: the gain falls 20 dB over it
    const d1 = kind === "low" ? Math.min(F_HI, Math.max(fc * 20, F_LO * 10)) : Math.max(F_LO, Math.min(fc / 20, F_HI / 10)) * 10, d0 = d1 / 10;
    font(ctx, 11, 600);
    ctx.fillStyle = pal.soft;
    if (d1 <= F_HI && d0 >= F_LO && (kind === "low" ? d0 >= fc : d1 <= fc)) {
      const x0 = xOf(c, d0), x1 = xOf(c, d1), top = yOf(c, Math.max(asym(d0), asym(d1))), bot = yOf(c, Math.min(asym(d0), asym(d1)));
      if (bot <= p.y1) {
        ctx.strokeStyle = pal.soft;
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (kind === "low") { ctx.moveTo(x0, top); ctx.lineTo(x1, top); ctx.lineTo(x1, bot); }
        else { ctx.moveTo(x0, bot); ctx.lineTo(x1, bot); ctx.lineTo(x1, top); }
        ctx.stroke();
        ctx.textAlign = kind === "low" ? "right" : "left";
        ctx.textBaseline = "middle";
        const lx = kind === "low" ? x1 - 6 : x1 + 6, ly = (top + bot) / 2;
        // a decade too narrow for the words (a phone): they sit on a patch of the background over the dashed slope
        const tw = Math.max(ctx.measureText("−20 dB").width, ctx.measureText("per decade").width);
        if (tw > (x1 - x0) / 2 - 10) {
          ctx.fillStyle = pal.bg;
          ctx.beginPath();
          ctx.roundRect(kind === "low" ? lx - tw - 4 : lx - 4, ly - 9, tw + 8, 32, 4);
          ctx.fill();
          ctx.fillStyle = pal.soft;
        }
        ctx.fillText("−20 dB", lx, (top + bot) / 2);
        ctx.fillText("per decade", lx, (top + bot) / 2 + 14);
      }
    }

    // the −3 dB point
    font(ctx, 12, 600);
    ctx.textBaseline = "bottom";
    if (fc >= F_LO && fc <= F_HI) {
      const x = xOf(c, fc), y = yOf(c, responseDb(fc, R(), C(), kind));
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = pal.electron;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, p.y1);
      ctx.stroke();
      ctx.setLineDash([]);
      dot(ctx, x, y, 6, pal.electron);
      const text = `−3 dB at ${hzText(fc)}`, w = ctx.measureText(text).width, right = x + 12 + w <= p.x1;
      ctx.fillStyle = pal.bg + "cc";
      ctx.fillRect(right ? x + 8 : x - 16 - w, y + 6, w + 8, 18);
      ctx.fillStyle = pal.text;
      ctx.textAlign = right ? "left" : "right";
      ctx.textBaseline = "top";
      ctx.fillText(text, right ? x + 12 : x - 12, y + 8);
    } else {
      ctx.fillStyle = pal.text;
      ctx.textAlign = fc < F_LO ? "left" : "right";
      ctx.fillText(`corner at ${hzText(fc)}, off the chart`, fc < F_LO ? p.x0 + 6 : p.x1 - 6, yOf(c, -3) - 6);
    }
  };

  const { c, redraw } = figureCanvas(f, "RC filter gain against frequency", (w) => (w < 520 ? w * 0.85 : w * 0.5), draw);
  legendItem(f, pal.main, "line", "gain of the filter");
  legendItem(f, pal.electron, "dot", "corner: −3 dB");
  legendItem(f, pal.soft, "dash", "slope it tends to: −20 dB per decade");

  const read = () => {
    const fc = corner(R(), C());
    setReadout(f, [["filter", kind === "low" ? "low-pass" : "high-pass"], ["corner f = 1/(2πRC)", hzText(fc)], ["R", si(R(), "Ω")], ["C", si(C(), "F")], ["at the corner", `${responseDb(fc, R(), C(), kind).toFixed(2)} dB`]]);
    c.canvas.setAttribute("aria-label", `${kind === "low" ? "Low" : "High"}-pass RC filter, R ${si(R(), "ohms")}, C ${si(C(), "farads")}: the corner is at ${hzText(fc)}, where the gain is 3 dB down.`);
  };

  // hear it: built on the first tap, never before
  let audio: { ctx: AudioContext; src: AudioBufferSourceNode; filter: IIRFilterNode; out: GainNode } | undefined;
  const filterFor = (ctx: AudioContext) => { const k = rcIir(corner(R(), C()), ctx.sampleRate, kind); return ctx.createIIRFilter(k.feedforward, k.feedback); };
  const retune = () => {
    if (!audio) return;
    const next = filterFor(audio.ctx);
    audio.src.disconnect();
    audio.filter.disconnect();
    audio.src.connect(next).connect(audio.out);
    audio.filter = next;
  };
  const update = () => { read(); redraw(); retune(); };

  slider(f, { label: "R", min: 0, max: RS.length - 1, step: 1, value: ri, show: (i) => si(RS[i]!, "Ω"), onInput: (i) => { ri = i; update(); } });
  slider(f, { label: "C", min: 0, max: CS.length - 1, step: 1, value: ci, show: (i) => si(CS[i]!, "F"), onInput: (i) => { ci = i; update(); } });
  choice(f, "Filter", [{ id: "low", words: "Low-pass" }, { id: "high", words: "High-pass" }] as const, kind, (k) => { kind = k; update(); });

  const row = document.createElement("div"), hear = document.createElement("button"), note = document.createElement("p");
  row.className = "lf-seg";
  note.className = "lf-note";
  note.textContent = "Noise through the same filter. Turn your volume down first.";
  hear.type = "button";
  const label = () => { hear.innerHTML = audio ? `${svg(STOP)}Stop` : `${svg(SPEAKER)}Hear it`; hear.setAttribute("aria-pressed", String(!!audio)); };
  const stop = () => {
    if (!audio) return;
    const a = audio;
    audio = undefined;
    try { a.src.stop(); } catch { /* not started */ }
    void a.ctx.close();
    label();
  };
  const start = () => {
    if (typeof AudioContext === "undefined") { note.textContent = "This browser has no Web Audio."; return; }
    const ctx = new AudioContext(), buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), out = ctx.createGain(), filter = filterFor(ctx);
    src.buffer = buf;
    src.loop = true;
    out.gain.value = 0.12;
    src.connect(filter).connect(out).connect(ctx.destination);
    src.start();
    audio = { ctx, src, filter, out };
    label();
  };
  const tap = () => (audio ? stop() : start());
  hear.addEventListener("click", tap);
  f.onDispose(() => { hear.removeEventListener("click", tap); stop(); });
  label();
  row.append(hear, note);
  f.controls.append(row);

  update();
  return f.dispose;
}
