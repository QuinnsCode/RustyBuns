// The schematic-netlist lesson's wonder (#7360): Q Dist's signal path as a schematic, then as its netlist, then as the
// real board, with every pin a dot that travels from its place on the drawing to its line in the list to its pad. One
// net glows the whole way, its copper too on the board. The netlist and the pads are the kit's own (q-dist.ts); the
// schematic's places are drawn here, on a grid, the way a person would draw this circuit.
import { boardHeight, drawnFigure, fit, font, LOOK, type Drawing } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { qDist } from "./q-dist.ts";

/** Where each signal-path pin sits on the schematic, on a grid 120 wide and 60 tall (y down). */
const SCH: Record<string, [number, number]> = {
  "C1.pin1": [8, 36], "C1.pin2": [16, 36],
  "R1.pin1": [22, 40], "R1.pin2": [22, 52],
  "U1.INP": [30, 38], "U1.INN": [30, 28], "U1.OUT": [46, 33], "U1.VPOS": [38, 24], "U1.VNEG": [38, 42],
  "R2.pin1": [26, 26], "R2.pin2": [26, 18], "C2.pin1": [16, 18], "C2.pin2": [16, 8],
  "RV1.pin3": [32, 12], "RV1.pin2": [38, 7], "RV1.pin1": [44, 12],
  "R3.pin2": [50, 12], "R3.pin1": [58, 12],
  "R4.pin1": [52, 33], "R4.pin2": [62, 33],
  "D1.pin1": [66, 38], "D1.pin2": [66, 48], "D2.pin2": [72, 38], "D2.pin1": [72, 48],
  "R5.pin1": [78, 33], "R5.pin2": [88, 33],
  "C3.pin1": [92, 38], "C3.pin2": [92, 48],
  "C4.pin1": [98, 33], "C4.pin2": [106, 33],
  "RV2.pin3": [110, 33], "RV2.pin2": [114, 27], "RV2.pin1": [118, 33],
};
/** The parts the schematic draws, by their two (or three) pins: a body between them. */
const BODIES: [string, string, "R" | "C" | "D" | "pot"][] = [
  ["C1.pin1", "C1.pin2", "C"], ["R1.pin1", "R1.pin2", "R"], ["R2.pin1", "R2.pin2", "R"], ["C2.pin1", "C2.pin2", "C"],
  ["RV1.pin3", "RV1.pin1", "pot"], ["R3.pin2", "R3.pin1", "R"], ["R4.pin1", "R4.pin2", "R"], ["D1.pin1", "D1.pin2", "D"],
  ["D2.pin2", "D2.pin1", "D"], ["R5.pin1", "R5.pin2", "R"], ["C3.pin1", "C3.pin2", "C"], ["C4.pin1", "C4.pin2", "C"],
  ["RV2.pin3", "RV2.pin1", "pot"],
];
const STAGES = ["Schematic", "Netlist", "Board"];
const ease = (t: number) => t * t * (3 - 2 * t);

