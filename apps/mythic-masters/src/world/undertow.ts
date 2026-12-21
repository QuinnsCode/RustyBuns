// Something is under the planks (#8259). Where the trail crosses water (causeway.ts) nothing else can stand, so what
// happens there comes up from below: a shadow longer than the road is wide slides under you, a back surfaces and keeps
// you company, or something knocks on the boards. It never touches you. No three.js: undertow-view.ts draws it.
import { clamp01, lerp } from "@rustybuns/util";
import { hash } from "./seed.ts";
import { pointAt, TRAILS, WORLD } from "./trail.ts";
import { dry } from "./world.ts";

export const UNDER = ["shade", "back", "knock"] as const;
export type Under = (typeof UNDER)[number];
/** How long each lasts, seconds. */
export const LASTS: Record<Under, number> = { shade: 8, back: 13, knock: 2.4 };

export interface Rise { /** `region:metres along`, the same every journey. */ id: string; kind: Under; /** Metres along the trail you set it off at. */ s: number; side: 1 | -1 }

const STEP = 4, SHORT = 90, FIRST = 40, EVERY = 135; // metres: between samples, the least water worth it, into the water before the first, and between two

/** What waits under region n's planks, in the order you meet it. */
export function risesOf(n: number): readonly Rise[] {
  const t = TRAILS.get(n), out: Rise[] = [];
  if (!t) return out;
  const wet = (s: number) => { const p = pointAt(t, s); return !dry(WORLD, p.x, p.z); };
  for (let s = 0; s <= t.length; s += STEP) {
    if (!wet(s)) continue;
    let to = s;
    while (to + STEP <= t.length && wet(to + STEP)) to += STEP;
    // at most five to a crossing: on a long one it stays a surprise
    const every = Math.max(EVERY, (to - s) / 5);
    if (to - s >= SHORT) for (let a = s + FIRST; a < to - FIRST; a += every) {
      out.push({ id: `${n}:${Math.round(a)}`, kind: UNDER[out.length % UNDER.length]!, s: a, side: hash(n, a, 41) < 0.5 ? 1 : -1 });
    }
    s = to;
  }
  return out;
}

/** Where it is `t` seconds in: metres ahead of you along the road, metres to the side, and how much of it shows (0 to 1). */
export function pose(kind: Under, side: 1 | -1, t: number): { ahead: number; across: number; show: number } {
  const u = clamp01(t / LASTS[kind]), show = clamp01(Math.min(u, 1 - u) * 5);
  if (kind === "shade") return { ahead: 13 + 5 * u, across: side * lerp(-34, 34, u), show };
  if (kind === "back") return { ahead: lerp(-14, 26, u * u * (3 - 2 * u)), across: side * lerp(16, 9.5, Math.sin(u * Math.PI)), show };
  return { ahead: 3, across: 0, show: 1 - u };
}
