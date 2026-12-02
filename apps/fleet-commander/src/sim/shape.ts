// The defense's shape, the soccer way: a formation number splits the fighter wings into bands along the threat axis
// (back, middle, front, from your flagship toward theirs), the line says how high the bands sit, and press triggers
// send a band's wing out to chase for a few seconds. One wing can be the danger man, on their bombers all the time.
// No shape is the old zone: wings spread round the flagship. No DOM here.
import * as dm from "@rustybuns/util/dmath";
import { arr, bool, obj, oneOf, opt, or, type Of } from "@rustybuns/util/guard";
import type { Side } from "../names.ts";
import { TRIGGERS, ZONE, type Ship, type Wing, type World, type ZoneOrder } from "./world.ts";

declare module "./world.ts" {
  interface World {
    /** Each side's defense, what Zone (U) puts out. None: the old ring. */
    defense?: Partial<Record<Side, Defense>>;
  }
  interface Ship {
    /** A captain's own defense, over its side's: what a Lumidian captain's temper gives it. */
    defense?: Defense;
  }
}

/** Three craft a side: three shapes. Each is wings in the back, middle and front bands. */
export const SHAPES = ["2-1", "1-2", "1-1-1"] as const;
export const LINES = ["deep", "mid", "high"] as const;
export type ShapeId = (typeof SHAPES)[number];
export type Line = (typeof LINES)[number];

export const Defense = obj({
  shape: opt(oneOf(SHAPES)),
  line: or(oneOf(LINES), "mid"),
  press: arr(oneOf(TRIGGERS), TRIGGERS.length, { drop: true }),
  danger: bool(false),
});
export type Defense = Of<typeof Defense>;
export const RING: Defense = { shape: undefined, line: "mid", press: [], danger: false };

/** How far out each band sits on the threat axis at a mid line; a deep line is `line.deep` nearer, a high one
 *  `line.high` further. Wings in one band stand `wide` apart across it. The old ring scales its 520 by `ring`. */
export const BAND = { back: 300, mid: 650, front: 1000, wide: 300, line: { deep: -180, mid: 0, high: 450 }, ring: { deep: 0.6, mid: 1, high: 1.7 } };
const BANDS = ["back", "mid", "front"] as const;

/** A shape as one band name a slot, back first: "2-1" is back, back, mid. */
const slots = (s: ShapeId) => s.split("-").flatMap((n, i) => Array<(typeof BANDS)[number]>(Number(n)).fill(BANDS[i]));

/** The zone each of `fighters` holds round its flagship under `d`, with `axis` the bearing to the threat. More wings than
 *  the shape has places go round it again; fewer fill it from the back. */
export function shapeZones(d: Defense, fighters: Wing[], axis: number): ZoneOrder[] {
  const press = d.press.length ? [...d.press] : undefined;
  if (!d.shape) {
    const gap = (Math.PI * 2) / Math.max(3, fighters.length);
    return fighters.map((_, i) => ({ k: "zone", a: axis + (i - (fighters.length - 1) / 2) * gap, out: ZONE.out * BAND.ring[d.line], axis, on: 0, press }));
  }
  const sl = slots(d.shape), bandOf = fighters.map((_, i) => sl[i % sl.length]);
  const cos = dm.cos(axis), sin = dm.sin(axis);
  return fighters.map((_, i) => {
    const mates = bandOf.map((b, j) => (b === bandOf[i] ? j : -1)).filter((j) => j >= 0);
    const along = BAND[bandOf[i]] + BAND.line[d.line], across = (mates.indexOf(i) - (mates.length - 1) / 2) * BAND.wide;
    const x = cos * along - sin * across, z = sin * along + cos * across;
    return { k: "zone", a: dm.atan2(z, x), out: dm.hypot(x, z), axis, on: 0, press };
  });
}

/** The wing that is the danger man: an interceptor (built for bombers) if there is one. */
export const dangerMan = (fighters: Wing[]) => fighters.find((g) => g.role === "interceptor") ?? fighters[0];

/** One step deeper (-1) or higher (+1). */
export const nudgeLine = (d: Defense, by: -1 | 1): Defense => ({ ...d, line: LINES[Math.max(0, Math.min(LINES.length - 1, LINES.indexOf(d.line) + by))] });

export const defenseOf = (w: World, side: Side): Defense => w.defense?.[side] ?? RING;

/** The Liberation calls the same plays, so its captains hold shapes too, one a temper: a zealot a high line pressing on
 *  everything, a pragmatist a mid line pressing only on bombers, a cagey one deep, with a danger man on your bombers,
 *  pressing on a wing caught alone. */
export const TEMPER_DEFENSE: Record<World["rimTemper"], Defense> = {
  zealot: { shape: "1-1-1", line: "high", press: ["bomber", "alone", "launch"], danger: false },
  pragmatist: { shape: "1-2", line: "mid", press: ["bomber"], danger: false },
  cagey: { shape: "2-1", line: "deep", press: ["alone"], danger: true },
};
/** Under this much of its hull a captain drops its line deep. */
export const HURT = 0.5;
/** A Lumidian captain's defense now: its temper's, dropped deep once its own ship is hurt. */
export const captainDefense = (temper: World["rimTemper"], s: Ship): Defense =>
  s.hull / s.hullMax < HURT ? { ...TEMPER_DEFENSE[temper], line: "deep" } : TEMPER_DEFENSE[temper];

export const LINE_WORD: Record<Line, string> = { deep: "deep", mid: "in the middle", high: "high" };
