// The microcontroller lesson's wonder (#7360): inside the chip, slowed down by millions. A clock ticks; on each tick the
// processor fetches the next step of its program from flash; one step sets an output pin, whose two transistors (a
// P-type FET to the supply, an N-type to ground) switch it high or low; and each pass of the program scans a key matrix
// one row at a time. The program's steps are Q Keys' main loop in words (firmware/keys/main.c), one step a tick: a
// simplification, since each is many machine instructions. The matrix is an example keyboard's: Q Keys has none, it
// gets its notes over MIDI. With the diodes off, three keys held in an L make a fourth, ghost key.
import { dot, ELECTRON, figureCanvas, figureFrame, font, frameLoop, HOLE, legendItem, palette, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

const PROGRAM = ["take a MIDI byte from the ring", "Div knob read? keep it", "set the gate pin", "set the clock pin", "DAC to write? send it", "scan the next matrix row", "jump back to the top"];
const KEY_SETS: [number, number][][] = [[], [[1, 2]], [[1, 2], [2, 2]], [[0, 0], [0, 2], [2, 0]]];
const N = 4;

/** The keys the scan sees while `row` is driven low: a column reads low if a path of held keys joins it to that row.
 *  With diodes, current can only go one way through each key, so only a key on that row itself pulls its column. */
export function seenOnRow(held: readonly [number, number][], row: number, diodes: boolean): boolean[] {
  if (diodes) return Array.from({ length: N }, (_, c) => held.some(([r, k]) => r === row && k === c));
  const rows = new Set([row]), cols = new Set<number>();
  for (let grew = true; grew;) {
    grew = false;
    for (const [r, c] of held) {
      if (rows.has(r) && !cols.has(c)) { cols.add(c); grew = true; }
      if (cols.has(c) && !rows.has(r)) { rows.add(r); grew = true; }
    }
  }
  return Array.from({ length: N }, (_, c) => cols.has(c));
}

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "Inside a microcontroller: a clock, the program stepping, an output pin's two transistors and a key matrix scanned row by row");
  const pal = palette();
  let rate = 3, set = 3, diodes = 0, pc = still ? 2 : 0, row = still ? 2 : 0, acc = 0, ticks = 0;
  const seen: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false));
  const held = () => KEY_SETS[set];
  const scan = () => { seen[row] = seenOnRow(held(), row, diodes > 0); };
  for (let r = 0; r < N; r++) seen[r] = seenOnRow(held(), r, diodes > 0);
  const anyKey = () => seen.some((r) => r.some(Boolean));

  const { redraw } = figureCanvas(f, "The clock, the program, the output pin and the key matrix", (w) => (w < 520 ? w * 1.95 : w * 0.56), (c) => {
    const g = c.ctx, narrow = c.w < 520, W = c.w, H = c.h;
    g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
    // 1. the clock: a square wave, the newest tick at the right
    const ch = 40, cy = 10;
    // the wave slides left as the tick's time runs on (acc is how far into this tick we are)
    g.save(); g.beginPath(); g.rect(10, cy, W - 20, ch); g.clip();
    g.strokeStyle = HOLE; g.lineWidth = 2; g.beginPath();
    const per = (W - 20) / 12, hi = cy + 6, lo = cy + ch - 6;
    for (let i = -1; i < 13; i++) {
      const x0 = 10 + (i - acc) * per;
      if (i === -1) g.moveTo(x0, lo);
      g.lineTo(x0, hi); g.lineTo(x0 + per / 2, hi); g.lineTo(x0 + per / 2, lo); g.lineTo(x0 + per, lo);
    }
    g.stroke(); g.restore();
    font(g, 12, 600); g.fillStyle = pal.text; g.textAlign = "left";
    g.fillText(`clock: tick ${ticks} (Q Keys runs 20 000 000 a second)`, 10, cy + ch + 14);
    // 2. the program in flash, the step being fetched lit
    const py = cy + ch + 26, colW = narrow ? W - 20 : W * 0.46, lineH = 20;
    font(g, 12, 600); g.fillText("flash: the program", 10, py + 12);
    PROGRAM.forEach((s, i) => {
      const y = py + 20 + i * lineH, on = i === pc;
      g.fillStyle = on ? HOLE : pal.panel; g.beginPath(); g.roundRect(10, y, colW, lineH - 3, 5); g.fill();
      g.fillStyle = on ? "#111315" : pal.soft; font(g, 12, on ? 700 : 400); g.fillText(`${i}  ${s}`, 18, y + 12);
    });
    // 3. the output pin: P-FET from 5 V, N-FET to ground, one on at a time
    const pinHigh = anyKey(), ox = narrow ? 10 : W * 0.52, oy = narrow ? py + 20 + PROGRAM.length * lineH + 10 : py, ow = narrow ? W - 20 : W * 0.46 - 10;
    const midX = ox + ow * 0.35, top = oy + 18, bot = oy + 150, mid = (top + bot) / 2;
    font(g, 12, 600); g.fillStyle = pal.text; g.fillText("an output pin (Q Keys' gate is PA6)", ox, oy + 12);
    const fet = (y: number, on: boolean, name: string) => {
      g.strokeStyle = on ? ELECTRON : pal.line; g.lineWidth = on ? 3 : 1.5;
      g.beginPath(); g.moveTo(midX, y - 18); g.lineTo(midX, y + 18); g.stroke();
      g.strokeStyle = pal.soft; g.lineWidth = 1.5; g.beginPath(); g.moveTo(midX - 10, y - 12); g.lineTo(midX - 10, y + 12); g.moveTo(midX - 30, y); g.lineTo(midX - 10, y); g.stroke();
      font(g, 11); g.fillStyle = on ? pal.text : pal.soft; g.fillText(`${name}: ${on ? "on" : "off"}`, midX + 8, y + 4);
    };
    g.strokeStyle = pal.soft; g.lineWidth = 1.5; g.beginPath(); g.moveTo(midX, top); g.lineTo(midX, top + 10); g.moveTo(midX, bot - 10); g.lineTo(midX, bot); g.stroke();
    font(g, 11); g.fillStyle = pal.soft; g.fillText("5 V", midX + 6, top + 4); g.fillText("0 V", midX + 6, bot + 4);
    fet(top + 30, pinHigh, "P-FET"); fet(bot - 30, !pinHigh, "N-FET");
    g.strokeStyle = pinHigh ? HOLE : ELECTRON; g.lineWidth = 3; g.beginPath(); g.moveTo(midX, mid); g.lineTo(ox + ow - 10, mid); g.stroke();
    dot(g, ox + ow - 10, mid, 5, pinHigh ? HOLE : ELECTRON);
    font(g, 12, 700); g.fillStyle = pal.text; g.textAlign = "right"; g.fillText(pinHigh ? "pin: 5 V (high)" : "pin: 0 V (low)", ox + ow - 10, mid - 10); g.textAlign = "left";
    // 4. the key matrix: rows driven low one at a time, columns pulled up and read
    const mx = narrow ? 10 : W * 0.52, my = narrow ? bot + 30 : bot + 26, size = Math.min(narrow ? (W - 80) / N : (W * 0.46 - 70) / N, (H - my - 30) / N, 46);
    font(g, 12, 600); g.fillStyle = pal.text; g.fillText(`an example keyboard's matrix, row ${row} driven low`, mx, my - 6);
    const hk = held();
    for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) {
      const x = mx + 30 + k * size, y = my + 6 + r * size, isHeld = hk.some(([a, b]) => a === r && b === k), saw = seen[r][k];
      g.strokeStyle = r === row ? HOLE : pal.line; g.lineWidth = r === row ? 2 : 1;
      g.beginPath(); g.moveTo(mx + 22, y + size / 2); g.lineTo(mx + 30 + N * size, y + size / 2); g.stroke();
      g.strokeStyle = pal.line; g.lineWidth = 1; g.beginPath(); g.moveTo(x + size / 2, my); g.lineTo(x + size / 2, my + 6 + N * size); g.stroke();
      g.fillStyle = isHeld ? HOLE : saw ? "#6a5a8a" : pal.panel; g.beginPath(); g.roundRect(x + size * 0.2, y + size * 0.2, size * 0.6, size * 0.6, 4); g.fill();
      if (saw && !isHeld) { font(g, Math.max(8, Math.round(size * 0.19)), 700); g.fillStyle = pal.text; g.textAlign = "center"; g.fillText("ghost", x + size / 2, y + size / 2 + 3); g.textAlign = "left"; }
    }
    font(g, 11); g.fillStyle = pal.soft;
    for (let r = 0; r < N; r++) g.fillText(`R${r}`, mx, my + 6 + r * size + size / 2 + 4);
  });
  legendItem(f, HOLE, "band", "clay: high, held, the step now");
  legendItem(f, ELECTRON, "line", "teal: a FET conducting, a pin low");
  legendItem(f, "#6a5a8a", "band", "a key the scan sees but nobody holds");
  const show = () => setReadout(f, [["step", `${pc}`], ["row", `R${row}`], ["keys seen", `${seen.flat().filter(Boolean).length}`], ["held", `${held().length}`]]);
  slider(f, { label: "Clock", min: 1, max: 12, step: 1, value: rate, show: (v) => `${v} ticks/s (slowed)`, onInput: (v) => { rate = v; } });
  slider(f, { label: "Keys held", min: 0, max: 3, step: 1, value: set, show: (v) => ["none", "one", "two in a column", "three in an L"][v], onInput: (v) => { set = v; for (let r = 0; r < N; r++) seen[r] = seenOnRow(held(), r, diodes > 0); redraw(); show(); } });
  slider(f, { label: "Diodes", min: 0, max: 1, step: 1, value: diodes, show: (v) => (v ? "one per key" : "none"), onInput: (v) => { diodes = v; for (let r = 0; r < N; r++) seen[r] = seenOnRow(held(), r, diodes > 0); redraw(); show(); } });
  redraw(); show();
  frameLoop(f, still, (dt) => {
    acc += dt * rate;
    let moved = false;
    while (acc >= 1) {
      acc -= 1; ticks++; moved = true;
      pc = (pc + 1) % PROGRAM.length;
      if (pc === 5) { row = (row + 1) % N; scan(); }
    }
    redraw();
    if (moved) show();
  });
  return f.dispose;
};
