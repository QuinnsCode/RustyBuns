// The MIDI stop's wonder (#7412): one message on the wire, bit by bit. Each byte is a row of its ten bits in the order
// they are sent (a start bit, bit 0 up to bit 7, a stop bit), the line drawn high for a 1 (the loop at rest, no
// current) and low for a 0 (current through the opto's LED). The top bit says status or data. A range input picks the
// message; the readout says its time on the wire and what Q Keys' firmware (keys.c) does with it. Rows after the
// message show the line at rest. A playhead draws the bits in at a steady, slowed-down pace; `still` draws them all.
import { BIT_US, channelOf, FRAME_BITS, frameBits, isStatus, loopMa, wireUs } from "./midi-maths.ts";
import { dataNumber, ELECTRON, figureCanvas, figureFrame, font, frameLoop, HOLE, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

interface Message { name: string; bytes: readonly number[]; says: readonly string[]; keys: string }

/** The messages the range input picks from. The notes and velocities are examples; what Q Keys does is keys.c's. */
export const MESSAGES: readonly Message[] = [
  { name: "Note-on: C4, velocity 100", bytes: [0x90, 60, 100], says: [`status: note-on, channel ${channelOf(0x90)}`, "data: note 60 (C4)", "data: velocity 100"], keys: "holds note 60, gate up, pitch code 1000" },
  { name: "Running status: C4, velocity 0", bytes: [60, 0], says: ["data: note 60 (0x90 still in force)", "data: velocity 0, a note-off"], keys: "lets go of 60; gate down if no key is held" },
  { name: "Note-off: C4, release 64", bytes: [0x80, 60, 64], says: [`status: note-off, channel ${channelOf(0x80)}`, "data: note 60 (C4)", "data: release velocity 64"], keys: "lets go of 60 (the release velocity is not used)" },
  { name: "Note-on on channel 10: C2, velocity 127", bytes: [0x99, 36, 127], says: [`status: note-on, channel ${channelOf(0x99)}`, "data: note 36 (C2)", "data: velocity 127"], keys: "listens on every channel: holds 36, pitch code 0, velocity code 4095" },
  { name: "Clock", bytes: [0xf8], says: ["real time: clock, 24 a quarter note"], keys: "one tick: sets the clock out for it, then counts it" },
  { name: "Start", bytes: [0xfa], says: ["real time: start"], keys: "tick count back to 0, clock out low" },
  { name: "Stop", bytes: [0xfc], says: ["real time: stop"], keys: "clock out low; the tick count stays" },
  { name: "Song position: 37 sixteenths", bytes: [0xf2, 37, 0], says: ["status: song position", "data: low 7 bits, 37", "data: high 7 bits, 0"], keys: "tick = (37 mod 4) × 6 = 6" },
  { name: "A clock inside a note-on", bytes: [0x90, 0xf8, 60, 100], says: ["status: note-on, channel 1", "real time: clock, inside the message", "data: note 60 (C4)", "data: velocity 100"], keys: "counts the clock at once, then finishes the note-on" },
];
const ROWS = 4;
const hex = (b: number) => `0x${b.toString(16).toUpperCase().padStart(2, "0")}`;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A MIDI message on the wire, bit by bit: each byte's start bit, eight data bits sent least first, and stop bit");
  const pal = palette();
  let pick = dataNumber(el, "msg", 0, MESSAGES.length - 1) ?? 0;
  // the playhead, in bits; it moves 6 bits a second (31 250 / 6: about 5 200 times slower than the wire) and rests 1.5 s at the end
  let bits = 0;
  const NONE: Message = { name: "", bytes: [], says: [], keys: "" };
  const msg = (): Message => MESSAGES[pick] ?? NONE;
  const total = () => msg().bytes.length * FRAME_BITS;

  const { redraw } = figureCanvas(f, "The message's bytes as rows of bits on the wire", (w) => 14 + ROWS * (w < 520 ? 84 : 78), (c) => {
    const g = c.ctx, W = c.w, narrow = W < 520, rowH = narrow ? 84 : 78, x0 = 10, x1 = W - 10, lead = narrow ? 16 : 26, xs = x0 + lead, cell = (x1 - xs) / FRAME_BITS;
    const m = msg(), shown = still ? total() : Math.min(bits, total());
    g.fillStyle = pal.bg; g.fillRect(0, 0, W, c.h);
    for (let r = 0; r < ROWS; r++) {
      const y0 = 10 + r * rowH, hi = y0 + 24, lo = y0 + 46, byte = m.bytes[r];
      // the row's title: the byte and what it is, its time on the right
      font(g, narrow ? 12 : 13, 600); g.textAlign = "left"; g.textBaseline = "alphabetic";
      if (byte === undefined) { g.fillStyle = pal.soft; g.fillText("line at rest: no current, reads as 1", x0, y0 + 10); }
      else {
        g.fillStyle = isStatus(byte) ? HOLE : ELECTRON; g.fillText(hex(byte), x0, y0 + 10);
        const hw = g.measureText(`${hex(byte)}  `).width;
        g.fillStyle = pal.text; g.fillText(m.says[r] ?? "", x0 + hw, y0 + 10);
        const time = `${(r * wireUs(1)).toFixed(0)}–${((r + 1) * wireUs(1)).toFixed(0)} µs`, tw = g.measureText(time).width;
        if (x0 + hw + g.measureText(m.says[r] ?? "").width + 16 < x1 - tw) { g.fillStyle = pal.soft; g.textAlign = "right"; g.fillText(time, x1, y0 + 10); }
      }
      // faint cell lines and the bit names under them: S, 0 to 7, P (the stop bit)
      const levels = byte === undefined ? Array<number>(FRAME_BITS).fill(1) : frameBits(byte);
      for (let i = 0; i < FRAME_BITS; i++) {
        const x = xs + i * cell;
        if (byte === undefined) continue;
        g.fillStyle = pal.line; g.fillRect(Math.round(x), hi - 4, 1, lo - hi + 8);
        font(g, 11); g.fillStyle = pal.soft; g.textAlign = "center";
        g.fillText(i === 0 ? "start" : i === 9 ? "stop" : `bit ${i - 1}`, x + cell / 2, lo + 16);
      }
      // the top bit's cell: a box round it, gold for a status byte, teal for data
      if (byte !== undefined) { g.strokeStyle = isStatus(byte) ? HOLE : ELECTRON; g.lineWidth = 1.5; g.strokeRect(xs + 8 * cell + 2, hi - 6, cell - 4, lo - hi + 12); }
      // the line, drawn up to the playhead (rest rows are always drawn: the line is high before and after)
      const upTo = byte === undefined ? FRAME_BITS : Math.max(0, Math.min(FRAME_BITS, shown - r * FRAME_BITS));
      g.strokeStyle = pal.text; g.lineWidth = 2; g.beginPath();
      let prev = -1;
      // a little of the line at rest before the start bit (the stop bit before it, or idle), so its falling edge shows
      if (upTo > 0) { g.moveTo(x0, hi); g.lineTo(xs, hi); prev = 1; }
      for (let i = 0; i < FRAME_BITS && i < upTo; i++) {
        const lv = levels[i] ?? 1, y = lv ? hi : lo, xa = xs + i * cell, xb = xs + Math.min(i + 1, upTo) * cell;
        if (lv === 0) { g.save(); g.globalAlpha = 0.28; g.fillStyle = ELECTRON; g.fillRect(xa, hi, xb - xa, lo - hi); g.restore(); }
        if (prev < 0) g.moveTo(xa, y); else if (prev !== lv) g.lineTo(xa, y);
        g.lineTo(xb, y);
        prev = lv;
      }
      g.stroke();
      // each bit's value, once the playhead has passed it
      font(g, 12, 700); g.textAlign = "center";
      for (let i = 0; i < Math.floor(upTo) && byte !== undefined; i++) {
        const lv = levels[i] ?? 1;
        g.fillStyle = lv ? HOLE : pal.text; g.textBaseline = "middle"; g.fillText(String(lv), xs + (i + 0.5) * cell, (hi + lo) / 2);
        g.textBaseline = "alphabetic";
      }
      // the playhead
      if (byte !== undefined && upTo > 0 && upTo < FRAME_BITS) { g.fillStyle = pal.main; g.fillRect(xs + upTo * cell - 1, hi - 8, 2, lo - hi + 16); }
    }
  });
  legendItem(f, pal.text, "line", "high: a 1, no current (the line at rest)");
  legendItem(f, ELECTRON, "band", `low: a 0, ${loopMa().toFixed(1)} mA from a typical 5 V out`);
  legendItem(f, HOLE, "box", "top bit 1: a status byte");
  legendItem(f, ELECTRON, "box", "top bit 0: a data byte");

  const show = () => {
    const m = msg(), n = m.bytes.length;
    setReadout(f, [["bytes", m.bytes.map(hex).join(" ")], ["on the wire", `${n} × ${FRAME_BITS} × ${BIT_US} µs = ${wireUs(n).toFixed(0)} µs`], ["Q Keys", m.keys]]);
  };
  slider(f, { label: "Message", min: 0, max: MESSAGES.length - 1, step: 1, value: pick, show: (v) => MESSAGES[v]?.name ?? "", onInput: (v) => { pick = v; bits = 0; show(); redraw(); } });
  note(f, "The line drawn is the voltage on Q Keys' serial in: 5 V through R2 while no current flows, near 0 V while current lights the opto's LED. Bits go least first.");
  show();
  redraw();
  frameLoop(f, still, (dt) => { bits += dt * 6; if (bits > total() + 9) bits = 0; redraw(); });
  el.dataset.figure = "on";
  return f.dispose;
};
