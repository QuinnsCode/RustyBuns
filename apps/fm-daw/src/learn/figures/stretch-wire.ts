// The Ohm's law lesson's wonder (#7358): a nichrome wire across a bench supply. Stretch it, thin it or heat it and its
// resistance R = ρL/A changes; the current I = V/R and the heat P = VI follow at once, and the wire glows with the
// power it turns to heat. Canvas 2D.
import { ohm, wireOhms } from "./ee-maths.ts";
import { COLOR, mountFrame, text } from "./ee-kit.ts";
import { si } from "./figure-maths.ts";
import type { MountFigure } from "./index.ts";

/** Dot speed for each ampere, in wire lengths per second (much faster than real drift, so it can be seen). */
const SPEED = 0.25;

export const mount: MountFigure = (el, { still }) => {
  let shift = 0, last = 0;
  const dots = Array.from({ length: 40 }, (_, i) => ({ x: i / 40, y: ((i * 7) % 11) / 10 }));
  return mountFrame(el, {
    still,
    label: "A nichrome wire across a bench supply. Its length, thickness and temperature set its resistance; the current, the power and the glow change with them.",
    legend: [{ color: COLOR.pine, text: "electrons" }, { color: "#e8743b", text: "glow: power turned to heat" }, { color: COLOR.gold, text: "the wire" }],
    controls: [
      { name: "Voltage", min: 0, max: 9, step: 0.1, value: 6, show: (x) => `${x.toFixed(1)} V` },
      { name: "Length", min: 0.5, max: 3, step: 0.05, value: 1, show: (x) => `${x.toFixed(2)} m` },
      { name: "Thickness", min: 0.1, max: 0.5, step: 0.01, value: 0.3, show: (x) => `${x.toFixed(2)} mm` },
      { name: "Temperature", min: 20, max: 600, step: 10, value: 20, show: (x) => `${x} °C` },
    ],
    draw: ({ g, w, h, values }, sec) => {
      const [volts = 0, len = 1, dia = 0.3, temp = 20] = values;
      const ohms = wireOhms(len, dia, temp), { amps, watts } = ohm(volts, ohms);
      const dt = still ? 0 : Math.min(0.05, Math.max(0, sec - last));
      last = sec;
      shift += amps * SPEED * dt;

      const x0 = 34, full = w - 68, wl = full * (0.25 + (0.75 * (len - 0.5)) / 2.5), xa = x0 + (full - wl) / 2, xb = xa + wl;
      const cy = h * 0.42, th = 4 + ((dia - 0.1) / 0.4) * 22;
      // leads to the supply, which sits under the wire
      g.strokeStyle = COLOR.dim; g.lineWidth = 2;
      g.beginPath(); g.moveTo(xa, cy); g.lineTo(x0 - 10, cy); g.lineTo(x0 - 10, h - 40); g.lineTo(w / 2 - 30, h - 40); g.stroke();
      g.beginPath(); g.moveTo(xb, cy); g.lineTo(w - 24, cy); g.lineTo(w - 24, h - 40); g.lineTo(w / 2 + 30, h - 40); g.stroke();
      g.fillStyle = "#151a22"; g.fillRect(w / 2 - 30, h - 56, 60, 32);
      g.strokeStyle = COLOR.ink; g.strokeRect(w / 2 - 30, h - 56, 60, 32);
      text(g, `${volts.toFixed(1)} V`, w / 2, h - 35, { size: 14 });
      text(g, "−", w / 2 - 42, h - 34, { size: 16 }); text(g, "+", w / 2 + 42, h - 34, { size: 16 });
      // glow: grows with the power the wire turns to heat (about 30 W at most here)
      const hot = Math.min(1, Math.log10(1 + watts) / Math.log10(31));
      if (hot > 0.02) {
        g.save(); g.shadowColor = `rgba(232,116,59,${hot})`; g.shadowBlur = 8 + 30 * hot;
        g.fillStyle = `rgba(232,116,59,${0.25 + 0.6 * hot})`; g.fillRect(xa, cy - th / 2, wl, th); g.restore();
      }
      g.fillStyle = COLOR.gold; g.globalAlpha = 1 - 0.55 * hot; g.fillRect(xa, cy - th / 2, wl, th); g.globalAlpha = 1;
      // electrons: from − (left) to + (right), at a speed that follows the current
      g.fillStyle = COLOR.pine;
      for (const d of dots) {
        const x = xa + (((d.x + shift) % 1) + 1) % 1 * wl, y = cy - th / 2 + 2 + d.y * Math.max(0, th - 4);
        g.beginPath(); g.arc(x, y, 2.5, 0, 6.283); g.fill();
      }
      // size marks
      text(g, `L = ${len.toFixed(2)} m`, (xa + xb) / 2, cy - th / 2 - 10, { size: 12, color: COLOR.dim });
      text(g, `d = ${dia.toFixed(2)} mm`, (xa + xb) / 2, cy + th / 2 + 18, { size: 12, color: COLOR.dim });
      // the numbers, live
      const narrow = w < 520, top = 22;
      const rows = [`R = ρL/A = ${si(ohms, "Ω")}`, `I = V/R = ${si(amps, "A")}`, `P = VI = ${si(watts, "W")}`];
      if (narrow) rows.forEach((r, i) => text(g, r, 12 + (i % 2) * (w / 2), top + Math.floor(i / 2) * 18, { align: "left", size: 13 }));
      else text(g, rows.join("     "), w / 2, top, { size: 14 });
    },
  });
};
