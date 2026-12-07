// The board-test lesson's wonder (#7360): Q Dist's real board (q-dist.ts) and a meter's two probes. Step through the
// nets: each lights up, and the meter reads it. In continuity mode both probes sit on two pads of the same net and the
// meter reads the copper between them. In volts mode the black probe sits on ground and the red one on the net, with
// 9 V in and the effect on: the DC voltage a working board shows there. Those voltages are worked out in
// boards-b-maths.ts (qDistPower) from the circuit; the table below says which one each net sits at, and why.
import { traceMilliohms } from "./board-maths.ts";
import { meterReads, qDistPower } from "./boards-b-maths.ts";
import { boardHeight, drawnFigure, ELECTRON, fit, font, LOOK, type Drawing } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { qDist } from "./q-dist.ts";

const P = qDistPower(9, true);
/** Each net's DC voltage to ground, by its name (board-data.ts names a net with no name by its pins), and why. */
const VOLTS: Record<string, [number | null, string]> = {
  "D3.pin1 · J3.POS": [9, "the adapter"],
  V9: [P.v9, "9 V less D3's drop"],
  VREF: [P.vref, "half of V9: R6 = R7"],
  "C1.pin2 · R1.pin1 · U1.INP": [meterReads(P.vref, 1e6), `really ${P.vref.toFixed(2)} V: R1 (1 MΩ) and the 10 MΩ meter divide it`],
  "U1.INN · R2.pin1 · RV1.pin3 · RV1.pin2": [P.vref, "the op-amp holds it at INP"],
  "U1.OUT · R3.pin1 · R4.pin1": [P.vref, "DC gain 1: C2 blocks DC"],
  "R2.pin2 · C2.pin1": [P.vref, "no DC current in R2"],
  "R3.pin2 · RV1.pin1": [P.vref, "no DC current in R3"],
  "R4.pin2 · D1.pin1 · D2.pin2 · R5.pin1": [P.vref, "the diodes have 0 V across"],
  TONE: [P.vref, "C3 and C4 block DC"],
  IN: [0, "R8 pulls it to ground"],
  "J1.TIP · J4.A2": [0, "the switch joins it to IN"],
  "C4.pin2 · RV2.pin3": [0, "RV2 to ground"],
  OUT: [0, "RV2's wiper, from ground"],
  "J2.TIP · J4.B2": [0, "the switch joins it to OUT"],
  "R9.pin2 · LED1.A": [P.ledV, "the LED's drop"],
  "LED1.K · J4.C2": [0, "the switch grounds it"],
  "J4.A1 · J4.B1": [null, "floats with the effect on"],
  GND: [0, "ground"],
};

