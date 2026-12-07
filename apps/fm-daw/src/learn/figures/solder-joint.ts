// The soldering lesson's wonder (#7360): one through-hole joint in cross-section, twice. On the left the iron touches
// the pad and the leg together: both warm, the flux clears the oxide, the solder melts, wets both and climbs into a
// fillet. On the right the iron touches only the leg: the pad stays cold, the solder balls up on the leg and never wets
// the pad. A cold joint. Temperatures are integrated each frame from first-order heating (boards-b-maths.ts), with
// time constants picked to show the trend: examples, not a measured iron.
import { heatStep, MELT } from "./boards-b-maths.ts";
import { dot, figureCanvas, figureFrame, font, frameLoop, HOLE, legendItem, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

/** One joint's state: pad and leg temperatures (°C), oxide left (1 to 0), solder melted (0 to 1), wetting of each. */
interface Joint { pad: number; leg: number; oxide: number; solder: number; wetPad: number; wetLeg: number }
const fresh = (): Joint => ({ pad: 25, leg: 25, oxide: 1, solder: 0, wetPad: 0, wetLeg: 0 });
/** The cycle, in seconds: the iron comes in at 0.5, the solder is fed from 3 to 6, the iron leaves at 8, reset at 12. */
const CYCLE = 12;

/** Moves one joint on by `dt` seconds at time `t` into the cycle. `both`: the iron touches the pad too. */
function step(j: Joint, t: number, dt: number, iron: number, melt: number, both: boolean) {
  const touching = t > 0.5 && t < 8;
  j.leg = heatStep(j.leg, touching ? iron : 25, touching ? 0.7 : 2.5, dt);
  // touched, the pad heats from the iron; untouched, only a little through the leg and the solder
  const padSrc = touching && both ? iron : 25 + 0.25 * (j.leg - 25);
  j.pad = heatStep(j.pad, padSrc, touching && both ? 1.1 : 3, dt);
  // the flux is in the solder wire's core, so it arrives with the solder; on hot metal (about 150 °C, an example) it clears
  // the oxide. On the cold joint it reaches only the hot leg, so the pad keeps most of its oxide.
  const feeding = t > 3 && t < 6;
  if (feeding && (both ? Math.min(j.pad, j.leg) : j.leg) > 150) j.oxide = Math.max(both ? 0 : 0.6, j.oxide - dt * 1.2);
  if (feeding && Math.max(j.pad, j.leg) > melt) j.solder = Math.min(1, j.solder + dt / 3);
  const clean = j.oxide < 0.3;
  if (j.solder > 0 && j.leg > melt) j.wetLeg = Math.min(1, j.wetLeg + dt * 0.7);
  if (j.solder > 0 && j.pad > melt && clean) j.wetPad = Math.min(1, j.wetPad + dt * 0.7);
}

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A solder joint in cross-section: a good joint where the iron heats pad and leg together, and a cold joint where it heats only the leg");
  const pal = palette();
  // every colour from the palette: copper is clay, solder grey, the board a panel, heat a pale glow
  const COPPER = HOLE, SOLDER = pal.soft, FLUX = pal.text, OXIDE = pal.line, BOARD = pal.panel, GLOW = pal.text;
  let iron = 330, alloy: "snpb" | "sac" = "sac", t = still ? 7.5 : 0;
  let good = fresh(), cold = fresh();
  const reset = () => { good = fresh(); cold = fresh(); };
  const run = (to: number) => { reset(); for (let s = 0; s < to; s += 1 / 60) { step(good, s, 1 / 60, iron, MELT[alloy], true); step(cold, s, 1 / 60, iron, MELT[alloy], false); } };

  const panel = (c: Canvas, x: number, y: number, w: number, h: number, j: Joint, both: boolean, name: string) => {
    const g = c.ctx, cx = x + w / 2, top = y + h * 0.55, thick = Math.max(18, h * 0.16), hole = Math.max(9, w * 0.07), legW = hole * 0.55;
    const padW = Math.min(w * 0.36, 90), cu = 4;
    g.fillStyle = pal.text; font(g, 13, 600); g.textAlign = "center"; g.fillText(name, cx, y + 16);
    // the board, its hole's plated barrel, the pads
    g.fillStyle = BOARD; g.fillRect(x + 8, top, w - 16, thick); g.strokeStyle = pal.line; g.lineWidth = 1; g.strokeRect(x + 8, top, w - 16, thick);
    g.fillStyle = pal.bg; g.fillRect(cx - hole / 2, top, hole, thick);
    const hot = (temp: number) => Math.min(1, Math.max(0, (temp - 60) / 260));
    const copper = (temp: number) => { g.fillStyle = COPPER; return hot(temp); };
    const glow = (k: number, rx: number, ry: number, rw: number, rh: number) => { if (k <= 0) return; g.globalAlpha = k * 0.6; g.fillStyle = GLOW; g.fillRect(rx, ry, rw, rh); g.globalAlpha = 1; };
    let k = copper(j.pad);
    g.fillRect(cx - padW / 2, top - cu, padW, cu); g.fillRect(cx - padW / 2, top + thick, padW, cu);
    g.fillRect(cx - hole / 2, top, 2, thick); g.fillRect(cx + hole / 2 - 2, top, 2, thick);
    glow(k, cx - padW / 2, top - cu, padW, cu);
    // oxide on the pad: a dark skin until the flux clears it
    if (j.oxide > 0.02) { g.globalAlpha = j.oxide; g.fillStyle = OXIDE; g.fillRect(cx - padW / 2, top - cu - 2, padW, 2); g.globalAlpha = 1; }
    // the leg
    const legTop = y + h * 0.24, legBot = top + thick + 22;
    k = copper(j.leg);
    g.globalAlpha = 0.55; g.fillStyle = pal.text; g.fillRect(cx - legW / 2, legTop, legW, legBot - legTop); g.globalAlpha = 1;
    glow(k, cx - legW / 2, legTop, legW, top - legTop);
    // the solder: a fillet that climbs both (wetted), or a ball on the leg (the pad never wet)
    if (j.solder > 0.01) {
      g.fillStyle = SOLDER;
      if (j.wetPad > 0.05) {
        const rise = (top - legTop) * 0.55 * Math.min(j.solder, j.wetLeg + 0.2), half = (padW / 2) * Math.min(1, 0.3 + j.wetPad);
        g.beginPath(); g.moveTo(cx - half, top - cu);
        g.quadraticCurveTo(cx - legW / 2 - 2, top - cu - 2, cx - legW / 2, top - cu - rise);
        g.lineTo(cx + legW / 2, top - cu - rise);
        g.quadraticCurveTo(cx + legW / 2 + 2, top - cu - 2, cx + half, top - cu);
        g.closePath(); g.fill();
        g.fillRect(cx - hole / 2 + 2, top, hole - 4, thick * Math.min(1, j.wetPad));
      } else {
        const r = Math.max(4, hole * 1.1 * Math.sqrt(j.solder)), by = top - cu - r - 4;
        g.beginPath(); g.arc(cx, by, r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = pal.soft; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(cx - padW / 2, top - cu - 3); g.lineTo(cx + padW / 2, top - cu - 3); g.stroke(); g.setLineDash([]);
      }
    }
    // flux smoke while it works
    if (both && j.oxide > 0.05 && j.oxide < 0.99) { g.fillStyle = FLUX; for (let i = 0; i < 4; i++) dot(g, cx - padW / 3 + i * padW / 4.5, top - cu - 10 - ((i * 7 + j.oxide * 40) % 22), 2.5, FLUX); }
    // the iron: a wedge on the pad and leg, or on the leg alone
    const touching = t > 0.5 && t < 8;
    const tipX = both ? cx - legW / 2 - 4 : cx - legW / 2, tipY = both ? top - cu - 2 : legTop + (top - legTop) * 0.35;
    const off = touching ? 0 : 30;
    g.save(); g.beginPath(); g.rect(x, y + 24, w, h - 24); g.clip();
    g.fillStyle = pal.line; g.strokeStyle = pal.soft; g.lineWidth = 1; g.beginPath();
    g.moveTo(tipX - off, tipY - off * 0.6); g.lineTo(tipX - off - w * 0.32, tipY - off * 0.6 - h * 0.34); g.lineTo(tipX - off - w * 0.24, tipY - off * 0.6 - h * 0.40); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // labels with units
    font(g, 12, 600); g.textAlign = "left"; g.fillStyle = pal.text;
    g.fillText(`pad ${Math.round(j.pad)} °C`, x + 10, top + thick + 18);
    g.textAlign = "right"; g.fillText(`leg ${Math.round(j.leg)} °C`, x + w - 10, legTop + 4);
    g.textAlign = "center"; g.fillStyle = pal.soft; font(g, 11);
    g.fillText(j.wetPad > 0.05 ? "wetted: a smooth fillet" : j.solder > 0.05 ? "not wetted: a ball, a gap under it" : "", cx, y + h - 6);
  };

  const { redraw } = figureCanvas(f, "Two solder joints in cross-section, heating and melting", (w) => (w < 520 ? w * 1.25 : w * 0.5), (cv) => {
    const g = cv.ctx;
    g.fillStyle = pal.bg; g.fillRect(0, 0, cv.w, cv.h);
    const narrow = cv.w < 520, pw = narrow ? cv.w : cv.w / 2, ph = narrow ? cv.h / 2 : cv.h;
    panel(cv, 0, 0, pw, ph, good, true, "Iron on pad and leg");
    panel(cv, narrow ? 0 : pw, narrow ? ph : 0, pw, ph, cold, false, "Iron on the leg only: cold");
  });
  legendItem(f, COPPER, "band", "copper pad and plated hole");
  legendItem(f, SOLDER, "band", "solder");
  legendItem(f, OXIDE, "band", "oxide skin");
  legendItem(f, FLUX, "dot", "flux at work");
  legendItem(f, GLOW, "band", "pale glow: hot metal");
  const show = () => setReadout(f, [["time", `${t.toFixed(1)} s`], ["good pad", `${Math.round(good.pad)} °C`], ["cold pad", `${Math.round(cold.pad)} °C`], ["melts at", `${MELT[alloy]} °C`]]);
  slider(f, { label: "Iron", min: 250, max: 400, step: 5, value: iron, show: (v) => `${v} °C`, onInput: (v) => { iron = v; if (still) run(t); redraw(); show(); } });
  slider(f, { label: "Solder", min: 0, max: 1, step: 1, value: 1, show: (v) => (v ? "lead-free SAC, 217 to 220 °C" : "tin-lead 63/37, 183 °C"), onInput: (v) => { alloy = v ? "sac" : "snpb"; if (still) run(t); redraw(); show(); } });
  if (still) run(t);
  redraw(); show();
  frameLoop(f, still, (dt) => {
    t += dt;
    if (t >= CYCLE) { t = 0; reset(); }
    step(good, t, dt, iron, MELT[alloy], true);
    step(cold, t, dt, iron, MELT[alloy], false);
    redraw(); show();
  });
  el.dataset.figure = "on";
  return f.dispose;
};
