// The wire-a-stack lesson's wonder (#7408): pick a passive box from our gear list, one to four of them, wire them in
// series or in parallel on one amp channel (the tube head or one channel of the rack amp), and see the load the
// channel sees, how it sits against the amp's floor or the head's taps, and the power each box could get. Every ohm and
// watt is the catalog's (packages/gear); the sums are the gear package's own `series`, `parallel`, `ampWatts` and
// `minLoad`, the ones the patch checker uses, and `sinePower` (amp-maths) for the volts and amps on the cable. Each
// wire's dashes move at a speed set by the current in that wire. Canvas 2D. Start it with data-box="<id>",
// data-count="1".."4", data-wiring="series" | "parallel", data-amp="amp-head" | "qsc-pld4-5".
import { ampWatts, gear, minLoad, parallel, series } from "@rustybuns/gear";
import { sinePower } from "./amp-maths.ts";
import { choice, dataNumber, dataPick, figureCanvas, figureFrame, font, frameLoop, legendItem, note, palette, setReadout, type Canvas } from "./figure-ui.ts";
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
  { id: "amp-head", words: "Tube head" },
  { id: "qsc-pld4-5", words: "Rack amp, 1 channel" },
] as const;
/** The guitar head is a tube head, as the speaker-load lesson draws it: its ratings (8 Ω and 4 Ω) are its output
 *  transformer's taps, not a floor. The rack amp is a transistor amp with a floor. */
const TUBE_HEAD = "amp-head";
const WIRINGS = ["series", "parallel"] as const;
const COUNTS = ["1", "2", "3", "4"] as const;
export type BoxId = (typeof BOXES)[number]["id"];
export type AmpId = (typeof AMPS)[number]["id"];
export type Wiring = (typeof WIRINGS)[number];
const EPS = 1e-9;

export interface StackLoad {
  /** The load the channel sees, Ω. */
  ohms: number;
  kind: "transistor" | "tube";
  /** A transistor amp's floor, or a tube head's lowest tap, Ω. */
  floor: number;
  /** A tube head's taps, highest first; none for a transistor amp. */
  taps: readonly number[];
  /** The tap the load matches, or null. */
  tap: number | null;
  /** Under the floor (or the lowest tap); over the highest tap (a tube head only). */
  under: boolean;
  over: boolean;
  /** What the channel can put into this load at full power, W: 0 when it is under the floor or matches no tap. */
  watts: number;
  /** What one box could get at full power, W, and what it is rated to take. */
  perBox: number;
  rated: number;
  /** RMS volts and amps at the amp's jack at full power. */
  vRms: number;
  iRms: number;
  /** The current the load would try to draw when no watts are printed (the floor's full-power voltage over the load):
   *  for drawing how fast it flows only. */
  drawAmps: number;
  /** Whether our gear can cable it in parallel: each box needs a link jack, or the channel enough outputs. */
  cabled: boolean;
  outs: number;
}

/** `count` of one box on one channel of an amp, in series or in parallel: the gear package's own sums. */
export function stackLoad(boxId: BoxId, count: number, wiring: Wiring, ampId: AmpId): StackLoad {
  const g = gear(boxId), box = g.speaker, a = gear(ampId), amp = a.amp;
  if (!box || box.ohms === null || !amp) throw new Error(`${boxId} on ${ampId}: not a passive box on an amp`);
  const each = Array.from({ length: count }, () => box.ohms ?? 0);
  const ohms = wiring === "series" ? series(...each) : parallel(...each);
  const outs = (a.jacks["speaker-out"] ?? 0) / amp.channels;
  const cabled = wiring === "series" || (g.jacks["speaker-out"] ?? 0) > 0 || count <= outs;
  let floor: number, taps: (8 | 4 | 2)[] = [], tap: 8 | 4 | 2 | null = null, under: boolean, over = false, watts: number, full: number;
  if (ampId === TUBE_HEAD) {
    taps = ([8, 4, 2] as const).filter((t) => amp.watts[t] !== undefined);
    floor = Math.min(...taps);
    tap = taps.find((t) => Math.abs(t - ohms) < EPS) ?? null;
    under = ohms < floor - EPS;
    over = ohms > Math.max(...taps) + EPS;
    watts = tap === null ? 0 : (amp.watts[tap] ?? 0);
    full = amp.watts[4];
  } else {
    floor = minLoad(amp);
    const r = ampWatts(amp, ohms);
    under = r.problem !== undefined;
    watts = r.watts;
    full = floor === 2 ? (amp.watts[2] ?? amp.watts[4]) : amp.watts[4];
  }
  const { vRms, iRms } = sinePower(watts, ohms);
  // equal boxes share the power equally: in series the same current flows through each (I²R each), in parallel each
  // has the same voltage across it (V²/R each); both come to the channel's watts over the count
  const perBox = wiring === "series" ? iRms * iRms * box.ohms : (vRms * vRms) / box.ohms;
  const drawAmps = watts > 0 ? iRms : sinePower(full, floor).vRms / ohms;
  return { ohms, kind: ampId === TUBE_HEAD ? "tube" : "transistor", floor, taps, tap, under, over, watts, perBox, rated: box.ratedWatts, vRms, iRms, drawAmps, cabled, outs };
}

