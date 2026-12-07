// Explore toy `toy-gain` (#7422, "Louder and quieter"): a guitar-like signal going through a gain stage. The dashed
// wave is what goes in, the solid one what comes out; the dotted lines are the most the stage can swing. Gain from × ¼
// to × 6: the wave out is that many times taller, until it reaches the dotted lines (past × 4) and its top and bottom
// are cut off: clipping. The readout says, in words, how tall, how much power (the square of how tall) and about how
// loud: the rule of thumb that ten times the power (10 dB) sounds about twice as loud. The wave out is a `trace`, so a
// new gain comes in from the right. Slowed right down; the note says so. Play sounds the same note through the same
// gain and the same cut. Presets: data-gain (0.25 to 6, the nearest step, default 1).
import { dataNumber, gridY, legendItem, note, palette, plotArea, setReadout, slider } from "./figure-ui.ts";
import { GUITAR, glide, guitarAt, say, toneWave, toyFrame, toyHeight, toySound, trace } from "./toy-kit.ts";

export const GAINS = [0.25, 0.5, 1, 2, 3, 4, 6] as const;
/** Straight through from −1 to 1, and held at ±1 past them: the same cut as on screen, so the sound never passes 1. */
export const CUT = Float32Array.from([-1, 1]);
/** The wave going in peaks at a quarter of the most the stage can swing, so × 4 just fills it. */
export const IN = 0.25;
const STEP = 1 / 240, SPAN = 2.5, NOTE_HZ = 110;
const db = (g: number) => 20 * Math.log10(g);
const times = (x: number) => (x === 0.0625 ? "1/16" : x === 0.25 ? "¼" : x === 0.5 ? "½" : x < 10 ? String(Number(x.toFixed(1))) : x.toFixed(0));
/** How many times the power of the wave going in comes out at gain `g`: the drawn wave, cut off at ±1, averaged over
 *  one swing. Below the cut it is g × g; past it, less, since the cut wave is no taller. */
function powerOut(g: number) {
  let inP = 0, outP = 0;
  for (let i = 0; i < 2000; i++) {
    const v = IN * guitarAt((i / 2000) * 2 * Math.PI), o = Math.max(-1, Math.min(1, v * g));
    inP += v * v; outP += o * o;
  }
  return outP / inP;
}

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  const want = dataNumber(el, "gain", 0.25, 6) ?? 1;
  let k = GAINS.reduce((best, g, i) => (Math.abs(Math.log(g / want)) < Math.abs(Math.log(GAINS[best]! / want)) ? i : best), 0);
  const pal = palette();
  let phase = 0, gain = GAINS[k]!;
  const wave = trace(Math.round(SPAN / STEP), STEP, () => { phase += 2 * Math.PI * STEP; return guitarAt(phase); });
  const out = trace(Math.round(SPAN / STEP), STEP, () => {
    gain += (GAINS[k]! - gain) * Math.min(1, STEP * 10);
    return Math.max(-1, Math.min(1, wave.ago(0) * IN * gain));
  });
  let acc = 0;
  const step = (dt: number) => { acc += dt; while (acc >= STEP) { acc -= STEP; wave.advance(STEP); out.advance(STEP); } };
  step(SPAN);
  // a still picture has no frames to move on: a change is drawn settled at once
  const now = () => { if (opts.still) { gain = GAINS[k]!; step(SPAN); } };

  const { f, redraw } = toyFrame(el, {
    name: "A guitar-like signal going through a gain stage: the wave in and the wave out",
    still: opts.still,
    height: toyHeight,
    tick: step,
    draw: (c) => {
      const g = c.ctx, p = plotArea(c, { l: 14, r: 14, t: 24, b: 30 }), mid = (p.y0 + p.y1) / 2, half = (p.y1 - p.y0) / 2 / 1.08;
      const y = (v: number) => mid - v * half;
      gridY(c, p, pal, y(0), "", true);
      g.setLineDash([3, 5]); g.strokeStyle = pal.soft; g.lineWidth = 1;
      for (const v of [1, -1]) { g.beginPath(); g.moveTo(p.x0, y(v)); g.lineTo(p.x1, y(v)); g.stroke(); }
      g.setLineDash([]);
      const line = (at: (sec: number) => number, color: string, width: number, dash: number[]) => {
        g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = width; g.beginPath();
        for (let x = p.x0; x <= p.x1; x += 2) {
          const v = at(((p.x1 - x) / (p.x1 - p.x0)) * SPAN);
          if (x === p.x0) g.moveTo(x, y(v)); else g.lineTo(x, y(v));
        }
        g.stroke(); g.setLineDash([]);
      };
      line((s) => wave.ago(s) * IN, pal.soft, 1.5, [6, 5]);
      line((s) => out.ago(s), pal.main, 3, []);
      say(g, "dotted: the most it can swing", p.x0, 12, { px: 12, color: pal.soft, align: "left" });
      say(g, GAINS[k]! > 4 ? "too much gain: the top and bottom are cut off" : GAINS[k]! < 1 ? "the wave comes out smaller" : GAINS[k]! === 1 ? "the wave comes out the same size" : "the wave comes out taller", (p.x0 + p.x1) / 2, c.h - 12, { px: 13, color: pal.soft });
    },
  });
  legendItem(f, pal.soft, "dash", "the wave going in");
  legendItem(f, pal.main, "line", "the wave coming out");
  const read = () => {
    const g = GAINS[k]!, cut = g > 4, tall = Math.min(g, 4), power = powerOut(g), loud = 2 ** Math.log10(power);
    setReadout(f, [
      ["Gain", `× ${times(g)} (${String(Number(db(g).toFixed(1))).replace("-", "−")} dB)`],
      ["Wave out", cut ? `4 × as tall: cut off, so less than × ${times(g)}` : `${times(tall)} × as tall`],
      ["Power", cut ? `about ${Math.round(power)} × as much` : `${times(tall * tall)} × as much`],
      ["Sounds", cut ? `about ${Number(loud.toFixed(1))} × as loud, and buzzy` : `about ${Number(loud.toFixed(1))} × as loud`],
    ]);
  };
  let pre: GainNode | null = null;
  slider(f, { label: "Gain", min: 0, max: GAINS.length - 1, step: 1, value: k, show: (i) => `× ${times(GAINS[i]!)}`, onInput: (i) => {
    k = i; now(); read(); redraw();
    const ctx = sound.live(); if (ctx && pre) glide(ctx, pre.gain, IN * GAINS[k]!);
  } });
  const sound = toySound(f, "Play the note", (ctx, outNode) => {
    const tone = ctx.createOscillator(), cut = ctx.createWaveShaper();
    tone.setPeriodicWave(toneWave(ctx, GUITAR));
    tone.frequency.value = NOTE_HZ;
    pre = ctx.createGain();
    pre.gain.value = IN * GAINS[k]!;
    // no oversampling: its smoothing filter rings past ±1 at the cut's sharp corners, and the cap is 1
    cut.curve = CUT;
    tone.connect(pre).connect(cut).connect(outNode);
    tone.start();
    const p = pre;
    return () => { tone.stop(); tone.disconnect(); p.disconnect(); cut.disconnect(); };
  });
  note(f, "Slowed right down: a real note swings up and down a hundred or more times a second. How loud a sound seems is a rule of thumb: ears differ. At × ¼ it is very quiet: leave your volume where it is, since × 6 is far louder.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
