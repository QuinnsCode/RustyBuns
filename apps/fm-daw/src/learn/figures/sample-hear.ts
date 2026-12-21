// Figure `sample-hear` (the Tour's "What is a sound?", #7509): the dry guitar riff Circuit Lab plays when nothing is
// plugged in (circuit/riff.ts) turned into numbers and back, so you hear what too few samples and too few bits do.
// Sample rate: how many numbers a second; each one is held until the next, as a DAC puts it out. The converter has no
// filter in front of it, so pitches above half the rate fold down into wrong ones. Bits: each number is rounded to one
// of 2^bits levels (boards-b-maths `quantise`, the adc-dac lesson's own), and the rounding is heard as hiss and grit.
// Smoothing: three one-resistor, one-capacitor stages after the DAC (figure-maths `rcIir`), corner at 0.4 × the rate,
// round off the steps' corners. The picture is a few milliseconds of the riff: the wave that went in (thin), the
// samples (dots, when few enough to see), and what comes out (gold). Play loops the riff out of the converter after a
// tap; a change crossfades in where the loop was. Presets: data-rate (one of RATES, default 48000), data-bits (one of
// BITS, default 16), data-smooth="on|off" (default off), data-knobs: a comma list of rate, bits, smooth (default
// "rate,bits"), the controls on show.
import { riff } from "../../circuit/riff.ts";
import { quantise, snrDb } from "./boards-b-maths.ts";
import { rcIir } from "./figure-maths.ts";
import { choice, dataPick, figureCanvas, figureFrame, font, frameLoop, HOLE, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { toySound } from "./toy-kit.ts";

/** The riff is made at this rate: "the air", before any converter. Every RATES entry divides it. */
export const AIR_RATE = 48000;
export const RATES = [48000, 24000, 16000, 8000, 4000, 2000, 1000] as const;
export const BITS = [16, 12, 8, 6, 4, 3, 2, 1] as const;
const KNOBS = ["rate", "bits", "smooth"] as const;
/** The picture's window: from the held top note (the riff's 14th eighth at 140 bpm, plus a little), this long. */
const HELD_S = 14.4 * (60 / 140 / 2), WINDOW_S = 0.006;

/**
 * The riff `air` (at AIR_RATE) through the converter: sampled `rate` times a second, each sample rounded to one of
 * 2^`bits` levels and held until the next, then, if `smooth`, through three RC low-pass stages at 0.4 × `rate`. The
 * mean is taken off at the end (a few bits round silence to one side of zero). Peaks at 1 or less: `quantise` never
 * passes the riff's 0.8 by more than half a step, and the RC stages never overshoot.
 */
export function digitise(air: Float32Array, rate: number, bits: number, smooth: boolean): Float32Array<ArrayBuffer> {
  const hold = Math.round(AIR_RATE / rate), out = new Float32Array(air.length);
  for (let i = 0; i < air.length; i += hold) out.fill(quantise(air[i]!, bits), i, i + hold);
  if (smooth && rate < AIR_RATE) {
    const { feedforward: [b0, b1], feedback: [, a1] } = rcIir(0.4 * rate, AIR_RATE, "low");
    for (let stage = 0; stage < 3; stage++) {
      let x1 = out[0]!, y1 = out[0]!;
      for (let i = 0; i < out.length; i++) { const x = out[i]!, y = b0! * x + b1! * x1 - a1! * y1; x1 = x; y1 = y; out[i] = y; }
    }
  }
  let mean = 0;
  for (const v of out) mean += v;
  mean /= out.length;
  for (let i = 0; i < out.length; i++) out[i]! -= mean;
  return out;
}

const kHz = (hz: number) => (hz >= 1000 ? `${Number((hz / 1000).toFixed(1))} kHz` : `${hz} Hz`);
const count = (n: number) => n.toLocaleString("en-US");

export const mount: MountFigure = (el, { still }) => {
  const pick = <T extends number>(key: string, list: readonly T[], dflt: T) => list.find((v) => String(v) === el.dataset[key]) ?? dflt;
  let rate: number = pick("rate", RATES, 48000), bits: number = pick("bits", BITS, 16);
  let smooth = (dataPick(el, "smooth", ["on", "off"] as const) ?? "off") === "on";
  const knobs = (el.dataset.knobs ?? "rate,bits").split(",").map((k) => k.trim()).filter((k): k is (typeof KNOBS)[number] => KNOBS.some((n) => n === k));
  const f = figureFrame(el, "A guitar riff turned into numbers and back: the wave that went in, its samples, and what comes out of the converter");
  const pal = palette();
  const air = riff(AIR_RATE);
  let out = digitise(air, rate, bits, smooth);
  // where the picture looks, in samples: the held note when still, the playhead while the riff plays
  let at = Math.round(HELD_S * AIR_RATE);

  const { redraw } = figureCanvas(f, "A few milliseconds of the riff: the wave in, the samples, and the converter's output", (w) => Math.round(Math.min(320, Math.max(200, w * 0.42))), (c) => {
    const g = c.ctx, x0 = 12, x1 = c.w - 12, y0 = 26, y1 = c.h - 14, n = Math.round(WINDOW_S * AIR_RATE);
    g.fillStyle = pal.bg; g.fillRect(0, 0, c.w, c.h);
    let pk = 0.05;
    for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(air[(at + i) % air.length]!), Math.abs(out[(at + i) % out.length]!));
    const X = (i: number) => x0 + (i / n) * (x1 - x0), Y = (v: number) => (y0 + y1) / 2 - (v / pk) * ((y1 - y0) / 2) * 0.92;
    const line = (src: Float32Array, color: string, width: number) => {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath();
      for (let i = 0; i < n; i++) { const v = src[(at + i) % src.length]!; if (i) g.lineTo(X(i), Y(v)); else g.moveTo(X(i), Y(v)); }
      g.stroke();
    };
    g.strokeStyle = pal.line; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, Y(0)); g.lineTo(x1, Y(0)); g.stroke();
    line(air, pal.soft, 1.5);
    line(out, HOLE, 2.5);
    const hold = Math.round(AIR_RATE / rate), shown = n / hold;
    if (shown <= 72) {
      g.fillStyle = pal.text;
      for (let i = Math.ceil(at / hold) * hold - at; i < n; i += hold) { g.beginPath(); g.arc(X(i), Y(air[(at + i) % air.length]!), shown > 36 ? 2 : 3, 0, 7); g.fill(); }
    }
    font(g, 12, 600); g.fillStyle = pal.soft; g.textAlign = "left";
    g.fillText(`${(WINDOW_S * 1000).toFixed(0)} ms of the riff · ${shown < 1 ? "under one" : count(Math.round(shown))} sample${Math.round(shown) === 1 ? "" : "s"} in it`, x0, 16);
  });
  legendItem(f, pal.soft, "line", "the sound that went in");
  legendItem(f, pal.text, "dot", "a sample: one number");
  legendItem(f, HOLE, "line", "what comes back out");

  const show = () => {
    el.dataset.rate = String(rate); el.dataset.bits = String(bits); el.dataset.smooth = smooth ? "on" : "off";
    setReadout(f, [
      ["Numbers a second ", count(rate)],
      ["Levels ", `${count(2 ** bits)}`],
      ["Highest pitch it keeps ", kHz(rate / 2)],
      ["Hiss ", `${snrDb(bits).toFixed(0)} dB under the loudest`],
    ]);
  };

  // sound: the riff through the converter, looping; a change crossfades in where the old loop was
  type Loop = { ctx: AudioContext; out: AudioNode; src: AudioBufferSourceNode; g: GainNode; t0: number; len: number };
  let playing: Loop | null = null;
  const startLoop = (ctx: AudioContext, dest: AudioNode, data: Float32Array, after: Loop | null): Loop => {
    const buf = ctx.createBuffer(1, data.length, AIR_RATE);
    buf.copyToChannel(new Float32Array(data), 0);
    const src = ctx.createBufferSource(), g = ctx.createGain(), now = ctx.currentTime;
    src.buffer = buf; src.loop = true;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(1, now + 0.06);
    src.connect(g).connect(dest);
    const from = after ? (now - after.t0) % after.len : 0;
    src.start(now, from);
    return { ctx, out: dest, src, g, t0: now - from, len: buf.duration };
  };
  const fadeOut = (p: Loop) => {
    const t = p.ctx.currentTime;
    p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(0, t + 0.06);
    p.src.stop(t + 0.08);
  };
  toySound(f, "Play the riff", (ctx, dest) => {
    playing = startLoop(ctx, dest, out, null);
    return () => { if (playing) { try { playing.src.stop(); } catch { /* stopped */ } playing = null; } at = Math.round(HELD_S * AIR_RATE); redraw(); };
  });

  const change = () => {
    out = digitise(air, rate, bits, smooth);
    show(); redraw();
    if (playing) { const old = playing; playing = startLoop(old.ctx, old.out, out, old); fadeOut(old); }
  };
  if (knobs.includes("rate")) slider(f, { label: "Sample rate", min: 0, max: RATES.length - 1, step: 1, value: RATES.indexOf(rate as (typeof RATES)[number]), show: (i) => `${count(RATES[i]!)} a second`, onInput: (i) => { rate = RATES[i]!; change(); } });
  if (knobs.includes("bits")) slider(f, { label: "Bits", min: 0, max: BITS.length - 1, step: 1, value: BITS.indexOf(bits as (typeof BITS)[number]), show: (i) => `${BITS[i]} bit${BITS[i] === 1 ? "" : "s"}`, onInput: (i) => { bits = BITS[i]!; change(); } });
  if (knobs.includes("smooth")) choice(f, "Smoothing", [{ id: "off", words: "Off" }, { id: "on", words: "On" }] as const, smooth ? "on" : "off", (id) => { smooth = id === "on"; change(); });
  note(f, "No filter in front of the converter here, so pitches above half the rate fold down into wrong notes.");
  show();
  // while the riff plays, the picture rides along with it
  frameLoop(f, still, () => {
    if (!playing) return;
    at = Math.floor((((playing.ctx.currentTime - playing.t0) % playing.len) + playing.len) % playing.len * AIR_RATE);
    redraw();
  });
  el.dataset.figure = "on";
  return f.dispose;
};
