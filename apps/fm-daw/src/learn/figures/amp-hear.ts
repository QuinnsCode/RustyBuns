// Figure `amp-hear` (the Tour's "Why it sounds like that", #7509): hear it on the amp. A dry guitar riff (Circuit Lab's,
// circuit/riff.ts) through one of Q Amp's real heads, baked in a worker on the very rig Q Amp plays (amp-bake.ts):
// three or four 12AX7 stages, the passive tone stack, the push-pull power stage and a 4x12 cab through a mic. Turn a
// knob and, a moment later, the new bake lands: the wave of one held note (the riff's last, an E at 330 Hz) over the
// clean note that went in, and its first 16 harmonics as bars, the clean note's as dashes. Play loops the riff out of the
// amp; a new bake crossfades in while it plays. Nothing sounds before that tap.
// Presets: data-knobs="gain|tone|master" (which knobs are on show; default gain), data-head="brit|triple" (default
// brit), and data-gain, data-bass, data-mid, data-treble, data-master (0 to 10; default the head's own).
import { head } from "@rustybuns/gear/circuit";
import { check } from "@rustybuns/util/guard";
import { AmpReply, BAKE_HEADS, BAKE_RATE, type BakeHead, type Knob, dryRiff } from "./amp-bake.ts";
import { ELECTRON, HOLE, axisNames, choice, dataNumber, dataPick, figureCanvas, figureFrame, font, gridX, gridY, legendItem, note, palette, plotArea, setReadout, slider, type Canvas, type Plot } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { toySound } from "./toy-kit.ts";

const SETS = { gain: ["gain"], tone: ["bass", "mid", "treble"], master: ["master", "gain"] } as const satisfies Record<string, readonly Knob[]>;
const NAMES: Record<Knob, string> = { gain: "Gain", bass: "Bass", mid: "Mid", treble: "Treble", master: "Master" };
/** The held note looked at: the riff's last, from 3.0 s on. The wave shows 12 ms of it, the pitches 4096 samples. */
const NOTE_AT = 3.35, NOTE_HZ = 329.63, WAVE_S = 0.012, FFT_N = 4096, HARMONICS = 16, DB_LO = -60;

