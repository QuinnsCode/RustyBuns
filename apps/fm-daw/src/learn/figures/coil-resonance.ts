// Figure `coil-resonance` (#7358). "A coil": a coil in a loop with a resistor and a switch that turns 9 V on and off.
// Its magnetic field (rings round the turns) grows while the current climbs, i = V/R·(1 − exp(−tR/L)), and
// collapses when the switch lets go; the coil's own voltage v = L·di/dt is drawn as an arrow that is biggest just
// after each switch, the push back against the change. Under it, the current and the coil's voltage against time.
// The picture runs at one L/R each second. "Pickup and cable": a 2.5 H pickup with 7 kΩ of wire, the guitar cable's
// capacitance (Q Amp's board plan: 100 pF a metre plus 150 pF) and the amp's input, drawn as the share of the
// pickup's voltage that reaches the amp from 100 Hz to 20 kHz. Lengthen the cable and the peak slides down; a 10 kΩ
// input takes the peak away and the highs with it.
//
// Presets, as data attributes on the element: data-mode="coil|pickup", data-metres (cable, 1 to 10), data-load="1M|10k".
import { cableFarads, PICKUP, pickupGain, pickupPeak, reactanceL, resonance } from "./circuit-maths.ts";
import { si } from "./figure-maths.ts";
import { choice, dataNumber, dataPick, dot, figureCanvas, figureFrame, font, frameLoop, gridX, gridY, legendItem, note, palette, ring, setReadout, slider, type Canvas } from "./figure-ui.ts";