export const mount: MountFigure = (el, { still }) => {
  const { board, nets, traceNet } = qDist();
  const padOf = new Map(board.pads.map((p) => [p.name, p]));
  // the nets a probe can reach (two pads on the board), ground last
  const shown = nets.map((n, i) => ({ n, i, pads: n.pins.map((p) => padOf.get(p)).filter((p) => p !== undefined) }))
    .filter((s) => s.pads.length >= 2).sort((a, b) => Number(a.n.name === "GND") - Number(b.n.name === "GND"));
  const gnd = padOf.get("J3.NEG") ?? board.pads[0];
  // the copper of each net, in squares (length ÷ width), all of it in a row: an upper bound on what the meter reads
  const squares = new Map<number, number>();
  board.traces.forEach((t, k) => {
    let len = 0;
    for (let j = 1; j < t.pts.length; j++) len += Math.hypot(t.pts[j][0] - t.pts[j - 1][0], t.pts[j][1] - t.pts[j - 1][1]);
    squares.set(traceNet[k], (squares.get(traceNet[k]) ?? 0) + traceMilliohms(len, Math.max(t.w, 0.05)));
  });
  let auto = !still, last = -1, lastSec = 0, cycle = 0;
  const red = { x: 0, y: 0 }, black = { x: gnd.x, y: gnd.y };

  const draw = (f: Drawing, sec: number) => {
    const { g, w, h } = f;
    const dt = Math.min(0.1, Math.max(0, sec - lastSec)); lastSec = sec;
    if (auto) {
      if (last >= 0 && f.values[0] !== last) auto = false;
      else {
        // each net twice: its continuity, then its voltage
        const k = Math.floor(sec / 2.5);
        if (k !== cycle) { cycle = k; f.set(1, k % 2); if (k % 2 === 0) f.set(0, (f.values[0] + 1) % shown.length); }
        last = f.values[0];
      }
    }
    const s = shown[Math.round(f.values[0])] ?? shown[0], volts = f.values[1] >= 0.5;
    const a = s.pads[0], b = volts ? gnd : s.pads[s.pads.length - 1];
    // the probes glide to their pads: each frame closes the same share of the gap per second
    const k = still ? 1 : 1 - Math.exp(-dt * 7);
    if (red.x === 0 && red.y === 0) { red.x = a.x; red.y = a.y; }
    red.x += (a.x - red.x) * k; red.y += (a.y - red.y) * k; black.x += (b.x - black.x) * k; black.y += (b.y - black.y) * k;

    const narrow = w < 520, top = 64;
    const bf = fit(board.box, 8, top, w - 16, h - top - 8), X = bf.px, Y = bf.py;
    g.fillStyle = LOOK.sky; g.fillRect(0, 0, w, h);
    g.fillStyle = LOOK.board; g.beginPath(); g.roundRect(X(board.box[0]), Y(board.box[3]), (board.box[2] - board.box[0]) * bf.s, (board.box[3] - board.box[1]) * bf.s, 6); g.fill();
    board.traces.forEach((tr, i) => {
      const on = traceNet[i] === s.i;
      g.strokeStyle = on ? LOOK.clayLit : tr.layer === "top" ? "rgba(201,138,75,.4)" : "rgba(91,143,214,.35)";
      g.lineWidth = Math.max(on ? 2.4 : 1, tr.w * bf.s); g.lineCap = "round";
      g.beginPath(); tr.pts.forEach(([x, y], j) => (j ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke();
    });
    const lit = new Set(s.n.pins);
    for (const p of board.pads) {
      const on = lit.has(p.name), pw = Math.max(3, p.w * bf.s), ph = Math.max(3, p.h * bf.s);
      g.fillStyle = on ? LOOK.clayLit : LOOK.top;
      if (p.square) g.fillRect(X(p.x) - pw / 2, Y(p.y) - ph / 2, pw, ph); else { g.beginPath(); g.arc(X(p.x), Y(p.y), pw / 2, 0, 7); g.fill(); }
      g.fillStyle = LOOK.hole; g.beginPath(); g.arc(X(p.x), Y(p.y), Math.max(1, (p.drill * bf.s) / 2), 0, 7); g.fill();
    }
    // the meter, top left, and its leads to the probe tips
    const mx = 12, my = 8, mw = Math.min(w - 24, 430), mh = top - 16;
    const lead = (px: number, py: number, color: string) => {
      g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.moveTo(mx + mw * (color === LOOK.clay ? 0.7 : 0.85), my + mh);
      g.quadraticCurveTo(X(px) + 30, (my + mh + Y(py)) / 2, X(px), Y(py)); g.stroke();
      g.fillStyle = color; g.beginPath(); g.arc(X(px), Y(py), 5, 0, 7); g.fill();
    };
    lead(black.x, black.y, ELECTRON); lead(red.x, red.y, LOOK.clay);
    g.fillStyle = "#1d2229"; g.strokeStyle = LOOK.line; g.lineWidth = 1; g.beginPath(); g.roundRect(mx, my, mw, mh, 8); g.fill(); g.stroke();
    const [v, why] = VOLTS[s.n.name] ?? [null, "no DC path"];
    const mohm = squares.get(s.i) ?? 0;
    const reading = volts ? (v === null ? "floats" : `${v.toFixed(2)} V DC`) : `${mohm < 1 ? "< 1" : mohm.toFixed(0)} mΩ: beep`;
    g.fillStyle = LOOK.clayLit; font(g, narrow ? 15 : 17, 700); g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(reading, mx + 10, my + 14);
    g.fillStyle = LOOK.dim; font(g, 12, 500);
    const label = volts ? why : `${s.n.named ? s.n.name : s.n.pins.slice(0, 2).join(", ")}: same net`;
    // a line too long for a narrow meter goes on two, split at its colon
    const cut = label.indexOf(": ");
    if (g.measureText(label).width > mw - 20 && cut > 0) { font(g, 11, 500); g.fillText(label.slice(0, cut + 1), mx + 10, my + 29); g.fillText(label.slice(cut + 2), mx + 10, my + 41); }
    else g.fillText(label, mx + 10, my + 34);
    g.textBaseline = "alphabetic";
  };
  return drawnFigure(el, {
    label: "Q Dist's board with a meter's red and black probes on one net at a time, reading continuity or its DC voltage",
    still, height: boardHeight(el, 300), draw,
    controls: [
      { label: "Net", min: 0, max: shown.length - 1, step: 1, value: 0, show: (i) => { const n = shown[Math.round(i)]?.n; return n ? (n.named ? n.name : `${n.pins[0]} …`) : ""; } },
      { label: "Meter", min: 0, max: 1, step: 1, value: still ? 1 : 0, show: (m) => (m >= 0.5 ? "volts, 9 V in" : "continuity, power off") },
    ],
    legend: [
      { color: LOOK.clayLit, text: "the net under test", mark: "band" },
      { color: LOOK.clay, text: "red probe (+)", mark: "line" },
      { color: ELECTRON, text: "black probe (COM, −)", mark: "line" },
      { color: LOOK.top, text: "top copper", mark: "band" },
      { color: LOOK.bottom, text: "bottom copper", mark: "band" },
    ],
  });
};
