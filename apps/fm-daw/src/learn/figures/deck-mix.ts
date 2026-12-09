// Figure `deck-mix` (the Tour's "Decks", #7509): two decks and a mixer, as QDJs mixes. Each deck has one of QDJs' own
// demo tracks (dj/demo.ts: Night drive and Dune runner), and the beat finder (dj/analyze.ts `detectGrid`) reads each
// one's tempo and first downbeat from its sound. Up top, both tracks scroll past one playhead with their beats ticked, so
// you see them drift or line up. B's tempo fader is a playback rate (no master tempo, so its pitch moves too, as on a
// turntable); SYNC is `syncRate` and `phaseJump`; the nudge bends B's speed for a moment, as a hand on the platter does.
// The crossfader is `crossfade` (smooth or cut), the low and high knobs are the mixer's own shelves (mixer.ts `BANDS`,
// `bandDb`), and B's hot cues jump on the beat (quantize: the jump keeps where B is in its beat). Sound waits for a
// tap on Play the decks (toySound).
// Presets as data attributes: data-show="all|tempo|match|xf|eq|cue" (which controls, default all), data-pitch (B's
// tempo fader, -8 to 8 per cent, default 0), data-sync="0|1" (start B synced, default 0), data-xf (-1 all A to 1 all B,
// default 0), data-curve="smooth|cut", data-a-low, data-b-low (aLow, bLow in a Tour preset) (-1 kill to 1, default 0). data-state reads back
// "<B per cent> <crossfader> <curve> <A low> <B low>", data-apart B's beat against A's in ms.
import { beatPhase, crossfade, detectGrid, peaks, phaseJump, snap, syncRate, type Grid } from "../../dj/analyze.ts";
import { DEMOS, demoTrack, type Demo } from "../../dj/demo.ts";
import { BANDS, bandDb, type Band } from "../../dj/mixer.ts";
import type { MountFigure } from "./index.ts";
import { choice, dataNumber, dataPick, LOOK, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { glide, say, toyFrame, toySound } from "./toy-kit.ts";

/** Each track loops 16 bars from its first downbeat, so the decks play on as long as you like. */
export const LOOP_BARS = 16;
/** The rate the beat finder and the waveform read each track at, the decks' own: its 10 ms hops come out whole here. */
const SCAN_HZ = 48000;
/** The waveform's slices a second, and how many seconds either side of the playhead the strips show. */
const ENV_HZ = 100, SPAN_S = 2;
/** A turntable's 33⅓ turns a minute, for the platters' marks. */
const TURNS_S = 100 / 3 / 60;
/** B's hot cues: the bar each one jumps to. */
export const CUES = [1, 5, 9] as const;
/** Beats this close (ms) sound as one kick; tempos this close (BPM) stay together for a long while. */
export const IN_STEP_MS = 25, SAME_BPM = 0.05;
/** The nudge: B runs this much faster or slower for this long. */
const NUDGE = 0.04, NUDGE_S = 0.25;
const SHOWS = ["all", "tempo", "match", "xf", "eq", "cue"] as const;
type Show = (typeof SHOWS)[number];
type Part = "tempo" | "nudge" | "sync" | "xf" | "curve" | "eq" | "cue";
const PARTS: Record<Show, readonly Part[]> = {
  all: ["tempo", "nudge", "sync", "xf", "curve", "eq", "cue"],
  tempo: ["tempo"],
  match: ["tempo", "nudge", "sync"],
  xf: ["xf", "curve"],
  eq: ["eq", "xf"],
  cue: ["cue", "xf"],
};

/** A deck: its track (scanned for the picture and the grid), and where it is: `base` seconds into it at clock `at`. */
interface Deck { demo: Demo; grid: Grid; env: Float32Array; start: number; len: number; base: number; at: number; rate: number }

/** The loop's own place for a track position: wrapped into [start, start + len). */
const wrap = (d: Deck, p: number) => d.start + ((((p - d.start) % d.len) + d.len) % d.len);

/** B's beat against A's, in ms at A's tempo (positive: B lands late), the shortest way. */
export function apartMs(posA: number, a: Grid, posB: number, b: Grid): number {
  let d = beatPhase(posA, a) - beatPhase(posB, b);
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return (d * 60_000) / a.bpm;
}

function scan(demo: Demo): Deck {
  const lead = demo.lead, len = (LOOP_BARS * 4 * 60) / demo.bpm;
  const mono = demoTrack(demo, SCAN_HZ, lead + len + 1);
  // the beat finder hears the track; if it ever heard nothing, the track's own tempo stands in
  const grid = detectGrid(mono, SCAN_HZ) ?? { bpm: demo.bpm, offset: lead };
  const env = peaks(mono, Math.round((mono.length / SCAN_HZ) * ENV_HZ));
  return { demo, grid, env, start: grid.offset, len: (LOOP_BARS * 4 * 60) / grid.bpm, base: grid.offset, at: 0, rate: 1 };
}

export const mount: MountFigure = (el, opts) => {
  const show = dataPick(el, "show", SHOWS) ?? "all", parts = new Set(PARTS[show]);
  let pitch = dataNumber(el, "pitch", -8, 8) ?? 0, xf = dataNumber(el, "xf", -1, 1) ?? 0;
  let curve = dataPick(el, "curve", ["smooth", "cut"] as const) ?? "smooth";
  const low = { a: dataNumber(el, "aLow", -1, 1) ?? 0, b: dataNumber(el, "bLow", -1, 1) ?? 0 };
  const high = { a: 0, b: 0 };
  const pal = palette();
  const A = scan(DEMOS[0]!), B = scan(DEMOS[1]!);
  // B starts a little off A's beat, as two records dropped by hand would
  B.base = wrap(B, B.start + 0.19);
  B.rate = 1 + pitch / 100;

  // the clock: the audio's own while it plays, else the frame loop's seconds, so the picture moves before any sound
  let sec = 0, ctx: AudioContext | null = null;
  const now = () => (ctx ? ctx.currentTime : sec);
  const pos = (d: Deck) => wrap(d, d.base + (now() - d.at) * d.rate);
  /** Holds where a deck is now, so its speed or the clock can change from here. */
  const rebase = (d: Deck) => { d.base = pos(d); d.at = now(); };
  const bpm = (d: Deck) => d.grid.bpm * d.rate;

  // the sound: one buffer per deck at the context's rate, played by a looping source per seek, each through its own
  // fade, then the deck's low and high shelves and its side of the crossfader
  type Voice = { src: AudioBufferSourceNode; fade: GainNode };
  type Chain = { buf: AudioBuffer; voice: Voice | null; lo: BiquadFilterNode; hi: BiquadFilterNode; side: GainNode };
  let chains: { a: Chain; b: Chain } | null = null;
  const chainOf = (d: Deck) => (chains ? (d === A ? chains.a : chains.b) : null);
  const voice = (d: Deck, c: Chain, ac: AudioContext) => {
    const src = ac.createBufferSource(), fade = ac.createGain();
    src.buffer = c.buf; src.loop = true; src.loopStart = d.start; src.loopEnd = d.start + d.len;
    src.playbackRate.value = d.rate;
    fade.gain.value = 0;
    src.connect(fade).connect(c.lo);
    src.start(ac.currentTime, pos(d));
    glide(ac, fade.gain, 1);
    const old = c.voice;
    c.voice = { src, fade };
    if (old) { glide(ac, old.fade.gain, 0); setTimeout(() => { try { old.src.stop(); } catch { /* done */ } old.fade.disconnect(); }, 150); }
  };
  /** Moves a deck to `p` (seconds into its track): the picture at once, the sound by a quick crossfade to a new source. */
  const seek = (d: Deck, p: number) => {
    d.base = wrap(d, p); d.at = now();
    const c = chainOf(d);
    if (c && ctx) voice(d, c, ctx);
  };
  const setRate = (d: Deck, r: number) => {
    rebase(d); d.rate = r;
    const c = chainOf(d);
    if (c?.voice && ctx) glide(ctx, c.voice.src.playbackRate, r);
  };
  const tuneMix = () => {
    if (!chains || !ctx) return;
    const [ga, gb] = crossfade(xf, curve);
    glide(ctx, chains.a.side.gain, ga); glide(ctx, chains.b.side.gain, gb);
    for (const [k, c] of [["a", chains.a], ["b", chains.b]] as const) {
      glide(ctx, c.lo.gain, bandDb("low", low[k])); glide(ctx, c.hi.gain, bandDb("high", high[k]));
    }
  };

  const strip = (g: CanvasRenderingContext2D, d: Deck, color: string, x: number, y: number, w: number, h: number, name: string) => {
    // a strip: the track's loudness around the playhead, its beats as ticks, bars taller; B's hot cues as flags
    g.fillStyle = LOOK.sky; g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill();
    const p = pos(d), mid = y + h / 2, perPx = (2 * SPAN_S) / w, cx = x + w / 2;
    g.fillStyle = color;
    for (let i = 0; i < w; i += 2) {
      const t = wrap(d, p - SPAN_S + i * perPx), v = d.env[Math.floor(t * ENV_HZ)] ?? 0, a = v * (h / 2 - 6);
      g.globalAlpha = i < w / 2 ? 0.55 : 1;
      g.fillRect(x + i, mid - a, 1.5, Math.max(1, a * 2));
    }
    g.globalAlpha = 1;
    const per = 60 / d.grid.bpm, first = snap(p - SPAN_S, d.grid);
    for (let t = first; t <= p + SPAN_S; t += per) {
      const bx = cx + ((t - p) / (2 * SPAN_S)) * w, beat = Math.round((wrap(d, t) - d.start) / per);
      if (bx < x + 2 || bx > x + w - 2) continue;
      const bar = beat % 4 === 0;
      g.fillStyle = bar ? LOOK.ink : pal.soft; g.fillRect(bx - 0.5, y + 3, bar ? 2 : 1, bar ? 10 : 6);
    }
    if (d === B && parts.has("cue")) {
      CUES.forEach((bar, i) => {
        const at = d.start + (bar - 1) * 4 * per;
        for (const t of [at, at + d.len, at - d.len]) {
          const bx = cx + ((t - p) / (2 * SPAN_S)) * w;
          if (bx < x + 6 || bx > x + w - 14) continue;
          g.fillStyle = LOOK.pad; g.fillRect(bx, y + 15, 12, 12);
          say(g, String(i + 1), bx + 6, y + 21, { px: 9, weight: 800, color: "#1d120b" });
        }
      });
    }
    g.fillStyle = LOOK.ink; g.fillRect(cx - 1, y, 2, h);
    say(g, name, x + 10, y + h - 10, { px: 11, weight: 700, color, align: "left" });
  };

  const platter = (g: CanvasRenderingContext2D, d: Deck, color: string, x: number, y: number, r: number, loud: number, label: string) => {
    if (loud > 0.05) { g.fillStyle = color; g.globalAlpha = 0.18 * loud; g.beginPath(); g.arc(x, y, r + 8, 0, 6.283); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = "#16191f"; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
    g.strokeStyle = LOOK.line; g.lineWidth = 1;
    for (let k = 0.55; k < 0.98; k += 0.1) { g.beginPath(); g.arc(x, y, r * k, 0, 6.283); g.stroke(); }
    g.fillStyle = color; g.beginPath(); g.arc(x, y, r * 0.34, 0, 6.283); g.fill();
    const a = pos(d) * TURNS_S * 2 * Math.PI;
    g.strokeStyle = LOOK.ink; g.lineWidth = 3; g.lineCap = "round";
    g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42); g.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); g.stroke();
    say(g, label, x, y - 4, { px: Math.max(11, Math.round(r * 0.2)), weight: 800, color: "#1d120b" });
    say(g, `${bpm(d).toFixed(1)}`, x, y + Math.max(10, r * 0.16), { px: Math.max(10, Math.round(r * 0.16)), weight: 700, color: "#1d120b" });
  };

  const { f, redraw } = toyFrame(el, {
    name: "Two decks and a mixer: both tracks scrolling past one playhead with their beats marked, two spinning platters with their tempos, and a crossfader between them",
    still: opts.still,
    height: (w) => (w < 560 ? Math.round(Math.min(520, w * 1.08)) : Math.round(Math.min(400, Math.max(300, w * 0.5)))),
    tick: (dt) => { sec += dt; },
    draw: ({ ctx: g, w, h }) => {
      const sh = Math.max(42, Math.min(60, h * 0.15)), x0 = 12, sw = w - 24;
      strip(g, A, LOOK.clayLit, x0, 10, sw, sh, `A  ${A.demo.name.replace(/ \(\d+\)$/, "")}`);
      strip(g, B, LOOK.pine, x0, 16 + sh, sw, sh, `B  ${B.demo.name.replace(/ \(\d+\)$/, "")}`);
      const top = 26 + sh * 2, fy = h - 30, r = Math.max(30, Math.min(84, (fy - top - 28) / 2, w * 0.17)), py = top + 10 + r;
      const [ga, gb] = crossfade(xf, curve);
      platter(g, A, LOOK.clayLit, w * 0.22, py, r, ga, "A");
      platter(g, B, LOOK.pine, w * 0.78, py, r, gb, "B");
      // between the platters: how far apart the beats are, and which way it's going
      const ms = apartMs(pos(A), A.grid, pos(B), B.grid), inStep = Math.abs(ms) <= IN_STEP_MS, drift = bpm(B) - bpm(A);
      say(g, inStep ? "in step" : `${Math.abs(Math.round(ms))} ms ${ms > 0 ? "late" : "early"}`, w / 2, py - 6, { px: w < 560 ? 15 : 19, weight: 800, color: inStep ? LOOK.pine : LOOK.clayLit });
      say(g, Math.abs(drift) <= SAME_BPM ? "same tempo" : `B ${drift > 0 ? "+" : "−"}${Math.abs(drift).toFixed(1)} BPM`, w / 2, py + 16, { px: 12, color: pal.soft });
      // the crossfader
      const fx = w * 0.25, fw = w * 0.5;
      g.fillStyle = LOOK.line; g.beginPath(); g.roundRect(fx, fy - 3, fw, 6, 3); g.fill();
      const kx = fx + ((xf + 1) / 2) * fw;
      g.fillStyle = LOOK.ink; g.beginPath(); g.roundRect(kx - 9, fy - 12, 18, 24, 4); g.fill();
      say(g, "A", fx - 14, fy, { px: 12, weight: 800, color: LOOK.clayLit });
      say(g, "B", fx + fw + 14, fy, { px: 12, weight: 800, color: LOOK.pine });
    },
  });

  const read = () => {
    const [ga, gb] = crossfade(xf, curve), ms = apartMs(pos(A), A.grid, pos(B), B.grid);
    const rows: [string, string][] = [
      ["Deck A ", `${bpm(A).toFixed(1)} BPM`],
      ["Deck B ", `${bpm(B).toFixed(1)} BPM (${pitch >= 0 ? "+" : "−"}${Math.abs(pitch).toFixed(2)}%)`],
      ["Beats apart ", Math.abs(ms) <= IN_STEP_MS ? "in step" : `${Math.abs(Math.round(ms))} ms`],
      ["Room hears ", `A ${Math.round(ga * 100)}% · B ${Math.round(gb * 100)}%`],
    ];
    if (parts.has("eq")) rows.push(["Lows ", `A ${dbText(bandDb("low", low.a))} · B ${dbText(bandDb("low", low.b))}`]);
    setReadout(f, rows);
    el.dataset.state = `${pitch.toFixed(2)} ${xf.toFixed(2)} ${curve} ${low.a.toFixed(2)} ${low.b.toFixed(2)}`;
    el.dataset.apart = String(Math.round(ms));
  };
  const change = () => { read(); tuneMix(); redraw(); };
  // the readout follows the beats as they drift, a few times a second
  const ticker = setInterval(read, 250);
  f.onDispose(() => clearInterval(ticker));

  let tempo: HTMLInputElement | null = null;
  const setPitch = (p: number) => { pitch = p; setRate(B, 1 + p / 100); };
  if (parts.has("tempo")) tempo = slider(f, { label: "B tempo", min: -8, max: 8, step: 0.005, value: pitch, show: (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`, onInput: (v) => { setPitch(v); change(); } });
  const row = document.createElement("div");
  row.className = "lf-seg";
  const button = (words: string, data: string, on: () => void) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = words; b.dataset[data] = "";
    b.addEventListener("click", on);
    f.onDispose(() => b.removeEventListener("click", on));
    row.append(b);
    return b;
  };
  const sync = () => {
    // SYNC: B's speed to A's tempo, then B moved the shortest way onto A's beat
    setPitch((syncRate(B.grid.bpm, bpm(A)) - 1) * 100);
    if (tempo) { tempo.value = String(pitch); tempo.dispatchEvent(new Event("input")); }
    seek(B, pos(B) + phaseJump(pos(B), B.grid, beatPhase(pos(A), A.grid)));
    change();
  };
  if (parts.has("sync")) button("Sync B to A", "sync", sync);
  if (parts.has("nudge")) {
    let held: ReturnType<typeof setTimeout> | null = null;
    const nudge = (k: number) => {
      if (held) return;
      const r = B.rate;
      setRate(B, r * (1 + k * NUDGE));
      held = setTimeout(() => { held = null; setRate(B, r); change(); }, NUDGE_S * 1000);
      change();
    };
    button("Nudge B back", "nudgeBack", () => nudge(-1));
    button("Nudge B ahead", "nudgeAhead", () => nudge(1));
    f.onDispose(() => { if (held) clearTimeout(held); });
  }
  if (parts.has("cue")) CUES.forEach((bar, i) => button(`Cue ${i + 1}: bar ${bar}`, "cue", () => {
    // a hot cue with quantize on: to the cue's bar, keeping where B is in its beat, so it stays on A's beat
    const per = 60 / B.grid.bpm, p = pos(B);
    seek(B, B.start + (bar - 1) * 4 * per + (p - snap(p, B.grid)));
    change();
  }));
  if (row.childElementCount) f.controls.append(row);
  if (parts.has("xf")) slider(f, { label: "Crossfader", min: -1, max: 1, step: 0.02, value: xf, show: (v) => (Math.abs(v) < 0.01 ? "middle" : v < 0 ? `toward A ${Math.round(-v * 100)}%` : `toward B ${Math.round(v * 100)}%`), onInput: (v) => { xf = v; change(); } });
  if (parts.has("curve")) choice(f, "Fader curve", [{ id: "smooth", words: "Smooth" }, { id: "cut", words: "Cut" }] as const, curve, (c) => { curve = c; change(); });
  if (parts.has("eq")) {
    const knob = (band: Band, words: string, value: number, set: (v: number) => void) =>
      slider(f, { label: words, min: -1, max: 1, step: 0.05, value, show: (v) => dbText(bandDb(band, v)), onInput: (v) => { set(v); change(); } });
    knob("low", "A low", low.a, (v) => { low.a = v; });
    knob("low", "B low", low.b, (v) => { low.b = v; });
    knob("high", "A high", high.a, (v) => { high.a = v; });
    knob("high", "B high", high.b, (v) => { high.b = v; });
  }
  legendItem(f, LOOK.clayLit, "line", "deck A");
  legendItem(f, LOOK.pine, "line", "deck B");
  legendItem(f, LOOK.ink, "line", "a beat (taller: a bar)");

  toySound(f, "Play the decks", (ac, out) => {
    // hand the picture's clock over to the audio's, from where the decks are now
    rebase(A); rebase(B);
    ctx = ac; A.at = B.at = ac.currentTime;
    const make = (d: Deck): Chain => {
      const raw = demoTrack(d.demo, ac.sampleRate, d.start + d.len + 0.5), buf = ac.createBuffer(1, raw.length, ac.sampleRate);
      buf.getChannelData(0).set(raw);
      const lo = ac.createBiquadFilter(), hi = ac.createBiquadFilter(), side = ac.createGain();
      lo.type = BANDS.low.type; lo.frequency.value = BANDS.low.hz; lo.Q.value = BANDS.low.q;
      hi.type = BANDS.high.type; hi.frequency.value = BANDS.high.hz; hi.Q.value = BANDS.high.q;
      // two full tracks at the middle of a smooth fader add to about 1.4 of one: half each keeps the sum under 1
      side.gain.value = 0;
      const trim = ac.createGain(); trim.gain.value = 0.5;
      lo.connect(hi).connect(side).connect(trim).connect(out);
      return { buf, voice: null, lo, hi, side };
    };
    chains = { a: make(A), b: make(B) };
    voice(A, chains.a, ac); voice(B, chains.b, ac);
    tuneMix();
    return () => {
      const c = chains;
      chains = null;
      rebase(A); rebase(B);
      const t = sec; ctx = null; A.at = B.at = t;
      for (const ch of [c?.a, c?.b]) {
        if (!ch) continue;
        try { ch.voice?.src.stop(); } catch { /* done */ }
        ch.voice?.fade.disconnect(); ch.lo.disconnect(); ch.hi.disconnect(); ch.side.disconnect();
      }
    };
  });
  note(f, "Both tracks are the studio decks' own demo tracks. The tempos are what their beat finder hears in them.");
  if (dataPick(el, "sync", ["0", "1"] as const) === "1") sync();
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
};

const dbText = (db: number) => (db <= -60 ? "killed" : `${db > 0 ? "+" : db < 0 ? "−" : ""}${Math.abs(db).toFixed(0)} dB`);
