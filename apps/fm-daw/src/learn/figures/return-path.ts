// The ground-planes lesson's wonder (#7360): a trace from a chip to a load over a ground plane, seen from above, and
// its return current drawn as moving streams in the plane. At low frequency the return spreads and takes the short,
// wide way back (least resistance); at high frequency it gathers under the trace (least inductance), spread as
// 1 / (1 + (x/h)²). Cut a slot across under the trace and the return has to go round its end: the loop it makes with
// the trace grows, and its area is printed. The blend between the two ways is one pole (board-maths.ts `hugsTrace`),
// a simplification that shows the trend, not a field solver.
import { hugsTrace } from "./board-maths.ts";
import { boardHeight, drawnFigure, fit, font, LOOK, type Drawing } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

type P = [number, number];
const BOX = [0, 0, 60, 40] as const;
const S: P = [8, 14], L: P = [52, 14];
/** The trace: up from the chip, across, down to the load (mm, Y up). */
const TRACE: P[] = [S, [8, 34], [52, 34], L];
/** The board's dielectric: the trace sits h above the plane (1.6 mm two-layer board). */
const H = 1.5;
/** R / (2πL) for these rough numbers: 3 mΩ, 30 nH. */
const KNEE = 3e-3 / (2 * Math.PI * 30e-9);
const LINES = 11, SAMPLES = 90, SLOT_X = 30, SLOT_W = 3;

const along = (pts: P[], u: number): { p: P; n: P } => {
  const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
  let d = u * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const a = pts[i], b = pts[i + 1], k = seg[i] ? Math.min(1, d / seg[i]) : 0, tx = (b[0] - a[0]) / seg[i], ty = (b[1] - a[1]) / seg[i];
      return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], n: [-ty, tx] };
    }
    d -= seg[i];
  }
  return { p: pts[0], n: [0, 1] };
};

/** One return stream, from the load back to the chip: `q` in (−1, 1) says which (0 is the middle one). */
export function stream(q: number, hz: number, slotLen: number): P[] {
  const a = hugsTrace(hz, KNEE), back = [...TRACE].reverse();
  const off = H * Math.tan((Math.PI / 2) * q * 0.86), sag = 9 * Math.tan((Math.PI / 2) * q * 0.8);
  const out: P[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const u = i / SAMPLES;
    // low: an arc from L to S that bows by `sag` (the field lines between two points are arcs like these)
    const lo: P = [L[0] + (S[0] - L[0]) * u, L[1] + 4 * sag * u * (1 - u)];
    const { p, n } = along(back, u), hi: P = [p[0] + n[0] * off, p[1] + n[1] * off];
    let x = lo[0] + (hi[0] - lo[0]) * a, y = lo[1] + (hi[1] - lo[1]) * a;
    // the slot, from the top edge down: the current goes round its bottom end
    const end = BOX[3] - slotLen, near = Math.abs(x - SLOT_X);
    if (slotLen > 0 && near < SLOT_W * 3 && y > end - 1.2) {
      const wgt = 0.5 + 0.5 * Math.cos((Math.PI * near) / (SLOT_W * 3));
      y = y + (Math.min(y, end - 1.2 - Math.abs(q) * 2) - y) * wgt;
    }
    x = Math.min(BOX[2] - 0.5, Math.max(0.5, x)); y = Math.min(BOX[3] - 0.5, Math.max(0.5, y));
    out.push([x, y]);
  }
  return out;
}

/** The loop the current goes round, in mm²: the area between the trace and the middle return stream seen from above,
 *  plus the strip between the trace and the plane under it (h times the trace's length). */
export function loopArea(hz: number, slotLen: number): number {
  const ring = [...TRACE, ...stream(0, hz, slotLen)];
  let s = 0;
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; s += a[0] * b[1] - b[0] * a[1]; }
  const len = TRACE.slice(1).reduce((t, q, i) => t + Math.hypot(q[0] - TRACE[i][0], q[1] - TRACE[i][1]), 0);
  return Math.abs(s) / 2 + H * len;
}

const hzText = (v: number) => { const f = 10 ** v; return f >= 1e6 ? `${(f / 1e6).toFixed(1)} MHz` : f >= 1e3 ? `${(f / 1e3).toFixed(1)} kHz` : `${f.toFixed(0)} Hz`; };

