// The bench the Sound and mixing figures sit on (#8185): the desk's demo song in four parts (mix-song.ts, rendered once
// a page in a worker), a mix of them worked out again after each turn of a control, and that mix on a loop once someone
// presses Play. A new mix fades in where the old one was in the song, so a change is heard in place. The host's
// `data-mixed` says "baking" or "ready". test/mix-lessons-journey.test.ts drives it.
import { check } from "@rustybuns/util/guard";
import { ELECTRON, figureCanvas, figureFrame, font, frameLoop, gridX, HOLE, LAMP, palette, setReadout, type Canvas, type Frame, type Palette, type Plot } from "./figure-ui.ts";
import { BANDS, clipped, PARTS, RATE, spectrum, Stems, turned, type Mix, type PartId } from "./mix-maths.ts";
import { F_TICKS, logX } from "./pedal-ui.ts";
import { toySound } from "./toy-kit.ts";

export interface Song { stems: Stems; power: Record<PartId, Float64Array> }
export const COLOR: Record<PartId, string> = { drums: HOLE, bass: ELECTRON, keys: "#d98a5f", pad: LAMP };

let song: Promise<Song> | null = null;
/** The song's parts, rendered once for the page. A failed worker is asked again next time. */
function theSong(): Promise<Song> {
  return song ??= new Promise<Song>((ok, no) => {
    const w = new Worker(new URL("./mix-worker.ts", import.meta.url), { type: "module" });
    const fail = (why: string) => { w.terminate(); song = null; no(new Error(why)); };
    w.onerror = (e) => fail(e.message || "the song's worker failed");
    w.onmessage = (e: MessageEvent) => {
      const stems = check(Stems, e.data);
      if (!stems) { fail("the song's parts came back in the wrong shape"); return; }
      w.terminate();
      ok({ stems, power: { drums: spectrum(stems.drums), bass: spectrum(stems.bass), keys: spectrum(stems.keys), pad: spectrum(stems.pad) } });
    };
  });
}

/** What a mix plays at, before toySound's own cap: room for a boost, and anything past it is clipped as a converter would. */
const HEAR_DB = -6;

export interface Bench {
  f: Frame;
  pal: Palette;
  /** A control moved: draw now, and work the mix out again. */
  again: () => void;
  dispose: () => void;
}

/**
 * A figure over the song. `mix` makes what you hear from the parts; `draw` and `read` get the last mix made (and where
 * the loop is, 0 to 1, or null when it isn't playing).
 */
export function mixBench(el: HTMLElement, { still }: { still: boolean }, o: {
  name: string; play: string; height: (w: number) => number;
  mix: (s: Song) => Mix;
  draw: (c: Canvas, s: Song, m: Mix, at: number | null) => void;
  read: (s: Song, m: Mix) => [string, string][];
}): Bench {
  const f = figureFrame(el, o.name), pal = palette();
  let parts: Song | null = null, now: Mix | null = null, timer = 0, gone = false, broke = false;
  type Loop = { ctx: AudioContext; out: AudioNode; src: AudioBufferSourceNode; g: GainNode; t0: number; len: number };
  let playing: Loop | null = null, waiting: { ctx: AudioContext; out: AudioNode } | null = null;
  const at = () => (playing ? ((playing.ctx.currentTime - playing.t0) % playing.len) / playing.len : null);

  const { redraw } = figureCanvas(f, o.name, o.height, (c) => {
    if (parts && now) { o.draw(c, parts, now, at()); return; }
    font(c.ctx, 14, 600); c.ctx.fillStyle = pal.soft; c.ctx.textAlign = "center"; c.ctx.textBaseline = "middle";
    c.ctx.fillText(broke ? "The song didn't load. Reload the page to try again." : "The desk is playing the song into its parts…", c.w / 2, c.h / 2);
  });

  const start = (ctx: AudioContext, out: AudioNode, m: Mix, after: Loop | null): Loop => {
    const safe = clipped(turned(m, HEAR_DB)).mix, buf = ctx.createBuffer(2, m.l.length, RATE);
    buf.getChannelData(0).set(safe.l); buf.getChannelData(1).set(safe.r);
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    src.buffer = buf; src.loop = true;
    g.gain.setValueAtTime(after ? 0 : 1, t);
    if (after) g.gain.linearRampToValueAtTime(1, t + 0.06);
    src.connect(g).connect(out);
    const from = after ? (t - after.t0) % after.len : 0;
    src.start(t, from);
    return { ctx, out, src, g, t0: t - from, len: buf.duration };
  };
  const work = () => {
    timer = 0;
    if (!parts || gone) return;
    now = o.mix(parts);
    if (playing) {
      const old = playing, t = old.ctx.currentTime;
      playing = start(old.ctx, old.out, now, old);
      old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + 0.06);
      old.src.stop(t + 0.08);
    } else if (waiting) { playing = start(waiting.ctx, waiting.out, now, null); waiting = null; }
    setReadout(f, o.read(parts, now));
    f.host.dataset.mixed = "ready";
    redraw();
  };
  toySound(f, o.play, (ctx, out) => {
    if (now) playing = start(ctx, out, now, null); else waiting = { ctx, out };
    return () => { waiting = null; if (playing) { try { playing.src.stop(); } catch { /* stopped */ } playing = null; } redraw(); };
  });
  f.host.dataset.mixed = "baking";
  f.onDispose(() => { gone = true; clearTimeout(timer); });
  theSong().then((s) => { if (gone) return; parts = s; work(); }, () => { broke = true; if (!gone) redraw(); });
  // the playhead and the meters move only while it plays
  frameLoop(f, still, () => { if (playing) redraw(); });
  // at most one new mix each 60 ms while a control is dragged
  return { f, pal, again: () => { if (parts) timer ||= window.setTimeout(work, 60); }, dispose: f.dispose };
}

