// The signs you trace to bind a beast: one for each field, and the Book's own seal, which a region's boss needs too.
// `trace` judges a hand as it draws: every bit of the sign you pass close enough to is inked, straying off it spills
// ink, and the sign holds once nearly all of it is inked. How close is close enough is the foe's health (`reach`).
// Coordinates are a 100 x 100 page. No DOM here; src/cast.ts draws it.
import { FIELDS, type Field } from "./fields.ts";
import type { Creature } from "./roster.ts";

export type P = readonly [number, number];
export type SigilId = Field | "seal";
const TAU = Math.PI * 2;
const curve = (n: number, at: (t: number) => P): P[] => Array.from({ length: n + 1 }, (_, i) => at(i / n));
const poly = (...p: P[]): P[] => p;
/** The strokes of each sign, in the order a hand would draw them. */
const SHAPES: Record<SigilId, P[][]> = {
  ember: [curve(40, (t) => { const a = t * TAU, r = 25 - 5 * Math.cos(a); return [50 + r * Math.sin(a) * (t < 0.5 ? 1 : 0.92), 60 - r * Math.cos(a) * (Math.cos(a) > 0 ? 1.9 : 1)]; })],
  tide: [curve(48, (t) => [12 + 76 * t, 50 + 21 * Math.sin(t * TAU * 1.5)])],
  gale: [curve(56, (t) => { const a = t * TAU * 1.9, r = 7 + 30 * t; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; })],
  stone: [poly([50, 16], [86, 80], [14, 80], [50, 16])],
  frost: [poly([50, 12], [50, 88]), poly([17, 31], [83, 69]), poly([83, 31], [17, 69])],
  storm: [poly([62, 10], [28, 54], [56, 54], [36, 90])],
  grove: [curve(40, (t) => [50 + 27 * Math.sin(t * TAU), 14 + 34 * (1 - Math.cos(t * TAU))]), poly([50, 14], [50, 92])],
  venom: [curve(44, (t) => [50 + 25 * Math.sin(t * TAU) * (t < 0.5 ? 1 : 1.1), 12 + 76 * t])],
  spirit: [curve(56, (t) => { const a = t * TAU, d = 1 + Math.sin(a) ** 2; return [50 + (38 * Math.cos(a)) / d, 50 + (54 * Math.sin(a) * Math.cos(a)) / d]; })],
  shadow: [[...curve(28, (t): P => { const a = -Math.PI * 0.32 - t * Math.PI * 1.36; return [56 + 36 * Math.cos(a), 50 + 36 * Math.sin(a)]; }), ...curve(22, (t): P => { const a = Math.PI * 0.4 + t * Math.PI * 1.2; return [76.5 + 27.6 * Math.cos(a), 50 + 31.8 * Math.sin(a)]; })]],
  iron: [poly([22, 16], [78, 16], [22, 84], [78, 84], [22, 16])],
  wild: [curve(16, (t) => [24 + 9 * Math.sin(t * 2.4), 14 + 70 * t]), curve(16, (t) => [47 + 9 * Math.sin(t * 2.4), 10 + 80 * t]), curve(16, (t) => [70 + 9 * Math.sin(t * 2.4), 14 + 70 * t])],
  seal: [curve(56, (t) => [50 + 38 * Math.sin(t * TAU), 50 - 38 * Math.cos(t * TAU)]), curve(36, (t) => [50 - 25 * Math.cos(t * TAU), 50 - 15 * Math.sin(t * TAU)])],
};
export const SIGILS: readonly SigilId[] = [...FIELDS, "seal"];
const STEP = 1.5;
/** A sign as evenly spaced points, stroke by stroke. */
function even(strokes: readonly P[][]): P[][] {
  return strokes.map((s) => {
    const out: P[] = [s[0]!];
    let left = STEP;
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1]!, b = s[i]!, d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let at = left;
      for (; at <= d; at += STEP) out.push([a[0] + ((b[0] - a[0]) * at) / d, a[1] + ((b[1] - a[1]) * at) / d]);
      left = at - d;
    }
    return out;
  });
}
const POINTS = new Map(SIGILS.map((id) => [id, even(SHAPES[id])]));
export const pointsOf = (id: SigilId): readonly (readonly P[])[] => POINTS.get(id)!;
/** A sign as an SVG path. */
export const pathOf = (id: SigilId) => SHAPES[id].map((s) => `M${s.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`).join("");
/** What binds this beast: a sign for each of its fields, and the Book's seal over a region's boss. */
export const signsFor = (c: Pick<Creature, "fields">, boss: boolean): SigilId[] => [...new Set<SigilId>(c.fields), ...(boss ? ["seal" as const] : [])];

/** How far off the line your hand may be, from how worn the foe is (`ease`, journey.ts `bindEase`: 0 to 1). */
export const reach = (ease: number, boss: boolean) => (4.5 + 6.5 * ease) * (boss ? 0.8 : 1);
/** The part of a sign that has to be inked before it holds. */
export const ENOUGH = 0.9;
/** Units strayed that empty a full well, and the seconds a well lasts on its own. */
const SPILL = 110, DRY = [9, 15] as const;
export interface Trace { cover: number; ink: number; done: "held" | "dry" | null; lit: readonly (readonly boolean[])[]; off: boolean }
export function trace(id: SigilId, ease: number, boss: boolean, endless = false) {
  const strokes = pointsOf(id), tol = reach(ease, boss), lit = strokes.map((s) => s.map(() => false)), total = strokes.reduce((n, s) => n + s.length, 0);
  let got = 0, pen: P | null = null;
  const s: { -readonly [K in keyof Trace]: Trace[K] } = { cover: 0, ink: 1, done: null, lit, off: false };
  const judge = () => { s.cover = got / total; if (!s.done && s.cover >= ENOUGH) s.done = "held"; else if (!s.done && !endless && s.ink <= 0) { s.ink = 0; s.done = "dry"; } };
  const touch = (x: number, y: number, moved: number) => {
    let near = Infinity;
    strokes.forEach((pts, i) => pts.forEach(([px, py], k) => { const d = Math.hypot(px - x, py - y); if (d < near) near = d; if (d <= tol && !lit[i]![k]) { lit[i]![k] = true; got++; } }));
    s.off = near > tol;
    if (s.off && !endless) s.ink -= moved / SPILL;
  };
  return {
    state: s as Trace,
    /** The nib goes down, moves (drawing all the way from where it was), and comes up. */
    down(x: number, y: number) { if (s.done) return; pen = [x, y]; touch(x, y, 0); judge(); },
    move(x: number, y: number) {
      if (!pen || s.done) return;
      const [a, b] = pen, d = Math.hypot(x - a, y - b), n = Math.max(1, Math.ceil(d));
      for (let i = 1; i <= n; i++) touch(a + ((x - a) * i) / n, b + ((y - b) * i) / n, d / n);
      pen = [x, y]; judge();
    },
    up() { pen = null; s.off = false; },
    tick(dt: number) { if (s.done || endless) return; s.ink -= dt / (DRY[0] + (DRY[1] - DRY[0]) * ease); judge(); },
  };
}