export const mount: MountFigure = (el, { still }) => {
  const draw = (f: Drawing, sec: number) => {
    const { g, w, h } = f, hz = 10 ** f.values[0], slot = f.values[1];
    const narrow = w < 520, bf = fit(BOX, 10, narrow ? 38 : 24, w - 20, h - (narrow ? 48 : 34));
    const at = (p: P): P => [bf.px(p[0]), bf.py(p[1])];
    const [x0, y0] = at([BOX[0], BOX[3]]), [x1, y1] = at([BOX[2], BOX[1]]);
    g.fillStyle = "#1d3a2f"; g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 6); g.fill();
    if (slot > 0) { const [sx, sy] = at([SLOT_X - SLOT_W / 2, BOX[3]]); g.fillStyle = LOOK.sky; g.fillRect(sx, sy, SLOT_W * bf.s, slot * bf.s); }
    // the return streams, with current moving along them (load → chip)
    for (let k = 0; k < LINES; k++) {
      const q = (k - (LINES - 1) / 2) / ((LINES - 1) / 2 + 0.6), pts = stream(q, hz, slot).map(at);
      g.strokeStyle = "rgba(47,183,156,.28)"; g.lineWidth = 1.4;
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      g.fillStyle = LOOK.pine;
      for (let d = 0; d < 3; d++) {
        const u = ((still ? 0.15 : sec * 0.22) + d / 3 + k * 0.07) % 1, p = pts[Math.round(u * SAMPLES)];
        g.beginPath(); g.arc(p[0], p[1], 2.6, 0, 6.283); g.fill();
      }
    }
    // the trace on top
    g.strokeStyle = LOOK.gold; g.lineWidth = Math.max(3, 0.6 * bf.s); g.lineJoin = "round"; g.lineCap = "round";
    g.beginPath(); TRACE.map(at).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    for (const [p, say] of [[S, "chip"], [L, "load"]] as const) {
      const [x, y] = at(p);
      g.fillStyle = LOOK.ink; g.fillRect(x - 6, y - 6, 12, 12);
      font(g, 11, 700); g.textAlign = "center"; g.fillText(say, x, y + 20);
    }
    // the scale, and what the numbers are now
    const [bx, by] = at([2, 2]);
    g.strokeStyle = LOOK.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + 10 * bf.s, by); g.stroke();
    font(g, 11, 600); g.textAlign = "left"; g.fillStyle = LOOK.ink; g.fillText("10 mm", bx, by - 4);
    font(g, 13, 700); g.fillStyle = LOOK.ink;
    const a = hugsTrace(hz, KNEE);
    const head = a > 0.7 ? "High frequency: the return hugs the trace" : a < 0.3 ? "Low frequency: the return takes the wide, short way" : "In between: the return is moving under the trace";
    // on a phone a heading too wide for the canvas goes on two lines, split at its colon, the loop beside its first
    const two = narrow && g.measureText(head).width > w - 24, cut = head.indexOf(": ");
    g.fillText(two ? head.slice(0, cut + 1) : head, 12, 15);
    if (two) g.fillText(head.slice(cut + 2), 12, 31);
    g.fillStyle = LOOK.goldLit; font(g, 12, 600);
    const loop = `loop ${Math.round(loopArea(hz, slot))} mm²`;
    if (narrow && !two) g.fillText(loop, 12, 31);
    else { g.textAlign = "right"; g.fillText(loop, w - 12, 15); }
  };
  return drawnFigure(el, {
    label: "A trace over a ground plane and its return current: spread out at low frequency, under the trace at high frequency, and forced round a slot cut in the plane, which makes the loop bigger.",
    still, height: boardHeight(el),
    controls: [
      { label: "Frequency", min: 1, max: 7, step: 0.05, value: 6, show: hzText },
      { label: "Slot in the plane", min: 0, max: 30, step: 1, value: 0, show: (v) => `${v} mm` },
    ],
    legend: [
      { color: LOOK.gold, text: "trace (top copper)", mark: "line" },
      { color: LOOK.pine, text: "return current in the plane", mark: "band" },
      { color: "#1d3a2f", text: "ground plane (bottom copper)", mark: "band" },
      { color: LOOK.sky, text: "slot: no copper", mark: "band" },
    ],
    draw,
  });
};