const HANN = Float64Array.from({ length: FFT_N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_N - 1)));
/** The power at `fr` in `x`'s FFT_N samples from `at`, Hann windowed: one Goertzel. */
function power(x: Float32Array, at: number, fr: number): number {
  const k = 2 * Math.cos((2 * Math.PI * fr) / BAKE_RATE);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < FFT_N; i++) { const s0 = (x[at + i] ?? 0) * HANN[i]! + k * s1 - s2; s2 = s1; s1 = s0; }
  return Math.max(1e-12, s1 * s1 + s2 * s2 - k * s1 * s2);
}
/** The held note's first HARMONICS harmonics in `x` from `at`, in dB under the first. */
function pitches(x: Float32Array, at: number): number[] {
  const p = Array.from({ length: HARMONICS }, (_, n) => power(x, at, NOTE_HZ * (n + 1)));
  return p.map((v) => 10 * Math.log10(v / p[0]!));
}
/** The held note's overtones (harmonics 2 to 12) as a share of its first twelve harmonics' power, in %. More gain, more. */
function overtones(x: Float32Array, at: number): number {
  const h = Array.from({ length: 12 }, (_, n) => power(x, at, NOTE_HZ * (n + 1)));
  return 100 * (1 - h[0]! / h.reduce((a, b) => a + b, 0));
}

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A guitar riff through a real tube amp: one held note's wave and its pitches, against the clean note that went in");
  const pal = palette();
  const set = SETS[dataPick(el, "knobs", ["gain", "tone", "master"] as const) ?? "gain"];
  let which: BakeHead = dataPick(el, "head", BAKE_HEADS.map((h) => h.id)) ?? "brit";
  const startKnobs = (id: BakeHead) => {
    const k = head(id).knobs;
    return { gain: dataNumber(el, "gain", 0, 10) ?? k.gain, bass: dataNumber(el, "bass", 0, 10) ?? k.bass, mid: dataNumber(el, "mid", 0, 10) ?? k.mid, treble: dataNumber(el, "treble", 0, 10) ?? k.treble, master: dataNumber(el, "master", 0, 10) ?? k.master };
  };
  const knobs: Record<Knob, number> = startKnobs(which);
  legendItem(f, HOLE, "box", "out of the amp's speaker");
  legendItem(f, pal.soft, "dash", "the clean guitar that went in");

  const at = Math.round(NOTE_AT * BAKE_RATE);
  const di = dryRiff(), diPitches = pitches(di, at);
  let wet: Float32Array | null = null, wetPitches: number[] | null = null;

  const wave = (c: Canvas, p: Plot) => {
    const { ctx } = c, n = Math.round(WAVE_S * BAKE_RATE), mid = (p.y0 + p.y1) / 2, half = (p.y1 - p.y0) / 2 - 4;
    font(ctx, 12, 700); ctx.fillStyle = pal.text; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText("One held note", p.x0, p.y0 - 18);
    ctx.strokeStyle = pal.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x0, mid); ctx.lineTo(p.x1, mid); ctx.stroke();
    const line = (x: Float32Array, color: string, dash: number[], width: number) => {
      let pk = 0;
      for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(x[at + i] ?? 0));
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath();
      for (let i = 0; i < n; i++) { const X = p.x0 + (i / (n - 1)) * (p.x1 - p.x0), Y = mid - ((x[at + i] ?? 0) / (pk || 1)) * half; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
      ctx.stroke(); ctx.setLineDash([]);
    };
    line(di, pal.soft, [5, 4], 1.5);
    if (wet) line(wet, HOLE, [], 2.4);
  };
  const spectrum = (c: Canvas, p: Plot) => {
    const { ctx } = c, slot = (p.x1 - p.x0) / HARMONICS, bw = Math.max(3, slot * 0.56);
    const py = (d: number) => p.y0 + (Math.min(0, Math.max(DB_LO, d)) / DB_LO) * (p.y1 - p.y0), cx = (n: number) => p.x0 + (n + 0.5) * slot;
    for (const d of [0, -20, -40, -60]) gridY(c, p, pal, py(d), `${d}`);
    for (const n of [0, 3, 7, 15]) gridX(c, p, pal, cx(n), `${Math.round((NOTE_HZ * (n + 1)) / 10) * 10}`);
    // axisNames sets the y name at the canvas's left edge: shift it to this pane's
    const dx = p.x0 - 48;
    ctx.save(); ctx.translate(dx, 0);
    axisNames(c, { ...p, x0: p.x0 - dx, x1: p.x1 - dx }, pal, "the note and its overtones (Hz)", "level (dB)");
    ctx.restore();
    if (wetPitches) wetPitches.forEach((d, n) => { ctx.fillStyle = HOLE; ctx.fillRect(cx(n) - bw / 2, py(d), bw, p.y1 - py(d)); });
    ctx.strokeStyle = pal.soft; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    diPitches.forEach((d, n) => { ctx.beginPath(); ctx.moveTo(cx(n) - slot * 0.42, py(d)); ctx.lineTo(cx(n) + slot * 0.42, py(d)); ctx.stroke(); });
    ctx.setLineDash([]);
  };
  const { redraw } = figureCanvas(f, "One held note's wave and its pitches, out of the amp and as it went in", (w) => (w < 560 ? Math.round(w * 1.05) : Math.round(Math.max(250, w * 0.36))), (c) => {
    const tall = c.w < 560;
    if (tall) {
      wave(c, { x0: 12, y0: 26, x1: c.w - 12, y1: c.h * 0.42 });
      spectrum(c, plotArea(c, { l: 48, r: 12, t: c.h * 0.5, b: 40 }));
    } else {
      wave(c, { x0: 12, y0: 26, x1: c.w * 0.4, y1: c.h - 14 });
      spectrum(c, plotArea(c, { l: c.w * 0.4 + 56, r: 12, t: 14, b: 40 }));
    }
    if (!wet) { font(c.ctx, 13, 700); c.ctx.fillStyle = ELECTRON; c.ctx.textAlign = "right"; c.ctx.textBaseline = "top"; c.ctx.fillText("Baking on the amp…", c.w - 14, 4); }
  });

  // the bake, in a worker; the newest ask wins
  const worker = new Worker(new URL("./amp-bake-worker.ts", import.meta.url), { type: "module" });
  let asked = 0, timer = 0, peak = 0;
  const ask = () => {
    el.dataset.baked = "baking";
    worker.postMessage({ id: ++asked, head: which, ...knobs });
  };
  const soon = () => { clearTimeout(timer); timer = window.setTimeout(ask, 180); };
  const show = () => {
    setReadout(f, [
      ["Head ", BAKE_HEADS.find((h) => h.id === which)!.words],
      ...set.map((k): [string, string] => [`${NAMES[k]} `, String(knobs[k])]),
      ...(wet ? [["Overtones ", `${overtones(wet, at).toFixed(0)} % of the note`], ["Level out ", `${(20 * Math.log10(peak)).toFixed(1)} dB`]] satisfies [string, string][] : []),
    ]);
  };


  // sound: the newest bake, looping; a new one crossfades in where the old one was in the riff
  type Loop = { ctx: AudioContext; out: AudioNode; src: AudioBufferSourceNode; g: GainNode; t0: number; len: number };
  let playing: Loop | null = null, pending: { ctx: AudioContext; out: AudioNode } | null = null;
  const startLoop = (ctx: AudioContext, out: AudioNode, data: Float32Array, after: Loop | null): Loop => {
    const buf = ctx.createBuffer(1, data.length, BAKE_RATE);
    buf.copyToChannel(new Float32Array(data), 0);
    const src = ctx.createBufferSource(), g = ctx.createGain(), now = ctx.currentTime;
    src.buffer = buf; src.loop = true;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(1, now + 0.08);
    src.connect(g).connect(out);
    const from = after ? (now - after.t0) % after.len : 0;
    src.start(now, from);
    return { ctx, out, src, g, t0: now - from, len: buf.duration };
  };
  const fadeOut = (p: Loop) => {
    const t = p.ctx.currentTime;
    p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(0, t + 0.08);
    p.src.stop(t + 0.1);
  };
  toySound(f, "Play it on the amp", (ctx, out) => {
    if (wet) playing = startLoop(ctx, out, wet, null); else pending = { ctx, out };
    return () => { pending = null; if (playing) { try { playing.src.stop(); } catch { /* stopped */ } playing = null; } };
  });

  worker.onmessage = (e: MessageEvent) => {
    const r = check(AmpReply, e.data);
    if (!r || r.id !== asked) return;
    wet = r.out; peak = r.peak; wetPitches = pitches(wet, at);
    el.dataset.baked = "ready";
    el.dataset.peak = peak.toFixed(2);
    show(); redraw();
    if (playing) { const old = playing; playing = startLoop(old.ctx, old.out, wet, old); fadeOut(old); }
    else if (pending) { playing = startLoop(pending.ctx, pending.out, wet, null); pending = null; }
  };

  const sliders = new Map<Knob, HTMLInputElement>();
  choice(f, "Head", BAKE_HEADS, which, (id) => {
    which = id;
    Object.assign(knobs, startKnobs(id));
    for (const [k, s] of sliders) { s.value = String(knobs[k]); s.dispatchEvent(new Event("input")); }
    ask();
  });
  for (const k of set) sliders.set(k, slider(f, {
    label: NAMES[k], min: 0, max: 10, step: 0.5, value: knobs[k], show: (v) => v.toFixed(1),
    onInput: (v) => { if (knobs[k] === v) return; knobs[k] = v; show(); soon(); },
  }));
  note(f, `The amp is worked out sample by sample, four times over, on Q Amp's own circuit solver, so each turn takes a moment to bake.${still ? "" : " Both lines are scaled to fit, so the shape is the point; Level out is how loud the amp really is, in dB against a fixed mark."}`);

  f.onDispose(() => { clearTimeout(timer); worker.terminate(); });
  show();
  ask();
  return f.dispose;
};
