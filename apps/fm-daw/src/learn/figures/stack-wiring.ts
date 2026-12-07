// The wire-a-stack lesson's wonder (#7408): pick a passive box from our gear list, one to four of them, wire them in
// series or in parallel on one amp channel (the guitar head or one channel of the rack amp), and see the load the
// channel sees, whether it is under the amp's floor, and the power each box gets. Every ohm and watt is the catalog's
// (packages/gear); the sums are the gear package's own `series`, `parallel`, `ampWatts` and `minLoad`, the ones the
// patch checker uses, and `sinePower` (amp-maths) for the volts and amps on the cable. Canvas 2D. Start it with
// data-box="<id>", data-count="1".."4", data-wiring="series" | "parallel", data-amp="amp-head" | "qsc-pld4-5".
import { ampWatts, gear, minLoad, parallel, series } from "@rustybuns/gear";
import { sinePower } from "./amp-maths.ts";
import { choice, dataNumber, dataPick, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, setReadout, type Canvas } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

/** The passive boxes to pick from: the catalog's 8 Ω and 16 Ω boxes, its 4 Ω sub and its 8/3 Ω triple sub. */
export const BOXES = [
  { id: "cab-4x12", words: "4x12 cab" },
  { id: "top-15-passive", words: "15\" top" },
  { id: "skeletal-mid-high", words: "16 Ω horn" },
  { id: "tapped-horn-18", words: "18\" sub" },
  { id: "triple-21-sub", words: "Triple 21\" sub" },
] as const;
export const AMPS = [
  { id: "amp-head", words: "Guitar head" },
  { id: "qsc-pld4-5", words: "Rack amp, 1 channel" },
] as const;
const WIRINGS = ["series", "parallel"] as const;
const COUNTS = ["1", "2", "3", "4"] as const;
export type BoxId = (typeof BOXES)[number]["id"];
export type AmpId = (typeof AMPS)[number]["id"];
export type Wiring = (typeof WIRINGS)[number];

export interface StackLoad {
  /** The load the channel sees, Ω. */
  ohms: number;
  /** The amp's floor: the lowest load it is rated for, Ω. */
  floor: number;
  /** True when the load is under the floor. */
  under: boolean;
  /** What the channel puts out into that load, W (0 under the floor). */
  watts: number;
  /** What one box gets, W, and what it is rated to take. */
  perBox: number;
  rated: number;
  /** RMS volts and amps at the amp's jack. */
  vRms: number;
  iRms: number;
}

/** `count` of one box on one channel of an amp, in series or in parallel: the gear package's own sums. */
export function stackLoad(boxId: BoxId, count: number, wiring: Wiring, ampId: AmpId): StackLoad {
  const box = gear(boxId).speaker, amp = gear(ampId).amp;
  if (!box || box.ohms === null || !amp) throw new Error(`${boxId} on ${ampId}: not a passive box on an amp`);
  const each = Array.from({ length: count }, () => box.ohms ?? 0);
  const ohms = wiring === "series" ? series(...each) : parallel(...each);
  const floor = minLoad(amp), { watts, problem } = ampWatts(amp, ohms);
  const { vRms, iRms } = sinePower(watts, ohms);
  // equal boxes share the power equally: in series the same current flows through each (I²R each), in parallel each
  // has the same voltage across it (V²/R each); both come to the channel's watts over the count
  const perBox = wiring === "series" ? iRms * iRms * box.ohms : (vRms * vRms) / box.ohms;
  return { ohms, floor, under: problem !== undefined, watts, perBox, rated: box.ratedWatts, vRms, iRms };
}

