// The layout-routing lesson's wonder (#7360): Q Dist's real board with the guitar's signal running through it as a
// glow, net by net from the input to the output, along its own copper. Beside it, a trace's cross-section to scale:
// the width IPC-2221's rule of thumb asks for the current and the temperature rise you set, against the 0.15 mm traces
// this board was routed with. Canvas 2D; the board is the kit's (q-dist.ts).
import { traceAmps, traceWidthMm } from "./board-maths.ts";
import { fit, LOOK, mountFrame, type Frame } from "./board-ui.ts";
import type { MountFigure } from "./index.ts";
import { qDist } from "./q-dist.ts";

/** The signal's nets, input to output, by a pin on each (the netlist names some of them only by their pins). */
const PATH = ["C1.pin1", "U1.INP", "U1.OUT", "R4.pin2", "R5.pin2", "C4.pin2", "RV2.pin2"];
const OURS = 0.15;

export const mount: MountFigure = (el, { still }) => {
  const { board, nets, traceNet } = qDist();
  const order = PATH.map((pin) => nets.findIndex((n) => n.pins.includes(pin)));
  const stepOf = new Map(order.map((n, k) => [n, k]));
  const part = (ref: string) => { const ps = board.pads.filter((p) => p.name.startsWith(`${ref}.`)); return ps.length ? [ps.reduce((s, p) => s + p.x, 0) / ps.length, ps.reduce((s, p) => s + p.y, 0) / ps.length] : null; };
  const tags: [string, string][] = [["U1", "U1 op-amp"], ["RV1", "Drive"], ["RV2", "Level"], ["J1", "in jack"], ["J2", "out jack"], ["J3", "9 V"], ["J4", "footswitch"]];

  const draw = (f: Frame, sec: number) => {
    const { g, w, h } = f, amps = f.values[0], rise = f.values[1];
    const wide = w > h * 1.25, side = wide ? Math.min(250, w * 0.38) : 0, low = wide ? 0 : Math.min(118, h * 0.42);
    const bf = fit(board.box, 10, 22, w - side - 20, h - low - 30);
    const at = (x: number, y: number): [number, number] => [bf.px(x), bf.py(y)];
    const [x0, y0] = at(board.box[0], board.box[3]), [x1, y1] = at(board.box[2], board.box[1]);
    g.fillStyle = LOOK.board; g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 6); g.fill();
    // the signal: one net glows at a time, in order, and the glow walks on
    const phase = still ? 3.4 : (sec * 1.1) % (PATH.length + 1.5);
    board.traces.forEach((tr, i) => {
      const k = stepOf.get(traceNet[i]), glow = k === undefined ? 0 : Math.max(0, 1 - Math.abs(phase - k) * 0.9);
      g.strokeStyle = glow > 0.05 ? `rgba(224,164,118,${0.35 + glow * 0.65})` : tr.layer === "top" ? "rgba(201,138,75,.5)" : "rgba(91,143,214,.45)";
      g.lineWidth = Math.max(1, tr.w * bf.s) + glow * 2.5; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath(); tr.pts.forEach(([x, y], j) => { const [px, py] = at(x, y); if (j) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke();
    });
    for (const p of board.pads) {
      const [px, py] = at(p.x, p.y), r = Math.max(1.5, (p.w / 2) * bf.s);
      g.fillStyle = "#d8b25c";
      if (p.square) g.fillRect(px - r, py - r, r * 2, r * 2); else { g.beginPath(); g.arc(px, py, r, 0, 6.283); g.fill(); }
      g.fillStyle = LOOK.hole; g.beginPath(); g.arc(px, py, Math.max(0.6, (p.drill / 2) * bf.s), 0, 6.283); g.fill();
    }
    g.font = "600 11px system-ui,sans-serif"; g.textAlign = "center";
    for (const [ref, say] of tags) {
      const c = part(ref);
      if (!c) continue;
      const [px, py] = at(c[0], c[1]);
      g.fillStyle = "rgba(11,14,20,.75)"; const tw = g.measureText(say).width + 8; g.fillRect(px - tw / 2, py - 18, tw, 15);
      g.fillStyle = LOOK.ink; g.fillText(say, px, py - 7);
    }
    g.textAlign = "left"; g.fillStyle = LOOK.ink; g.font = "700 13px system-ui,sans-serif";
    g.fillText(`Q Dist, ${board.box[2] - board.box[0]} × ${board.box[3] - board.box[1]} mm: the signal, input to output`, 12, 15);

    // the cross-section: needed width against ours, to the same scale
    const need = traceWidthMm(amps, rise), ourAmps = traceAmps(OURS, rise);
    const px = wide ? w - side - 4 : 12, py = wide ? 30 : h - low + 2, pw = wide ? side - 10 : w - 24, ph = wide ? h - 40 : low - 8;
    g.fillStyle = "rgba(21,24,30,.92)"; g.beginPath(); g.roundRect(px, py, pw, ph, 10); g.fill();
    g.fillStyle = LOOK.ink; g.font = "700 12px system-ui,sans-serif";
    g.fillText("A trace, cut across", px + 10, py + 18);
    const scale = Math.min((pw - 20) / Math.max(need, OURS, 0.4), 260);
    const base = py + ph * (wide ? 0.42 : 0.5), cu = Math.max(3, 0.035 * scale * 3);
    g.fillStyle = "#2c4a3c"; g.fillRect(px + 10, base, pw - 20, 6);
    g.fillStyle = LOOK.clay; g.fillRect(px + 10, base - cu, need * scale, cu);
    g.fillStyle = LOOK.pine; g.fillRect(px + 10, base + 14, OURS * scale, cu);
    g.font = "600 11px system-ui,sans-serif"; g.fillStyle = LOOK.clayLit;
    g.fillText(`needed: ${need.toFixed(2)} mm for ${amps.toFixed(2)} A`, px + 10, base - cu - 6);
    g.fillStyle = LOOK.pine;
    g.fillText(`ours: ${OURS.toFixed(2)} mm, ${ourAmps.toFixed(2)} A`, px + 10, base + 14 + cu + 13);
    g.fillStyle = LOOK.dim; g.font = "500 10.5px system-ui,sans-serif";
    const say = [`35 µm copper (drawn 3× thicker), outer layer, ${rise} °C rise.`, "IPC-2221's rule of thumb, not a guarantee."];
    say.forEach((s, i) => g.fillText(s, px + 10, py + ph - 22 + i * 13));
  };
  return mountFrame(el, {
    label: "Q Dist's board with the signal glowing net by net from the input jack to the output, and a trace cross-section sized for the current you pick against the board's own 0.15 mm traces.",
    still,
    controls: [
      { label: "Current", min: 0.05, max: 3, step: 0.05, value: 1, show: (v) => `${v.toFixed(2)} A` },
      { label: "Temperature rise", min: 5, max: 40, step: 1, value: 10, show: (v) => `${v} °C` },
    ],
    legend: [
      { color: LOOK.clayLit, text: "the signal, now", line: true },
      { color: "rgba(201,138,75,.8)", text: "top copper", line: true },
      { color: "rgba(91,143,214,.8)", text: "bottom copper", line: true },
      { color: "#d8b25c", text: "pad (square: pin 1)" },
    ],
    draw,
  });
};
