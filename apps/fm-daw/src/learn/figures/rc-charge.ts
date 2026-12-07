// Figure `rc-charge` (#7358): a capacitor filling through a resistor. "Charge it": a 9 V battery, a resistor and a
// capacitor in a loop; electrons leave the top plate, go round through the battery and pile up on the bottom plate,
// fast at first and slower as the plates fill. Under it, v(t) = V·(1 − exp(−t/RC)) is drawn as it happens, with
// 63.2 % marked at one τ. The picture runs at one τ each second, whatever R and C are; the readout says the real τ.
// After five τ it lets go through the same resistor, then charges again. "As a filter": the same R and C as a
// low-pass, with a bright guitar wave in (a 196 Hz note with its pick's fast wiggles) and what comes out across the
// capacitor, worked out sample by sample from the same equation, so turning R up smooths more of the wiggles away.
//
// Presets, as data attributes on the element: data-mode="charge|filter", data-r (ohms), data-c (farads).
import { chargeVolts, dischargeVolts } from "./circuit-maths.ts";
import { corner, E12, E6, partValues, si } from "./figure-maths.ts";
import { choice, dataNumber, dataPick, dot, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, ring, setReadout, slider, type Canvas } from "./figure-ui.ts";

const VOLTS = 9;
const MODES = ["charge", "filter"] as const;
type Mode = (typeof MODES)[number];
const RS = partValues(E12, 1e3, 1e6), CS = partValues(E6, 1e-9, 1e-6);
/** One τ of the picture, in seconds of your time. */
const TAU_SHOWN = 1;
/** The guitar note in the filter view, Hz (G3), and its harmonics' levels: bright, with a fast pick wiggle. */
const NOTE = 196;
const HARMONICS = [1, 0.55, 0.42, 0.3, 0.26, 0.2, 0.16, 0.13, 0.11, 0.09, 0.08, 0.07, 0.06, 0.05, 0.05, 0.04, 0.04, 0.035, 0.03, 0.03];
const SAMPLE = 192000;

const nearest = (list: number[], v: number) => list.reduce((best, x, i) => (Math.abs(Math.log(x / v)) < Math.abs(Math.log(list[best]! / v)) ? i : best), 0);

