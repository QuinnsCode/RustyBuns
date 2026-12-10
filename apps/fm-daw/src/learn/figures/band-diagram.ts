// Figure `band-diagram` (#7381): electron energy bands, two ways.
//  - "materials": a metal, a semiconductor and an insulator side by side. The metal's bands overlap with no gap; the
//    semiconductor's gap is 1.12 eV (silicon) or 0.66 eV (germanium), small enough that heat lifts a few electrons
//    over it; the insulator's (diamond) is about 5.5 eV, which almost none cross.
//  - "junction": a silicon PN junction's bands along the device as the bias moves (−2 V to +0.65 V). The conduction and
//    valence band edges bend across the depletion region; the barrier an electron must climb is q(Vbi − V), lower under
//    forward bias and higher under reverse. With no bias there is one flat Fermi level; under bias it splits into the
//    electrons' and the holes' quasi-Fermi levels, qV apart. Electrons (teal dots) sit at the N side's conduction band
//    and holes (gold rings) at the P side's valence band; how often one gets over is Boltzmann's factor (figure-maths.ts,
//    `crossChance`), so they only start to pour across once the barrier is low.
//
// Presets, so two lessons can start it differently, as data attributes on the element or in the options object:
//   <div data-mode="junction" data-bias="0.4"></div>           // or mount(el, { still, mode: "junction", bias: 0.4 })
//   mode: materials | junction (default materials); bias: volts, −2 to 0.65 (default 0); semi: si | ge (default si)
import { mulberry32 } from "@rustybuns/util";
import { bandsAt, barrier, builtIn, crossChance, depletionWidth, GAPS, SI_JUNCTION } from "./figure-maths.ts";
import { axisNames, choice, dataNumber, dataPick, dot, figureCanvas, figureFrame, font, frameLoop, gridX, gridY, legendItem, palette, plotArea, ring, setReadout, slider, type Canvas } from "./figure-ui.ts";

const MODES = ["materials", "junction"] as const;
type Mode = (typeof MODES)[number];
const SEMIS = ["si", "ge"] as const;
type Semi = (typeof SEMIS)[number];
const B_LO = -2, B_HI = 0.65, X_LO = -6, X_HI = 6, E_LO = -1.7, E_HI = 3.1, M_LO = -2.2, M_HI = 7.6;
const J = SI_JUNCTION;

export interface BandPreset { mode?: Mode; bias?: number; semi?: Semi }

interface Carrier { x: number; lift: number; crossing: boolean; fade: number; hole: boolean }

