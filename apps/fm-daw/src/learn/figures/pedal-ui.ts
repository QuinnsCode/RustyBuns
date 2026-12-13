// What the Circuits advanced A figures (#7358, slice 5) draw alike, on top of figure-ui.ts: a wave whose part above
// zero is gold (positive) and below zero teal (negative), a block with a full border, harmonics as bars, and a log
// frequency axis. Each figure keeps its own layout.
import { ELECTRON, HOLE, font, type Palette } from "./figure-ui.ts";

/** A wave in a box: x0..x1 wide, `mid` its zero line, `half` pixels for `scale` volts. `at(i)` is sample i of `n`. */
export function wave(ctx: CanvasRenderingContext2D, o: { x0: number; x1: number; mid: number; half: number; scale: number; n: number; at: (i: number) => number; width?: number; dash?: string }) {
  const { x0, x1, mid, half, scale, n, at } = o;
  const xy = (i: number): [number, number] => [x0 + ((x1 - x0) * i) / n, mid - Math.max(-1.15, Math.min(1.15, at(i) / scale)) * half];
  ctx.lineWidth = o.width ?? 2.5;
  ctx.lineJoin = "round";
  if (o.dash) {
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = o.dash;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const [x, y] = xy(i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  // clip the same path twice: gold above the zero line, teal below
  for (const [color, top, bottom] of [[HOLE, mid - half * 1.3, mid], [ELECTRON, mid, mid + half * 1.3]] as const) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 2, top, x1 - x0 + 4, bottom - top);
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const [x, y] = xy(i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.restore();
  }
}

/** A rounded block with a full border all round, its name in it. `lit` 0 to 1 glows it. */
export function block(ctx: CanvasRenderingContext2D, pal: Palette, x: number, y: number, w: number, h: number, name: string, lit = 0) {
  ctx.save();
  if (lit > 0) { ctx.shadowColor = HOLE; ctx.shadowBlur = 18 * lit; }
  ctx.fillStyle = pal.panel;
  ctx.strokeStyle = lit > 0.5 ? HOLE : pal.soft;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  font(ctx, 12, 700);
  ctx.fillStyle = pal.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, x + w / 2, y + 13);
}

/** Harmonics 1 to n as bars in dB below the first (0 dB at the top, `floor` at the bottom), numbered under. */
export function bars(ctx: CanvasRenderingContext2D, pal: Palette, dbs: readonly number[], x0: number, y0: number, w: number, h: number, floor = -60) {
  const slot = w / dbs.length;
  font(ctx, 11);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "right";
  ctx.fillStyle = pal.soft;
  for (const d of [0, floor / 2, floor]) { const y = y0 + (d / floor) * h; ctx.fillText(`${d} dB`, x0 - 4, y + 4); ctx.fillStyle = pal.line; ctx.fillRect(x0, y, w, 1); ctx.fillStyle = pal.soft; }
  ctx.textAlign = "center";
  dbs.forEach((d, i) => {
    const level = Math.max(0, 1 - Math.max(d, floor) / floor), x = x0 + i * slot + slot * 0.2;
    ctx.fillStyle = i % 2 === 0 ? HOLE : pal.soft; // odd harmonics gold, even grey
    ctx.fillRect(x, y0 + h * (1 - level), slot * 0.6, h * level);
    ctx.fillStyle = pal.soft;
    ctx.fillText(String(i + 1), x + slot * 0.3, y0 + h + 13);
  });
}

/** A log axis from `lo` to `hi`: the pixel for value `v`. */
export const logX = (v: number, lo: number, hi: number, x0: number, x1: number) => x0 + ((x1 - x0) * Math.log(v / lo)) / Math.log(hi / lo);

/** Frequency ticks people read. */
export const F_TICKS = [[20, "20"], [100, "100"], [1000, "1k"], [10000, "10k"], [20000, "20k"]] as const;
