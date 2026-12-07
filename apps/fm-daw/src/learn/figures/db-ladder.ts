// The decibels lesson's wonder (#7358): a ladder of sound levels from a whisper to a PA stack, 10 dB a rung. Each rung
// up is ten times the sound power. Climb it and watch two bars: the power on a straight scale stays near zero until the
// top rungs, while the level in dB climbs evenly, as your ears hear it. Canvas 2D.
import { splToPascals } from "./ee-maths.ts";
import { COLOR, mountFrame, text } from "./ee-kit.ts";
import type { MountFigure } from "./index.ts";

/** Typical sound levels, in dB SPL, of things a sound crew knows. Each is about, not exact. */
export const RUNGS = [
  { db: 30, what: "a whisper, 1 m away" },
  { db: 40, what: "a quiet library" },
  { db: 50, what: "a quiet office" },
  { db: 60, what: "talking, 1 m away" },
  { db: 70, what: "a busy street" },
  { db: 80, what: "a practice amp, turned up" },
  { db: 90, what: "a drum kit, a few metres away" },
  { db: 100, what: "a loud band in a small room" },
  { db: 110, what: "the front of a loud gig" },
  { db: 120, what: "right in front of a PA stack" },
] as const;
const LOW = 30, HIGH = 120;

export const mount: MountFigure = (el, { still }) => mountFrame(el, {
  still,
  height: (w) => (w < 520 ? 380 : 440),
  label: "A ladder of sound levels from 30 to 120 dB SPL. Beside it, the sound power on a straight scale and the level in decibels.",
  legend: [{ color: COLOR.clay, text: "level in dB: even steps" }, { color: COLOR.pine, text: "power on a straight scale" }],
  controls: [{ name: "Sound level", min: LOW, max: HIGH, step: 1, value: 90, show: (x) => `${x} dB SPL` }],
  draw: ({ g, w, h, values }, sec) => {
    const [level = 90] = values;
    const narrow = w < 520, top = 26, bot = h - (narrow ? 64 : 46), span = bot - top, y = (db: number) => bot - ((db - LOW) / (HIGH - LOW)) * span;
    const lx = 14, bx = narrow ? w - 76 : w - 160, bw = narrow ? 24 : 40;
    // the rungs
    for (const r of RUNGS) {
      const ry = y(r.db), on = level >= r.db;
      g.strokeStyle = on ? COLOR.clay : COLOR.line; g.lineWidth = on ? 3 : 1.5;
      g.beginPath(); g.moveTo(lx, ry); g.lineTo(bx - 14, ry); g.stroke();
      text(g, `${r.db}`, lx, ry - 5, { align: "left", size: 12, color: on ? COLOR.ink : COLOR.dim });
      text(g, r.what, lx + 30, ry - 5, { align: "left", size: narrow ? 11 : 13, weight: on ? 600 : 400, color: on ? COLOR.ink : COLOR.dim });
    }
    // the climber: a dot on the current level, breathing a little when it moves
    const cy = y(level), pulse = still ? 0 : Math.sin(sec * 4) * 1.5;
    g.fillStyle = COLOR.clay; g.beginPath(); g.arc(bx - 14, cy, 7 + pulse, 0, 6.283); g.fill();
    // two bars: dB (even steps) and the power on a straight scale, 120 dB SPL full height
    const bar = (x: number, frac: number, color: string, name: string) => {
      g.fillStyle = "#151a22"; g.fillRect(x, top, bw, span);
      g.fillStyle = color; const hh = Math.max(frac > 0 ? 1 : 0, frac * span); g.fillRect(x, bot - hh, bw, hh);
      text(g, name, x + bw / 2, bot + 16, { size: 11, color: COLOR.dim });
    };
    const power = 10 ** ((level - HIGH) / 10);
    bar(bx, (level - LOW) / (HIGH - LOW), COLOR.clay, "dB");
    bar(bx + bw + (narrow ? 12 : 30), power, COLOR.pine, "power");
    // what this level means
    const steps = (level - LOW) / 10, times = 10 ** steps;
    const pow = times >= 1e3 ? sciText(times) : times.toFixed(times < 10 ? 1 : 0);
    const pa = splToPascals(level);
    const a = `${pow} × the power of a whisper`, b = `about ${(2 ** steps).toFixed(steps < 3 ? 1 : 0)} × as loud · ${pa < 1 ? `${Number((pa * 1000).toPrecision(2))} mPa` : `${Number(pa.toPrecision(2))} Pa`}`;
    if (narrow) { text(g, a, w / 2, h - 24, { size: 12 }); text(g, b, w / 2, h - 8, { size: 12 }); }
    else text(g, `${a} · ${b}`, w / 2, h - 10, { size: 13 });
  },
});

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** 3.2 × 10⁶, with the power in superscript digits. */
export function sciText(x: number): string {
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  return `${m.toFixed(1)} × 10${[...String(e)].map((d) => SUP[Number(d)]).join("")}`;
}