/** The bright wave, normalised to a peak of 1, at time `t` seconds. */
function guitar(t: number): number {
  let s = 0;
  for (const [k, a] of HARMONICS.entries()) s += a * Math.sin(2 * Math.PI * NOTE * (k + 1) * t + k * 0.7);
  return s / 2.4;
}

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let mode: Mode = dataPick(el, "mode", MODES) ?? "charge";
  let ri = nearest(RS, dataNumber(el, "r", 1, 1e8) ?? 1e4), ci = nearest(CS, dataNumber(el, "c", 1e-13, 1e-3) ?? 1e-7);
  const pal = palette();
  const f = figureFrame(el, "A capacitor charging through a resistor, and the same parts as a filter");
  const R = () => RS[ri]!, C = () => CS[ci]!, tau = () => R() * C();
  // the picture's clock, in τ: 0 to 5 charging, 5 to 10 letting go
  let clock = opts.still ? 1 : 0, scroll = 0;
  const phase = () => (clock % 10);
  const vNow = () => (phase() < 5 ? chargeVolts(VOLTS, phase(), 1) : dischargeVolts(chargeVolts(VOLTS, 5, 1), phase() - 5, 1));
  /** The current, amps: V/R·exp(−t/τ) into the top plate while charging, the other way while letting go. */
  const currentNow = () => (phase() < 5 ? VOLTS * Math.exp(-phase()) : -chargeVolts(VOLTS, 5, 1) * Math.exp(-(phase() - 5))) / R();
  // electrons along the loop, as a share of its length from the top plate round to the bottom one
  const electrons = Array.from({ length: 18 }, (_, i) => i / 18);

  const { redraw } = figureCanvas(f, "A circuit and a graph of the capacitor's voltage", (w) => Math.round(Math.min(560, Math.max(380, w * 0.78))), (c) => draw(c));

  function circuit(c: Canvas, top: number, h: number) {
    const { ctx } = c;
    const x0 = 34, x1 = Math.min(c.w - 70, 34 + h * 2.4), y0 = top + 22, y1 = top + h - 14;
    const mid = (y0 + y1) / 2, gap = 9, pw = Math.min(64, (x1 - x0) * 0.28);
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 2;
    ctx.beginPath();
    // the loop: battery on the left, resistor along the top, the capacitor on the right
    ctx.moveTo(x0, mid - 12); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, mid - gap);
    ctx.moveTo(x1, mid + gap); ctx.lineTo(x1, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, mid + 12);
    ctx.stroke();
    // the battery: long plate +, short plate −; while the capacitor lets go, a switch puts a wire in its place
    const charging = phase() < 5;
    font(ctx, 12, 600);
    ctx.fillStyle = pal.text;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    if (mode === "filter") {
      // the guitar as the source: a circle with a wave in it
      ctx.lineWidth = 2;
      ctx.fillStyle = pal.bg;
      ctx.beginPath(); ctx.arc(x0, mid, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 - 7, mid); ctx.quadraticCurveTo(x0 - 3.5, mid - 8, x0, mid); ctx.quadraticCurveTo(x0 + 3.5, mid + 8, x0 + 7, mid); ctx.stroke();
      ctx.fillStyle = pal.text;
      ctx.fillText("guitar in", x0 + 18, mid);
    } else if (charging) {
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0 - 14, mid - 12); ctx.lineTo(x0 + 14, mid - 12); ctx.moveTo(x0 - 7, mid + 12); ctx.lineTo(x0 + 7, mid + 12); ctx.stroke();
      ctx.fillText(`${VOLTS} V`, x0 + 18, mid);
    } else {
      ctx.beginPath(); ctx.moveTo(x0, mid - 12); ctx.lineTo(x0, mid + 12); ctx.stroke();
      ctx.fillText("a wire", x0 + 10, mid);
    }
    // the resistor, a box on the top wire
    const rx = (x0 + x1) / 2;
    ctx.fillStyle = pal.panel;
    ctx.fillRect(rx - 30, y0 - 8, 60, 16);
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 2;
    ctx.strokeRect(rx - 30, y0 - 8, 60, 16);
    ctx.fillStyle = pal.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(`R = ${si(R(), "Ω")}`, rx, y0 - 11);
    // the capacitor's plates
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x1 - pw / 2, mid - gap); ctx.lineTo(x1 + pw / 2, mid - gap); ctx.moveTo(x1 - pw / 2, mid + gap); ctx.lineTo(x1 + pw / 2, mid + gap); ctx.stroke();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`C = ${si(C(), "F")}`, x1 - pw / 2 - 8, mid);
    if (mode === "filter") {
      ctx.textAlign = "center";
      ctx.fillText("out, across C", x1, mid + 26);
      return;
    }
    // the charge on the plates: as many marks as the voltage says (Q = CV), + on top, − below
    const share = vNow() / VOLTS, marks = Math.round(share * 9);
    for (let i = 0; i < marks; i++) {
      const x = x1 - pw / 2 + 5 + (i * (pw - 10)) / 8;
      ctx.strokeStyle = pal.hole;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 3, mid - gap - 7); ctx.lineTo(x + 3, mid - gap - 7); ctx.moveTo(x, mid - gap - 10); ctx.lineTo(x, mid - gap - 4); ctx.stroke();
      dot(ctx, x, mid + gap + 7, 3, pal.electron);
    }
    // the electrons on the wires: they go the other way to the conventional current, and only while it flows
    const path = [[x1, mid - gap], [x1, y0], [x0, y0], [x0, mid - 12], [x0, mid + 12], [x0, y1], [x1, y1], [x1, mid + gap]] as const;
    const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i]![0], p[1] - path[i]![1]));
    const total = lens.reduce((a, b) => a + b, 0);
    const at = (s: number) => {
      let d = s * total;
      for (const [i, len] of lens.entries()) {
        if (d <= len) { const a = path[i]!, b = path[i + 1]!; return [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len] as const; }
        d -= len;
      }
      return path[path.length - 1]!;
    };
    for (const s of electrons) {
      const [x, y] = at(s);
      if (charging && Math.abs(x - x0) < 1 && Math.abs(y - mid) < 12) continue; // inside the battery
      dot(ctx, x, y, 2.6, pal.electron);
    }
    // the current now (conventional, + into the top plate while charging)
    const amps = currentNow();
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    font(ctx, 11);
    ctx.fillText(`i = ${si(amps, "A")}`, rx, y0 + 12);
  }

  function chargeGraph(c: Canvas, top: number) {
    const { ctx } = c;
    const p = { x0: 50, x1: c.w - 14, y0: top + 10, y1: c.h - 34 };
    const X = (t: number) => p.x0 + (t / 5) * (p.x1 - p.x0), Y = (volts: number) => p.y1 - (volts / VOLTS) * (p.y1 - p.y0);
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1;
    font(ctx, 11);
    for (let k = 0; k <= 5; k++) {
      ctx.beginPath(); ctx.moveTo(X(k) + 0.5, p.y0); ctx.lineTo(X(k) + 0.5, p.y1); ctx.stroke();
      ctx.fillStyle = pal.soft;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(k === 0 ? "0" : `${k}τ`, X(k), p.y1 + 4);
    }
    for (const volts of [0, 4.5, 9]) {
      ctx.beginPath(); ctx.moveTo(p.x0, Y(volts) + 0.5); ctx.lineTo(p.x1, Y(volts) + 0.5); ctx.stroke();
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(`${volts} V`, p.x0 - 6, Y(volts));
    }
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    font(ctx, 12, 600);
    ctx.fillText(`time (τ = RC = ${si(tau(), "s")})`, (p.x0 + p.x1) / 2, c.h - 6);
    // the full curve, faint, then the part drawn so far
    const curve = (upTo: number, color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= 200; i++) {
        const t = (i / 200) * upTo, y = Y(chargeVolts(VOLTS, t, 1));
        if (i === 0) ctx.moveTo(X(t), y); else ctx.lineTo(X(t), y);
      }
      ctx.stroke();
    };
    curve(5, pal.line, 2);
    const shown = phase() < 5 ? phase() : 5;
    curve(shown, pal.hole, 3);
    // 63.2 % at one τ
    const v1 = chargeVolts(VOLTS, 1, 1);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p.x0, Y(v1)); ctx.lineTo(X(1), Y(v1)); ctx.lineTo(X(1), p.y1); ctx.stroke();
    ctx.setLineDash([]);
    ring(ctx, X(1), Y(v1), 5, pal.text);
    font(ctx, 12, 600);
    ctx.fillStyle = pal.text;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`63.2 % = ${v1.toFixed(2)} V at 1τ`, X(1) + 8, Y(v1) - 4);
    if (phase() < 5) dot(ctx, X(phase()), Y(vNow()), 5, pal.hole);
    else {
      ctx.fillStyle = pal.soft;
      ctx.textAlign = "right";
      ctx.fillText("letting go through R", p.x1, Y(VOLTS * 0.25));
    }
  }

  // the filter view: the wave's samples, worked out once per change of R or C
  let waveKey = "", waveIn: number[] = [], waveOut: number[] = [];
  const PERIODS = 3, N = Math.round((SAMPLE * PERIODS) / NOTE);
  function waves() {
    const key = `${ri}:${ci}`;
    if (key === waveKey) return;
    waveKey = key;
    const k = -Math.expm1(-1 / (SAMPLE * tau())); // each sample, the capacitor closes this share of the gap
    let y = 0;
    // run eight periods first, so what is drawn is the filter's steady state, not its start
    const warm = Math.round((SAMPLE * 8) / NOTE);
    for (let i = 0; i < warm; i++) y += (guitar(i / SAMPLE) - y) * k;
    waveIn = []; waveOut = [];
    for (let i = 0; i < N; i++) {
      const x = guitar((warm + i) / SAMPLE);
      y += (x - y) * k;
      waveIn.push(x);
      waveOut.push(y);
    }
  }

  function filterGraph(c: Canvas, top: number) {
    waves();
    const { ctx } = c;
    const p = { x0: 50, x1: c.w - 14, y0: top + 10, y1: c.h - 34 };
    const Y = (s: number) => (p.y0 + p.y1) / 2 - s * (p.y1 - p.y0) * 0.45;
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p.x0, Y(0) + 0.5); ctx.lineTo(p.x1, Y(0) + 0.5); ctx.stroke();
    font(ctx, 11);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText("0 V", p.x0 - 6, Y(0));
    // two periods on screen, moving along
    const span = (2 * N) / PERIODS, start = Math.floor(scroll * (N / PERIODS)) % Math.round(N / PERIODS);
    const line = (s: number[], color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= span; i += 4) {
        const x = p.x0 + (i / span) * (p.x1 - p.x0), y = Y(s[start + i] ?? 0);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    line(waveIn, pal.soft, 1.5);
    line(waveOut, pal.hole, 3);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    font(ctx, 12, 600);
    ctx.fillText(`time: two swings of a ${NOTE} Hz note, ${si(2 / NOTE, "s")}`, (p.x0 + p.x1) / 2, c.h - 6);
  }

  function draw(c: Canvas) {
    const h = Math.round(c.h * 0.42);
    circuit(c, 0, h);
    if (mode === "charge") chargeGraph(c, h); else filterGraph(c, h);
  }

  const show = () => {
    const fc = corner(R(), C());
    const pairs: [string, string][] = [["τ = RC", si(tau(), "s")], ["corner 1/(2πRC)", si(fc, "Hz")]];
    if (mode === "charge") pairs.push(["across C", `${vNow().toFixed(2)} V`], ["charge Q = CV", si(C() * vNow(), "C")]);
    else pairs.push(["out at 1 kHz", `${(100 / Math.sqrt(1 + (1000 / fc) ** 2)).toFixed(0)} % of in`]);
    setReadout(f, pairs);
  };

  legendItem(f, pal.electron, "dot", "electrons (negative)");
  legendItem(f, pal.hole, "plus", "positive charge left on the top plate");
  legendItem(f, pal.hole, "line", "voltage across the capacitor");
  legendItem(f, pal.soft, "line", "the guitar wave in (filter view)");
  choice(f, "View", [{ id: "charge", words: "Charge it" }, { id: "filter", words: "As a filter" }], mode, (m) => { mode = m; show(); redraw(); });
  slider(f, { label: "R", min: 0, max: RS.length - 1, step: 1, value: ri, show: (i) => si(RS[i]!, "Ω"), onInput: (i) => { ri = i; show(); redraw(); } });
  slider(f, { label: "C", min: 0, max: CS.length - 1, step: 1, value: ci, show: (i) => si(CS[i]!, "F"), onInput: (i) => { ci = i; show(); redraw(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = `The charging view runs at one τ each second. The filter view is the real ${NOTE} Hz wave, worked out from v(t) for every sample.`;
  f.controls.append(note);

  show();
  redraw();
  let shownAt = 0;
  frameLoop(f, opts.still, (dt) => {
    clock += dt / TAU_SHOWN;
    scroll += dt * 0.25;
    // electrons move against the current, as fast as it is: a quarter of the loop each second at the start
    const share = (currentNow() * R()) / VOLTS;
    for (const [i, s] of electrons.entries()) electrons[i] = (((s + share * dt * 0.25) % 1) + 1) % 1;
    shownAt += dt;
    if (shownAt > 0.1) { shownAt = 0; show(); }
    redraw();
  });
  return f.dispose;
}