export const mount: MountFigure = (el, { still }) => {
  const { board, nets, traceNet } = qDist();
  // The nets the slider steps through: the ones the schematic draws a pin of, in signal order.
  const shown = nets.map((n, i) => ({ n, i })).filter(({ n }) => n.pins.some((p) => SCH[p]));
  const padOf = new Map(board.pads.map((p) => [p.name, p]));
  const pins = nets.flatMap((n, row) => n.pins.map((name, col) => ({ name, row, col, pad: padOf.get(name) ?? null })));
  let auto = !still, lastT = 0, lastNet = -1, cycle = 0;

  const draw = (f: Drawing, sec: number) => {
    const { g, w, h } = f;
    if (auto) {
      if (Math.abs(f.values[0] - lastT) > 1e-6 || (lastNet >= 0 && f.values[1] !== lastNet)) auto = false;
      else {
        // 0 → 2 → 0 in 16 s, resting a little at each stage
        const p = (sec % 16) / 16, k = Math.floor(sec / 16);
        const s = p < 0.5 ? p * 2 : 2 - p * 2, held = Math.min(2, Math.max(0, (s * 2.4 - 0.2)));
        lastT = Math.round(held * 100) / 100;
        f.set(0, lastT);
        if (k !== cycle) { cycle = k; f.set(1, (f.values[1] + 1) % shown.length); }
        lastNet = f.values[1];
      }
    }
    const t = f.values[0], pick = shown[Math.round(f.values[1])] ?? shown[0];
    const top = 34, area = { x: 10, y: top, w: w - 20, h: h - top - 8 };
    const a = ease(Math.min(1, t)), b = ease(Math.max(0, t - 1));
    // schematic grid → px
    const ss = Math.min(area.w / 124, area.h / 62), sx = area.x + (area.w - 124 * ss) / 2 + 2 * ss, sy = area.y + (area.h - 62 * ss) / 2 + ss;
    const sch = (p: [number, number]): [number, number] => [sx + p[0] * ss, sy + p[1] * ss];
    // netlist rows
    const rowH = Math.min(16, area.h / nets.length), labW = Math.min(150, area.w * 0.38), colW = Math.min(18, (area.w - labW) / 14);
    const listAt = (row: number, col: number): [number, number] => [area.x + labW + 8 + col * colW, area.y + (row + 0.5) * rowH];
    const bf = fit(board.box, area.x, area.y, area.w, area.h);
    const brd = (x: number, y: number): [number, number] => [bf.px(x), bf.py(y)];
    const lerp = (p: [number, number], q: [number, number], k: number): [number, number] => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];

    // the board under it all, fading in
    if (b > 0) {
      g.globalAlpha = b;
      const [x0, y0] = brd(board.box[0], board.box[3]), [x1, y1] = brd(board.box[2], board.box[1]);
      g.fillStyle = LOOK.board; g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 6); g.fill();
      board.traces.forEach((tr, i) => {
        const on = traceNet[i] === pick.i;
        g.strokeStyle = on ? LOOK.goldLit : tr.layer === "top" ? "rgba(201,138,75,.45)" : "rgba(91,143,214,.4)";
        g.lineWidth = Math.max(on ? 2.2 : 1, tr.w * bf.s); g.lineCap = "round";
        g.beginPath(); tr.pts.forEach(([x, y], j) => { const [px, py] = brd(x, y); if (j) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke();
      });
      g.globalAlpha = 1;
    }
    // the schematic's bodies and wires, fading out
    if (a < 1) {
      g.globalAlpha = 1 - a;
      g.strokeStyle = LOOK.dim; g.lineWidth = 1.5;
      for (const [p, q, kind] of BODIES) {
        const [x0, y0] = sch(SCH[p]), [x1, y1] = sch(SCH[q]), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, vert = Math.abs(x1 - x0) < 1;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        g.fillStyle = LOOK.sky; g.strokeStyle = LOOK.ink;
        const L = 3.2 * ss, W = 1.3 * ss;
        g.beginPath();
        if (kind === "C") { if (vert) { g.moveTo(mx - W, my - 0.5 * ss); g.lineTo(mx + W, my - 0.5 * ss); g.moveTo(mx - W, my + 0.5 * ss); g.lineTo(mx + W, my + 0.5 * ss); } else { g.moveTo(mx - 0.5 * ss, my - W); g.lineTo(mx - 0.5 * ss, my + W); g.moveTo(mx + 0.5 * ss, my - W); g.lineTo(mx + 0.5 * ss, my + W); } g.stroke(); }
        else if (kind === "D") { g.moveTo(mx - W, my - W * 0.8); g.lineTo(mx + W, my - W * 0.8); g.lineTo(mx, my + W * 0.6); g.closePath(); g.moveTo(mx - W, my + W * 0.6); g.lineTo(mx + W, my + W * 0.6); g.fill(); g.stroke(); }
        else { if (vert) g.rect(mx - W / 2, my - L / 2, W, L); else g.rect(mx - L / 2, my - W / 2, L, W); g.fill(); g.stroke(); }
        g.strokeStyle = LOOK.dim;
      }
      // the op-amp
      const [ax, ay] = sch([30, 22]), [bx, by] = sch([30, 44]), [cx, cy] = sch([46, 33]);
      g.strokeStyle = LOOK.ink; g.fillStyle = LOOK.sky; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = LOOK.dim; font(g, Math.max(11, 2.4 * ss), 600); g.textAlign = "center";
      g.fillText("U1", (ax + cx) / 2 + ss, (ay + by) / 2 + ss);
      // wires: a net with no name is drawn as lines from pin to pin; a named net as a label at each pin (no wire)
      for (const { n, i } of shown) {
        const ps = n.pins.filter((p) => SCH[p]).map((p) => sch(SCH[p]));
        const on = i === pick.i;
        g.strokeStyle = on ? LOOK.goldLit : LOOK.dim; g.lineWidth = on ? 2.5 : 1.2;
        if (!n.named) { g.beginPath(); ps.forEach(([x, y], j) => { if (j) { const [px] = ps[j - 1]; g.lineTo(px, y); g.lineTo(x, y); } else g.moveTo(x, y); }); g.stroke(); }
        else {
          g.fillStyle = on ? LOOK.goldLit : LOOK.dim; font(g, Math.max(11, 2.2 * ss), 700);
          // at phone size one label serves two pins of a net whose labels would sit on each other
          const lw = g.measureText(n.name).width, put: number[][] = [];
          for (const p of n.pins.filter((q) => SCH[q])) {
            const [x, y] = sch(SCH[p]), body = BODIES.find(([a, b]) => a === p || b === p), o = body && SCH[body[0] === p ? body[1] : body[0]];
            // the label sits on the side of its pin away from the part it ends (C2's GND is above it)
            const down = o && o[1] !== SCH[p][1] ? o[1] < SCH[p][1] : n.name === "GND" || n.name === "VREF";
            const ly = down ? y + Math.max(3.6 * ss, 13) : y - Math.max(1.6 * ss, 6);
            if (put.some(([px, py]) => Math.abs(px - x) < lw + 2 && Math.abs(py - ly) < 14)) continue;
            put.push([x, ly]); g.fillText(n.name, x, ly);
          }
        }
      }
      g.globalAlpha = 1;
    }
    // the netlist's rows, in the middle of the way
    const listA = t <= 1 ? a : 1 - b;
    if (listA > 0.02) {
      g.globalAlpha = listA; g.textAlign = "right"; font(g, Math.max(11, Math.min(12, rowH * 0.75)), 600);
      nets.forEach((n, row) => {
        const y = area.y + (row + 0.5) * rowH, on = row === pick.i;
        g.fillStyle = on ? LOOK.goldLit : LOOK.dim;
        const label = n.named ? n.name : `N${row + 1}`;
        g.fillText(label, area.x + labW, y + 4);
      });
      g.globalAlpha = 1;
    }
    // every pin: schematic place (when it has one) → netlist slot → pad
    for (const p of pins) {
      const s = SCH[p.name], l = listAt(p.row, p.col), d = p.pad ? brd(p.pad.x, p.pad.y) : l;
      let at: [number, number], alpha = 1;
      if (t <= 1) { at = s ? lerp(sch(s), l, a) : l; alpha = s ? 1 : a; } else at = lerp(l, d, b);
      const on = p.row === pick.i, r = on ? 4 : 2.6;
      g.globalAlpha = alpha;
      g.fillStyle = on ? LOOK.goldLit : t > 1 ? LOOK.top : LOOK.ink;
      if (p.pad?.square && t > 1.5) g.fillRect(at[0] - r, at[1] - r, r * 2, r * 2);
      else { g.beginPath(); g.arc(at[0], at[1], r, 0, 6.283); g.fill(); }
      if (on) { g.strokeStyle = "rgba(224,164,118,.45)"; g.lineWidth = 6; g.beginPath(); g.arc(at[0], at[1], r + 3, 0, 6.283); g.stroke(); }
    }
    g.globalAlpha = 1;
    // what is on screen, and the lit net's line of the netlist
    g.textAlign = "left"; g.fillStyle = LOOK.ink; font(g, 14, 700);
    const stage = STAGES[Math.min(2, Math.round(t))];
    g.fillText(stage, 12, 16);
    g.fillStyle = LOOK.goldLit; font(g, 12, 600);
    const line = `${pick.n.named ? pick.n.name : `N${pick.i + 1}`}: ${pick.n.pins.join(", ")}`;
    g.fillText(line.length * 6.4 > w - 24 ? `${line.slice(0, Math.max(10, Math.floor((w - 40) / 6.4)))}…` : line, 12, 30);
    if (t > 1.5) { g.textAlign = "right"; g.fillStyle = LOOK.dim; font(g, 11, 500); g.fillText(`${board.box[2] - board.box[0]} × ${board.box[3] - board.box[1]} mm`, w - 12, 16); }
  };
  return drawnFigure(el, {
    label: "Q Dist's signal path as a schematic, then its netlist, then its real board; each pin moves from its place on the drawing to its line in the list to its pad, and one net glows in all three.",
    still, height: boardHeight(el),
    controls: [
      { label: "Schematic to board", min: 0, max: 2, step: 0.01, value: still ? 2 : 0, show: (v) => STAGES[Math.min(2, Math.round(v))] },
      { label: "Net", min: 0, max: shown.length - 1, step: 1, value: Math.max(0, shown.findIndex((s) => s.n.name === "VREF")), show: (v) => { const s = shown[Math.round(v)]; return s ? (s.n.named ? s.n.name : `N${s.i + 1}`) : ""; } },
    ],
    legend: [
      { color: LOOK.goldLit, text: "the net you picked", mark: "band" },
      { color: LOOK.ink, text: "a pin", mark: "band" },
      { color: "rgba(201,138,75,.8)", text: "top copper", mark: "line" },
      { color: "rgba(91,143,214,.8)", text: "bottom copper", mark: "line" },
    ],
    draw,
  });
};
