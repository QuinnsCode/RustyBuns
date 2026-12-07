// Explore toy `toy-loud` (#7421, "Loud and quiet: decibels"): turn a sound up in steps of 10 dB, from 0 dB (a quiet
// start) to +40 dB. The picture draws the sound's power as squares, one inside the next: each step up adds a square
// with ten times the area of the one inside it, so +40 dB is ten thousand times the power. Play makes a soft tone at
// that level (peak 0.3 at the top, a hundred times smaller in swing at 0 dB), and moving the slider while it plays
// glides it to the new level. The squares grow smoothly to each new step. Preset: data-db (0 to 40, default 20).
import { dataNumber, HOLE, note, palette, setReadout, slider } from "./figure-ui.ts";
import { glide, say, toyFrame, toyHeight, toySound } from "./toy-kit.ts";

export const TOP = 40;
const TONE_HZ = 262;
/** The tone's swing at `db`, as a share of the toy sound's full level (TOY_LOUD, 0.3): +10 dB is ten times the power,
 *  which is about 3.16 times the swing. The sine peaks at its swing, so this is its peak there too. */
export const gainAt = (db: number) => 10 ** ((db - TOP) / 20);

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let db = Math.round((dataNumber(el, "db", 0, TOP) ?? 20) / 10) * 10, shown = db;
  const pal = palette();

  const { f, redraw } = toyFrame(el, {
    name: "A sound's power drawn as squares: each 10 dB step up is a square ten times bigger",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { shown += (db - shown) * Math.min(1, dt * 4); },
    draw: ({ ctx: g, w, h }) => {
      const wide = w >= 560, side = Math.min(h - 40, wide ? w * 0.5 : w - 40), cx = wide ? 20 + side / 2 : w / 2, cy = 14 + side / 2;
      // the outer square (clay) is the level now; inside it, one square for each 10 dB step below, each a tenth of the
      // area of the one around it, shrinking smoothly as the level climbs
      const box = (s: number, fill: string, words: string, ink: string) => {
        g.fillStyle = fill; g.strokeStyle = pal.soft; g.lineWidth = 1;
        g.beginPath(); g.rect(cx - s / 2, cy + side / 2 - s, s, s); g.fill(); g.stroke();
        // a square big enough to hold its level says it
        if (s > 52) say(g, words, cx, cy + side / 2 - s + 13, { px: 12, color: ink });
      };
      box(side, HOLE, "now", pal.bg);
      for (let k = Math.ceil(shown / 10 - 0.001) - 1; k >= 0; k--) {
        box(side * 10 ** ((k * 10 - shown) / 20), k % 2 ? pal.panel : pal.line, k ? `+${k * 10} dB` : "0 dB", pal.text);
      }
      const times = 10 ** (db / 10);
      const lines = [db === 0 ? "the quiet start" : `+${db} dB`, `${times.toLocaleString("en")} × the power`, "of the quiet start"];
      if (wide) lines.forEach((t, i) => say(g, t, cx + side / 2 + 24, cy - 20 + i * 22, { px: i ? 14 : 20, weight: i ? 600 : 700, color: i ? pal.soft : pal.text, align: "left" }));
      else say(g, `${lines[0]}: ${lines[1]}`, w / 2, h - 12, { px: 13, color: pal.text });
    },
  });
  const read = () => setReadout(f, [["Level", db === 0 ? "0 dB" : `+${db} dB`], ["Power", `${(10 ** (db / 10)).toLocaleString("en")} ×`]]);
  // ---- hear it: a soft tone at the level picked ----
  let level: GainNode | null = null;
  slider(f, { label: "Turn it up", min: 0, max: TOP, step: 10, value: db, show: (v) => (v === 0 ? "0 dB" : `+${v} dB`), onInput: (v) => {
    db = v; if (opts.still) shown = db; read(); redraw();
    const ctx = sound.live(); if (ctx && level) glide(ctx, level.gain, gainAt(db));
  } });
  // a tone of about three seconds that fades out by itself; moving the slider while it plays glides it to the new level
  const sound = toySound(f, "Play the tone", (ctx, out, done) => {
    const t = ctx.currentTime, osc = ctx.createOscillator(), lv = ctx.createGain(), tail = ctx.createGain();
    osc.frequency.value = TONE_HZ;
    lv.gain.value = gainAt(db);
    tail.gain.setValueAtTime(1, t + 2.5);
    tail.gain.setTargetAtTime(0, t + 2.5, 0.05);
    osc.connect(lv).connect(tail).connect(out);
    osc.onended = done;
    osc.start(t);
    osc.stop(t + 3);
    level = lv;
    return () => { osc.onended = null; osc.stop(); osc.disconnect(); lv.disconnect(); tail.disconnect(); level = null; };
  });
  note(f, "Each square has ten times the area of the one inside it, drawn to scale; the smallest at +40 dB is too small to see. Start with your volume low: +40 dB is ten thousand times the power of 0 dB.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
