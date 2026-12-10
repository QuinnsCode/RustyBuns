// Figure `pedal-play` (the Tour's "Build the pedal you played", #7509): Q Dist as the box on your floor. Its two knobs
// (Drive, Level), its LED and its footswitch, and beside it a scope of what comes out. Stomp it (the button, or the
// footswitch in the picture) and the riff goes through the circuit: the op-amp's gain (pedal-maths distRf over
// DIST_RG, the solver's Q Dist), R4 (1 kΩ) into the two silicon diodes (riff-five's solved table, CLIP), the one-pole
// tone R5 (10 kΩ) with C3 (10 nF), then the 500 kΩ log Level pot (levelShare). In bypass the guitar goes straight
// through, as a true-bypass switch does. Sound waits for a tap on Play (toySound); the riff is riff-five's.
// Presets as data attributes: data-on="0|1" (default 1), data-drive (0 to 10, default 5), data-level (0 to 10, default 7).
import type { MountFigure } from "./index.ts";
import { dataNumber, dataPick, LOOK, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { DIST_RG, distRf, levelShare } from "./pedal-maths.ts";
import { CLIP, DECAY, PICKUP, RAIL, RIFF, STEP_S, LOOP_S, V_MAX, clipped, env, hzOf, noteAt } from "./riff-five.ts";
import { GUITAR, guitarAt, say, toneWave, toyFrame, toyHeight, toySound } from "./toy-kit.ts";

/** The tone filter's corner: R5 and C3, 1 / (2π·10 kΩ·10 nF), about 1.6 kHz. */
export const TONE_HZ = 1 / (2 * Math.PI * 10e3 * 10e-9);
/** Q Dist's op-amp gain at Drive `d` (0 to 10): 1 + Rf / Rg. */
export const distGain = (d: number) => 1 + distRf(d) / DIST_RG;
/** The peak out of the pedal for a note at full pluck, volts: the diodes' voltage, then the Level pot's share. */
export const outPeak = (on: boolean, d: number, level: number) => (on ? clipped(Math.min(RAIL, distGain(d) * PICKUP)) * levelShare(level) : PICKUP);
const LED = "#ef5b5b", SCOPE_IN = "#8f96a3";

export const mount: MountFigure = (el, opts) => {
  let on = (dataPick(el, "on", ["0", "1"] as const) ?? "1") === "1";
  let drive = dataNumber(el, "drive", 0, 10) ?? 5, level = dataNumber(el, "level", 0, 10) ?? 7;
  let t = 0, clock: (() => number) | null = null, stomp = { x: 0, y: 0, r: 0 };
  const pal = palette();

  const knob = (g: CanvasRenderingContext2D, x: number, y: number, r: number, v: number, words: string) => {
    const a = (-135 + (v / 10) * 270 - 90) * (Math.PI / 180);
    g.fillStyle = "#1b1e24"; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
    g.strokeStyle = "#3a3f48"; g.lineWidth = 2; g.stroke();
    g.strokeStyle = LOOK.ink; g.lineWidth = 3; g.lineCap = "round";
    g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.25, y + Math.sin(a) * r * 0.25); g.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85); g.stroke();
    say(g, words, x, y + r + 12, { px: 11, weight: 700, color: "#2a1a10" });
  };

  const { f, c, redraw } = toyFrame(el, {
    name: "Q Dist, a distortion pedal with Drive and Level knobs, an LED and a footswitch, and a scope of the riff going in and coming out",
    still: opts.still,
    height: (w) => (w < 560 ? Math.round(Math.min(560, w * 1.25)) : toyHeight(w)),
    tick: (dt) => { t = clock ? clock() : t + dt; },
    draw: ({ ctx: g, w, h }) => {
      const wide = w >= 560;
      // the pedal: a gold box, knobs up top, the LED, the footswitch low, jacks on its sides (in on the right)
      const bw = wide ? Math.min(220, w * 0.36) : Math.min(210, w * 0.56), bh = wide ? Math.min(h - 40, bw * 1.45) : Math.min(h * 0.55, bw * 1.4);
      const bx = wide ? 34 : (w - bw) / 2, by = wide ? (h - bh) / 2 : 16;
      g.fillStyle = "#2a3038";
      g.fillRect(bx - 18, by + bh * 0.22, 18, 12); g.fillRect(bx + bw, by + bh * 0.22, 18, 12);
      say(g, "out", bx - 9, by + bh * 0.22 - 8, { px: 10, color: pal.soft });
      say(g, "in", bx + bw + 9, by + bh * 0.22 - 8, { px: 10, color: pal.soft });
      g.fillStyle = LOOK.gold; g.beginPath(); g.roundRect(bx, by, bw, bh, 12); g.fill();
      g.strokeStyle = LOOK.goldLit; g.lineWidth = 2; g.stroke();
      const kr = Math.max(14, bw * 0.13), ky = by + bh * 0.2;
      knob(g, bx + bw * 0.28, ky, kr, drive, "DRIVE");
      knob(g, bx + bw * 0.72, ky, kr, level, "LEVEL");
      const ly = by + bh * 0.47;
      if (on) { g.fillStyle = "rgba(239,91,91,0.35)"; g.beginPath(); g.arc(bx + bw / 2, ly, 12, 0, 6.283); g.fill(); }
      g.fillStyle = on ? LED : "#4a2626"; g.beginPath(); g.arc(bx + bw / 2, ly, 5, 0, 6.283); g.fill();
      say(g, "Q DIST", bx + bw / 2, by + bh * 0.62, { px: Math.round(Math.max(14, bw * 0.1)), weight: 800, color: "#1d120b" });
      stomp = { x: bx + bw / 2, y: by + bh * 0.83, r: Math.max(13, bw * 0.1) };
      g.fillStyle = "#c9ccd2"; g.beginPath(); g.arc(stomp.x, stomp.y, stomp.r, 0, 6.283); g.fill();
      g.fillStyle = "#9da2ab"; g.beginPath(); g.arc(stomp.x, stomp.y, stomp.r * 0.62, 0, 6.283); g.fill();

      // the scope: two swings of the note sounding now, in volts, what goes in dashed and what comes out solid
      const sx = wide ? bx + bw + 52 : 12, sy = wide ? 28 : by + bh + 30, sw = w - sx - 12, sh = wide ? h - 56 : h - sy - 14;
      g.fillStyle = LOOK.sky; g.beginPath(); g.roundRect(sx, sy, sw, sh, 10); g.fill();
      const top = Math.max(0.2, outPeak(on, drive, level) * 1.25), mid = sy + sh / 2, scale = (sh / 2 - 22) / top, n = noteAt(t), lv = env(n.age), G = distGain(drive), share = levelShare(level);
      g.strokeStyle = LOOK.line; g.lineWidth = 1; g.beginPath(); g.moveTo(sx + 8, mid); g.lineTo(sx + sw - 8, mid); g.stroke();
      const trace = (fn: (p: number) => number, color: string, dash: number[]) => {
        g.strokeStyle = color; g.lineWidth = 2; g.setLineDash(dash); g.beginPath();
        for (let i = 0; i <= 200; i++) {
          const x = sx + 8 + ((sw - 16) * i) / 200, v = fn((i / 200) * 4 * Math.PI);
          if (i) g.lineTo(x, mid - v * scale); else g.moveTo(x, mid - v * scale);
        }
        g.stroke(); g.setLineDash([]);
      };
      const vin = (p: number) => PICKUP * lv * guitarAt(p);
      trace(vin, SCOPE_IN, [5, 4]);
      trace((p) => (on ? clipped(Math.max(-RAIL, Math.min(RAIL, G * vin(p)))) * share : vin(p)), on ? LOOK.goldLit : LOOK.pine, []);
      say(g, on ? "on: the riff clipped by two diodes" : "bypass: the guitar straight through", sx + 12, sy + 14, { px: 12, weight: 700, color: pal.text, align: "left" });
      say(g, `±${top.toFixed(2)} V`, sx + sw - 10, sy + 14, { px: 10, color: pal.soft, align: "right" });
    },
  });

  const stompBtn = document.createElement("button");
  stompBtn.type = "button";
  stompBtn.dataset.stomp = "";
  const row = document.createElement("div");
  row.className = "lf-seg";
  row.append(stompBtn);
  f.controls.append(row);

  let wet: GainNode | null = null, dry: GainNode | null = null, trim: GainNode | null = null;
  // the line out, scaled so the pedal's own top (about 0.7 V at Level 10) is the toy's full level; the guitar's 0.1 V
  // in bypass is then as quiet next to it as it really is
  const perVolt = 1 / V_MAX;
  const tune = () => {
    if (wet && dry && trim) {
      const c0 = wet.context.currentTime;
      trim.gain.setTargetAtTime(distGain(drive) / RAIL, c0, 0.02);
      wet.gain.setTargetAtTime(on ? levelShare(level) : 0, c0, 0.015);
      dry.gain.setTargetAtTime(on ? 0 : perVolt, c0, 0.015);
    }
  };
  const read = () => {
    const G = distGain(drive), top = Math.min(RAIL, G * PICKUP), cut = 1 - clipped(top) / top;
    stompBtn.setAttribute("aria-pressed", String(on));
    stompBtn.textContent = on ? "Footswitch: on" : "Footswitch: bypass";
    el.dataset.on = on ? "1" : "0";
    setReadout(f, [
      ["Pedal ", on ? "On, LED lit" : "Bypass"],
      ["Gain ", `× ${Math.round(G)}`],
      ["Top cut off ", on ? `${Math.round(cut * 100)}%` : "none"],
      ["Peak out ", `${outPeak(on, drive, level).toFixed(2)} V`],
      ["Tone ", `${(TONE_HZ / 1000).toFixed(1)} kHz, set by R5 and C3`],
    ]);
  };
  const flip = () => { on = !on; read(); tune(); redraw(); };
  stompBtn.addEventListener("click", flip);
  const tap = (e: PointerEvent) => {
    const r = c.canvas.getBoundingClientRect();
    if (Math.hypot(e.clientX - r.left - stomp.x, e.clientY - r.top - stomp.y) <= stomp.r + 10) flip();
  };
  c.canvas.addEventListener("pointerup", tap);
  f.onDispose(() => { stompBtn.removeEventListener("click", flip); c.canvas.removeEventListener("pointerup", tap); });

  slider(f, { label: "Drive", min: 0, max: 10, step: 0.5, value: drive, show: (v) => v.toFixed(1), onInput: (v) => { drive = v; read(); tune(); redraw(); } });
  slider(f, { label: "Level", min: 0, max: 10, step: 0.5, value: level, show: (v) => v.toFixed(1), onInput: (v) => { level = v; read(); tune(); redraw(); } });
  legendItem(f, SCOPE_IN, "dash", "the guitar going in");
  legendItem(f, LOOK.goldLit, "line", "out of the pedal, on");
  legendItem(f, LOOK.pine, "line", "out, in bypass");

  // the riff, as riff-five plays it: each note an oscillator with its own pluck, scheduled a little ahead
  let raw = 0;
  for (let k = 0; k < 2000; k++) { const p = (k / 2000) * 2 * Math.PI; raw = Math.max(raw, Math.abs(Math.sin(p) + GUITAR[2] * Math.sin(2 * p) + GUITAR[3] * Math.sin(3 * p))); }
  toySound(f, "Play the riff", (ctx, out) => {
    const pw = toneWave(ctx, GUITAR), t0 = ctx.currentTime + 0.08 - (t % LOOP_S);
    const input = ctx.createGain(), shape = ctx.createWaveShaper(), cab = ctx.createBiquadFilter();
    trim = ctx.createGain(); wet = ctx.createGain(); dry = ctx.createGain();
    trim.gain.value = distGain(drive) / RAIL;
    shape.curve = Float32Array.from(CLIP, (v) => v / V_MAX); shape.oversample = "4x";
    // R5 and C3: one pole, from the bilinear transform
    const k = Math.tan((Math.PI * TONE_HZ) / ctx.sampleRate), tone = ctx.createIIRFilter([k / (1 + k), k / (1 + k)], [1, (k - 1) / (1 + k)]);
    wet.gain.value = on ? levelShare(level) : 0;
    dry.gain.value = on ? 0 : perVolt;
    cab.type = "lowpass"; cab.frequency.value = 4500;
    input.connect(trim).connect(shape).connect(tone).connect(wet).connect(cab);
    input.connect(dry).connect(cab);
    cab.connect(out);
    let next = Math.ceil((ctx.currentTime + 0.08 - t0) / STEP_S);
    const notes = new Set<OscillatorNode>();
    const ahead = () => {
      while (t0 + next * STEP_S < ctx.currentTime + 0.25) {
        const at = t0 + next * STEP_S, o = ctx.createOscillator(), g = ctx.createGain();
        o.setPeriodicWave(pw); o.frequency.value = hzOf(RIFF[((next % RIFF.length) + RIFF.length) % RIFF.length]!);
        // in volts: the pickup's 0.1 V peak, as the trim and the dry path both read it
        g.gain.setValueAtTime(PICKUP / raw, at);
        g.gain.setTargetAtTime(0, at, DECAY);
        g.gain.setTargetAtTime(0, at + STEP_S - 0.012, 0.004);
        o.connect(g).connect(input);
        o.start(at); o.stop(at + STEP_S + 0.02);
        notes.add(o); o.onended = () => { notes.delete(o); g.disconnect(); };
        next++;
      }
    };
    ahead();
    const timer = setInterval(ahead, 50);
    clock = () => ctx.currentTime - t0;
    return () => {
      clearInterval(timer);
      clock = null;
      for (const o of notes) { try { o.stop(); } catch { /* done */ } }
      for (const n of [input, trim, shape, tone, wet, dry, cab]) n?.disconnect();
      trim = wet = dry = null;
    };
  });
  note(f, "Bypass is quieter: a guitar gives about 0.1 V and the pedal up to 0.7 V. Turn Level down until on and off match.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
};
