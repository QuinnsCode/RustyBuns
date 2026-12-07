// Explore toy `toy-mic` (#7422, "Sound in, sound out"): three bands, top to bottom. Sound in: air waves travel right
// into a microphone, whose thin skin moves with the air. The signal: the voltage the microphone makes, drawn over time
// as on a scope, the newest on the right. Sound out: a speaker cone moved by that voltage, pushing new waves into the
// air. Unplug the cable and no signal reaches the speaker: the line goes flat from the newest end and the cone stops,
// while sound still reaches the microphone. Each band reads a `trace` (the air at the left edge, then the signal), so a
// change comes in at one end and moves along. Wave: one smooth pitch, or a guitar-like one with overtones. The picture
// is slowed right down; the note says so. Play sounds the wave at 220 Hz, and goes quiet while unplugged.
// Presets: data-wave="smooth|guitar", data-cable="in|out".
import { choice, dataPick, legendItem, note, palette } from "./figure-ui.ts";
import { airDots, GUITAR, glide, guitarAt, say, toneWave, toyFrame, toySound, trace } from "./toy-kit.ts";

/** The two waves it plays (sizes for `toneWave`), and its level while plugged in. */
export const WAVES = { smooth: [0, 1], guitar: GUITAR } as const, ON = 1;
const STEP = 1 / 120, SCOPE = 3, CROSS = 2.5, NOTE_HZ = 220;
const shapeOf = (wave: "smooth" | "guitar", p: number) => (wave === "smooth" ? Math.sin(p) : guitarAt(p));
/** How far the air in a band `len` px long swings: the guitar-like wave is steepest at about 1.9 times a smooth one's, so
 *  at len / 45 the steepest stretch moves a column 0.67 of the gap to the next (under 1), and none ever passes another. */
const swingFor = (len: number) => Math.min(18, len / 45);

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let wave = dataPick(el, "wave", ["smooth", "guitar"] as const) ?? "smooth";
  let plugged = (dataPick(el, "cable", ["in", "out"] as const) ?? "in") === "in";
  const pal = palette();
  let phase = 0, link = plugged ? 1 : 0;
  const n = Math.round((CROSS + SCOPE + CROSS) / STEP);
  // the air at the far left of the top band
  const air = trace(n, STEP, () => { phase += 2 * Math.PI * STEP; return shapeOf(wave, phase); });
  // the signal: what the microphone makes now (the air from CROSS ago), times how well the cable joins
  const signal = trace(n, STEP, () => { link += ((plugged ? 1 : 0) - link) * Math.min(1, STEP * 12); return air.ago(CROSS) * link; });
  // one step of each in turn, so the signal reads the air of its own moment
  let acc = 0;
  const step = (dt: number) => { acc += dt; while (acc >= STEP) { acc -= STEP; air.advance(STEP); signal.advance(STEP); } };
  step(n * STEP);
  // a still picture has no frames to move on: a change is drawn settled at once
  const now = () => { if (opts.still) { link = plugged ? 1 : 0; step(n * STEP); } };

  const { f, redraw } = toyFrame(el, {
    name: "Sound going into a microphone, the signal it makes, and a speaker turning it back into sound",
    still: opts.still,
    height: (w) => (w < 560 ? 360 : 330),
    tick: step,
    draw: (c) => {
      const g = c.ctx, band = (c.h - 12) / 3, x0 = 10, x1 = c.w - 10, gap = 4;
      const tops = [6, 6 + band, 6 + 2 * band];
      // sound in: air moving right into the microphone at the right end
      const micX = x1 - 30;
      airDots(g, pal.soft, x0, tops[0]! + 22, micX - 12, tops[0]! + band - gap, swingFor(micX - 12 - x0), (x) => air.ago((x - x0) / ((micX - 12 - x0) / CROSS)));
      const skin = micX - 6 + air.ago(CROSS) * 5;
      g.strokeStyle = pal.text; g.lineWidth = 3;
      g.beginPath(); g.moveTo(skin, tops[0]! + 30); g.lineTo(skin, tops[0]! + band - 12); g.stroke();
      g.fillStyle = pal.line; g.fillRect(micX + 2, tops[0]! + 34, 16, band - 50);
      say(g, "sound in → microphone", x0, tops[0]! + 10, { px: 13, color: pal.soft, align: "left" });
      // the signal, over the last SCOPE seconds, newest on the right
      const mid = tops[1]! + band / 2 + 6, amp = band / 2 - 22;
      g.strokeStyle = pal.line; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x0, mid); g.lineTo(x1, mid); g.stroke();
      g.strokeStyle = pal.main; g.lineWidth = 3; g.beginPath();
      for (let x = x0; x <= x1; x += 2) {
        const y = mid - signal.ago(((x1 - x) / (x1 - x0)) * SCOPE) * amp;
        if (x === x0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      say(g, plugged ? "the signal: a voltage that copies the air's push" : "unplugged: no signal gets through", x0, tops[1]! + 10, { px: 13, color: pal.soft, align: "left" });
      // sound out: a speaker cone at the left, moved by the signal now, pushing air to the right
      const spX = x0 + 22, cone = spX + 6 + signal.ago(0) * 5;
      g.fillStyle = pal.line; g.fillRect(x0, tops[2]! + 34, 14, band - 50);
      g.strokeStyle = pal.text; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cone, tops[2]! + 30); g.lineTo(cone, tops[2]! + band - 12); g.stroke();
      airDots(g, pal.soft, spX + 18, tops[2]! + 22, x1, tops[2]! + band - gap, swingFor(x1 - spX - 18), (x) => signal.ago((x - spX - 18) / ((x1 - spX - 18) / CROSS)));
      say(g, "speaker → sound out", x0, tops[2]! + 10, { px: 13, color: pal.soft, align: "left" });
    },
  });
  legendItem(f, pal.soft, "dot", "bits of air");
  legendItem(f, pal.main, "line", "the signal, over time");
  let tone: OscillatorNode | null = null, level: GainNode | null = null;
  choice(f, "Wave", [{ id: "smooth", words: "Smooth" }, { id: "guitar", words: "Guitar-like" }], wave, (id) => {
    wave = id; now(); redraw();
    // fade down, swap the wave, fade back up: a wave swapped at full level jumps
    const ctx = sound.live(), t = tone, l = level;
    if (!ctx || !t || !l) return;
    glide(ctx, l.gain, 0);
    setTimeout(() => {
      const c = sound.live();
      if (!c || tone !== t) return;
      t.setPeriodicWave(toneWave(c, WAVES[wave]));
      glide(c, l.gain, plugged ? ON : 0);
    }, 120);
  });
  choice(f, "Cable", [{ id: "in", words: "Plugged in" }, { id: "out", words: "Unplugged" }], plugged ? "in" : "out", (id) => {
    plugged = id === "in"; now(); redraw();
    const ctx = sound.live(); if (ctx && level) glide(ctx, level.gain, plugged ? ON : 0);
  });
  const sound = toySound(f, "Play the sound", (ctx, out) => {
    tone = ctx.createOscillator();
    tone.setPeriodicWave(toneWave(ctx, WAVES[wave]));
    tone.frequency.value = NOTE_HZ;
    level = ctx.createGain();
    level.gain.value = plugged ? ON : 0;
    tone.connect(level).connect(out);
    tone.start();
    const t = tone, l = level;
    return () => { t.stop(); t.disconnect(); l.disconnect(); };
  });
  note(f, "Not to scale: slowed right down, and the moves are drawn far bigger. A real 220 Hz note makes 220 waves a second.");
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}

