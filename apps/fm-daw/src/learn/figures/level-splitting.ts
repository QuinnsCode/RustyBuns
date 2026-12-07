// The bands lesson's wonder: bring N atoms close and each of their levels splits into N levels; with many atoms the
// levels smear into bands with a gap between. A model (one level for each band, a tight-binding chain), tuned so the
// gap at silicon's bond length is silicon's 1.12 eV. Canvas 2D.
import { dot, ELECTRON, figureCanvas, figureFrame, font, frameLoop, gridX, gridY, HOLE, legendItem, palette, plotArea, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { sharing, splitLevels } from "./physics-maths.ts";

const COUNTS = [1, 2, 3, 4, 6, 8, 12, 16, 32, 64] as const;
/** The two atomic levels, eV, and how strongly each is shared at silicon's bond length, 0.235 nm. */
const LOW = { e0: -8, t0: 0.6 }, HIGH = { e0: -4, t0: 0.84 };
const NEAR = 0.2, FAR = 0.8, E_TOP = -0.5, E_BOT = -11.5;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "Atom levels splitting into bands as atoms come close");
  const pal = palette();
  let count = 8, nm = still ? 0.235 : FAR, touched = still, clock = 0, auto = false;
  const { redraw } = figureCanvas(f, "Energy levels against the distance between atoms: two levels split and widen into two bands", (w) => Math.min(Math.max(w * 0.62, 240), 400), (c) => {
    const p = plotArea(c, { l: 58, r: 14, t: 14, b: 40 }), { ctx } = c;
    const x = (d: number) => p.x0 + ((FAR - d) / (FAR - NEAR)) * (p.x1 - p.x0);
    const y = (e: number) => p.y0 + ((E_TOP - e) / (E_TOP - E_BOT)) * (p.y1 - p.y0);
    for (let e = -10; e <= -2; e += 2) gridY(c, p, pal, y(e), `${e} eV`);
    for (const d of [0.8, 0.6, 0.4, 0.235]) gridX(c, p, pal, x(d), d === 0.235 ? "0.235 (Si)" : d.toFixed(1), d === 0.235);
    font(ctx, 12, 600);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("distance between atoms, nm (closer to the right)", (p.x0 + p.x1) / 2, c.h - 6);
    // the band each level becomes with very many atoms: E0 ± 2t
    for (const [lv, color] of [[LOW, ELECTRON], [HIGH, HOLE]] as const) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) { const d = FAR - (i / 80) * (FAR - NEAR); ctx.lineTo(x(d), y(lv.e0 + 2 * sharing(lv.t0, d))); }
      for (let i = 80; i >= 0; i--) { const d = FAR - (i / 80) * (FAR - NEAR); ctx.lineTo(x(d), y(lv.e0 - 2 * sharing(lv.t0, d))); }
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // this many atoms at this distance: each level's N levels; the lower band's are full of electrons
    const cx = x(nm);
    for (const [lv, color, full] of [[LOW, ELECTRON, true], [HIGH, HOLE, false]] as const) {
      for (const e of splitLevels(lv.e0, sharing(lv.t0, nm), count)) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx - 22, y(e)); ctx.lineTo(cx + 22, y(e)); ctx.stroke();
        if (full && count <= 16) { dot(ctx, cx - 6, y(e), 3, ELECTRON); dot(ctx, cx + 6, y(e), 3, ELECTRON); }
      }
    }
  });
  legendItem(f, ELECTRON, "band", "the band full of electrons (valence band)");
  legendItem(f, HOLE, "band", "the empty band above it (conduction band)");
  legendItem(f, ELECTRON, "dot", "electrons (−), two to a level");
  const read = () => {
    const lo = splitLevels(LOW.e0, sharing(LOW.t0, nm), count), hi = splitLevels(HIGH.e0, sharing(HIGH.t0, nm), count);
    const gap = Math.min(...hi) - Math.max(...lo);
    setReadout(f, [
      ["Levels in each band", String(count)],
      ["Lower band width", `${(Math.max(...lo) - Math.min(...lo)).toFixed(2)} eV`],
      ["Gap", gap > 0 ? `${gap.toFixed(2)} eV` : "none: the bands overlap, as in a metal"],
    ]);
    redraw();
  };
  slider(f, { label: "Atoms", min: 0, max: COUNTS.length - 1, step: 1, value: COUNTS.indexOf(8), show: (i) => `${COUNTS[i] ?? 1}`, onInput: (i) => { count = COUNTS[i] ?? 1; read(); } });
  const dIn = slider(f, { label: "Distance", min: NEAR, max: FAR, step: 0.005, value: nm, show: (v) => `${v.toFixed(3)} nm`, onInput: (v) => { nm = v; if (!auto) touched = true; read(); } });
  // by itself, the atoms come together slowly and part again, until a slider is moved
  frameLoop(f, still, (dt) => {
    if (touched) return;
    clock += dt;
    nm = 0.235 + (FAR - 0.235) * (0.5 + 0.5 * Math.cos(clock * 0.5));
    dIn.value = String(nm);
    auto = true;
    dIn.dispatchEvent(new Event("input"));
    auto = false;
  });
  read();
  el.dataset.figure = "on";
  return f.dispose;
};
