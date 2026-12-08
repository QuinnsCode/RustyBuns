// The firmware lesson's wonder (#7360): one key press travelling, on a time line in milliseconds. A keyboard's switch
// closes and bounces; its scan looks at it once a period; its debounce waits for the contact to stay closed; a note-on
// leaves on the MIDI wire as three bytes of ten bits; Q Keys' firmware (firmware/keys/keys.c) takes the third byte,
// raises the gate and writes the pitch to its DAC. The keyboard is an example one (its bounce, scan and debounce are
// example values you set); the MIDI timing and Q Keys' sums are ours. A playhead runs the line, slowed down.
import { keysPitchCode, keysVelCode, MIDI_BYTE_US } from "./boards-b-maths.ts";
import { ELECTRON, figureCanvas, figureFrame, font, frameLoop, HOLE, legendItem, palette, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

/** The example switch: it first closes at 0.5 ms and bounces open three times in about 2 ms. */
const OPENS: [number, number][] = [[0.8, 1.1], [1.5, 1.7], [2.1, 2.2]];
export const closedAt = (ms: number) => ms >= 0.5 && !OPENS.some(([a, b]) => ms >= a && ms < b);

/** What the example keyboard's firmware does (the same rule as keyLatencyMs): look every `scan` ms (its first look at 0.3
 *  of a period), and send the note-on on the first look at least `debounce` ms after the first look that found the key
 *  down, if every look between found it down too. A look that finds it up starts the wait again. */
export function pressTimeline(scan: number, debounce: number) {
  const looks: { at: number; closed: boolean }[] = [];
  let sendAt = -1, firstSeen = -1, runFrom = -1;
  for (let k = 0; k < 200 && sendAt < 0; k++) {
    const at = (k + 0.3) * scan, c = closedAt(at);
    looks.push({ at, closed: c });
    if (c && firstSeen < 0) firstSeen = at;
    if (!c) runFrom = -1;
    else if (runFrom < 0) runFrom = at;
    if (c && at - runFrom >= debounce - 1e-9) sendAt = at;
  }
  const bytes = [0, 1, 2].map((i) => ({ from: sendAt + (i * MIDI_BYTE_US) / 1000, to: sendAt + ((i + 1) * MIDI_BYTE_US) / 1000 }));
  return { looks, firstSeen, runFrom, sendAt, bytes, gateAt: bytes[2].to };
}

const NOTE = [0x90, 60, 100];

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A key press on a time line: the switch bouncing, the scan, the debounce wait, the three MIDI bytes and Q Keys raising its gate");
  const pal = palette();
  let scan = 1, debounce = 5, now = still ? 1e9 : 0;
  let tl = pressTimeline(scan, debounce);

  const { redraw } = figureCanvas(f, "The time line of one key press", (w) => (w < 520 ? 480 : 392), (c) => {
    const g = c.ctx, W = c.w, narrow = W < 520, lx = 8, x0 = 8, x1 = W - 12;
    const end = Math.max(12, Math.ceil(tl.gateAt + 2)), X = (ms: number) => x0 + (ms / end) * (x1 - x0), cut = Math.min(now, end);
    g.fillStyle = pal.bg; g.fillRect(0, 0, W, c.h);
    const lanes = ["switch (example keyboard)", "scan (example keyboard)", "debounce (example keyboard)", "MIDI wire, 31 250 baud: 0.96 ms", "the same 30 bits, zoomed", "Q Keys"];
    const laneH = narrow ? 72 : 58, top = 16;
    const yOf = (i: number) => top + i * laneH + 22;
    // a tick every millisecond
    font(g, 11); g.fillStyle = pal.soft; g.textAlign = "center";
    for (let ms = 0; ms <= end; ms += end > 20 ? 5 : 1) { g.fillText(`${ms}`, X(ms), c.h - 6); g.fillStyle = pal.line; g.fillRect(X(ms), top, 1, c.h - top - 20); g.fillStyle = pal.soft; }
    g.textAlign = "right"; g.fillText("ms", x1, c.h - 18);
    lanes.forEach((name, i) => {
      font(g, 12, 600); g.fillStyle = pal.text; g.textAlign = "left";
      g.fillText(name, lx, top + i * laneH + 12);
    });
    // 1. the switch's contact, drawn up to the playhead
    const y1 = yOf(0), hi = y1, lo = y1 + 24;
    g.strokeStyle = HOLE; g.lineWidth = 2; g.beginPath();
    for (let i = 0; i <= 800; i++) { const ms = (i / 800) * cut, y = closedAt(ms) ? hi : lo; if (i) g.lineTo(X(ms), y); else g.moveTo(X(ms), y); }
    g.stroke();
    // 2. the scan's looks: a ring that fills if it found the contact closed
    for (const l of tl.looks) {
      if (l.at > cut) break;
      g.strokeStyle = l.closed ? HOLE : pal.soft; g.fillStyle = HOLE; g.lineWidth = 1.5;
      g.beginPath(); g.arc(X(l.at), yOf(1) + 12, 4, 0, 7); if (l.closed) g.fill(); else g.stroke();
    }
    // 3. the debounce wait, from the run of closed looks that counted
    const runStart = tl.runFrom;
    if (cut > runStart) { g.globalAlpha = 0.4; g.fillStyle = HOLE; g.fillRect(X(runStart), yOf(2) + 4, X(Math.min(cut, tl.sendAt)) - X(runStart), 16); g.globalAlpha = 1; }
    // 4. the three bytes on the wire at their real time (a short bar: 0.96 ms), then the same bits zoomed out to the
    // full width below, each bit a box you can count: a start bit (0), eight data bits (least first), a stop bit (1)
    const b0 = tl.bytes[0].from, b1 = tl.bytes[2].to;
    if (cut > b0) { g.fillStyle = HOLE; g.fillRect(X(b0), yOf(3) + 4, Math.max(2, X(Math.min(cut, b1)) - X(b0)), 14); }
    const zy = yOf(4), zx0 = x0, zx1 = x1, bitW = (zx1 - zx0) / 30;
    if (cut > b0) {
      g.strokeStyle = pal.soft; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath();
      g.moveTo(X(b0), yOf(3) + 20); g.lineTo(zx0, zy - 4); g.moveTo(X(b1), yOf(3) + 20); g.lineTo(zx1, zy - 4); g.stroke(); g.setLineDash([]);
    }
    tl.bytes.forEach((b, k) => {
      for (let bit = 0; bit < 10; bit++) {
        const a = b.from + ((b.to - b.from) * bit) / 10;
        if (a > cut) return;
        const one = bit === 9 || (bit > 0 && ((NOTE[k] >> (bit - 1)) & 1) === 1), x = zx0 + (k * 10 + bit) * bitW;
        g.fillStyle = one ? HOLE : ELECTRON; g.fillRect(x + 1, zy + (one ? 0 : 12), bitW - 2, 10);
      }
      font(g, 11, 600); g.fillStyle = pal.text; g.textAlign = "center";
      g.fillText(["0x90: note-on", "60: C4", "100"][k], zx0 + (k * 10 + 5) * bitW, zy + 36);
    });
    // the playhead
    if (now < end) { g.fillStyle = pal.main; g.fillRect(X(cut) - 1, top, 2, c.h - top - 20); }
    // 5. Q Keys: the gate goes up when the third byte is in; the DAC gets the pitch
    if (cut >= tl.gateAt) {
      const gy = yOf(5);
      g.strokeStyle = HOLE; g.lineWidth = 3; g.beginPath(); g.moveTo(X(tl.gateAt), gy + 22); g.lineTo(X(tl.gateAt), gy); g.lineTo(X(end), gy); g.stroke();
      const code = keysPitchCode(NOTE[1]), words = `gate up · DAC A ${code} = ${(code / 1000).toFixed(3)} V · V/Oct ${((2 * code) / 1000).toFixed(3)} V`;
      font(g, 11, 600);
      const tw = g.measureText(words).width, tx = Math.max(x0, Math.min(x1 - tw, X(tl.gateAt) + 6));
      g.fillStyle = pal.bg; g.fillRect(tx - 3, gy + 5, tw + 6, 16);
      g.fillStyle = pal.text; g.textAlign = "left"; g.fillText(words, tx, gy + 17);
    }
  });
  legendItem(f, HOLE, "band", "clay: closed, a 1 bit, high");
  legendItem(f, ELECTRON, "band", "teal: a 0 bit (the line pulled low)");
  legendItem(f, HOLE, "dot", "a look that found the key down");
  const show = () => {
    setReadout(f, [["note-on sent", `${tl.sendAt.toFixed(2)} ms`], ["gate up", `${tl.gateAt.toFixed(2)} ms`], ["wire", `3 × ${MIDI_BYTE_US} µs`], ["vel code", `${keysVelCode(NOTE[2])}`], ["first close to gate", `${(tl.gateAt - 0.5).toFixed(2)} ms`]]);
  };
  const on = () => { tl = pressTimeline(scan, debounce); redraw(); show(); };
  slider(f, { label: "Scan every", min: 0.5, max: 5, step: 0.5, value: scan, show: (v) => `${v} ms`, onInput: (v) => { scan = v; on(); } });
  slider(f, { label: "Debounce", min: 1, max: 10, step: 1, value: debounce, show: (v) => `${v} ms`, onInput: (v) => { debounce = v; on(); } });
  on();
  // the playhead runs the whole line in 8 s, rests 2 s, and starts again
  frameLoop(f, still, (dt) => { const end = Math.max(12, Math.ceil(tl.gateAt + 2)); now += (dt * end) / 8; if (now > end * 1.25) now = 0; redraw(); });
  el.dataset.figure = "on";
  return f.dispose;
};
