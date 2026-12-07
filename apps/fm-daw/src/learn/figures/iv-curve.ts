// Figure `iv-curve` (#7381): a diode's current against its voltage, from Shockley's equation I = Is·(exp(V/(n·Vt)) − 1)
// at 300 K (Vt = 25.85 mV). Drag along the curve, or move the Voltage slider; the readout gives V, I and the slope
// resistance n·Vt/I at the dot. The part picker swaps Is and n (Q Amp's own diode models: figure-maths.ts says where
// each number comes from), so the knee moves: silicon about 0.58 V at 1 mA, germanium 0.30 V, a red LED 1.79 V, a
// Schottky 0.19 V. The other three parts stay as faint curves. The current axis is linear (0 to 20 mA, where the
// knee shows) or log (every decade from 1 aA, where the reverse side's tiny leakage, about −Is, shows).
//
// Presets, so two lessons can start it differently, as data attributes on the element or in the options object:
//   <div data-part="ge" data-v="0.25" data-scale="log"></div>          // or mount(el, { still, part: "ge", v: 0.25, scale: "log" })
//   part: si | ge | led | schottky (default si); v: volts, −0.6 to 2 (default 0.6); scale: lin | log (default lin)
import { DIODE_IDS, DIODES, diodeCurrent, diodeVoltage, si, slopeResistance, type DiodeId } from "./figure-maths.ts";
import { axisNames, choice, dataNumber, dataPick, dot, figureCanvas, figureFrame, font, gridX, gridY, legendItem, palette, plotArea, setReadout, slider, type Canvas } from "./figure-ui.ts";

const V_LO = -0.6, V_HI = 2, I_MAX = 0.02, LOG_LO = -18, LOG_HI = -1;
const SCALES = ["lin", "log"] as const;
type Scale = (typeof SCALES)[number];

export interface IvPreset { part?: DiodeId; v?: number; scale?: Scale }

/** Each part's rated forward current, amps (its datasheet's maximum): past it Shockley's equation, with no series
 *  resistance, gives numbers no real diode reaches (a Schottky at 1.74 V would carry 10¹⁶ A). */
export const RATED_AMPS: Record<DiodeId, number> = { si: 0.3, ge: 0.05, led: 0.03, schottky: 1 };
export const OVER_RATED = "more than the part can carry: a real diode's own resistance takes over here, and it would overheat";

/** The readout's current at `v` volts on `part`: a number up to the part's rating (never a prefix above A), past it
 *  the sentence. */
export function currentText(v: number, part: DiodeId): string {
  const i = diodeCurrent(v, DIODES[part]);
  if (i > RATED_AMPS[part]) return OVER_RATED;
  return Math.abs(i) >= 1 ? `${Number(i.toPrecision(3))} A` : si(i, "A");
}