/** A number rounded to `d` places, trailing zeros dropped: the same digits the lesson prints. */
const fmt = (x: number, d: number) => String(Number(x.toFixed(d)));
const ohmText = (r: number) => `${fmt(r, 2)} Ω`;
const wattText = (w: number) => `${fmt(w, 2)} W`;

/** One straight run of wire and the current in it, A, in the direction the dashes move. */
interface Seg { a: [number, number]; b: [number, number]; amps: number }

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "Speaker boxes wired in series or in parallel on one amp channel, with the load the channel sees and the power each box could get");
  const pal = palette();
  let boxId: BoxId = dataPick(el, "box", BOXES.map((b) => b.id)) ?? "cab-4x12";
  let count = Math.round(dataNumber(el, "count", 1, 4) ?? 2), wiring: Wiring = dataPick(el, "wiring", WIRINGS) ?? "parallel";
  let ampId: AmpId = dataPick(el, "amp", AMPS.map((a) => a.id)) ?? "qsc-pld4-5";
  let segs: Seg[] = [], offsets: number[] = [];
  legendItem(f, pal.text, "line", "speaker cable: + and − wires");
  legendItem(f, pal.electron, "dash", "current: faster where more flows");
  legendItem(f, pal.main, "dash", "current when under the floor, or no tap matches");

  const draw = (c: Canvas) => {
    const { ctx, w, h } = c, s = stackLoad(boxId, count, wiring, ampId), box = gear(boxId).speaker;
    const bad = s.under || (s.kind === "tube" && s.tap === null);
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
    const warn = bad ? pal.main : pal.text;
    // the amp on the left, its + jack above its − jack
    const aw = Math.min(118, Math.round(w * 0.27)), ax0 = 10, ax1 = ax0 + aw, cy = Math.round(h * 0.42), ah = 76;
    ctx.strokeStyle = warn; ctx.lineWidth = bad ? 2.5 : 1.5;
    ctx.beginPath(); ctx.roundRect(ax0, cy - ah / 2, aw, ah, 10); ctx.stroke();
    font(ctx, 12, 600); ctx.fillStyle = pal.text; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(s.kind === "tube" ? "Tube head" : "Rack amp", ax0 + aw / 2, cy - 16);
    font(ctx, 11); ctx.fillStyle = bad ? pal.main : pal.soft;
    const mid = s.kind === "tube" ? (s.tap === null ? "no tap matches" : `${s.tap} Ω tap`) : s.under ? "under floor" : wattText(s.watts);
    ctx.fillText(mid, ax0 + aw / 2, cy + 2);
    ctx.fillStyle = pal.soft;
    ctx.fillText(s.kind === "tube" ? `taps ${s.taps.join(", ")} Ω` : `floor ${s.floor} Ω`, ax0 + aw / 2, cy + 20);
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
      const label = s.watts > 0 ? `${ohmText(box?.ohms ?? 0)} · ${wattText(s.perBox)}` : ohmText(box?.ohms ?? 0);
      ctx.fillText(label, (bx0 + bx1) / 2, midY(i));
      for (const [x, sign] of [[bx0, "+"], [bx1, "−"]] as const) {
        ctx.fillStyle = pal.text; ctx.beginPath(); ctx.arc(x, midY(i), 3, 0, Math.PI * 2); ctx.fill();
        font(ctx, bh < 30 ? 12 : 15, 700); ctx.fillText(sign, x + (sign === "+" ? 11 : -15), midY(i));
      }
    }
    // the wires, as straight runs, each with its own current: no two cross. Back to the amp's − runs along the bottom.
    const xa = ax1 + 12, xp = Math.round((ax1 + bx0) / 2), xj = bx0 - 12, I = s.drawAmps, ib = I / count;
    const next: Seg[] = [];
    const run = (pts: [number, number][], amps: number) => { for (let k = 1; k < pts.length; k++) next.push({ a: pts[k - 1]!, b: pts[k]!, amps }); };
    const back = (from: number) => run([[xr, from], [xr, yb], [xa, yb], [xa, amY], [ax1, amY]], I);
    if (wiring === "parallel" || count === 1) {
      // + side: the trunk carries the sum, the bus carries the boxes still beyond it, each branch its share
      run([[ax1, apY], [xp, apY]], I);
      const ids = Array.from({ length: count }, (_, i) => i);
      for (const side of [ids.filter((i) => midY(i) < apY).reverse(), ids.filter((i) => midY(i) >= apY)]) {
        let prev = apY, left = side.length;
        for (const i of side) { run([[xp, prev], [xp, midY(i)]], left * ib); left--; prev = midY(i); }
      }
      for (const i of ids) run([[xp, midY(i)], [bx0, midY(i)]], ib);
      // − side: each box's share out to the bus, which gathers them on the way down to the return
      for (const i of ids) run([[bx1, midY(i)], [xr, midY(i)]], ib);
      for (let i = 0; i < count - 1; i++) run([[xr, midY(i)], [xr, midY(i + 1)]], (i + 1) * ib);
      back(midY(count - 1));
    } else {
      run([[ax1, apY], [xp, apY], [xp, midY(0)], [bx0, midY(0)]], I);
      for (let i = 0; i < count - 1; i++) {
        const g = boxY(i) + bh + gap / 2;
        run([[bx1, midY(i)], [xr, midY(i)], [xr, g], [xj, g], [xj, midY(i + 1)], [bx0, midY(i + 1)]], I);
      }
      run([[bx1, midY(count - 1)], [xr, midY(count - 1)]], I);
      back(midY(count - 1));
    }
    if (next.length !== segs.length) offsets = next.map(() => 0);
    segs = next;
    ctx.lineCap = "round";
    const line = (sg: Seg) => { ctx.beginPath(); ctx.moveTo(...sg.a); ctx.lineTo(...sg.b); ctx.stroke(); };
    for (const sg of segs) { ctx.strokeStyle = bad ? pal.soft : pal.text; ctx.lineWidth = 2; ctx.setLineDash([]); line(sg); }
    // the current: dashes moving along each run, as fast as the current in it
    segs.forEach((sg, j) => {
      if (sg.amps <= 0) return;
      ctx.strokeStyle = bad ? pal.main : pal.electron; ctx.lineWidth = bad ? 3 : 2; ctx.setLineDash([5, 9]); ctx.lineDashOffset = -(offsets[j] ?? 0);
      line(sg);
    });
    ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.lineCap = "butt";
  };
  const { redraw } = figureCanvas(f, "An amp channel on the left wired to a column of speaker boxes on the right", (w) => (w < 520 ? Math.max(230, w * 0.78) : Math.max(260, w * 0.3)), draw);
  const show = () => {
    const s = stackLoad(boxId, count, wiring, ampId), words = BOXES.find((b) => b.id === boxId)?.words ?? boxId;
    const rows: [string, string][] = [["the channel sees", ohmText(s.ohms)]];
    if (s.kind === "tube") {
      rows.push(["the head's taps", `${s.taps.join(" Ω and ")} Ω`]);
      if (s.tap !== null) rows.push(["put it on", `the ${s.tap} Ω tap: it matches`]);
      else rows.push(["no tap matches", s.under ? `under its ${s.floor} Ω tap: the tubes run hot` : s.over ? `over its ${s.taps[0]} Ω tap: the transformer's voltage rises and can arc` : "wire the boxes to match a tap"]);
    } else {
      rows.push(["the amp's floor", `${s.floor} Ω`]);
      if (s.under) rows.push(["the amp", "under its floor: it can overheat or shut down"]);
    }
    if (s.watts > 0) {
      rows.push(["at full power the channel gives", wattText(s.watts)], ["each box could get", `${wattText(s.perBox)}; it is rated for ${s.rated} W`], ["on the cable", `${fmt(s.vRms, 1)} V, ${fmt(s.iRms, 2)} A`]);
      if (s.perBox > s.rated + EPS) rows.push(["the box", "over its rating: turn the channel down, or the voice coils can burn"]);
    }
    if (!s.cabled) rows.push(["with our gear", `the ${words} has no link jack and this channel has ${s.outs} out${s.outs === 1 ? "" : "s"}: ${count} can't be cabled`]);
    setReadout(f, rows);
    redraw();
  };
  choice(f, "Box", BOXES, boxId, (x) => { boxId = x; show(); });
  choice(f, "How many", COUNTS.map((n) => ({ id: n, words: n })), COUNTS.find((n) => n === String(count)) ?? "2", (x) => { count = Number(x); show(); });
  choice(f, "Wiring", [{ id: "series", words: "Series" }, { id: "parallel", words: "Parallel" }], wiring, (x) => { wiring = x; show(); });
  choice(f, "Amp", AMPS, ampId, (x) => { ampId = x; show(); });
  note(f, "Ohms and watts are our gear list's: nominal ohms, not each box's real lowest impedance. Between its ratings the rack amp's watts are estimated. Equal boxes only.");
  show();
  el.dataset.figure = "on";
  // each run's dashes advance by its own current × dt: 5 px a second per amp, and fast (at least 150) under the floor
  frameLoop(f, still, (dt) => {
    const total = segs.reduce((m, sg) => Math.max(m, sg.amps), 0), boost = stackLoad(boxId, count, wiring, ampId).under && total > 0 ? Math.max(1, 30 / total) : 1;
    segs.forEach((sg, j) => { offsets[j] = (offsets[j] ?? 0) + 5 * sg.amps * boost * dt; });
    redraw();
  });
  return f.dispose;
};
