// Figure `mix-bus` (the "Buses and glue" lesson): one gentle compressor, on each part by itself or on the bus where they
// meet. The plot follows the pad alone: on the bus it dips with every drum hit, which is what people call glue.
import type { MountFigure } from "./index.ts";
import { choice, legendItem, note, plotArea, slider } from "./figure-ui.ts";
import { COLOR, mixBench } from "./mix-bench.ts";
import { dbWords, levelPicture, levelsOf, TAKEN, timeSlider, type Levels } from "./mix-comp.ts";
import { measure, mixdown, PARTS, squeeze, swing, turned, turnedBy, type Mix, type Squeeze } from "./mix-maths.ts";

type Where = "off" | "each" | "bus";
const sum = (all: readonly Mix[]): Mix => ({ l: all[0]!.l.map((_, i) => all.reduce((s, m) => s + m.l[i]!, 0)), r: all[0]!.r.map((_, i) => all.reduce((s, m) => s + m.r[i]!, 0)) });

export const mount: MountFigure = (el, opts) => {
  // the same threshold, ratio and times as Warmth's glue (engine/warmth.ts)
  const set: Squeeze = { threshold: -24, ratio: 2, attackMs: 25, releaseMs: 300 };
  let where: Where = "each", solo = false, seen: Levels | null = null, moves = 0;
  const b = mixBench(el, opts, {
    name: "One compressor on each part, or on the bus where they meet: watch the pad", play: "Play the mix",
    height: (w) => Math.max(260, Math.min(350, w * 0.44)),
    mix: ({ stems }) => {
      const dry = PARTS.map(({ id }) => mixdown(stems, { [id]: { db: 0 } })), whole = sum(dry), pad = dry[3]!, still = new Float32Array(pad.l.length);
      const on = where === "bus" ? squeeze(whole, set) : null, own = where === "each" ? dry.map((m) => squeeze(m, set)) : null;
      const down = on?.down ?? own?.[3]!.down ?? still, after = turnedBy(pad, down), out = on?.mix ?? (own ? sum(own.map((o) => o.mix)) : whole);
      moves = swing(down);
      seen = levelsOf(pad, after, down);
      const heard = solo ? after : out, from = solo ? pad : whole;
      return turned(heard, measure(from).rms - measure(heard).rms);
    },
    read: () => [["The pad moves by", `${moves.toFixed(1)} dB`], ["", where === "bus" ? "It dips each time the drums hit." : where === "each" ? "It only answers to itself." : "No compressor."]],
    draw: (c, _, __, at) => { if (seen) levelPicture(c, plotArea(c, { l: 40, r: 10, t: 24, b: 12 }), b.pal, { levels: seen, color: COLOR.pad, threshold: set.threshold, at }); },
  });
  legendItem(b.f, b.pal.text, "line", "the pad before");
  legendItem(b.f, COLOR.pad, "band", "the pad after");
  legendItem(b.f, TAKEN, "band", "taken off the pad, from the top down");
  legendItem(b.f, b.pal.text, "dash", "threshold");
  choice(b.f, "Compressor", [{ id: "off", words: "Off" }, { id: "each", words: "On each part" }, { id: "bus", words: "On the bus" }] as const, where, (id) => { where = id; b.again(); });
  slider(b.f, { label: "Threshold", min: -40, max: 0, step: 1, value: set.threshold, show: dbWords, onInput: (v) => { set.threshold = v; b.again(); } });
  slider(b.f, { label: "Ratio", min: 1, max: 10, step: 1, value: set.ratio, show: (v) => `${v}:1`, onInput: (v) => { set.ratio = v; b.again(); } });
  timeSlider(b.f, { label: "Release", from: 10, to: 1000, ms: set.releaseMs, onInput: (v) => { set.releaseMs = v; b.again(); } });
  choice(b.f, "Hear", [{ id: "mix", words: "The mix" }, { id: "pad", words: "The pad alone" }] as const, "mix", (id) => { solo = id === "pad"; b.again(); });
  note(b.f, "All three settings are equally loud on average. It starts close to the glue inside the desk's Warmth, turned all the way up.");
  return b.dispose;
};
