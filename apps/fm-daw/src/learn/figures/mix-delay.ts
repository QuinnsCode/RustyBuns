// Figure `mix-delay` (the "Delay in time" lesson): echoes on the keys or the drums, set by note length. The plot is one
// hit and its echoes over the beats after it: on a line they are in time, and Nudge pulls them off it.
import type { MountFigure } from "./index.ts";
import { choice, font, gridX, gridY, legendItem, note, plotArea, slider } from "./figure-ui.ts";
import { COLOR, mixBench, signed } from "./mix-bench.ts";
import { echoed, echoesTo60, echoStep, mixdown, NOTES_LONG, noteMs, RATE, under } from "./mix-maths.ts";

type Long = keyof typeof NOTES_LONG;
const WORDS: Record<Long, string> = { sixteenth: "Sixteenth", eighth: "Eighth", dotted: "Dotted eighth", quarter: "Quarter" };
const SPAN = 4, NONE = -30;

export const mount: MountFigure = (el, opts) => {
  let part: "keys" | "drums" = "keys", long: Long = "dotted", nudge = 0, back = 0.5, level = -6, solo = true, bpm = 118;
  const ms = () => noteMs(NOTES_LONG[long], bpm) + nudge;
  const b = mixBench(el, opts, {
    name: "Echoes against the beat: pick a note length, then nudge them off it", play: "Play it",
    height: (w) => Math.max(250, Math.min(340, w * 0.42)),
    mix: ({ stems }) => {
      bpm = (8 * 60 * RATE) / (stems.keys.length / 2);
      const dry = mixdown(stems, solo ? { [part]: { db: 0 } } : { drums: { db: 0 }, bass: { db: 0 }, keys: { db: 0 }, pad: { db: 0 } });
      return level <= NONE ? dry : under(dry, echoed(stems[part], ms(), back), level, 0);
    },
    read: () => [["Delay", `${Math.round(ms())} ms`], ["Each echo", back > 0 ? `${(-echoStep(back)).toFixed(1)} dB under the last` : "only one"], ["Echoes until 60 dB down", String(echoesTo60(back))],
      ["", Math.abs(nudge) < 5 ? "In time." : `${Math.abs(nudge)} ms ${nudge > 0 ? "late" : "early"} on the first echo, and more on each one after.`]],
    draw: (c) => {
      const p = plotArea(c, { l: 44, r: 12, t: 24, b: 40 }), { ctx } = c, x = (beats: number) => p.x0 + (beats / SPAN) * (p.x1 - p.x0), y = (db: number) => p.y0 + (-db / 40) * (p.y1 - p.y0);
      font(ctx, 12, 600); ctx.fillStyle = b.pal.soft; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText("One hit and its echoes (dB)", p.x0, p.y0 - 8);
      ctx.textAlign = "center"; ctx.fillText("beats after the hit", (p.x0 + p.x1) / 2, c.h - 6);
      for (let i = 0; i <= SPAN * 4; i++) gridX(c, p, b.pal, x(i / 4), i % 4 ? "" : String(i / 4), i % 4 === 0);
      for (const d of [0, -10, -20, -30, -40]) gridY(c, p, b.pal, y(d), String(d).replace("-", "−"));
      const bar = (beats: number, db: number, color: string) => { if (db <= -40) return; ctx.fillStyle = color; ctx.fillRect(x(beats) - 3.5, y(db), 7, p.y1 - y(db)); };
      if (level > NONE) for (let k = 1, at = (ms() * bpm) / 60_000; at * k <= SPAN && (k === 1 || back > 0); k++) bar(at * k, level + (k - 1) * echoStep(back), COLOR[part]);
      bar(0, 0, b.pal.text);
    },
  });
  legendItem(b.f, b.pal.text, "band", "the hit");
  legendItem(b.f, COLOR.keys, "band", "echoes of the keys");
  legendItem(b.f, COLOR.drums, "band", "echoes of the drums");
  choice(b.f, "Part", [{ id: "keys", words: "Keys" }, { id: "drums", words: "Drums" }] as const, part, (id) => { part = id; b.again(); });
  choice(b.f, "Time", (Object.keys(NOTES_LONG) as Long[]).map((id) => ({ id, words: WORDS[id] })), long, (id) => { long = id; b.again(); });
  slider(b.f, { label: "Nudge", min: -80, max: 80, step: 5, value: 0, show: (v) => `${v > 0 ? "+" : ""}${v} ms`, onInput: (v) => { nudge = v; b.again(); } });
  slider(b.f, { label: "Repeats", min: 0, max: 80, step: 5, value: back * 100, show: (v) => `${v}%`, onInput: (v) => { back = v / 100; b.again(); } });
  slider(b.f, { label: "Echo level", min: NONE, max: 0, step: 1, value: level, show: (v) => (v <= NONE ? "none" : signed(v, 0)), onInput: (v) => { level = v; b.again(); } });
  choice(b.f, "Hear", [{ id: "alone", words: "Alone" }, { id: "mix", words: "In the mix" }] as const, "alone", (id) => { solo = id === "alone"; b.again(); });
  note(b.f, "The song runs at 118 beats a minute. The thin lines are sixteenths, the strong ones beats.");
  return b.dispose;
};