/** The desk song's level at `at` (0 to 1) in a part, peak over about 40 ms, times `gain`. */
export function levelAt(part: Float32Array, at: number, gain: number): number {
  const n = part.length >> 1, i0 = Math.floor(at * n);
  let pk = 0;
  for (let i = 0; i < 1920; i += 4) pk = Math.max(pk, Math.abs(part[((i0 - i + n) % n) * 2]!));
  return pk * Math.SQRT2 * gain;
}

/** The frequency axis every spectrum here uses, 20 Hz to 20 kHz. */
export const freqX = (p: Plot) => (hz: number) => logX(hz, 20, 20000, p.x0, p.x1);
export function freqGrid(c: Canvas, p: Plot, pal: Palette) {
  for (const [hz, label] of F_TICKS) if (hz > 20 || c.w > 420) gridX(c, p, pal, freqX(p)(hz), label);
}
/** A spectrum as a filled shape: `db(i)` is band i's level, `y` its place on the canvas. */
export function hills(c: Canvas, p: Plot, db: (i: number) => number, y: (db: number) => number, look: { fill?: string; line: string; dash?: number[]; alpha?: number }) {
  const { ctx } = c, x = freqX(p);
  const path = () => { ctx.beginPath(); BANDS.forEach((hz, i) => { const Y = Math.min(p.y1, Math.max(p.y0, y(db(i)))); if (i) ctx.lineTo(x(hz), Y); else ctx.moveTo(x(hz), Y); }); };
  ctx.save();
  if (look.fill) { path(); ctx.lineTo(x(BANDS.at(-1)!), p.y1); ctx.lineTo(x(BANDS[0]!), p.y1); ctx.closePath(); ctx.globalAlpha = look.alpha ?? 0.28; ctx.fillStyle = look.fill; ctx.fill(); ctx.globalAlpha = 1; }
  path(); ctx.strokeStyle = look.line; ctx.lineWidth = 2; ctx.setLineDash(look.dash ?? []); ctx.stroke();
  ctx.restore();
}
/** A spectrum evened out over `reach` bands (sixths of an octave) each way, so its shape shows and not every note. */
export const evened = (power: ArrayLike<number>, reach: number): number[] => BANDS.map((_, i) => {
  let sum = 0, n = 0;
  for (let k = Math.max(0, i - reach); k <= Math.min(BANDS.length - 1, i + reach); k++) { sum += power[k]!; n++; }
  return sum / n;
});
export const powerDb = (p: number) => 10 * Math.log10(Math.max(p, 1e-12));
export const signed = (db: number, digits = 1) => { const t = db.toFixed(digits); return `${Number(t) > 0 ? "+" : ""}${Number(t) === 0 ? (0).toFixed(digits) : t} dB`; };
export const partWords = (id: PartId) => PARTS.find((p) => p.id === id)!.words;
