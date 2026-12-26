// Figure `mix-shape` (the "EQ to shape" lesson): the three Shape knobs on a desk strip (room/desk.ts STRIP_SHAPE: a low
// shelf, a wide bell, a high shelf) on one part of the song. "Match the level" turns the part back to where it was to
// the ear, so on against off compares the tone and not the volume.
import { STRIP_SHAPE } from "../../room/desk.ts";
import type { MountFigure } from "./index.ts";
import { choice, HOLE, legendItem, note, slider } from "./figure-ui.ts";
import { COLOR, mixBench, signed } from "./mix-bench.ts";
import { eqPicture } from "./mix-cut.ts";
import { band, curve, loudness, mixdown, PARTS, type PartId } from "./mix-maths.ts";

const REACH = 9;

export const mount: MountFigure = (el, opts) => {
  let part: PartId = "drums", on = true, match = false, solo = true;
  const knobs = STRIP_SHAPE.map(() => 0);
  const doc = () => STRIP_SHAPE.map((s, i) => band(s.kind, s.f, knobs[i]!, s.q));
  /** How much louder to the ear the EQ makes the part. */
  const louder = (power: Record<PartId, Float64Array>) => loudness(power[part], curve(doc())) - loudness(power[part]);
  const b = mixBench(el, opts, {
    name: "A strip's Low, Mid and High knobs on one part, with its level matched or not", play: "Play it",
    height: (w) => Math.max(270, Math.min(370, w * 0.5)),
    mix: ({ stems, power }) => {
      const strip = on ? { db: match ? -louder(power) : 0, eq: doc() } : { db: 0 };
      return mixdown(stems, { ...(solo ? {} : { drums: { db: 0 }, bass: { db: 0 }, keys: { db: 0 }, pad: { db: 0 } }), [part]: strip });
    },
    read: ({ power }) => { const up = louder(power); return [["The EQ alone makes it", `${signed(up)} to the ear`], ["Level match", match ? `turns it ${signed(-up)}` : "off"], ["You hear", on ? "with EQ" : "without EQ"]]; },
    draw: (c, { power }) => { eqPicture(c, b.pal, { before: power[part], eq: curve(doc()), on, color: COLOR[part], dots: STRIP_SHAPE.map((s, i) => [s.f, knobs[i]!] as const) }); },
  });
  legendItem(b.f, HOLE, "line", "your EQ (scale on the left)");
  legendItem(b.f, b.pal.text, "band", "the part as you hear it");
  legendItem(b.f, b.pal.soft, "dash", "the part with no EQ");
  choice(b.f, "Part", PARTS, part, (id) => { part = id; b.again(); });
  STRIP_SHAPE.forEach((s, i) => slider(b.f, { label: `${s.label} (${s.f >= 1000 ? `${s.f / 1000} kHz` : `${s.f} Hz`})`, min: -REACH, max: REACH, step: 0.5, value: 0, show: (v) => signed(v), onInput: (v) => { knobs[i] = v; b.again(); } }));
  choice(b.f, "EQ", [{ id: "on", words: "On" }, { id: "off", words: "Off" }] as const, "on", (id) => { on = id === "on"; b.again(); });
  choice(b.f, "Match the level", [{ id: "off", words: "Off" }, { id: "on", words: "On" }] as const, "off", (id) => { match = id === "on"; b.again(); });
  choice(b.f, "Hear", [{ id: "alone", words: "Alone" }, { id: "mix", words: "In the mix" }] as const, "alone", (id) => { solo = id === "alone"; b.again(); });
  note(b.f, "The three knobs are the ones on every strip of the desk's Mixer.");
  return b.dispose;
};
