// Figure `avalanche` (#7359): a 12 V Zener diode, an avalanche one, turned round and fed from a supply through 1 kΩ.
// On top, its junction: heat makes a pair now and then in the depletion region (the leakage), the field pulls the
// electron to the N side and the hole to the P side, and the higher the voltage, the faster they go. Near breakdown a
// fast carrier hits an atom hard enough to knock loose a new pair: one carrier becomes two, then four. Under it, the
// reverse current against the voltage across the diode, on a log axis: the leakage times the multiplication M
// (Miller's fit, physics-b-maths.ts `multiplication`), until the diode holds near 12 V and the resistor sets the
// current. That is how a Zener holds a voltage. The picture is a toy: the real carriers are far more and far faster.
//
// Preset: data-supply="11" on the element, or mount(el, { still, supply: 11 }): volts, 0 to 16 (default 11.8).
import { ionizeChance, multiplication, seeded } from "./physics-b-maths.ts";
import { si } from "./figure-maths.ts";
import { axisNames, dataNumber, dot, figureCanvas, figureFrame, font, frameLoop, gridX, gridY, legendItem, palette, plotArea, ring, setReadout, slider, type Canvas } from "./figure-ui.ts";

const VBR = 12, R = 1000, LEAK = 1e-9, S_LO = 0, S_HI = 16, MAX = 260, SEED_RATE = 3;
const M_PICTURE = 40; // the toy's chains stop growing past this: past breakdown the circuit, not the diode, sets the current

/** The reverse current at `v` volts reverse: the leakage, which needs a few kT/q to reach its full size, times M. */
const reverseCurrent = (v: number) => LEAK * -Math.expm1(-v / 0.0259) * multiplication(v, VBR, 4, 1e12);

/** The voltage across the diode, and the current, with `supply` volts through R: V + R·I(V) = supply. */
export function operatingPoint(supply: number): { v: number; i: number } {
  let lo = 0, hi = Math.min(supply, VBR * (1 - 1e-12));
  const f = (v: number) => v + R * reverseCurrent(v) - supply;
  if (f(hi) <= 0) return { v: hi, i: (supply - hi) / R };
  for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; }
  const v = (lo + hi) / 2;
  return { v, i: (supply - v) / R };
}

interface Particle { x: number; y: number; kind: "e" | "h"; hit: number | null; trail: number }

export interface AvalanchePreset { supply?: number }

