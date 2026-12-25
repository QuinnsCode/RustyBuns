// Figure `mix-cut` (the "EQ to cut" lesson): a ring has been planted in the keys (mix-maths.ts RING). Boost a narrow
// bell, sweep it until the ring jumps out, then cut there. The hills are the keys before and after your EQ, the line is
// the desk's own EQ curve, and the readout says how much of the ring is left. A low cut clears what the keys don't need.
import type { MountFigure } from "./index.ts";
import { axisNames, choice, dot, gridY, HOLE, legendItem, note, plotArea, slider, type Canvas, type Palette, type Plot } from "./figure-ui.ts";
import { COLOR, evened, freqGrid, freqX, hills, mixBench, powerDb, signed } from "./mix-bench.ts";
import { band, BANDS, curve, mixdown, RING, ringLeft } from "./mix-maths.ts";
import { si } from "./figure-maths.ts";

/** An EQ's curve over a part's spectrum: 0 dB of EQ is the line across the middle, ±18 dB its reach. Shared with `mix-shape`. */
export function eqPicture(c: Canvas, pal: Palette, o: { before: ArrayLike<number>; eq: ArrayLike<number>; on: boolean; color: string; dots: readonly (readonly [number, number])[] }): Plot {
  const p = plotArea(c, { l: 50, r: 12, t: 14, b: 40 }), y = (d: number) => (p.y0 + p.y1) / 2 - (Math.max(-18, Math.min(18, d)) / 18) * ((p.y1 - p.y0) / 2), x = freqX(p);
  const shape = evened(o.before, 1);
  // the spectrum has its own scale: its top a little under the top of the plot, 60 dB down at the bottom
  let top = -120;
  for (let i = 0; i < BANDS.length; i++) top = Math.max(top, powerDb(shape[i]!));
  const ys = (d: number) => p.y0 + ((top + 14 - d) / 60) * (p.y1 - p.y0);
  freqGrid(c, p, pal);
  for (const d of [-12, -6, 0, 6, 12]) gridY(c, p, pal, y(d), d > 0 ? `+${d}` : String(d), d === 0);
  hills(c, p, (i) => powerDb(shape[i]!), ys, { line: pal.soft, dash: [4, 4] });
  hills(c, p, (i) => powerDb(shape[i]!) + (o.on ? o.eq[i]! : 0), ys, { fill: o.color, line: o.color });
  const { ctx } = c;
  ctx.strokeStyle = HOLE; ctx.lineWidth = 3; ctx.globalAlpha = o.on ? 1 : 0.35; ctx.beginPath();
  BANDS.forEach((hz, i) => { if (i) ctx.lineTo(x(hz), y(o.eq[i]!)); else ctx.moveTo(x(hz), y(o.eq[i]!)); });
  ctx.stroke();
  for (const [hz, db] of o.dots) dot(ctx, x(hz), y(db), 7, HOLE);
  ctx.globalAlpha = 1;
  axisNames(c, p, pal, "frequency (Hz)", "EQ (dB)");
  return p;
}

export const mount: MountFigure = (el, opts) => {
  let hz = 1500, g = 0, q = 5, low = 20, on = true, solo: "keys" | "mix" = "keys";
  const mine = () => [band("bell", hz, g, q), ...(low > 20 ? [band("lowCut", low, 0, Math.SQRT1_2, 12)] : [])];
  const ring = curve([RING]);
  const b = mixBench(el, opts, {
    name: "Keys with a ring in them: find it with a narrow boost, then cut it", play: "Play the keys",
    height: (w) => Math.max(270, Math.min(370, w * 0.5)),
    mix: ({ stems }) => mixdown(stems, { keys: { db: 0, eq: [RING, ...(on ? mine() : [])] }, ...(solo === "mix" ? { drums: { db: 0 }, bass: { db: 0 }, pad: { db: 0 } } : {}) }),
    read: () => {
      const left = ringLeft(on ? band("bell", hz, g, q) : band("bell", hz, 0, q));
      return [["Biggest bump left", signed(left.bump)], ["Deepest hole", signed(left.hole)], ["", left.bump < 1.5 && left.hole > -1.5 ? "The ring is gone." : left.bump > 15 ? "Louder here: you are close to it." : left.hole < -4 ? "You cut more than the ring." : "The ring is still there."]];
    },
    draw: (c, { power }) => {
      const eq = curve(mine());
      eqPicture(c, b.pal, { before: power.keys.map((v, i) => v * 10 ** (ring[i]! / 10)), eq, on, color: COLOR.keys, dots: [[hz, g]] });
    },
  });
  legendItem(b.f, HOLE, "line", "your EQ (scale on the left)");
  legendItem(b.f, COLOR.keys, "band", "the keys as you hear them");
  legendItem(b.f, b.pal.soft, "dash", "the keys with no EQ");
  const at = (v: number) => 200 * 25 ** (v / 200);
  slider(b.f, { label: "Bell at", min: 0, max: 200, step: 1, value: Math.round((200 * Math.log(hz / 200)) / Math.log(25)), show: (v) => si(at(v), "Hz", 3), onInput: (v) => { hz = at(v); b.again(); } });
  slider(b.f, { label: "Gain", min: -18, max: 12, step: 0.5, value: g, show: (v) => signed(v), onInput: (v) => { g = v; b.again(); } });
  slider(b.f, { label: "Q (narrowness)", min: 0.5, max: 12, step: 0.5, value: q, show: (v) => v.toFixed(1), onInput: (v) => { q = v; b.again(); } });
  slider(b.f, { label: "Low cut", min: 20, max: 400, step: 10, value: low, show: (v) => (v <= 20 ? "off" : `${v} Hz`), onInput: (v) => { low = v; b.again(); } });
  choice(b.f, "Hear", [{ id: "keys", words: "Keys alone" }, { id: "mix", words: "In the mix" }] as const, solo, (id) => { solo = id; b.again(); });
  choice(b.f, "Your EQ", [{ id: "on", words: "On" }, { id: "off", words: "Off" }] as const, "on", (id) => { on = id === "on"; b.again(); });
  note(b.f, "We planted the ring: it isn't in the song. The bell and the low cut are the desk's own Shape bands.");
  return b.dispose;
};
