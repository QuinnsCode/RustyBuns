// Explore toy `toy-hum` (#7422, "Why it hums"): a scope on a guitar signal that a ground loop has let hum into. The hum
// is the mains' own rate, 50 or 60 waves a second (with a little of its higher copies, as real hum has), much slower
// than the guitar's 196 Hz note, so the guitar's small fast wave rides up and down on the hum's slow one. Break the loop
// and the hum falls to almost nothing; take the guitar away and you see the hum alone. The scope shows 60 ms of the
// signal, slowed right down so it takes about 3 seconds to cross (the note says so), from a `trace`, so a change comes in
// at the newest end. Play sounds the same mix. Presets: data-mains="50|60", data-loop="joined|broken",
// data-guitar="on|off".
import { choice, dataPick, gridY, legendItem, note, palette, plotArea, setReadout } from "./figure-ui.ts";
import { GUITAR, glide, guitarAt, say, toneWave, toyFrame, toyHeight, toySound, trace } from "./toy-kit.ts";

const WINDOW = 0.06, N = 640, STEP = WINDOW / N, SLOW = 40, NOTE_HZ = 196;
export const HUM = [0, 1, 0.5, 0.35] as const;
export const GUITAR_SIZE = 0.6, HUM_SIZE = 0.35;
const BROKEN = 0.03;
const shape = (sizes: readonly number[], p: number) => sizes.reduce((s, a, k) => s + a * Math.sin(k * p), 0);
const peakOf = (sizes: readonly number[]) => { let m = 0; for (let i = 0; i < 2000; i++) m = Math.max(m, Math.abs(shape(sizes, (i / 2000) * 2 * Math.PI))); return m; };
const HUM_PEAK = peakOf(HUM);

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let mains = Number(dataPick(el, "mains", ["50", "60"] as const) ?? "50");
  let joined = (dataPick(el, "loop", ["joined", "broken"] as const) ?? "joined") === "joined";
  let guitar = (dataPick(el, "guitar", ["on", "off"] as const) ?? "on") === "on";
  const pal = palette();
  const humWant = () => HUM_SIZE * (joined ? 1 : BROKEN), guitarWant = () => (guitar ? GUITAR_SIZE : 0);
  let pg = 0, ph = 0, hz = mains, humAt = humWant(), guitarNow = guitarWant();
  const ease = (from: number, to: number) => from + (to - from) * Math.min(1, (STEP * SLOW) * 10);
  const hum = trace(N, STEP, () => {
    hz = ease(hz, mains); humAt = ease(humAt, humWant());
    ph += 2 * Math.PI * hz * STEP;
    return (humAt * shape(HUM, ph)) / HUM_PEAK;
  });
  const both = trace(N, STEP, () => {
    guitarNow = ease(guitarNow, guitarWant());
    pg += 2 * Math.PI * NOTE_HZ * STEP;
    return hum.ago(0) + guitarNow * guitarAt(pg);
  });
  let acc = 0;
  const step = (sec: number) => { acc += sec; while (acc >= STEP) { acc -= STEP; hum.advance(STEP); both.advance(STEP); } };
  step(WINDOW);
  // a still picture has no frames to move on: a change is drawn settled at once
  const now = () => { if (opts.still) { hz = mains; humAt = humWant(); guitarNow = guitarWant(); step(WINDOW); } };

  const { f, redraw } = toyFrame(el, {
    name: "A scope on a guitar signal with mains hum on it",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => step(dt / SLOW),
    draw: (c) => {
      const g = c.ctx, p = plotArea(c, { l: 14, r: 14, t: 24, b: 30 }), mid = (p.y0 + p.y1) / 2, half = (p.y1 - p.y0) / 2;
      const y = (v: number) => mid - v * half;
      gridY(c, p, pal, y(0), "", true);
      const line = (at: (i: number) => number, color: string, width: number) => {
        g.strokeStyle = color; g.lineWidth = width; g.beginPath();
        for (let x = p.x0; x <= p.x1; x += 1.5) {
          const v = at(((x - p.x0) / (p.x1 - p.x0)) * (N - 1));
          if (x === p.x0) g.moveTo(x, y(v)); else g.lineTo(x, y(v));
        }
        g.stroke();
      };
      line(hum.at, pal.hole, 2);
      line(both.at, pal.text, 2);
      say(g, "60 thousandths of a second, newest on the right", p.x0, 12, { px: 12, color: pal.soft, align: "left" });
      const words = joined ? (guitar ? "the guitar's fast wave rides on the slow hum" : "the hum alone: slow, even waves") : (guitar ? "loop broken: the hum is almost gone" : "loop broken: almost nothing left");
      say(g, words, (p.x0 + p.x1) / 2, c.h - 12, { px: 13, color: pal.soft });
    },
  });
  legendItem(f, pal.text, "line", "what the scope shows");
  legendItem(f, pal.hole, "line", "the hum in it");
  const read = () => setReadout(f, [["Mains", `${mains} waves a second (${mains} Hz)`], ["Hum", joined ? "loud" : "almost gone"], ["Guitar note", guitar ? `${NOTE_HZ} Hz` : "off"]]);
  let humTone: OscillatorNode | null = null, humLevel: GainNode | null = null, guitarLevel: GainNode | null = null;
  const live = () => {
    now(); read(); redraw();
    sound.quiet(!guitar && !joined);
    const ctx = sound.live();
    if (!ctx || !humTone || !humLevel || !guitarLevel) return;
    glide(ctx, humTone.frequency, mains); glide(ctx, humLevel.gain, humWant()); glide(ctx, guitarLevel.gain, guitarWant());
  };
  choice(f, "Mains", [{ id: "50", words: "50 Hz" }, { id: "60", words: "60 Hz" }], mains === 60 ? "60" : "50", (id) => { mains = Number(id); live(); });
  choice(f, "Loop", [{ id: "joined", words: "Joined twice" }, { id: "broken", words: "Broken" }], joined ? "joined" : "broken", (id) => { joined = id === "joined"; live(); });
  choice(f, "Guitar", [{ id: "on", words: "On" }, { id: "off", words: "Off" }], guitar ? "on" : "off", (id) => { guitar = id === "on"; live(); });
  const sound = toySound(f, "Play it", (ctx, out) => {
    const pluck = ctx.createOscillator();
    pluck.setPeriodicWave(toneWave(ctx, GUITAR));
    pluck.frequency.value = NOTE_HZ;
    humTone = ctx.createOscillator();
    humTone.setPeriodicWave(toneWave(ctx, HUM));
    humTone.frequency.value = mains;
    guitarLevel = ctx.createGain(); guitarLevel.gain.value = guitarWant();
    humLevel = ctx.createGain(); humLevel.gain.value = humWant();
    pluck.connect(guitarLevel).connect(out);
    humTone.connect(humLevel).connect(out);
    pluck.start(); humTone.start();
    const nodes = [pluck, humTone, guitarLevel, humLevel], tones = [pluck, humTone];
    return () => { for (const t of tones) t.stop(); for (const x of nodes) x.disconnect(); };
  });
  sound.quiet(!guitar && !joined);
  note(f, "Slowed right down: 60 thousandths of a second takes about 2.5 seconds to cross. This is a bad case of hum, so it is easy to see. Small speakers hardly play 50 Hz: headphones help.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
