// Figure `mix-ear` (the "ear and frequency" lesson): the song's four parts by frequency, under the ear's own rough
// curve (A-weighting). Slide a one-octave window along and hear only what is in it, through the desk's own band pass.
import type { MountFigure } from "./index.ts";
import { axisNames, choice, gridY, legendItem, note, plotArea, slider } from "./figure-ui.ts";
import { COLOR, evened, freqGrid, freqX, hills, mixBench, powerDb, signed } from "./mix-bench.ts";
import { aWeight, band, measure, mixdown, noteName, PARTS, turned } from "./mix-maths.ts";
import { si } from "./figure-maths.ts";

/** The names engineers use, up to each one's top, Hz. */
const NAMES = [[60, "sub: felt more than heard"], [250, "lows: weight and warmth"], [500, "low mids: body, and mud"], [2000, "mids: notes and words"], [6000, "high mids: bite and clarity"], [20000, "highs: air and hiss"]] as const;
export const nameOf = (hz: number) => (NAMES.find(([top]) => hz <= top) ?? NAMES[5])[1];
/** Sound's speed in air at about 20 °C, m/s. */
const SPEED = 343;
/** The Q of a band one octave wide: √2 / (2 − 1). */
const OCTAVE_Q = Math.SQRT2;
/** The most a window is turned up so you can hear it, dB. */
const LIFT = 12;

/** How far a window is turned up: towards the whole song's level, never past full scale. */
export const liftFor = (peak: number, rms: number) => Math.max(0, Math.min(LIFT, -20 - rms, -peak));

export const mount: MountFigure = (el, opts) => {
  // 40 Hz to 12 kHz in even steps to the ear: each one is the same ratio
  const at = (v: number) => 40 * 300 ** (v / 100), START = 32;
  let hz = at(START), only: "all" | "window" = "all", lift = 0;
  const b = mixBench(el, opts, {
    name: "The song's parts by frequency, and a window to hear one octave at a time", play: "Play the song",
    height: (w) => Math.max(270, Math.min(370, w * 0.5)),
    mix: ({ stems }) => {
      lift = 0;
      if (only === "all") return mixdown(stems, { drums: { db: 0 }, bass: { db: 0 }, keys: { db: 0 }, pad: { db: 0 } });
      const eq = [band("bandPass", hz, 0, OCTAVE_Q)], s = { db: 0, eq }, m = mixdown(stems, { drums: s, bass: s, keys: s, pad: s });
      const { peak, rms } = measure(m);
      lift = liftFor(peak, rms);
      return turned(m, lift);
    },
    read: () => [["Middle", `${si(hz, "Hz", 3)}, near ${noteName(hz)}`], ["Wave in air", hz < 343 ? `${(SPEED / hz).toFixed(1)} m` : `${((SPEED / hz) * 100).toFixed(0)} cm`],
      ["To a quiet ear", `${signed(aWeight(hz))} against 1 kHz`], ["Called", nameOf(hz)], ...(lift ? [["Turned up", signed(lift)] satisfies [string, string]] : [])],
    draw: (c, { power }) => {
      const p = plotArea(c, { l: 50, r: 12, t: 14, b: 40 }), y = (d: number) => p.y0 + ((-20 - d) / 60) * (p.y1 - p.y0), x = freqX(p), { ctx } = c;
      const lo = x(Math.max(20, hz / Math.SQRT2)), hi = x(Math.min(20000, hz * Math.SQRT2));
      ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(lo, p.y0, hi - lo, p.y1 - p.y0);
      freqGrid(c, p, b.pal);
      for (const d of [-20, -40, -60, -80]) gridY(c, p, b.pal, y(d), String(d));
      for (const { id } of [...PARTS].reverse()) { const shape = evened(power[id], 2); hills(c, p, (i) => powerDb(shape[i]!), y, { fill: COLOR[id], line: COLOR[id], alpha: 0.2 }); }
      // the ear's curve hangs from the top line: 0 dB at 1 kHz
      ctx.strokeStyle = b.pal.text; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.beginPath();
      for (let k = 0; k <= 120; k++) { const f = 20 * 1000 ** (k / 120), Y = Math.min(p.y1, y(-22 + aWeight(f))); if (k) ctx.lineTo(x(f), Y); else ctx.moveTo(x(f), Y); }
      ctx.stroke(); ctx.setLineDash([]);
      axisNames(c, p, b.pal, "frequency (Hz)", "level (dB)");
    },
  });
  for (const { id, words } of PARTS) legendItem(b.f, COLOR[id], "line", words);
  legendItem(b.f, b.pal.text, "dash", "how a quiet ear hears each frequency");
  slider(b.f, { label: "Window", min: 0, max: 100, step: 1, value: START, show: (v) => si(at(v), "Hz", 3), onInput: (v) => { hz = at(v); b.again(); } });
  choice(b.f, "Hear", [{ id: "all", words: "The whole song" }, { id: "window", words: "Only the window" }] as const, only, (id) => { only = id; b.again(); });
  note(b.f, `The window is one octave wide. A quiet window is turned up by as much as ${LIFT} dB so you can hear it: "Turned up" says how much. The ear's curve is A-weighting, a rough average for quiet sound.`);
  return b.dispose;
};
