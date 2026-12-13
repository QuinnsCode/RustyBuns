// The microcontroller lesson's wonder (#7360): inside the chip, slowed down by millions. A clock ticks; on each tick the
// processor fetches the next step of its program from flash; one step sets an output pin, whose two transistors (a
// P-type FET to the supply, an N-type to ground) switch it high or low. Beside it, the general case Q Keys does not do: an
// example keyboard scanning its key matrix one row at a time. The program's steps are Q Keys' main loop in words (firmware/keys/main.c), one step a tick: a
// simplification, since each is many machine instructions. The matrix is an example keyboard's: Q Keys has none, it
// gets its notes over MIDI. With the diodes off, three keys held in an L make a fourth, ghost key.
import { dot, ELECTRON, figureCanvas, figureFrame, font, frameLoop, HOLE, legendItem, palette, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

const PROGRAM = ["take MIDI bytes from the ring", "Div knob read? keep it", "set the gate pin (PA6)", "set the clock pin (PA7)", "DAC to write? send it", "jump back to the top"];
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
  const f = figureFrame(el, "Inside a microcontroller: a clock, Q Keys' program stepping, an output pin's two transistors, and an example keyboard's key matrix scanned row by row");
  const pal = palette();
  let rate = 3, set = 3, diodes = 0, pc = still ? 3 : 0, row = 2, acc = 0, ticks = 0, pin = still;
  const seen: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false));
  const held = () => KEY_SETS[set];
  const rescan = () => { for (let r = 0; r < N; r++) seen[r] = seenOnRow(held(), r, diodes > 0); };
  rescan();

  const { redraw } = figureCanvas(f, "The clock, the program, the output pin and the key matrix", (w) => (w < 520 ? Math.max(620, w * 1.85) : Math.max(470, w * 0.6)), (c) => {
    const g = c.ctx, narrow = c.w < 520, W = c.w, H = c.h;
    g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
    // 1. the clock: a square wave sliding left as the tick's time runs on (acc is how far into this tick we are)
    const ch = 40, cy = 10;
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
    // 2. Q Keys' program in flash, the step being fetched lit
    const py = cy + ch + 26, colW = narrow ? W - 20 : W * 0.46, lineH = 20;
    font(g, 12, 600); g.fillText("flash: Q Keys' main loop", 10, py + 12);
    PROGRAM.forEach((s, i) => {
      const y = py + 20 + i * lineH, on = i === pc;
      g.fillStyle = on ? HOLE : pal.panel; g.beginPath(); g.roundRect(10, y, colW, lineH - 3, 5); g.fill();
      g.fillStyle = on ? pal.bg : pal.soft; font(g, 12, on ? 700 : 400); g.fillText(`${i}  ${s}`, 18, y + 12);
    });
    // 3. the output pin: P-FET from 5 V, N-FET to ground, one on at a time; it changes only when step 2 runs
    const ox = narrow ? 10 : W * 0.52, oy = narrow ? py + 20 + PROGRAM.length * lineH + 12 : py, ow = narrow ? W - 20 : W * 0.46 - 10;
    const midX = ox + ow * 0.35, top = oy + 30, bot = oy + 160, mid = (top + bot) / 2;
    font(g, 12, 600); g.fillStyle = pal.text; g.fillText("PA6, Q Keys' gate pin: set at step 2", ox, oy + 12);
    const fet = (y: number, on: boolean, name: string) => {
      g.strokeStyle = on ? ELECTRON : pal.line; g.lineWidth = on ? 3 : 1.5;
      g.beginPath(); g.moveTo(midX, y - 18); g.lineTo(midX, y + 18); g.stroke();
      g.strokeStyle = pal.soft; g.lineWidth = 1.5; g.beginPath(); g.moveTo(midX - 10, y - 12); g.lineTo(midX - 10, y + 12); g.moveTo(midX - 30, y); g.lineTo(midX - 10, y); g.stroke();
      font(g, 11); g.fillStyle = on ? pal.text : pal.soft; g.fillText(`${name}: ${on ? "on" : "off"}`, midX + 8, y + 4);
    };
    g.strokeStyle = pal.soft; g.lineWidth = 1.5; g.beginPath(); g.moveTo(midX, top); g.lineTo(midX, top + 10); g.moveTo(midX, bot - 10); g.lineTo(midX, bot); g.stroke();
    font(g, 11); g.fillStyle = pal.soft; g.fillText("5 V", midX + 6, top + 4); g.fillText("0 V", midX + 6, bot + 4);
    fet(top + 30, pin, "P-FET"); fet(bot - 30, !pin, "N-FET");
    g.strokeStyle = pin ? HOLE : ELECTRON; g.lineWidth = 3; g.beginPath(); g.moveTo(midX, mid); g.lineTo(ox + ow - 10, mid); g.stroke();
    dot(g, ox + ow - 10, mid, 5, pin ? HOLE : ELECTRON);
    font(g, 12, 700); g.fillStyle = pal.text; g.textAlign = "right"; g.fillText(pin ? "pin: 5 V (high)" : "pin: 0 V (low)", ox + ow - 10, mid - 10); g.textAlign = "left";
    // 4. the general case, not Q Keys: an example keyboard's matrix. Its row is driven low (teal), its columns pulled up
    const mx = narrow ? 10 : W * 0.52, my = narrow ? bot + 52 : bot + 46, size = Math.min(narrow ? (W - 80) / N : (W * 0.46 - 70) / N, (H - my - 20) / N, 46);
    font(g, 12, 600); g.fillStyle = pal.text; g.fillText("an example keyboard (not Q Keys): its matrix,", mx, my - 26);
    g.fillText(`row R${row} driven low, one row each pass of its loop`, mx, my - 10);
    const hk = held(), cx = (k: number) => mx + 30 + k * size + size / 2, cyy = (r: number) => my + 6 + r * size + size / 2;
    // the lines first, then the keys on top, then the words
    for (let r = 0; r < N; r++) { g.strokeStyle = r === row ? ELECTRON : pal.line; g.lineWidth = r === row ? 3 : 1; g.beginPath(); g.moveTo(mx + 22, cyy(r)); g.lineTo(mx + 30 + N * size, cyy(r)); g.stroke(); }
    for (let k = 0; k < N; k++) { g.strokeStyle = pal.line; g.lineWidth = 1; g.beginPath(); g.moveTo(cx(k), my); g.lineTo(cx(k), my + 6 + N * size); g.stroke(); }
    // the ghost's path, with three keys in an L and row 2 driven: column 2 → key (0,2) → row 0 → key (0,0) backwards →
    // column 0 → key (2,0) → row 2. A diode in each key stops it at key (0,0), the one it would cross backwards.
    const L = set === 3 && row === 2;
    if (L) {
      g.strokeStyle = pal.main; g.lineWidth = 2.5; g.setLineDash([5, 4]); g.beginPath();
      g.moveTo(cx(2), cyy(2)); g.lineTo(cx(2), cyy(0)); g.lineTo(cx(0), cyy(0));
      if (!diodes) { g.lineTo(cx(0), cyy(2)); }
      g.stroke(); g.setLineDash([]);
    }
    for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) {
      const x = cx(k) - size * 0.3, y = cyy(r) - size * 0.3, s = size * 0.6, isHeld = hk.some(([a, b]) => a === r && b === k), ghost = r === row && seen[r][k] && !isHeld;
      g.fillStyle = isHeld ? HOLE : pal.panel; g.beginPath(); g.roundRect(x, y, s, s, 4); g.fill();
      if (ghost) { g.strokeStyle = pal.text; g.lineWidth = 1.5; g.setLineDash([3, 2]); g.beginPath(); g.roundRect(x, y, s, s, 4); g.stroke(); g.setLineDash([]); }
      if (diodes) {
        // a small diode at the key's corner: a triangle pointing from column to row, and its bar
        const dx = x + s - 2, dy = y + 2, d = Math.max(4, size * 0.12);
        g.fillStyle = pal.soft; g.beginPath(); g.moveTo(dx - d, dy); g.lineTo(dx, dy); g.lineTo(dx - d / 2, dy + d); g.closePath(); g.fill();
        g.fillRect(dx - d, dy + d, d, 1.5);
      }
    }
    if (L && diodes) { font(g, 11, 700); g.fillStyle = pal.text; g.textAlign = "center"; g.fillText("blocked", cx(0), cyy(0) - size * 0.36); g.textAlign = "left"; }
    for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) {
      if (!(r === row && seen[r][k] && !hk.some(([a, b]) => a === r && b === k))) continue;
      // on a patch of the background: the word sits on the driven row's line
      font(g, 11, 700); g.textAlign = "left"; g.fillStyle = pal.bg; g.fillRect(cx(k) + size * 0.34 - 2, cyy(r) - 6, g.measureText("ghost").width + 4, 13);
      g.fillStyle = pal.text; g.fillText("ghost", cx(k) + size * 0.34, cyy(r) + 4);
    }
    font(g, 11); g.fillStyle = pal.soft;
    for (let r = 0; r < N; r++) g.fillText(`R${r}`, mx, cyy(r) + 4);
  });
  legendItem(f, HOLE, "band", "gold: high, a key held, the step now");
  legendItem(f, ELECTRON, "line", "teal: low, a FET conducting, the driven row");
  legendItem(f, pal.text, "box", "a ghost: read as down, not held");
  legendItem(f, pal.main, "dash", "the ghost current's path");
  const seenNow = () => seen.flat().filter(Boolean).length;
  const show = () => setReadout(f, [["step", `${pc}`], ["row driven", `R${row}`], ["keys read down", `${seenNow()}`], ["held", `${held().length}`], ["pin", pin ? "5 V" : "0 V"]]);
  slider(f, { label: "Clock", min: 1, max: 12, step: 1, value: rate, show: (v) => `${v} ticks/s (slowed)`, onInput: (v) => { rate = v; } });
  slider(f, { label: "Keys held", min: 0, max: 3, step: 1, value: set, show: (v) => ["none", "one", "two in a column", "three in an L"][v], onInput: (v) => { set = v; rescan(); redraw(); show(); } });
  slider(f, { label: "Diodes", min: 0, max: 1, step: 1, value: diodes, show: (v) => (v ? "one per key" : "none"), onInput: (v) => { diodes = v; rescan(); redraw(); show(); } });
  redraw(); show();
  frameLoop(f, still, (dt) => {
    acc += dt * rate;
    let moved = false;
    while (acc >= 1) {
      acc -= 1; ticks++; moved = true;
      pc = (pc + 1) % PROGRAM.length;
      // step 2 sets the gate pin: high while a key is held (on the real rig, the keyboard sends its notes as MIDI)
      if (pc === 2) pin = held().length > 0;
      // the keyboard's own loop drives its next row once per pass
      if (pc === 0) row = (row + 1) % N;
    }
    redraw();
    if (moved) show();
  });
  el.dataset.figure = "on";
  return f.dispose;
};
