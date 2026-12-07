// Explore toy `toy-filter` (#7422, "What a filter does"): a buzzy 110 Hz note is made of many pitches at once, 110 Hz
// and each whole-number step up (220, 330, … to 3960 Hz), smaller as they go up. The top shows them as bars on a
// pitch line (spaced as a keyboard spaces them: each doubling the same width), and the line of how much the filter lets
// through. The bottom shows the wave going in (dashed) and coming out. The filter is the simplest kind, one resistor
// and one capacitor: "Cuts highs" turns down the pitches above its corner, "Cuts lows" those below, more the further
// they are. Each bar and the wave move to the new setting over a moment (the wave is a `trace`, and each pitch's
// size and timing glide), so nothing jumps. The wave is slowed right down; the note says so. Play sounds the same note
// through a filter set at the same corner. Presets: data-kind="off|low|high", data-hz (200 to 4000, nearest step, default 300).
import { choice, dataNumber, dataPick, legendItem, note, palette, slider } from "./figure-ui.ts";
import { glide, say, toneWave, toyFrame, toySound, trace } from "./toy-kit.ts";

const NOTE_HZ = 110, PARTS = 36, LO = 80, HI = 5000;
const CORNERS = [200, 300, 500, 800, 1200, 2000, 3000, 4000] as const;
type Kind = "off" | "low" | "high";
const SIZES = [0, ...Array.from({ length: PARTS }, (_, i) => 1 / (i + 1))];
/** How much of a pitch gets through, and how far it is moved in its wave (radians), for one resistor and one capacitor. */
function through(kind: Kind, hz: number, fc: number): [number, number] {
  if (kind === "off") return [1, 0];
  const r = hz / fc, size = 1 / Math.hypot(1, r);
  return kind === "low" ? [size, -Math.atan(r)] : [r * size, Math.PI / 2 - Math.atan(r)];
}
const STEP = 1 / 240, SPAN = 2.5;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let kind: Kind = dataPick(el, "kind", ["off", "low", "high"] as const) ?? "low";
  const want = dataNumber(el, "hz", 200, 4000) ?? 300;
  let k = CORNERS.reduce((best, c, i) => (Math.abs(Math.log(c / want)) < Math.abs(Math.log(CORNERS[best]! / want)) ? i : best), 0);
  const pal = palette();
  // each pitch's size and shift now, gliding to the setting's
  const size = new Float64Array(PARTS + 1), shift = new Float64Array(PARTS + 1);
  const settle = (rate: number) => {
    for (let n = 1; n <= PARTS; n++) {
      const [s, t] = through(kind, n * NOTE_HZ, CORNERS[k]!);
      size[n] = size[n]! + (s - size[n]!) * rate; shift[n] = shift[n]! + (t - shift[n]!) * rate;
    }
  };
  settle(1);
  let peak = 0;
  for (let i = 0; i < 2000; i++) { let v = 0; const p = (i / 2000) * 2 * Math.PI; for (let n = 1; n <= PARTS; n++) v += SIZES[n]! * Math.sin(n * p); peak = Math.max(peak, Math.abs(v)); }
  let phase = 0;
  const wave = trace(Math.round(SPAN / STEP), STEP, () => {
    phase += 2 * Math.PI * 1.2 * STEP;
    let v = 0;
    for (let n = 1; n <= PARTS; n++) v += SIZES[n]! * Math.sin(n * phase);
    return v / peak;
  });
  const out = trace(Math.round(SPAN / STEP), STEP, () => {
    settle(Math.min(1, STEP * 8));
    let v = 0;
    for (let n = 1; n <= PARTS; n++) v += SIZES[n]! * size[n]! * Math.sin(n * phase + shift[n]!);
    return v / peak;
  });
  let acc = 0;
  const step = (dt: number) => { acc += dt; while (acc >= STEP) { acc -= STEP; wave.advance(STEP); out.advance(STEP); } };
  step(SPAN);
  // a still picture has no frames to move on: a change is drawn settled at once
  const now = () => { if (opts.still) { settle(1); step(SPAN); } };

  const { f, redraw } = toyFrame(el, {
    name: "The pitches in a buzzy note, a filter's line over them, and the wave before and after",
    still: opts.still,
    height: (w) => (w < 560 ? 380 : 360),
    tick: step,
    draw: (c) => {
      const g = c.ctx, x0 = 14, x1 = c.w - 14, split = Math.round(c.h * 0.5);
      const xOf = (hz: number) => x0 + (Math.log(hz / LO) / Math.log(HI / LO)) * (x1 - x0);
      // top: the pitches, each a bar as tall as it is loud after the filter, and the filter's line
      const b0 = 26, b1 = split - 26, yOf = (v: number) => b1 - v * (b1 - b0);
      g.strokeStyle = pal.line; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x0, b1); g.lineTo(x1, b1); g.stroke();
      for (let n = 1; n <= PARTS; n++) {
        const x = xOf(n * NOTE_HZ), top = yOf(SIZES[n]!), now = yOf(SIZES[n]! * size[n]!);
        g.fillStyle = pal.line; g.fillRect(x - 1.5, top, 3, b1 - top);
        g.fillStyle = pal.main; g.fillRect(x - 1.5, now, 3, b1 - now);
      }
      g.setLineDash([6, 5]); g.strokeStyle = pal.electron; g.lineWidth = 2; g.beginPath();
      for (let x = x0; x <= x1; x += 2) {
        const hz = LO * (HI / LO) ** ((x - x0) / (x1 - x0)), y = yOf(through(kind, hz, CORNERS[k]!)[0]);
        if (x === x0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke(); g.setLineDash([]);
      say(g, "low pitches", x0, b1 + 13, { px: 12, color: pal.soft, align: "left" });
      say(g, "high pitches", x1, b1 + 13, { px: 12, color: pal.soft, align: "right" });
      const words = kind === "off" ? "filter off: every pitch gets through whole" : kind === "low" ? `pitches above ${CORNERS[k]} Hz are turned down` : `pitches below ${CORNERS[k]} Hz are turned down`;
      say(g, words, x0, 12, { px: 13, color: pal.soft, align: "left" });
      // bottom: the wave in and out, newest on the right
      // room above and below: a lows-cutting filter makes the wave's peaks taller than the wave going in
      const mid = (split + c.h - 6) / 2 + 4, half = (c.h - split - 22) / 2 / 1.5;
      const line = (at: (sec: number) => number, color: string, width: number, dash: number[]) => {
        g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = width; g.beginPath();
        for (let x = x0; x <= x1; x += 2) {
          const y = mid - at(((x1 - x) / (x1 - x0)) * SPAN) * half;
          if (x === x0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke(); g.setLineDash([]);
      };
      line(wave.ago, pal.soft, 1.5, [6, 5]);
      line(out.ago, pal.main, 3, []);
    },
  });
  legendItem(f, pal.line, "band", "each pitch, going in");
  legendItem(f, pal.main, "band", "each pitch, after the filter");
  legendItem(f, pal.electron, "dash", "how much the filter lets through");
  legendItem(f, pal.soft, "dash", "the wave going in");
  legendItem(f, pal.main, "line", "the wave coming out");
  let lows: BiquadFilterNode | null = null, highs: BiquadFilterNode | null = null, mix: GainNode[] = [];
  const live = () => {
    now(); redraw();
    const ctx = sound.live();
    if (!ctx || !lows || !highs || mix.length < 3) return;
    glide(ctx, lows.frequency, CORNERS[k]!); glide(ctx, highs.frequency, CORNERS[k]!);
    (["off", "low", "high"] as const).forEach((id, i) => glide(ctx, mix[i]!.gain, id === kind ? 1 : 0));
  };
  choice(f, "Filter", [{ id: "off", words: "Off" }, { id: "low", words: "Cuts highs" }, { id: "high", words: "Cuts lows" }], kind, (id) => { kind = id; live(); });
  slider(f, { label: "Corner", min: 0, max: CORNERS.length - 1, step: 1, value: k, show: (i) => `${CORNERS[i]} Hz`, onInput: (i) => { k = i; live(); } });
  const sound = toySound(f, "Play the note", (ctx, outNode) => {
    const tone = ctx.createOscillator(), level = ctx.createGain();
    tone.setPeriodicWave(toneWave(ctx, SIZES));
    tone.frequency.value = NOTE_HZ;
    // a little under full, since a filter can make a wave's peak a little taller
    level.gain.value = 0.8;
    lows = ctx.createBiquadFilter(); lows.type = "lowpass";
    highs = ctx.createBiquadFilter(); highs.type = "highpass";
    for (const b of [lows, highs]) { b.frequency.value = CORNERS[k]!; b.Q.value = Math.SQRT1_2; }
    mix = (["off", "low", "high"] as const).map((id) => { const m = ctx.createGain(); m.gain.value = id === kind ? 1 : 0; m.connect(outNode); return m; });
    tone.connect(level);
    level.connect(mix[0]!);
    level.connect(lows).connect(mix[1]!);
    level.connect(highs).connect(mix[2]!);
    tone.start();
    const nodes: AudioNode[] = [tone, level, lows, highs, ...mix];
    return () => { tone.stop(); for (const x of nodes) x.disconnect(); };
  });
  note(f, "The wave is slowed right down: a real 110 Hz note makes 110 waves a second. The bars are drawn as tall as each pitch is strong.");
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