export function mount(el: HTMLElement, opts: { still: boolean } & IvPreset): () => void {
  let part: DiodeId = opts.part ?? dataPick(el, "part", DIODE_IDS) ?? "si";
  let v = opts.v ?? dataNumber(el, "v", V_LO, V_HI) ?? 0.6;
  let scale: Scale = opts.scale ?? dataPick(el, "scale", SCALES) ?? "lin";
  const pal = palette();
  const f = figureFrame(el, "A diode's current against its voltage");

  const xOf = (c: Canvas, volts: number) => { const p = plotArea(c); return p.x0 + ((volts - V_LO) / (V_HI - V_LO)) * (p.x1 - p.x0); };
  const vOf = (c: Canvas, x: number) => { const p = plotArea(c); return V_LO + ((x - p.x0) / (p.x1 - p.x0)) * (V_HI - V_LO); };
  const yOf = (c: Canvas, amps: number) => {
    const p = plotArea(c);
    if (scale === "lin") return p.y1 - ((amps + I_MAX * 0.05) / (I_MAX * 1.05)) * (p.y1 - p.y0);
    const l = Math.log10(Math.max(Math.abs(amps), 10 ** LOG_LO));
    return p.y1 - ((l - LOG_LO) / (LOG_HI - LOG_LO)) * (p.y1 - p.y0);
  };

  const curve = (c: Canvas, id: DiodeId, color: string, width: number) => {
    const { ctx } = c, p = plotArea(c), d = DIODES[id];
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0);
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let x = p.x0; x <= p.x1; x += 1) {
      const y = Math.max(p.y0 - 4, yOf(c, diodeCurrent(vOf(c, x), d)));
      if (x === p.x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  const draw = (c: Canvas) => {
    const { ctx } = c, p = plotArea(c), d = DIODES[part];
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, c.w, c.h);
    for (let g = -0.5; g <= V_HI + 1e-9; g += 0.5) gridX(c, p, pal, xOf(c, g), `${g.toFixed(1)}`, Math.abs(g) < 1e-9);
    if (scale === "lin") for (let ma = 0; ma <= 20; ma += 5) gridY(c, p, pal, yOf(c, ma / 1000), `${ma}`, ma === 0);
    else for (let e = LOG_LO; e <= LOG_HI; e += 1) gridY(c, p, pal, yOf(c, 10 ** e), e % 3 === 0 ? si(10 ** e, "A", 1) : "", false);
    axisNames(c, p, pal, "voltage across the diode, V (volts)", scale === "lin" ? "current, I (mA)" : "current, |I| (amps, log)");

    for (const id of DIODE_IDS) if (id !== part) curve(c, id, pal.soft + "66", 1.5);
    curve(c, part, pal.main, 3);

    // the knee: where the current reaches 1 mA
    const kv = diodeVoltage(1e-3, d), kx = xOf(c, kv), ky = yOf(c, 1e-3);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(kx, p.y1);
    ctx.lineTo(kx, ky);
    ctx.lineTo(p.x0, ky);
    ctx.stroke();
    ctx.setLineDash([]);

    // the reverse side
    font(ctx, 11);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const leak = `reverse: about −Is = ${si(-d.is, "A")}`;
    // plain (an Explore page): no leak formula on the plot
    if (el.dataset.plain === "1") { /* nothing */ }
    else {
      // on a narrow plot the curves run under these words: they wear a patch of the background, as the knee's do
      const lines = scale === "lin" ? [leak, "too small to see here: try log"] : [leak], y0 = scale === "lin" ? p.y0 + 4 : Math.min(yOf(c, d.is) + 6, p.y1 - 16);
      const tw = Math.max(...lines.map((t) => ctx.measureText(t).width));
      ctx.fillStyle = pal.bg;
      ctx.fillRect(p.x0 + 2, y0 - 2, tw + 8, lines.length * 15 + 2);
      ctx.fillStyle = pal.soft;
      lines.forEach((t, k) => ctx.fillText(t, p.x0 + 6, y0 + k * 15));
    }

    // the dot
    const i = diodeCurrent(v, d), x = xOf(c, v), y = yOf(c, i);
    if (y >= p.y0 - 1) {
      dot(ctx, x, y, 7, pal.text);
      dot(ctx, x, y, 4, pal.bg);
    } else {
      // off the top: an arrow up at the right voltage
      ctx.fillStyle = pal.text;
      ctx.beginPath();
      ctx.moveTo(x, p.y0);
      ctx.lineTo(x - 6, p.y0 + 10);
      ctx.lineTo(x + 6, p.y0 + 10);
      ctx.fill();
    }

    // the knee's words, beside it and clear of the dot
    font(ctx, 12, 600);
    ctx.textBaseline = "middle";
    const kneeText = `1 mA at ${kv.toFixed(2)} V`, tw = ctx.measureText(kneeText).width, right = kx + 14 + tw <= p.x1;
    ctx.textAlign = right ? "left" : "right";
    ctx.fillStyle = pal.bg + "cc";
    ctx.fillRect(right ? kx + 10 : kx - 14 - tw, ky - 22, tw + 8, 16);
    ctx.fillStyle = pal.text;
    ctx.fillText(kneeText, right ? kx + 14 : kx - 10, ky - 14);
  };

  const { c, redraw } = figureCanvas(f, "Diode current against voltage", (w) => (w < 520 ? w * 0.9 : w * 0.56), draw);
  legendItem(f, pal.main, "line", "the picked diode");
  legendItem(f, pal.soft, "line", "the other three");
  legendItem(f, pal.text, "ring", "where you are");
  legendItem(f, pal.soft, "dash", "1 mA: the knee");

  const read = () => {
    const d = DIODES[part], amps = currentText(v, part), over = amps === OVER_RATED, r = slopeResistance(v, d);
    // past the rating the slope resistance is the part's own, not n·Vt/I: no number for it either
    setReadout(f, [["V", `${v.toFixed(3)} V`], ["I", amps], ["slope r = n·Vt/I", over ? "—" : si(r, "Ω")], [d.name, `${d.part}, Is ${si(d.is, "A")}, n ${d.n}`]]);
    c.canvas.setAttribute("aria-label", `${d.name} diode: at ${v.toFixed(2)} volts the current is ${over ? `${OVER_RATED}` : amps}. It reaches 1 mA at ${diodeVoltage(1e-3, d).toFixed(2)} volts.`);
  };
  const update = () => { read(); redraw(); };

  const vInput = slider(f, { label: "Voltage", min: V_LO, max: V_HI, step: 0.005, value: v, show: (x) => `${x.toFixed(3)} V`, onInput: (x) => { v = x; update(); } });
  choice(f, "Diode", DIODE_IDS.map((id) => ({ id, words: DIODES[id].name })), part, (id) => { part = id; update(); });
  choice(f, "Current axis", [{ id: "lin", words: "Linear" }, { id: "log", words: "Log" }] as const, scale, (s) => { scale = s; update(); });

  // drag along the curve
  let dragging = false;
  const at = (e: PointerEvent) => {
    const r = c.canvas.getBoundingClientRect();
    v = Math.min(V_HI, Math.max(V_LO, Math.round(vOf(c, e.clientX - r.left) / 0.005) * 0.005));
    vInput.value = String(v);
    vInput.dispatchEvent(new Event("input"));
  };
  const down = (e: PointerEvent) => { dragging = true; c.canvas.setPointerCapture(e.pointerId); at(e); };
  const move = (e: PointerEvent) => { if (dragging) at(e); };
  const up = () => { dragging = false; };
  c.canvas.addEventListener("pointerdown", down);
  c.canvas.addEventListener("pointermove", move);
  c.canvas.addEventListener("pointerup", up);
  c.canvas.addEventListener("pointercancel", up);
  f.onDispose(() => {
    c.canvas.removeEventListener("pointerdown", down);
    c.canvas.removeEventListener("pointermove", move);
    c.canvas.removeEventListener("pointerup", up);
    c.canvas.removeEventListener("pointercancel", up);
  });

  update();
  return f.dispose;
}