export function mount(el: HTMLElement, opts: { still: boolean } & BandPreset): () => void {
  let mode: Mode = opts.mode ?? dataPick(el, "mode", MODES) ?? "materials";
  let bias = opts.bias ?? dataNumber(el, "bias", B_LO, B_HI) ?? 0;
  let semi: Semi = opts.semi ?? dataPick(el, "semi", SEMIS) ?? "si";
  const pal = palette(), rnd = mulberry32(7381);
  const f = figureFrame(el, "Energy bands");

  // ---- the junction's carriers
  const half = () => depletionWidth(J, bias) / 2;
  const spawn = (hole: boolean, anywhere: boolean): Carrier => {
    const h = half(), x = anywhere ? (hole ? h + 0.3 + rnd() * (X_HI - h - 0.5) : X_LO + 0.2 + rnd() * (-h - 0.5 - X_LO)) : hole ? X_HI - 0.2 : X_LO + 0.2;
    return { x, lift: 0.03 + rnd() * 0.12, crossing: false, fade: 1, hole };
  };
  const carriers: Carrier[] = [...Array.from({ length: 12 }, () => spawn(false, true)), ...Array.from({ length: 12 }, () => spawn(true, true))];
  if (opts.still) {
    // one frame: when the barrier is low, show some carriers part way over
    const share = crossChance(J, bias);
    carriers.forEach((c, i) => { if (share > 0.05 && i % 12 < 3) { c.crossing = true; c.x = (c.hole ? -1 : 1) * (half() * (i % 12 - 1)); } });
  }
  const tick = (dt: number) => {
    if (mode !== "junction") return;
    const h = half(), share = crossChance(J, bias);
    for (const c of carriers) {
      const home = c.hole ? 1 : -1;
      if (c.crossing) {
        c.x -= home * dt * 2.2;
        if (c.hole ? c.x < -h - 1.5 : c.x > h + 1.5) c.fade -= dt * 1.6; // across: it recombines
        if (c.fade <= 0) Object.assign(c, spawn(c.hole, false));
        continue;
      }
      c.x += (rnd() - 0.5) * dt * 3;
      const lo = c.hole ? h : X_LO + 0.1, hi = c.hole ? X_HI - 0.1 : -h;
      c.x = Math.min(hi, Math.max(lo, c.x));
      // at the edge of the region, it tries the barrier
      if (Math.abs(c.x - (c.hole ? lo : hi)) < 0.6 && rnd() < share * dt * 3) c.crossing = true;
    }
    redraw();
  };

  const drawJunction = (c: Canvas) => {
    const { ctx } = c, p = plotArea(c), h = half(), vbi = builtIn(J);
    const X = (x: number) => p.x0 + ((x - X_LO) / (X_HI - X_LO)) * (p.x1 - p.x0);
    const Y = (e: number) => p.y1 - ((e - E_LO) / (E_HI - E_LO)) * (p.y1 - p.y0);
    for (let x = -6; x <= 6; x += 2) gridX(c, p, pal, X(x), `${x}`, x === 0);
    for (let e = -1.5; e <= 3; e += 0.5) gridY(c, p, pal, Y(e), Number.isInteger(e) ? `${e}` : "", false);
    axisNames(c, p, pal, "position along the diode (µm)", "electron energy (eV)");
    // the depletion region
    ctx.fillStyle = pal.text + "12";
    ctx.fillRect(X(-h), p.y0, X(h) - X(-h), p.y1 - p.y0);
    font(ctx, 11, 600);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("depletion", (X(-h) + X(h)) / 2, p.y0 + 4);
    font(ctx, 18, 700);
    ctx.fillStyle = pal.electron;
    ctx.fillText("N", X(-4.5), p.y0 + 4);
    ctx.fillStyle = pal.hole;
    ctx.fillText("P", X(4.5), p.y0 + 4);

    const pts = Array.from({ length: 241 }, (_, i) => X_LO + (i / 240) * (X_HI - X_LO)), b = pts.map((x) => bandsAt(J, bias, x));
    const path = (k: "ec" | "ev" | "efn" | "efp") => { ctx.beginPath(); pts.forEach((x, i) => (i ? ctx.lineTo(X(x), Y(b[i]![k])) : ctx.moveTo(X(x), Y(b[i]![k])))); };
    // the valence band, full of electrons, faintly filled
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);
    ctx.clip();
    path("ev");
    ctx.lineTo(X(X_HI), p.y1);
    ctx.lineTo(X(X_LO), p.y1);
    ctx.closePath();
    ctx.fillStyle = pal.electron + "22";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = pal.text;
    path("ec");
    ctx.stroke();
    path("ev");
    ctx.stroke();
    // the Fermi level, or the two quasi-Fermi levels
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    const split = Math.abs(bias) > 0.005;
    ctx.strokeStyle = pal.electron;
    path("efn");
    ctx.stroke();
    if (split) { ctx.strokeStyle = pal.hole; path("efp"); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.restore();

    font(ctx, 11, 600);
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = pal.text;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("Ec", X(X_HI) - 4, Y(b[b.length - 1]!.ec) + 3);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Ev", X(X_LO) + 4, Y(b[0]!.ev) + 3);
    ctx.textBaseline = "bottom";
    ctx.fillStyle = pal.electron;
    ctx.textBaseline = "top";
    ctx.fillText(split ? "EFn" : "EF", X(X_LO) + 4, Y(b[0]!.efn) + 2);
    ctx.textBaseline = "bottom";
    if (split) { ctx.fillStyle = pal.hole; ctx.textAlign = "right"; ctx.fillText("EFp", X(X_HI) - 4, Y(b[b.length - 1]!.efp) - 2); }

    // the barrier: from the N side's conduction band up to the P side's
    const bx = X(Math.min(h + 1.2, X_HI - 0.8)), top = Y(b[b.length - 1]!.ec), base = Y(0);
    ctx.strokeStyle = pal.main;
    ctx.fillStyle = pal.main;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(X(-h), base);
    ctx.lineTo(bx + 6, base);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(bx, base);
    ctx.lineTo(bx, top);
    ctx.stroke();
    for (const [y, s] of [[base, 1], [top, -1]] as const) { ctx.beginPath(); ctx.moveTo(bx, y); ctx.lineTo(bx - 4, y + s * 7); ctx.lineTo(bx + 4, y + s * 7); ctx.fill(); }
    font(ctx, 12, 600);
    // its size, above the arrow, kept inside the plot
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const lab = `q(Vbi − V) = ${barrier(vbi, bias).toFixed(2)} eV`, lw = ctx.measureText(lab).width;
    // under a big reverse bias the arrow's top reaches the N / depletion / P row: the label goes under that row, left
    // of the arrow, so it never sits on those words
    const under = p.y0 + 34, high = top - 16 < under;
    const lx = Math.min(Math.max(high ? bx - lw - 10 : bx - lw / 2, p.x0 + 4), p.x1 - lw - 4), ly = high ? under : top - 16;
    ctx.fillStyle = pal.bg + "cc";
    ctx.fillRect(lx - 3, ly - 9, lw + 6, 18);
    ctx.fillStyle = pal.main;
    ctx.fillText(lab, lx, ly);

    // carriers
    for (const k of carriers) {
      const e = bandsAt(J, bias, k.x), y = k.hole ? Y(e.ev - k.lift) : Y(e.ec + k.lift), x = X(k.x);
      if (x < p.x0 || x > p.x1) continue;
      ctx.globalAlpha = Math.max(0, k.fade);
      if (k.hole) ring(ctx, x, y, 4, pal.hole); else dot(ctx, x, y, 4.5, pal.electron);
    }
    ctx.globalAlpha = 1;
  };

  const drawMaterials = (c: Canvas) => {
    const { ctx } = c, p = plotArea(c, { l: 44, r: 8, t: 34, b: 30 }), col = (p.x1 - p.x0) / 3, narrow = c.w < 520;
    const Y = (e: number) => p.y1 - ((e - M_LO) / (M_HI - M_LO)) * (p.y1 - p.y0);
    for (let e = -2; e <= 7; e += 1) gridY(c, p, pal, Y(e), `${e}`, e === 0);
    axisNames(c, p, pal, "", "electron energy (eV)");
    const gap = semi === "si" ? GAPS.si : GAPS.ge;
    const columns = [
      { title: "Metal", sub: "copper", gap: -1, fill: 0.55 },
      { title: "Semiconductor", sub: semi === "si" ? "silicon" : "germanium", gap, fill: 1 },
      { title: "Insulator", sub: "diamond", gap: GAPS.diamond, fill: 1 },
    ];
    columns.forEach((m, i) => {
      const x0 = p.x0 + i * col + (narrow ? 6 : 16), x1 = p.x0 + (i + 1) * col - (narrow ? 6 : 16), w = x1 - x0;
      font(ctx, narrow ? 12 : 14, 700);
      ctx.fillStyle = pal.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(narrow && m.title === "Semiconductor" ? "Semicond." : m.title, (x0 + x1) / 2, p.y0 - 16);
      font(ctx, 11);
      ctx.fillStyle = pal.soft;
      ctx.fillText(m.sub, (x0 + x1) / 2, p.y0 - 3);
      const vTop = 0, cBot = m.gap, band = (lo: number, hi: number, full: number) => {
        // a band: filled with electrons up to `full` of its height
        const yLo = Y(lo), yHi = Y(hi), yFull = Y(lo + (hi - lo) * full);
        ctx.fillStyle = pal.electron + "55";
        ctx.fillRect(x0, yFull, w, yLo - yFull);
        ctx.strokeStyle = pal.text + "aa";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x0 + 0.5, yHi + 0.5, w - 1, yLo - yHi - 1);
      };
      if (m.gap < 0) {
        // one wide band, the valence and conduction bands overlapping, part full
        band(-2, 3, 0.5);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = pal.electron;
        ctx.beginPath();
        ctx.moveTo(x0 - 4, Y(0.5));
        ctx.lineTo(x1 + 4, Y(0.5));
        ctx.stroke();
        ctx.setLineDash([]);
        font(ctx, 11, 600);
        ctx.fillStyle = pal.electron;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText("EF", (x0 + x1) / 2, Y(0.5) - 3);
        ctx.fillStyle = pal.soft;
        ctx.textBaseline = "top";
        ctx.fillText("no gap", (x0 + x1) / 2, Y(3) + 4);
        return;
      }
      band(-2, vTop, 1);
      band(cBot, cBot + 1.4, 0);
      // the gap, with its size
      const gx = x0 + w * 0.5;
      ctx.strokeStyle = pal.main;
      ctx.fillStyle = pal.main;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, Y(vTop));
      ctx.lineTo(gx, Y(cBot));
      ctx.stroke();
      for (const [y, s] of [[Y(vTop), -1], [Y(cBot), 1]] as const) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx - 4, y + s * 7); ctx.lineTo(gx + 4, y + s * 7); ctx.fill(); }
      font(ctx, narrow ? 11 : 12, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const t = `${m.gap === GAPS.diamond ? "≈ " : ""}${m.gap} eV`, ty = Y(cBot / 2), tw = ctx.measureText(t).width;
      ctx.fillStyle = pal.bg;
      ctx.fillRect(gx - tw / 2 - 4, ty - 9, tw + 8, 18);
      ctx.fillStyle = pal.main;
      ctx.fillText(t, gx, ty);
      // heat lifts a few over a small gap: an electron up, a hole left behind
      if (m.gap < 2) for (let k = 0; k < 3; k++) {
        const ex = x0 + w * (0.18 + k * 0.32);
        dot(ctx, ex, Y(cBot + 0.25), 4, pal.electron);
        ring(ctx, ex, Y(vTop - 0.25), 3.5, pal.hole);
      }
      if (i === 1 && !narrow) {
        font(ctx, 11);
        ctx.fillStyle = pal.soft;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText("conduction band", x0 + 4, Y(cBot + 1.4) - 3);
        ctx.textBaseline = "top";
        ctx.fillText("valence band", x0 + 4, Y(-2) + 3);
      }
    });
  };

  const draw = (c: Canvas) => {
    c.ctx.fillStyle = pal.bg;
    c.ctx.fillRect(0, 0, c.w, c.h);
    if (mode === "junction") drawJunction(c); else drawMaterials(c);
  };
  const { c, redraw } = figureCanvas(f, "Energy band diagram", (w) => (w < 520 ? w * 0.95 : w * 0.56), draw);

  const fill = () => {
    f.legend.replaceChildren();
    if (mode === "junction") {
      legendItem(f, pal.text, "line", "band edges Ec, Ev");
      legendItem(f, pal.electron, "dash", "electrons' Fermi level");
      legendItem(f, pal.hole, "dash", "holes' Fermi level");
      legendItem(f, pal.electron, "dot", "electron");
      legendItem(f, pal.hole, "ring", "hole");
      legendItem(f, pal.main, "line", "barrier");
    } else {
      legendItem(f, pal.electron + "88", "band", "states full of electrons");
      legendItem(f, pal.text + "aa", "box", "empty states");
      legendItem(f, pal.main, "line", "band gap");
      legendItem(f, pal.electron, "dot", "electron");
      legendItem(f, pal.hole, "ring", "hole");
    }
  };
  const read = () => {
    if (mode === "junction") {
      const vbi = builtIn(J);
      setReadout(f, [["bias V", `${bias >= 0 ? "+" : ""}${bias.toFixed(2)} V`], ["barrier q(Vbi − V)", `${barrier(vbi, bias).toFixed(2)} eV`], ["EFn − EFp = qV", `${bias.toFixed(2)} eV`], ["depletion W", `${depletionWidth(J, bias).toFixed(2)} µm`]]);
      c.canvas.setAttribute("aria-label", `A silicon PN junction at ${bias.toFixed(2)} volts: the barrier is ${barrier(vbi, bias).toFixed(2)} electron volts and the depletion region ${depletionWidth(J, bias).toFixed(2)} micrometres wide.`);
    } else {
      setReadout(f, [["metal", "no gap"], [semi === "si" ? "silicon" : "germanium", `Eg = ${semi === "si" ? GAPS.si : GAPS.ge} eV`], ["diamond", `Eg ≈ ${GAPS.diamond} eV`]]);
      c.canvas.setAttribute("aria-label", `Bands of a metal (no gap), ${semi === "si" ? "silicon (gap 1.12" : "germanium (gap 0.66"} electron volts) and diamond (gap about 5.5 electron volts).`);
    }
  };

  choice(f, "Show", [{ id: "materials", words: "Three materials" }, { id: "junction", words: "PN junction" }] as const, mode, (m) => { mode = m; show(); });
  const semiRow = choice(f, "Semiconductor", [{ id: "si", words: "Silicon" }, { id: "ge", words: "Germanium" }] as const, semi, (s) => { semi = s; read(); redraw(); });
  const biasInput = slider(f, { label: "Bias", min: B_LO, max: B_HI, step: 0.01, value: bias, show: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)} V`, onInput: (v) => { bias = v; read(); redraw(); } });
  const show = () => {
    if (biasInput.parentElement) biasInput.parentElement.hidden = mode !== "junction";
    semiRow.hidden = mode === "junction";
    fill();
    read();
    redraw();
  };
  frameLoop(f, opts.still, tick);
  show();
  return f.dispose;
}