const MODES = ["coil", "pickup"] as const;
type Mode = (typeof MODES)[number];
const LOADS = ["1M", "10k"] as const;
type Load = (typeof LOADS)[number];
const LOAD_OHMS: Record<Load, number> = { "1M": 1e6, "10k": 1e4 };
const VOLTS = 9;
const F_LO = 100, F_HI = 20000, DB_LO = -30, DB_HI = 20;
const F_TICKS = [100, 200, 500, 1000, 2000, 5000, 10000, 20000];

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let mode: Mode = dataPick(el, "mode", MODES) ?? "coil";
  let metres = dataNumber(el, "metres", 1, 10) ?? 3.5;
  let load: Load = dataPick(el, "load", LOADS) ?? "1M";
  const pal = palette();
  const f = figureFrame(el, "A coil's field and its push back, and a pickup's resonance with its cable");
  // the coil view's clock, in L/R: 0 to 5 switched on, 5 to 10 off
  let clock = opts.still ? 0.6 : 0, sweep = 0;
  /** How far the electrons have gone round the turns, radians: the current, added up frame by frame. It never runs
   *  backwards, because the coil's current only grows and decays, it does not reverse. */
  let spin = 0;
  const phase = () => clock % 10;
  /** The current as a share of V/R, and the coil's voltage as a share of V (v = L·di/dt). */
  const coil = () => {
    const t = phase();
    if (t < 5) return { i: -Math.expm1(-t), v: Math.exp(-t) };
    const i5 = -Math.expm1(-5);
    return { i: i5 * Math.exp(-(t - 5)), v: -i5 * Math.exp(-(t - 5)) };
  };

  const { redraw } = figureCanvas(f, "A coil's field, or a pickup's response", (w) => Math.round(Math.min(520, Math.max(360, w * 0.72))), (c) => draw(c));

  function drawCoil(c: Canvas) {
    const { ctx } = c;
    const h = Math.round(c.h * 0.5), cx = c.w / 2, cy = h / 2 + 4, turns = 7, coilW = Math.min(240, c.w * 0.55), r = Math.min(30, h * 0.18);
    const s = coil();
    // the field: rings out from the coil, as many and as bright as the current is big
    const rings = Math.round(s.i * 5);
    for (let k = 1; k <= rings; k++) {
      ctx.strokeStyle = pal.text;
      ctx.globalAlpha = 0.25 + 0.12 * (5 - k);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.min(coilW / 2 + k * 16, c.w / 2 - 4), Math.min(r + k * 13, cy - 4), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // the turns
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 3;
    for (let k = 0; k < turns; k++) {
      const x = cx - coilW / 2 + ((k + 0.5) * coilW) / turns;
      ctx.beginPath();
      ctx.ellipse(x, cy, coilW / turns / 2.2, r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // the leads and the switch
    ctx.lineWidth = 2;
    ctx.strokeStyle = pal.soft;
    const by = h - 8, bx = c.w / 2;
    ctx.beginPath(); ctx.moveTo(cx - coilW / 2, cy); ctx.lineTo(24, cy); ctx.lineTo(24, by); ctx.lineTo(bx - 40, by);
    ctx.moveTo(bx + 40, by); ctx.lineTo(c.w - 24, by); ctx.lineTo(c.w - 24, cy); ctx.lineTo(cx + coilW / 2, cy); ctx.stroke();
    // the resistor on the left wire
    const ry = (cy + by) / 2;
    ctx.fillStyle = pal.panel;
    ctx.fillRect(16, ry - 16, 16, 32);
    ctx.strokeStyle = pal.text;
    ctx.strokeRect(16, ry - 16, 16, 32);
    font(ctx, 12, 600);
    ctx.fillStyle = pal.text;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("R", 38, ry);
    // the switch: a battery in the loop while on, a plain wire while off
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (phase() < 5) { ctx.moveTo(bx - 40, by); ctx.lineTo(bx - 4, by); ctx.moveTo(bx - 4, by - 12); ctx.lineTo(bx - 4, by + 12); ctx.moveTo(bx + 4, by - 6); ctx.lineTo(bx + 4, by + 6); ctx.moveTo(bx + 4, by); ctx.lineTo(bx + 40, by); }
    else { ctx.moveTo(bx - 40, by); ctx.lineTo(bx + 40, by); }
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const say = phase() < 5 ? `switched on: ${VOLTS} V through R` : "switched off: a wire in place of the battery";
    // too wide to stay clear of R and the side wires (a phone): the words before the colon go on a line of their own
    const cut = say.indexOf(": ");
    if (ctx.measureText(say).width > c.w - 2 * 52 && cut > 0) {
      ctx.fillText(say.slice(0, cut + 1), bx, by - 30);
      ctx.fillText(say.slice(cut + 2), bx, by - 14);
    } else ctx.fillText(say, bx, by - 14);
    // electrons along the turns, as fast as the current
    for (let k = 0; k < turns; k++) {
      const x = cx - coilW / 2 + ((k + 0.5) * coilW) / turns, a = -spin + k;
      dot(ctx, x + Math.cos(a) * (coilW / turns / 2.2), cy + Math.sin(a) * r, 3, pal.electron);
    }
    // the coil's push back: an arrow along it, its length v = L·di/dt
    const len = s.v * coilW * 0.5;
    if (Math.abs(len) > 2) {
      const y = cy - r - 14;
      ctx.strokeStyle = pal.hole;
      ctx.fillStyle = pal.hole;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx + len / 2, y); ctx.lineTo(cx - len / 2, y); ctx.stroke();
      const tip = cx - len / 2, dir = len > 0 ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(tip + dir * 9, y); ctx.lineTo(tip - dir * 1, y - 6); ctx.lineTo(tip - dir * 1, y + 6); ctx.closePath(); ctx.fill();
      ctx.textBaseline = "bottom";
      ctx.fillText("the coil pushes back", cx, y - 6);
    }
    // the graph: current and the coil's voltage against time
    const p = { x0: 50, x1: c.w - 14, y0: h + 14, y1: c.h - 34 };
    const X = (t: number) => p.x0 + (t / 10) * (p.x1 - p.x0), Y = (share: number) => (p.y0 + p.y1) / 2 - share * (p.y1 - p.y0) * 0.45;
    for (let k = 0; k <= 10; k += 5) gridX(c, p, pal, X(k), k === 0 ? "0" : k === 5 ? "5 L/R" : "");
    font(ctx, 11);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("10 L/R", p.x1, p.y1 + 5);
    gridY(c, p, pal, Y(0), "0", true);
    gridY(c, p, pal, Y(1), "max");
    gridY(c, p, pal, Y(-1), "−max");
    const curve = (fn: (t: number) => number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let n = 0; n <= 300; n++) {
        const t = (n / 300) * 10, y = Y(fn(t));
        if (n === 0) ctx.moveTo(X(t), y); else ctx.lineTo(X(t), y);
      }
      ctx.stroke();
    };
    const i5 = -Math.expm1(-5);
    curve((t) => (t < 5 ? -Math.expm1(-t) : i5 * Math.exp(-(t - 5))), pal.electron);
    curve((t) => (t < 5 ? Math.exp(-t) : -i5 * Math.exp(-(t - 5))), pal.hole);
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(phase()) + 0.5, p.y0); ctx.lineTo(X(phase()) + 0.5, p.y1); ctx.stroke();
    font(ctx, 12, 600);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("time (one L/R a second)", (p.x0 + p.x1) / 2, c.h - 6);
  }

  function drawPickup(c: Canvas) {
    const { ctx } = c;
    const p = { x0: 50, x1: c.w - 14, y0: 14, y1: c.h - 44 };
    const X = (hz: number) => p.x0 + (Math.log10(hz / F_LO) / Math.log10(F_HI / F_LO)) * (p.x1 - p.x0);
    const Y = (db: number) => p.y0 + ((DB_HI - Math.max(DB_LO, Math.min(DB_HI, db))) / (DB_HI - DB_LO)) * (p.y1 - p.y0);
    const narrow = c.w < 420;
    // a phone has room for one name a decade; the last one ends at the plot's edge instead of past the canvas
    for (const hz of F_TICKS) gridX(c, p, pal, X(hz), hz === F_HI || (narrow ? ![100, 1000, 10000].includes(hz) : hz === 200 || hz === 2000) ? "" : si(hz, "Hz", 2).replace(" ", ""));
    if (!narrow) {
      font(ctx, 11);
      ctx.fillStyle = pal.soft;
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText(si(F_HI, "Hz", 2).replace(" ", ""), p.x1, p.y1 + 5);
    }
    for (const db of [20, 10, 0, -10, -20, -30]) gridY(c, p, pal, Y(db), `${db} dB`, db === 0);
    const farads = cableFarads(metres), ohms = LOAD_OHMS[load];
    const curve = (lo: number, color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let n = 0; n <= 300; n++) {
        const hz = F_LO * (F_HI / F_LO) ** (n / 300), y = Y(20 * Math.log10(pickupGain(hz, farads, lo)));
        if (n === 0) ctx.moveTo(X(hz), y); else ctx.lineTo(X(hz), y);
      }
      ctx.stroke();
    };
    // the other load, faint, so the two can be compared
    const other: Load = load === "1M" ? "10k" : "1M";
    curve(LOAD_OHMS[other], pal.line, 2);
    curve(ohms, pal.hole, 3);
    font(ctx, 11, 600);
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    for (const [l, color] of [[other, pal.soft], [load, pal.hole]] as const) {
      ctx.fillStyle = color;
      ctx.fillText(`into ${l === "1M" ? "1 MΩ" : "10 kΩ"}`, X(130), Y(20 * Math.log10(pickupGain(130, farads, LOAD_OHMS[l]))) - 4);
    }
    // the resonance f₀ = 1/(2π√(LC)), and the peak the curve really has
    const f0 = resonance(PICKUP.henries, farads), pk = pickupPeak(farads, ohms);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.electron;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(X(f0), p.y0); ctx.lineTo(X(f0), p.y1); ctx.stroke();
    ctx.setLineDash([]);
    font(ctx, 12, 600);
    ctx.fillStyle = pal.electron;
    ctx.textAlign = X(f0) > (p.x0 + p.x1) / 2 ? "right" : "left";
    ctx.textBaseline = "top";
    ctx.fillText(`f₀ = ${si(f0, "Hz")}`, X(f0) + (ctx.textAlign === "right" ? -6 : 6), p.y0 + 2);
    if (load === "1M") ring(ctx, X(pk.hz), Y(20 * Math.log10(pk.gain)), 5, pal.text);
    // a dot sweeping along the curve: the share that gets through at each pitch
    const hz = F_LO * (F_HI / F_LO) ** ((Math.sin(sweep * 0.6) + 1) / 2);
    dot(ctx, X(hz), Y(20 * Math.log10(pickupGain(hz, farads, ohms))), 5, pal.hole);
    font(ctx, 12, 600);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("frequency (log scale)", (p.x0 + p.x1) / 2, c.h - 6);
  }

  function draw(c: Canvas) {
    if (mode === "coil") drawCoil(c); else drawPickup(c);
  }

  const show = () => {
    if (mode === "coil") {
      const s = coil();
      setReadout(f, [["current", `${Math.round(s.i * 100)} % of V/R`], ["coil's voltage L·di/dt", `${(s.v * VOLTS).toFixed(1)} V`]]);
      return;
    }
    const farads = cableFarads(metres), f0 = resonance(PICKUP.henries, farads), pk = pickupPeak(farads, LOAD_OHMS[load]);
    setReadout(f, [
      ["cable C", si(farads, "F")],
      ["f₀ = 1/(2π√(LC))", si(f0, "Hz")],
      ["X_L at 3 kHz", si(reactanceL(3000, PICKUP.henries), "Ω")],
      load === "1M" ? ["peak", `${si(pk.hz, "Hz")}, +${(20 * Math.log10(pk.gain)).toFixed(1)} dB`] : ["at 3 kHz", `${(20 * Math.log10(pickupGain(3000, farads, LOAD_OHMS[load]))).toFixed(1)} dB`],
    ]);
  };

  legendItem(f, pal.electron, "dot", "electrons (negative)");
  legendItem(f, pal.text, "ring", "magnetic field");
  legendItem(f, pal.electron, "line", "current");
  legendItem(f, pal.hole, "line", "coil's voltage, or the share that reaches the amp");
  choice(f, "View", [{ id: "coil", words: "A coil" }, { id: "pickup", words: "Pickup and cable" }], mode, (m) => { mode = m; pickupOnly(); show(); redraw(); });
  const metresInput = slider(f, { label: "Cable", min: 1, max: 10, step: 0.5, value: metres, show: (m) => `${m} m`, onInput: (m) => { metres = m; show(); redraw(); } });
  const loadRow = choice(f, "Amp input", [{ id: "1M", words: "1 MΩ" }, { id: "10k", words: "10 kΩ" }], load, (l) => { load = l; show(); redraw(); });
  const pickupNote = note(f, "The pickup here is 2.5 H with 7 kΩ of wire and nothing else. A real one also loses energy in its magnets and covers, so its peak is lower and wider.");
  const pickupOnly = () => {
    const hide = mode !== "pickup";
    const row = metresInput.closest(".lf-row");
    if (row instanceof HTMLElement) row.hidden = hide;
    loadRow.hidden = hide;
    pickupNote.hidden = hide;
  };
  pickupOnly();

  show();
  redraw();
  let shownAt = 0;
  frameLoop(f, opts.still, (dt) => {
    clock += dt;
    sweep += dt;
    spin += coil().i * dt * 6;
    shownAt += dt;
    if (shownAt > 0.1) { shownAt = 0; show(); }
    redraw();
  });
  return f.dispose;
}
