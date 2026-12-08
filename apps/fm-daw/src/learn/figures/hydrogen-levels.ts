// Hydrogen's energy levels, E_n = −13.6 eV / n², and the photon an electron gives out when it drops from one to a
// lower one: its energy, its wavelength and its colour. Canvas 2D.
import { dot, ELECTRON, figureCanvas, figureFrame, font, gridY, legendItem, palette, plotArea, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { hydrogenLevel, lightColour, lightName, photonEv, wavelengthNm } from "./physics-maths.ts";

/** A wavelength's colour to draw with, as eyes see it; grey outside what eyes see (the readout names it ultraviolet or infrared). */
const hue = (nm: number) => { const c = lightColour(nm); return c ? `hsl(${Math.round(c.hue)} 90% ${Math.round(22 + 38 * c.bright)}%)` : "#9aa3ab"; };

export const mount: MountFigure = (el) => {
  const f = figureFrame(el, "Hydrogen's energy levels and the photon of one jump");
  const pal = palette();
  let hi = 3, lo = 2;
  const { redraw } = figureCanvas(f, "Hydrogen's levels from n = 1 to n = 6, with an arrow for the chosen drop", (w) => Math.min(Math.max(w * 0.6, 220), 340), (c) => {
    const p = plotArea(c, { l: 64, r: 16, t: 14, b: 16 }), { ctx } = c;
    const y = (ev: number) => p.y0 + ((0.5 - ev) / 14.5) * (p.y1 - p.y0);
    // n = 4, 5 and 6 sit a few px apart under 0 eV: a level is named only where its words clear the ones already
    // named, the chosen drop's two levels first, so the names never pile up (its lines are all drawn)
    const named: number[] = [], clear = (at: number) => named.every((o) => Math.abs(o - at) >= 13);
    const order = [hi, lo, 1, 2, 3, 0, 4, 5, 6];
    const say = new Set(order.filter((n) => { const at = y(n ? hydrogenLevel(n) : 0); return clear(at) && named.push(at) > 0; }));
    for (let n = 1; n <= 6; n++) { const e = hydrogenLevel(n); gridY(c, p, pal, y(e), say.has(n) ? `${e.toFixed(2)} eV` : "", n === hi || n === lo); }
    gridY(c, p, pal, y(0), say.has(0) ? "0 eV: free" : "", false);
    // the names go on after every line: near 0 eV the lines above a level run through its name, so it sits on a
    // backing of the plot's own colour
    for (let n = 1; n <= 6; n++) {
      if (!say.has(n)) continue;
      const e = hydrogenLevel(n);
      font(ctx, 12, 600);
      const name = `n = ${n}`, nw = ctx.measureText(name).width;
      ctx.fillStyle = pal.bg;
      ctx.fillRect(p.x1 - 46, y(e) - 17, nw + 4, 14);
      ctx.fillStyle = pal.soft;
      ctx.textAlign = "left";
      ctx.fillText(name, p.x1 - 44, y(e) - 6);
    }
    const x = p.x0 + (p.x1 - p.x0) * 0.32, ev = photonEv(hi, lo), nm = wavelengthNm(ev);
    ctx.strokeStyle = ELECTRON;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y(hydrogenLevel(hi))); ctx.lineTo(x, y(hydrogenLevel(lo)) - 8); ctx.stroke();
    ctx.fillStyle = ELECTRON;
    ctx.beginPath(); ctx.moveTo(x, y(hydrogenLevel(lo))); ctx.lineTo(x - 6, y(hydrogenLevel(lo)) - 10); ctx.lineTo(x + 6, y(hydrogenLevel(lo)) - 10); ctx.closePath(); ctx.fill();
    dot(ctx, x, y(hydrogenLevel(hi)), 6, ELECTRON);
    // the photon: a short wave going out to the right
    const my = (y(hydrogenLevel(hi)) + y(hydrogenLevel(lo))) / 2;
    ctx.strokeStyle = hue(nm);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    // it stops short of the levels' names on the right
    const waves = Math.min(60, Math.floor((p.x1 - 52 - (x + 14)) / 2));
    for (let i = 0; i <= waves; i++) { const px = x + 14 + i * 2; ctx.lineTo(px, my + Math.sin(i * 0.6) * 6); }
    ctx.stroke();
  });
  legendItem(f, ELECTRON, "dot", "the electron (−), before the drop");
  legendItem(f, pal.soft, "line", "an allowed level, eV");
  // the photon's swatch takes the colour of the wave drawn now; out of sight it is grey and says which side
  const photon = legendItem(f, hue(wavelengthNm(photonEv(hi, lo))), "line", "");
  const read = () => {
    const ev = photonEv(hi, lo), nm = wavelengthNm(ev);
    photon.querySelector("line")?.setAttribute("stroke", hue(nm));
    photon.lastChild?.replaceWith(lightColour(nm) ? "the photon given out, in its colour" : `the photon given out, no colour: ${nm < 380 ? "ultraviolet" : "infrared"}`);
    setReadout(f, [["Drop", `n = ${hi} to n = ${lo}`], ["Photon energy", `${ev.toFixed(2)} eV`], ["Wavelength", `${Math.round(nm)} nm, ${lightName(nm)}`]]);
    redraw();
  };
  const loIn = slider(f, { label: "Lower level", min: 1, max: 5, step: 1, value: lo, show: (v) => `n = ${v}`, onInput: (v) => { lo = v; if (hi <= lo) { hi = lo + 1; hiIn.value = String(hi); hiIn.dispatchEvent(new Event("input")); } read(); } });
  const hiIn = slider(f, { label: "Upper level", min: 2, max: 6, step: 1, value: hi, show: (v) => `n = ${v}`, onInput: (v) => { hi = v; if (lo >= hi) { lo = hi - 1; loIn.value = String(lo); loIn.dispatchEvent(new Event("input")); } read(); } });
  read();
  el.dataset.figure = "on";
  return f.dispose;
};
