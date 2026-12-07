// Explore toy `toy-squash` (#7361, "Squash a wave"): a guitar-like wave going into the drive pedal's clipper, two
// silicon diodes back to back after 1 kΩ (toy-kit.ts `diodeTable`, settled by Q Amp's own solver). Turn the Drive up
// and the wave tries to go past about 0.6 V; the diodes open and cut its top and bottom nearly flat. Take the diodes
// out and it goes through whole. Play plucks a string (made in the page) through the same table, so you hear what the
// cut does; both play at about the same loudness, so you hear the shape, not the volume. The wave on screen is slowed
// right down, and the note says so. Presets: data-drive (volts, 0.2 to 4, default 2), data-diodes="in|out".
import { choice, dataNumber, dataPick, gridY, HOLE, legendItem, note, palette, plotArea, setReadout, slider } from "./figure-ui.ts";
import { diodeTable, say, toyFrame, toyHeight, toySound } from "./toy-kit.ts";

export const LO = 0.2, HI = 4;
const NOTE_HZ = 110;
let table: ((v: number) => number) | null = null;
/** The two diodes' table, made the first time it is needed. */
const clip = () => (table ??= diodeTable("clip", "si", -4.2, 4.2));

/**
 * Two seconds of a plucked string (Karplus-Strong) at `sr`, driven to `drive` volts through the diodes (or not), then
 * scaled so it peaks at 1: both play at about the same loudness, so you hear the shape, not the volume. Its last
 * 0.15 s fades to nothing, so a note that ends by itself never clicks.
 */
export function pluck(sr: number, drive: number, diodes: boolean): Float32Array {
  const n = Math.round(sr * 2), d = new Float32Array(n), out = diodes ? clip() : (v: number) => v;
  const period = Math.round(sr / NOTE_HZ), ring = new Float32Array(period);
  let seed = 9;
  for (let i = 0; i < period; i++) ring[i] = ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const k = i % period, v = ring[k]!;
    ring[k] = 0.996 * 0.5 * (v + ring[(k + 1) % period]!);
    d[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  let loud = 0;
  for (let i = 0; i < n; i++) { d[i] = out((d[i]! / peak) * drive); loud = Math.max(loud, Math.abs(d[i]!)); }
  const tail = Math.round(sr * 0.15);
  for (let i = 0; i < n; i++) d[i] = (d[i]! / (loud || 1)) * Math.min(1, (n - 1 - i) / tail);
  return d;
}

/** A guitar-like wave: a note and two of its overtones, scaled so its peak is 1. */
const shape = (p: number) => Math.sin(p) + 0.45 * Math.sin(2 * p + 0.4) + 0.2 * Math.sin(3 * p + 1.1);
let peakOf = 0;
for (let i = 0; i < 2000; i++) peakOf = Math.max(peakOf, Math.abs(shape((i / 2000) * 2 * Math.PI)));
const wave = (p: number) => shape(p) / peakOf;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let drive = dataNumber(el, "drive", LO, HI) ?? 2;
  let diodes = (dataPick(el, "diodes", ["in", "out"] as const) ?? "in") === "in";
  const pal = palette();
  const out = (v: number) => (diodes ? clip()(v) : v);
  let phase = 0;

  const { f, redraw } = toyFrame(el, {
    name: "A guitar-like wave going through two clipping diodes",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { phase += dt * Math.PI; },
    draw: (c) => {
      const g = c.ctx, p = plotArea(c, { l: 52, r: 12, t: 16, b: 30 }), top = Math.max(1, drive) * 1.1;
      const y = (v: number) => (p.y0 + p.y1) / 2 - (v / top) * ((p.y1 - p.y0) / 2);
      gridY(c, p, pal, y(0), "0 V", true);
      gridY(c, p, pal, y(drive), `${drive.toFixed(1)} V`);
      gridY(c, p, pal, y(-drive), `−${drive.toFixed(1)} V`);
      // where silicon diodes open
      g.setLineDash([3, 5]); g.strokeStyle = pal.soft; g.lineWidth = 1;
      for (const v of [0.6, -0.6]) { g.beginPath(); g.moveTo(p.x0, y(v)); g.lineTo(p.x1, y(v)); g.stroke(); }
      g.setLineDash([]);
      const line = (fn: (v: number) => number, color: string, width: number, dash: number[]) => {
        g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = width; g.beginPath();
        for (let x = p.x0; x <= p.x1; x += 2) {
          const v = fn(drive * wave(((x - p.x0) / (p.x1 - p.x0)) * 4 * Math.PI - phase));
          if (x === p.x0) g.moveTo(x, y(v)); else g.lineTo(x, y(v));
        }
        g.stroke(); g.setLineDash([]);
      };
      line((v) => v, pal.soft, 1.5, [6, 5]);
      line(out, HOLE, 3, []);
      // the label sits on a patch of the page's dark, over the lines, so it never reads through them
      const tag = "dotted: about 0.6 V, where the diodes open";
      g.font = `600 12px ${getComputedStyle(document.body).fontFamily || "system-ui, sans-serif"}`;
      // too wide for the plot (a phone), it goes on two lines at its comma, clear of the volt labels on the left
      const lines = g.measureText(tag).width > p.x1 - p.x0 - 8 ? ["dotted: about 0.6 V,", "where the diodes open"] : [tag];
      const tw = Math.max(...lines.map((l) => g.measureText(l).width));
      g.fillStyle = pal.bg;
      g.beginPath(); g.roundRect(p.x1 - tw - 10, p.y0 - 2, tw + 8, 3 + 15 * lines.length, 6); g.fill();
      lines.forEach((l, i) => say(g, l, p.x1 - 6, p.y0 + 7 + 15 * i, { px: 12, color: pal.soft, align: "right" }));
      // the caption follows the wave: cut once the peak coming out falls 5 % short of the peak going in
      say(g, diodes ? (Math.abs(out(drive)) < 0.95 * drive ? "the top and bottom are cut" : "low enough: almost untouched") : "no diodes: the wave goes through whole", (p.x0 + p.x1) / 2, c.h - 10, { px: 13, color: pal.soft });
    },
  });
  legendItem(f, pal.soft, "dash", "the wave going in");
  legendItem(f, HOLE, "line", "the wave coming out");
  const read = () => setReadout(f, [["In", `${drive.toFixed(1)} V at its peak`], ["Out", `${Math.abs(out(drive)).toFixed(2)} V at its peak`]]);
  slider(f, { label: "Drive", min: LO, max: HI, step: 0.1, value: drive, show: (v) => `${v.toFixed(1)} V`, onInput: (v) => { drive = v; read(); redraw(); } });
  choice(f, "Diodes", [{ id: "in", words: "In" }, { id: "out", words: "Out" }], diodes ? "in" : "out", (id) => { diodes = id === "in"; read(); redraw(); });

  // ---- hear it: a plucked string (Karplus-Strong), through the same diodes ----
  toySound(f, "Play the note", (ctx, outNode, done) => {
    const d = pluck(ctx.sampleRate, drive, diodes), buf = ctx.createBuffer(1, d.length, ctx.sampleRate), src = ctx.createBufferSource();
    buf.getChannelData(0).set(d);
    src.buffer = buf;
    src.connect(outNode);
    src.onended = done;
    src.start();
    return () => { src.onended = null; src.stop(); src.disconnect(); };
  });

  note(f, "Slowed right down: a real guitar note swings up and down a hundred or more times a second. Both sounds play at about the same loudness.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
