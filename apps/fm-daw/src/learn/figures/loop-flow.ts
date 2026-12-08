// The voltage-current lesson's wonder (#7358): a closed loop, a source and a 1 kΩ resistor. Turn the voltage up and the
// electrons go round faster; give the source a swing and it becomes AC: the electrons rock back and forth, the current
// arrow flips, and the trace beside it marks the peak, the peak-to-peak and the RMS. Canvas 2D.
import { arrow, COLOR, mountFrame, text } from "./ee-kit.ts";
import { si } from "./figure-maths.ts";
import type { MountFigure } from "./index.ts";

const R = 1000;
/** Loop units per second for each ampere: how fast the dots go round. Far faster than real drift, so it can be seen. */
const SPEED = 30;

export const mount: MountFigure = (el, { still }) => {
  let shift = 0, last = 0;
  const dots = Array.from({ length: 36 }, (_, i) => i / 36);
  return mountFrame(el, {
    still,
    height: (w) => (w < 520 ? 340 : 400),
    label: "A loop with a source and a 1 kΩ resistor. Electrons go round it one way, the conventional current arrow points the other way, and a trace shows the voltage over time.",
    legend: [{ color: COLOR.pine, text: "electrons" }, { color: COLOR.clay, text: "conventional current (+ to −)" }, { color: COLOR.ink, text: "voltage of the source" }],
    controls: [
      { name: "Peak voltage", min: 0, max: 9, step: 0.1, value: 4.5, show: (x) => `${x.toFixed(1)} V` },
      { name: "Swing (slowed)", min: 0, max: 2, step: 0.05, value: 0.5, show: (x) => (x === 0 ? "DC" : `${x.toFixed(2)} /s`) },
    ],
    draw: ({ g, w, h, values }, sec) => {
      const [peak = 0, hz = 0] = values;
      // still: one frame at the top of a swing
      const t = still ? (hz > 0 ? 0.25 / hz : 0) : sec;
      const vNow = hz === 0 ? peak : peak * Math.sin(2 * Math.PI * hz * t);
      const amps = vNow / R;
      const dt = still ? 0 : Math.min(0.05, Math.max(0, sec - last));
      last = sec;
      shift -= amps * SPEED * dt; // electrons go against the conventional current

      const wide = w >= 520;
      const x0 = 26, y0 = 40, x1 = wide ? w * 0.52 : w - 26, y1 = wide ? h - 28 : h * 0.56;
      const lw = x1 - x0, lh = y1 - y0, per = 2 * (lw + lh);
      const at = (s: number): [number, number] => {
        let d = (((s % 1) + 1) % 1) * per;
        if (d < lw) return [x0 + d, y0]; d -= lw;
        if (d < lh) return [x1, y0 + d]; d -= lh;
        if (d < lw) return [x1 - d, y1]; d -= lw;
        return [x0, y1 - d];
      };
      g.strokeStyle = COLOR.clay; g.lineWidth = 3;
      g.strokeRect(x0, y0, lw, lh);
      // the electrons
      g.fillStyle = COLOR.pine;
      for (const d of dots) { const [x, y] = at(d + shift); g.beginPath(); g.arc(x, y, 4, 0, 6.283); g.fill(); }
      // the source on the left side, the resistor on the right
      const my = (y0 + y1) / 2;
      g.fillStyle = "#0b0e14"; g.fillRect(x0 - 16, my - 22, 32, 44); g.fillRect(x1 - 12, my - 26, 24, 52);
      g.strokeStyle = COLOR.ink; g.lineWidth = 2;
      if (hz === 0) {
        g.beginPath(); g.moveTo(x0 - 14, my - 6); g.lineTo(x0 + 14, my - 6); g.stroke();
        g.lineWidth = 4; g.beginPath(); g.moveTo(x0 - 7, my + 6); g.lineTo(x0 + 7, my + 6); g.stroke();
        text(g, "+", x0 + 22, my - 10, { size: 15 }); text(g, "−", x0 + 22, my + 18, { size: 15 });
      } else {
        g.beginPath(); g.arc(x0, my, 15, 0, 6.283); g.stroke();
        g.beginPath();
        for (let i = 0; i <= 20; i++) { const x = x0 - 9 + i * 0.9, y = my - Math.sin((i / 20) * 6.283) * 6; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
      }
      g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 8; i++) { const y = my - 22 + (i * 44) / 8, x = x1 + (i === 0 || i === 8 ? 0 : i % 2 ? 8 : -8); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      text(g, "1 kΩ", x1 - 14, my + 4, { align: "right", size: 12 });
      // the conventional current: clockwise when the top terminal is +, the other way when it swings negative
      const cy = y0 - 14, mid = (x0 + x1) / 2, len = Math.min(lw * 0.3, 90) * Math.min(1, Math.abs(amps) / 0.009 + 0.25);
      if (Math.abs(amps) > 1e-6) { const s = Math.sign(amps); arrow(g, mid - (s * len) / 2, cy, mid + (s * len) / 2, cy, COLOR.clay); }
      text(g, `V = ${vNow.toFixed(2)} V   I = V / R = ${si(amps, "A")}`.replaceAll("-", "−"), mid, y1 + 22, { size: 13 });

      // the trace: the source's voltage over the last 2 s
      const cx0 = wide ? w * 0.6 : 26, cx1 = w - 18, cy0 = wide ? 40 : y1 + 44, cy1 = h - 12;
      const half = (cy1 - cy0) / 2, zero = cy0 + half, k = (half - 6) / 9;
      g.strokeStyle = COLOR.line; g.lineWidth = 1;
      g.strokeRect(cx0, cy0, cx1 - cx0, cy1 - cy0);
      g.beginPath(); g.moveTo(cx0, zero); g.lineTo(cx1, zero); g.stroke();
      text(g, "0 V", cx0 + 4, zero - 4, { align: "left", size: 11, color: COLOR.dim });
      const mark = (v: number, name: string, below = false) => {
        g.setLineDash([4, 4]); g.strokeStyle = COLOR.dim;
        g.beginPath(); g.moveTo(cx0, zero - v * k); g.lineTo(cx1, zero - v * k); g.stroke(); g.setLineDash([]);
        // a short plot leaves no room between this line and 0 V: the words go under the 0 V line
        const y = below && v * k < 17 ? zero + 13 : zero - v * k + (below ? 13 : -4);
        text(g, name, cx1 - 4, y, { align: "right", size: 11, color: COLOR.dim });
      };
      if (hz > 0 && peak > 0) {
        mark(peak, `peak ${peak.toFixed(1)} V`);
        mark(peak / Math.SQRT2, `RMS ${(peak / Math.SQRT2).toFixed(2)} V`, true);
        if (wide || h > 300) text(g, `peak-to-peak ${(2 * peak).toFixed(1)} V`, (cx0 + cx1) / 2, cy1 - 6, { size: 11, color: COLOR.dim });
      }
      g.strokeStyle = COLOR.ink; g.lineWidth = 2; g.beginPath();
      const span = 2;
      for (let i = 0; i <= 120; i++) {
        const tt = t - span + (i / 120) * span, v = hz === 0 ? peak : peak * Math.sin(2 * Math.PI * hz * tt);
        const x = cx0 + (i / 120) * (cx1 - cx0), y = zero - v * k;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.stroke();
      text(g, hz === 0 ? "DC: one way, steady" : "AC: it swings both ways", (cx0 + cx1) / 2, cy0 - 8, { size: 12 });
    },
  });
};
