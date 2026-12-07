// Explore toy `toy-air` (#7422, "What sound is"): a speaker cone at the left pushes and pulls the air beside it. Each
// dot is a bit of air: it rocks back and forth about its own place, and the crowded and thinned bands it makes travel
// to the right. One dot is marked so you can see it never leaves home. Every dot shows what the cone did a moment ago
// (the cone's push, kept in a `trace`, read back by the time a wave takes to reach that dot), so a change of pitch or
// size starts at the cone and moves out, as it does in real air. Higher pitch: the cone moves faster, the waves are
// closer together, and they travel at the same speed. The picture is slowed right down; the note says so, and the
// readout gives the real length of one wave in air (343 m/s ÷ the pitch). Play sounds the same pitch and size.
// Presets: data-hz (220 to 880, default 220), data-size (1 to 4, default 3).
import { dataNumber, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { airDots, glide, say, toneWave, toyFrame, toyHeight, toySound, trace } from "./toy-kit.ts";

export const SIZES = [0.25, 0.45, 0.7, 1] as const;
const SIZE_WORDS = ["small", "medium", "big", "biggest"] as const;
/** On screen, one wave a second for each 440 Hz, and they move 100 px a second at every width. A column swings at
 *  most a tenth of its wave (20 px at 220 Hz), so none ever passes the next. */
const SLOW = 440, STEP = 1 / 120, MEMORY = 14, AIR = 343;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let hz = dataNumber(el, "hz", 220, 880) ?? 220;
  let size = Math.round(dataNumber(el, "size", 1, 4) ?? 3);
  const pal = palette();
  let phase = 0, push = SIZES[size - 1]!;
  // the cone's push, one value every STEP of screen time
  const cone = trace(Math.round(MEMORY / STEP), STEP, () => {
    phase += 2 * Math.PI * (hz / SLOW) * STEP;
    push += (SIZES[size - 1]! - push) * Math.min(1, STEP * 8);
    // at the same loudness a higher pitch moves the air less far (as in real air), which also keeps every wave visible
    return push * Math.sin(phase) * (220 / hz);
  });
  cone.fill();
  // a still picture has no frames to move on: a change is drawn settled at once
  const now = () => { if (opts.still) { push = SIZES[size - 1]!; cone.fill(); } };

  const { f, redraw } = toyFrame(el, {
    name: "A speaker cone pushing the air beside it into waves",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => cone.advance(dt),
    draw: (c) => {
      const g = c.ctx, x0 = 64, x1 = c.w - 10, y0 = 14, y1 = c.h - 34, speed = 100, swing = 20;
      // the cone: a magnet block and a cone face that moves with the push now
      const atCone = cone.ago(0), face = x0 - 8 + atCone * swing;
      g.fillStyle = pal.line; g.fillRect(10, (y0 + y1) / 2 - 22, 18, 44);
      g.strokeStyle = pal.text; g.lineWidth = 3;
      g.beginPath(); g.moveTo(28, (y0 + y1) / 2 - 12); g.lineTo(face, y0 + 10); g.lineTo(face, y1 - 10); g.lineTo(28, (y0 + y1) / 2 + 12); g.stroke();
      // the air: each dot sits where the push from (its distance ÷ speed) ago has moved it
      airDots(g, pal.soft, x0, y0, x1, y1, swing, (x) => cone.ago((x - x0) / speed));
      // the marked bit of air, with a tick at its home
      const home = x0 + 0.42 * (x1 - x0), my = (y0 + y1) / 2, mx = home + cone.ago((home - x0) / speed) * swing;
      g.strokeStyle = pal.main; g.lineWidth = 2;
      g.beginPath(); g.moveTo(home, my - 14); g.lineTo(home, my - 8); g.moveTo(home, my + 8); g.lineTo(home, my + 14); g.stroke();
      g.fillStyle = pal.main;
      g.beginPath(); g.arc(mx, my, 5.5, 0, 2 * Math.PI); g.fill();
      say(g, "the waves travel this way →", (x0 + x1) / 2, c.h - 14, { px: 13, color: pal.soft });
    },
  });
  legendItem(f, pal.soft, "dot", "bits of air");
  legendItem(f, pal.main, "dot", "one bit of air: it rocks about its own place");
  const read = () => setReadout(f, [["Pitch", `${hz} waves a second (${hz} Hz)`], ["One wave", `about ${(AIR / hz).toFixed(AIR / hz < 1 ? 2 : 1)} m long in real air`], ["Size", SIZE_WORDS[size - 1]!]]);
  let tone: OscillatorNode | null = null, level: GainNode | null = null;
  slider(f, { label: "Pitch", min: 220, max: 880, step: 10, value: hz, show: (v) => `${v} Hz`, onInput: (v) => {
    hz = v; now(); read(); redraw();
    const ctx = sound.live(); if (ctx && tone) glide(ctx, tone.frequency, hz);
  } });
  slider(f, { label: "Size", min: 1, max: 4, step: 1, value: size, show: (v) => SIZE_WORDS[v - 1]!, onInput: (v) => {
    size = v; now(); read(); redraw();
    const ctx = sound.live(); if (ctx && level) glide(ctx, level.gain, SIZES[size - 1]!);
  } });
  const sound = toySound(f, "Play the sound", (ctx, out) => {
    tone = ctx.createOscillator();
    tone.setPeriodicWave(toneWave(ctx, [0, 1]));
    tone.frequency.value = hz;
    level = ctx.createGain();
    level.gain.value = SIZES[size - 1]!;
    tone.connect(level).connect(out);
    tone.start();
    const t = tone, l = level;
    return () => { t.stop(); t.disconnect(); l.disconnect(); };
  });
  note(f, "Not to scale: slowed right down, and real air has far more, far smaller bits. A 220 Hz sound sends 220 waves past you each second.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