const ohmText = (r: number) => `${Number.isInteger(r) ? r : r.toFixed(2)} Ω`;
const wattText = (w: number) => `${Number.isInteger(w) || w >= 1000 ? Math.round(w) : w.toFixed(1)} W`;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "Speaker boxes wired in series or in parallel on one amp channel, with the load the channel sees and the power each box gets");
  const pal = palette();
  let boxId: BoxId = dataPick(el, "box", BOXES.map((b) => b.id)) ?? "cab-4x12";
  let count = dataNumber(el, "count", 1, 4) ?? 2, wiring: Wiring = dataPick(el, "wiring", WIRINGS) ?? "parallel";
  let ampId: AmpId = dataPick(el, "amp", AMPS.map((a) => a.id)) ?? "amp-head", phase = 0;
  count = Math.round(count);
  legendItem(f, pal.text, "line", "speaker cable: + and − wires");
  legendItem(f, pal.electron, "dash", "current flowing (faster is more)");
  legendItem(f, pal.main, "box", "under the amp's floor");

  const draw = (c: Canvas) => {
    const { ctx, w, h } = c, s = stackLoad(boxId, count, wiring, ampId), box = gear(boxId).speaker;
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
    const warn = s.under ? pal.main : pal.text;
    // the amp on the left, its + jack above its − jack
    const aw = Math.min(118, Math.round(w * 0.27)), ax0 = 10, ax1 = ax0 + aw, cy = Math.round(h * 0.42), ah = 76;
    ctx.strokeStyle = warn; ctx.lineWidth = s.under ? 2.5 : 1.5;
    ctx.beginPath(); ctx.roundRect(ax0, cy - ah / 2, aw, ah, 10); ctx.stroke();
    font(ctx, 12, 600); ctx.fillStyle = pal.text; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(ampId === "amp-head" ? "Head" : "Rack amp", ax0 + aw / 2, cy - 16);
    font(ctx, 11); ctx.fillStyle = s.under ? pal.main : pal.soft;
    ctx.fillText(s.under ? "under floor" : wattText(s.watts), ax0 + aw / 2, cy + 2);
    ctx.fillStyle = pal.soft;
    ctx.fillText(`floor ${s.floor} Ω`, ax0 + aw / 2, cy + 20);
    const apY = cy - 22, amY = cy + 22;
    // the boxes in a column on the right: + on each box's left side, − on its right
    const bx1 = w - 26, bx0 = Math.max(Math.round(w * 0.56), bx1 - 240), xr = w - 12, yb = h - 10, top = 10, gap = 14;
    const bh = Math.min(54, (yb - 16 - top - gap * (count - 1)) / count), span = count * bh + (count - 1) * gap;
    const y0 = Math.max(top, Math.min(cy - span / 2, yb - 16 - span));
    const boxY = (i: number) => y0 + i * (bh + gap), midY = (i: number) => boxY(i) + bh / 2;
    for (let i = 0; i < count; i++) {
      ctx.strokeStyle = pal.soft; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(bx0, boxY(i), bx1 - bx0, bh, 8); ctx.stroke();
      font(ctx, bh < 30 ? 10 : 12, 600); ctx.fillStyle = pal.text; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const label = s.under ? ohmText(box?.ohms ?? 0) : `${ohmText(box?.ohms ?? 0)} · ${wattText(s.perBox)}`;
      ctx.fillText(label, (bx0 + bx1) / 2, midY(i));
      for (const [x, sign] of [[bx0, "+"], [bx1, "−"]] as const) {
        ctx.fillStyle = pal.text; ctx.beginPath(); ctx.arc(x, midY(i), 3, 0, Math.PI * 2); ctx.fill();
        font(ctx, 10); ctx.fillStyle = pal.soft; ctx.fillText(sign, x + (sign === "+" ? 8 : -8), boxY(i) + 8);
      }
    }
    // the wires: no two cross. Back to the amp's − runs along the bottom.
    const xa = ax1 + 12, xp = Math.round((ax1 + bx0) / 2), xj = bx0 - 12;
    const paths: { pts: [number, number][]; share: number }[] = [];
    const back = (i: number): [number, number][] => [[bx1, midY(i)], [xr, midY(i)], [xr, yb], [xa, yb], [xa, amY], [ax1, amY]];
    if (wiring === "parallel" || count === 1) {
      for (let i = 0; i < count; i++) {
        paths.push({ pts: [[ax1, apY], [xp, apY], [xp, midY(i)], [bx0, midY(i)]], share: 1 / count });
        paths.push({ pts: back(i), share: 1 / count });
      }
    } else {
      paths.push({ pts: [[ax1, apY], [xp, apY], [xp, midY(0)], [bx0, midY(0)]], share: 1 });
      for (let i = 0; i < count - 1; i++) {
        const g = boxY(i) + bh + gap / 2;
        paths.push({ pts: [[bx1, midY(i)], [xr, midY(i)], [xr, g], [xj, g], [xj, midY(i + 1)], [bx0, midY(i + 1)]], share: 1 });
      }
      paths.push({ pts: back(count - 1), share: 1 });
    }
    const line = (pts: [number, number][]) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
    ctx.lineJoin = "round";
    for (const p of paths) { ctx.strokeStyle = warn; ctx.lineWidth = 2; ctx.setLineDash([]); line(p.pts); }
    // current: dashes that move along each wire, as fast as that wire's share of the current
    if (s.iRms > 0) for (const p of paths) {
      ctx.strokeStyle = pal.electron; ctx.lineWidth = 2; ctx.setLineDash([4, 10]); ctx.lineDashOffset = -phase * p.share;
      line(p.pts);
    }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  };
  const { redraw } = figureCanvas(f, "An amp channel on the left wired to a column of speaker boxes on the right", (w) => (w < 520 ? Math.max(230, w * 0.78) : Math.max(260, w * 0.3)), draw);
  const show = () => {
    const s = stackLoad(boxId, count, wiring, ampId);
    const rows: [string, string][] = [["the channel sees", ohmText(s.ohms)], ["the amp's floor", `${s.floor} Ω`]];
    if (s.under) rows.push(["the amp", "under its floor: it can overheat or shut down"]);
    else {
      rows.push(["the channel gives", wattText(s.watts)], ["each box gets", `${wattText(s.perBox)} of the ${s.rated} W it takes`], ["on the cable", `${s.vRms.toFixed(1)} V, ${s.iRms.toFixed(2)} A`]);
      if (s.perBox > s.rated) rows.push(["the box", "over its rating: it can burn its voice coils"]);
    }
    setReadout(f, rows);
    redraw();
  };
  choice(f, "Box", BOXES, boxId, (x) => { boxId = x; show(); });
  choice(f, "How many", COUNTS.map((n) => ({ id: n, words: n })), COUNTS.find((n) => n === String(count)) ?? "2", (x) => { count = Number(x); show(); });
  choice(f, "Wiring", [{ id: "series", words: "Series" }, { id: "parallel", words: "Parallel" }], wiring, (x) => { wiring = x; show(); });
  choice(f, "Amp", AMPS, ampId, (x) => { ampId = x; show(); });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Ohms and watts are our gear list's: nominal ohms, not each box's real lowest impedance. Between its ratings the amp's watts are estimated.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (dt) => { phase += 40 * dt; redraw(); });
  return f.dispose;
};