export function mount(el: HTMLElement, opts: { still: boolean } & AvalanchePreset): () => void {
  let supply = opts.supply ?? dataNumber(el, "supply", S_LO, S_HI) ?? 11.8;
  const pal = palette(), rnd = seeded(11);
  const f = figureFrame(el, "Avalanche breakdown: one fast carrier knocks loose more");
  let parts: Particle[] = [], flashes: { x: number; y: number; age: number }[] = [], made = 0, spawnIn = 0.2;

  const op = () => operatingPoint(supply);
  const chance = () => ionizeChance(Math.min(multiplication(op().v, VBR), M_PICTURE));
  const speed = () => 0.08 + 0.32 * Math.min(op().v / VBR, 1.05);
  // the depletion region runs from 0.25 to 0.75 of the box; N on the left, P on the right
  const D0 = 0.25, D1 = 0.75;
  const plan = (p: Particle) => { p.hit = rnd() < chance() ? (p.kind === "e" ? D0 + (p.x - D0) * rnd() : p.x + (D1 - p.x) * rnd()) : null; return p; };
  const pair = (x: number, y: number) => {
    if (parts.length > MAX - 2) return;
    parts.push(plan({ x, y, kind: "e", hit: null, trail: 0 }), plan({ x, y, kind: "h", hit: null, trail: 0 }));
  };

  const tick = (dt: number) => {
    spawnIn -= dt;
    if (spawnIn <= 0) { spawnIn = (0.6 + rnd()) / SEED_RATE; pair(D0 + 0.1 + rnd() * (D1 - D0 - 0.2), 0.12 + rnd() * 0.76); }
    const v = speed();
    for (const p of parts) {
      p.x += (p.kind === "e" ? -1 : 1) * v * dt;
      p.trail = Math.min(0.06, p.trail + v * dt);
      if (p.hit !== null && ((p.kind === "e" && p.x <= p.hit) || (p.kind === "h" && p.x >= p.hit))) {
        const at = p.hit;
        p.hit = null;
        p.trail = 0; // it gave its energy away
        flashes.push({ x: at, y: p.y, age: 0 });
        made++;
        pair(at, Math.min(0.94, Math.max(0.06, p.y + (rnd() - 0.5) * 0.12)));
      }
    }
    parts = parts.filter((p) => p.x > 0.02 && p.x < 0.98);
    for (const fl of flashes) fl.age += dt;
    flashes = flashes.filter((fl) => fl.age < 0.5);
  };

  const drawJunction = (c: Canvas) => {
    const { ctx } = c, x0 = 12, x1 = c.w - 12, y0 = 26, y1 = c.h - 22, bw = x1 - x0, bh = y1 - y0;
    const X = (x: number) => x0 + x * bw, Y = (y: number) => y0 + y * bh;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, c.w, c.h);
    ctx.fillStyle = pal.electron + "1c";
    ctx.fillRect(X(0), y0, X(D0) - X(0), bh);
    ctx.fillStyle = pal.hole + "1c";
    ctx.fillRect(X(D1), y0, X(1) - X(D1), bh);
    ctx.fillStyle = pal.text + "0c";
    ctx.fillRect(X(D0), y0, X(D1) - X(D0), bh);
    ctx.strokeStyle = pal.line;
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, bw - 1, bh - 1);
    font(ctx, 12, 700);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = pal.electron;
    ctx.fillText("N (+ side)", X(0) + 2, y0 - 8);
    ctx.textAlign = "right";
    ctx.fillStyle = pal.hole;
    ctx.fillText("P (− side)", X(1) - 2, y0 - 8);
    ctx.textAlign = "center";
    ctx.fillStyle = pal.text;
    ctx.fillText("depletion region", X(0.5), y0 - 8);
    // fixed ions at the edges of the region: + on the N side, − on the P side
    const s = 4;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 7; k++) {
      const y = Y((k + 0.5) / 7);
      ctx.strokeStyle = pal.hole;
      ctx.beginPath(); ctx.moveTo(X(D0 + 0.03) - s, y); ctx.lineTo(X(D0 + 0.03) + s, y); ctx.moveTo(X(D0 + 0.03), y - s); ctx.lineTo(X(D0 + 0.03), y + s); ctx.stroke();
      ctx.strokeStyle = pal.electron;
      ctx.beginPath(); ctx.moveTo(X(D1 - 0.03) - s, y); ctx.lineTo(X(D1 - 0.03) + s, y); ctx.stroke();
    }
    font(ctx, 11);
    ctx.fillStyle = pal.soft;
    ctx.fillText("field E: N → P, stronger as the voltage rises", X(0.5), y1 + 15);
    for (const p of parts) {
      const x = X(p.x), y = Y(p.y), tail = p.trail * bw * (p.kind === "e" ? 1 : -1);
      const color = p.kind === "e" ? pal.electron : pal.hole;
      ctx.strokeStyle = color + "88";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + tail, y); ctx.stroke();
      if (p.kind === "e") dot(ctx, x, y, 3.5, color); else ring(ctx, x, y, 3.5, color);
    }
    for (const fl of flashes) {
      ctx.globalAlpha = 1 - fl.age / 0.5;
      ring(ctx, X(fl.x), Y(fl.y), 4 + fl.age * 30, pal.text);
    }
    ctx.globalAlpha = 1;
  };

  const I_LO = -10, I_HI = -1; // 0.1 nA to 100 mA, log
  const drawCurve = (c: Canvas) => {
    const { ctx } = c, p = plotArea(c, { l: 56, r: 14, t: 10, b: 40 });
    const X = (v: number) => p.x0 + (v / 13) * (p.x1 - p.x0), Y = (i: number) => p.y1 - ((Math.log10(Math.max(i, 10 ** I_LO)) - I_LO) / (I_HI - I_LO)) * (p.y1 - p.y0);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, c.w, c.h);
    for (let v = 0; v <= 13; v += 2) gridX(c, p, pal, X(v), String(v), v === 0);
    for (let e = I_LO; e <= I_HI; e++) gridY(c, p, pal, Y(10 ** e), e % 3 === 0 ? si(10 ** e, "A", 1) : "", false);
    axisNames(c, p, pal, "reverse voltage across the diode (V)", "current (A, log)");
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    let first = true;
    for (let s = 0; s <= S_HI + 4; s += 0.02) {
      const o = operatingPoint(s), x = X(o.v), y = Y(o.i);
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(VBR), p.y0); ctx.lineTo(X(VBR), p.y1); ctx.stroke();
    ctx.setLineDash([]);
    font(ctx, 11, 600);
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = pal.soft;
    ctx.fillText("V_BR = 12 V", X(VBR) - 4, p.y0 + 2);
    const o = op();
    dot(ctx, X(o.v), Y(o.i), 5, pal.text);
  };

  const pic = figureCanvas(f, "A reverse-biased junction: carriers crossing and knocking loose new pairs", (w) => Math.round(w < 520 ? w * 0.6 : w * 0.3), drawJunction);
  const curve = figureCanvas(f, "The diode's reverse current against its voltage", (w) => Math.round(w < 520 ? w * 0.6 : w * 0.26), drawCurve);
  pic.c.canvas.style.marginBottom = "8px";

  legendItem(f, pal.electron, "dot", "electron");
  legendItem(f, pal.hole, "ring", "hole");
  legendItem(f, pal.text, "ring", "an impact: a new pair knocked loose");
  legendItem(f, pal.text, "dot", "where the diode is now");

  const read = () => {
    const o = op(), m = multiplication(o.v, VBR, 4, 1e12);
    setReadout(f, [
      ["supply", `${supply.toFixed(1)} V through 1 kΩ`],
      ["across the diode", `${o.v.toFixed(2)} V`],
      ["current", si(o.i, "A")],
      ["M", o.v >= VBR * 0.999 ? "set by the resistor" : m < 100 ? m.toFixed(2) : m.toExponential(1)],
      ["pairs knocked loose", String(made)],
    ]);
    pic.c.canvas.setAttribute("aria-label", `${o.v.toFixed(1)} volts across a 12 volt Zener: ${si(o.i, "amps")} flows, and ${made} pairs have been knocked loose.`);
  };
  slider(f, { label: "Supply", min: S_LO, max: S_HI, step: 0.1, value: supply, show: (v) => `${v.toFixed(1)} V`, onInput: (v) => { supply = v; parts = parts.map(plan); read(); curve.redraw(); pic.redraw(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Below about 9 V almost no carrier gets fast enough to knock a pair loose. Near 12 V nearly every one does, and the current is then set by the resistor.";
  f.controls.append(note);

  if (opts.still) { // the still: a chain part way along at the default supply
    for (let k = 0; k < 600; k++) tick(1 / 60);
  }
  read();
  pic.redraw();
  curve.redraw();
  let since = 0;
  frameLoop(f, opts.still, (dt) => {
    tick(dt);
    pic.redraw();
    since += dt;
    if (since > 0.25) { since = 0; read(); }
  });
  return f.dispose;
}
