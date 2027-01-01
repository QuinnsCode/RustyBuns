// Figure `mix-comp-two` (the "Compressing drums and a bass" lesson): the same compressor on two jobs. The drums start
// flattened by a fast attack, and a slower one gives the hits back; the bass is played unevenly (mix-maths.ts HAND), and a
// slow release leaves the soft notes behind. The result is always as loud as the part was, so only the shape changes.
import type { MountFigure } from "./index.ts";
import { choice, legendItem, note, plotArea, slider } from "./figure-ui.ts";
import { COLOR, mixBench } from "./mix-bench.ts";
import { dbWords, levelPicture, levelsOf, TAKEN, timeSlider, type Levels } from "./mix-comp.ts";
import { measure, mixdown, noteSpread, squeeze, turned, uneven, type Mix, type Squeeze } from "./mix-maths.ts";

type Job = "drums" | "bass";
const START: Record<Job, Squeeze> = { drums: { threshold: -20, ratio: 4, attackMs: 0.1, releaseMs: 30 }, bass: { threshold: -34, ratio: 4, attackMs: 1, releaseMs: 1000 } };
/** How far a part's peak stands over its average, dB. */
const standsOut = (m: Mix) => { const { peak, rms } = measure(m); return peak - rms; };

export const mount: MountFigure = (el, opts) => {
  let job: Job = "drums", on = true, hand: Float32Array<ArrayBuffer> | null = null, before: Mix | null = null, seen: Levels | null = null;
  const set = { drums: { ...START.drums }, bass: { ...START.bass } };
  const b = mixBench(el, opts, {
    name: "One compressor, two jobs: hits that stand out, and bass notes at one level", play: "Play the part",
    height: (w) => Math.max(260, Math.min(360, w * 0.46)),
    mix: ({ stems }) => {
      before = job === "drums" ? mixdown(stems, { drums: { db: 0 } }) : mixdown({ ...stems, bass: hand ??= uneven(stems.bass) }, { bass: { db: 0 } });
      const { mix, down } = squeeze(before, set[job]), after = on ? turned(mix, measure(before).rms - measure(mix).rms) : before;
      seen = levelsOf(before, after, on ? down : new Float32Array(down.length));
      return after;
    },
    read: (_, m) => {
      const from = before ?? m;
      if (job === "drums") {
        const was = standsOut(from), is = standsOut(m);
        return [["Hits over the average", `${was.toFixed(1)} → ${is.toFixed(1)} dB`], ["", !on ? "The compressor is off." : is > was + 3 ? "The hits jump out." : is < was ? "The hits are flattened." : "Not much has changed."]];
      }
      const was = noteSpread(from), is = noteSpread(m);
      return [["Loudest note over the softest", `${was.toFixed(1)} → ${is.toFixed(1)} dB`], ["", !on ? "The compressor is off." : is < 5 ? "The notes sit at one level." : is > 7 ? "The soft notes still get lost." : "Closer."]];
    },
    draw: (c, _, __, at) => { if (seen) levelPicture(c, plotArea(c, { l: 40, r: 10, t: 24, b: 12 }), b.pal, { levels: seen, color: COLOR[job], threshold: set[job].threshold, at }); },
  });
  legendItem(b.f, b.pal.text, "line", "the part before");
  legendItem(b.f, COLOR.drums, "band", "the drums after");
  legendItem(b.f, COLOR.bass, "band", "the bass after");
  legendItem(b.f, TAKEN, "band", "taken off, from the top down");
  legendItem(b.f, b.pal.text, "dash", "threshold");
  const controls = document.createElement("div");
  controls.style.cssText = "display:grid;gap:inherit";
  choice(b.f, "Part", [{ id: "drums", words: "Drums" }, { id: "bass", words: "Uneven bass" }] as const, job, (id) => { job = id; knobs(); b.again(); });
  b.f.controls.append(controls);
  // the sliders are made again for the part picked, so each keeps its own settings
  const knobs = () => {
    controls.replaceChildren();
    const f = { ...b.f, controls }, now = set[job];
    slider(f, { label: "Threshold", min: -40, max: 0, step: 1, value: now.threshold, show: dbWords, onInput: (v) => { now.threshold = v; b.again(); } });
    slider(f, { label: "Ratio", min: 1, max: 20, step: 1, value: now.ratio, show: (v) => `${v}:1`, onInput: (v) => { now.ratio = v; b.again(); } });
    timeSlider(f, { label: "Attack", from: 0.1, to: 100, ms: now.attackMs, onInput: (v) => { now.attackMs = v; b.again(); } });
    timeSlider(f, { label: "Release", from: 10, to: 1000, ms: now.releaseMs, onInput: (v) => { now.releaseMs = v; b.again(); } });
  };
  knobs();
  choice(b.f, "Compressor", [{ id: "on", words: "On" }, { id: "off", words: "Off" }] as const, "on", (id) => { on = id === "on"; b.again(); });
  note(b.f, "On and off are always equally loud on average, so you compare the shape and not the volume. We made the bass uneven for this lesson: in the song it is even.");
  return b.dispose;
};
