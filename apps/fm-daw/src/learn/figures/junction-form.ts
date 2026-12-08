// Figure `junction-form` (#7359): an N block and a P block slide together. Their free electrons and holes spread
// across (diffusion), meet and cancel, and leave the fixed ions behind: + donors on the N side, − acceptors on the P
// side. Those bare ions make a field that pushes the carriers back (drift), so the bare band, the depletion region,
// grows and then holds. Under the blocks, the field across the junction. The Doping slider sets N_A = N_D: the readout
// gives that junction's real Vbi and W from the formulas, and the toy (physics-b-maths.ts `junctionSim`) packs more
// charge into each slice, so its band comes out narrower too. The picture is a toy, not to scale: about 90 dots a side
// stand for some 10¹⁰ dopants in a real junction this size.
//
// Preset: data-doping="3e15" on the element, or mount(el, { still, doping: 3e15 }): per cm³, 3.2e15 to 3.2e16.
import { bareBand, builtInVoltage, depletionWidthUm, junctionSim, stepJunction, toyField, type JunctionSim } from "./physics-b-maths.ts";
import { dataNumber, dot, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, ring, setReadout, slider, type Canvas } from "./figure-ui.ts";

const LOG_LO = 15.5, LOG_HI = 16.5, PER_SIDE = 90, SLIDE = 1.4, SPEED = 2, STILL_AT = 20;

// lucide (ISC): rotate-ccw
const AGAIN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';

const SUP: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
/** 3.2e15 as "3.2 × 10¹⁵". */
export const pow10 = (x: number, digits = 2): string => {
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  return `${Number(m.toPrecision(digits))} × 10${[...String(e)].map((c) => SUP[c] ?? c).join("")}`;
};

export interface FormPreset { doping?: number }

export function mount(el: HTMLElement, opts: { still: boolean } & FormPreset): () => void {
  let doping = opts.doping ?? dataNumber(el, "doping", 10 ** LOG_LO, 10 ** LOG_HI) ?? 1e16;
  const pal = palette();
  const f = figureFrame(el, "An N block and a P block meet and make a depletion region");
  let sim: JunctionSim = junctionSim(PER_SIDE, 7, toyField(doping));
  let slide = 0; // seconds of the slide-in so far
  let flashes: { x: number; y: number; age: number }[] = [];

  const layout = (c: Canvas) => {
    const pad = 14, top = 30, fieldH = Math.max(46, c.h * 0.17), bottom = 26;
    const boxH = c.h - top - fieldH - bottom - 12;
    return { x0: pad, x1: c.w - pad, y0: top, y1: top + boxH, f0: top + boxH + 12, f1: top + boxH + 12 + fieldH };
  };

  const draw = (c: Canvas) => {
    const { ctx } = c, L = layout(c), bw = L.x1 - L.x0, bh = L.y1 - L.y0;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, c.w, c.h);
    // before they touch, each block is pushed out to its side
    const gap = slide < SLIDE ? (1 - slide / SLIDE) ** 2 * 0.22 : 0;
    const X = (x: number) => L.x0 + (x < 0.5 ? x * (1 - gap) : 0.5 + gap * 0.5 + (x - 0.5) * (1 - gap)) * bw;
    const Y = (y: number) => L.y0 + y * bh;
    const half = (0.5 - gap / 2) * bw;
    ctx.fillStyle = pal.electron + "1c";
    ctx.fillRect(L.x0, L.y0, half, bh);
    ctx.fillStyle = pal.hole + "1c";
    ctx.fillRect(L.x1 - half, L.y0, half, bh);
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(L.x0 + 0.5, L.y0 + 0.5, half - 1, bh - 1);
    ctx.strokeRect(L.x1 - half + 0.5, L.y0 + 0.5, half - 1, bh - 1);
    font(ctx, 13, 700);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = pal.electron;
    ctx.fillText("N type", L.x0 + 2, L.y0 - 10);
    ctx.textAlign = "right";
    ctx.fillStyle = pal.hole;
    ctx.fillText("P type", L.x1 - 2, L.y0 - 10);

    const touching = gap === 0, band = bareBand(sim);
    if (touching && band.to - band.from > 0.005) {
      const a = X(band.from), b = X(band.to);
      ctx.fillStyle = pal.text + "14";
      ctx.fillRect(a, L.y0, b - a, bh);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = pal.soft;
      ctx.beginPath();
      ctx.moveTo(a, L.y0); ctx.lineTo(a, L.y1); ctx.moveTo(b, L.y0); ctx.lineTo(b, L.y1);
      ctx.stroke();
      ctx.setLineDash([]);
      font(ctx, 12, 600);
      ctx.textAlign = "center";
      ctx.fillStyle = pal.text;
      ctx.fillText("depletion region", (a + b) / 2, L.y0 - 10);
    }
    const s = Math.max(3, Math.min(5, bw / 150));
    ctx.lineWidth = 1.6;
    for (const d of sim.donors) { // + : a fixed donor ion
      const x = X(d.x), y = Y(d.y);
      ctx.strokeStyle = pal.hole;
      ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.moveTo(x, y - s); ctx.lineTo(x, y + s); ctx.stroke();
    }
    for (const a of sim.acceptors) { // − : a fixed acceptor ion
      const x = X(a.x), y = Y(a.y);
      ctx.strokeStyle = pal.electron;
      ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.stroke();
    }
    for (const e of sim.electrons) if (e.alive) dot(ctx, X(e.x), Y(e.y), s * 0.75, pal.electron);
    for (const h of sim.holes) if (h.alive) ring(ctx, X(h.x), Y(h.y), s * 0.75, pal.hole);
    for (const fl of flashes) {
      ctx.globalAlpha = Math.max(0, 1 - fl.age / 0.6);
      ring(ctx, X(fl.x), Y(fl.y), s + fl.age * 22, pal.text);
    }
    ctx.globalAlpha = 1;

    // the field strip: E(x) from the bare charge, N to P counted positive
    const fy = L.f1, fh = L.f1 - L.f0;
    ctx.strokeStyle = pal.line;
    ctx.beginPath(); ctx.moveTo(L.x0, fy + 0.5); ctx.lineTo(L.x1, fy + 0.5); ctx.stroke();
    let peak = 0;
    for (const e of sim.field) peak = Math.max(peak, e);
    const scale = (fh - 14) / Math.max(peak, 0.25 * toyField(3.2e16));
    ctx.fillStyle = pal.soft + "44";
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(0), fy);
    sim.field.forEach((e, i) => ctx.lineTo(X((i + 0.5) / sim.field.length), fy - Math.max(0, touching ? e : 0) * scale));
    ctx.lineTo(X(1), fy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    font(ctx, 11, 600);
    ctx.textAlign = "left";
    ctx.fillStyle = pal.soft;
    ctx.fillText("field E, pointing N → P", L.x0 + 2, L.f0 + 10);
    if (touching && peak > 0) {
      // an arrow for the field's direction in the middle of the band
      const ax = X(0.5), ay = fy - peak * scale - 8;
      ctx.strokeStyle = pal.text;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(ax - 14, ay); ctx.lineTo(ax + 14, ay); ctx.lineTo(ax + 9, ay - 4); ctx.moveTo(ax + 14, ay); ctx.lineTo(ax + 9, ay + 4); ctx.stroke();
    }
    font(ctx, 11);
    ctx.textAlign = "center";
    ctx.fillStyle = pal.soft;
    ctx.fillText("position across the junction (a toy picture, not to scale)", c.w / 2, c.h - 8);
  };

  const { c, redraw } = figureCanvas(f, "N-type and P-type silicon meeting: carriers cross, cancel and leave fixed ions behind", (w) => Math.round(w < 520 ? w * 0.92 : w * 0.52), draw);

  legendItem(f, pal.electron, "dot", "free electron");
  legendItem(f, pal.hole, "ring", "hole");
  legendItem(f, pal.hole, "plus", "donor ion (+), fixed");
  legendItem(f, pal.electron, "minus", "acceptor ion (−), fixed");
  legendItem(f, pal.soft, "band", "field E");

  const read = () => {
    const vbi = builtInVoltage(doping, doping), w = depletionWidthUm(doping, doping, 0), band = bareBand(sim);
    setReadout(f, [
      ["N_A = N_D", `${pow10(doping)} per cm³`],
      ["Vbi", `${vbi.toFixed(3)} V`],
      ["W (real junction)", `${w.toFixed(2)} µm`],
      ["pairs cancelled", `${sim.cancelled}`],
      ["toy band", `${Math.round((band.to - band.from) * 100)}% of the box`],
    ]);
    c.canvas.setAttribute("aria-label", `N and P silicon doped ${pow10(doping)} per cubic centimetre: ${sim.cancelled} electron-hole pairs have cancelled; the real junction's built-in voltage is ${vbi.toFixed(2)} volts and its depletion region ${w.toFixed(2)} micrometres wide.`);
  };
  const restart = () => {
    sim = junctionSim(PER_SIDE, 7, toyField(doping));
    slide = 0;
    flashes = [];
  };
  const settle = () => { // the still: jump to where the band has stopped growing
    slide = SLIDE;
    for (let i = 0; i < STILL_AT * 60; i++) stepJunction(sim, 1 / 60);
    flashes = [];
  };

  slider(f, {
    label: "Doping", min: LOG_LO, max: LOG_HI, step: 0.05, value: Math.log10(doping),
    show: (v) => `${pow10(10 ** v)} /cm³`,
    onInput: (v) => { doping = 10 ** v; restart(); if (opts.still) settle(); read(); redraw(); },
  });
  const again = document.createElement("button");
  again.type = "button";
  again.innerHTML = `${AGAIN}Slide them together again`;
  const onAgain = () => { restart(); if (opts.still) settle(); read(); redraw(); };
  again.addEventListener("click", onAgain);
  f.onDispose(() => again.removeEventListener("click", onAgain));
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Higher doping packs more bare charge into each slice, so a thinner band makes a field strong enough to stop the flow.";
  f.controls.append(again, note);

  if (opts.still) settle();
  read();
  redraw();
  let since = 0;
  frameLoop(f, opts.still, (dt) => {
    if (slide < SLIDE) slide = Math.min(SLIDE, slide + dt);
    else {
      for (let i = 0; i < SPEED; i++) {
        stepJunction(sim, 1 / 60);
        for (const p of sim.flashes) flashes.push({ ...p, age: 0 });
      }
    }
    for (const fl of flashes) fl.age += dt;
    flashes = flashes.filter((fl) => fl.age < 0.6);
    since += dt;
    if (since > 0.25) { since = 0; read(); }
    redraw();
  });
  return f.dispose;
}
