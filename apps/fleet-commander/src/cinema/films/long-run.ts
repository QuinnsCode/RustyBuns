// "The Last Breath", the long run: the Open Hand runs for nine hours through a field of rocks, and the flagship keeps
// asking her to stop. Nobody fires. She puts her shields into her engines, cuts one turn too fine, and clips a rock.
import type { Vec } from "../fx.ts";
import { along, chance, type Rock, type Staging } from "../staging.ts";
import { CORE_GRADE } from "./core.ts";

type Way = readonly (readonly [t: number, x: number, y: number, z: number])[];
/** The second she touches the rock, and the second she breaks. */
export const CLIP = 80.75, BROKE = 81.6;
const FAST = 74, END = 110;

/** Her way: always turning, harder as the hours go. */
const weave = (t: number): Vec => {
  const hard = 0.75 + 0.35 * Math.min(1, t / 70);
  return [t * FAST, 46 * Math.sin(t * 0.37 + 1) + 22 * Math.sin(t * 0.81), hard * (150 * Math.sin(t * 0.43) + 62 * Math.sin(t * 0.97 + 0.6))];
};
const RUN: Way = Array.from({ length: END + 9 }, (_, i): [number, number, number, number] => {
  const t = i - 6;
  if (t <= BROKE) return [t, ...weave(t)];
  // Broken, what is left of her slides on, slower and slower.
  const a = weave(BROKE - 0.2), b = weave(BROKE), k = (1 - Math.exp(-(t - BROKE) / 1.6)) * 1.6, on = (n: 0 | 1 | 2) => b[n] + (b[n] - a[n]) * 5 * k * 0.4 + (t - BROKE) * [3, 0.5, 1][n]!;
  return [t, on(0), on(1), on(2)];
});
/** Ours: the same way, smoother, and nearer every hour. She turns inside us; we are still there. */
const CHASE: Way = Array.from({ length: END + 9 }, (_, i): [number, number, number, number] => {
  const t = i - 6, late = t < 26 ? 8.5 : t < 53 ? 7 : 5.6, on = Math.min(t, 80) - late, p: [number, number, number] = [0, 0, 0];
  for (let k = -3; k <= 3; k++) { const q = weave(on + k * 0.9); for (const n of [0, 1, 2] as const) p[n] += q[n] / 7; }
  const stop = t > 80 ? 120 * (1 - Math.exp(-(t - 80) / 3)) : 0;
  return [t, p[0] + stop, p[1] + 34, p[2] * 0.8];
});

/** The rock she clips stands just off her side at that second. */
const touch = weave(CLIP), ahead = weave(CLIP + 0.3), side = Math.hypot(ahead[0] - touch[0], ahead[2] - touch[2]);
export const LAST: Rock = { at: [touch[0] + 26 - ((ahead[2] - touch[2]) / side) * 112, touch[1] - 34, touch[2] + ((ahead[0] - touch[0]) / side) * 112], r: 92, seed: 3 };
const TRACK = Array.from({ length: (END + 6) * 4 }, (_, i) => { const t = i / 4 - 6; return { t, she: along(RUN, t), we: along(CHASE, t) }; });
/** How much room there is between a rock and her, and a rock and us. */
export const room = (r: Rock) => {
  let she = Infinity, we = Infinity;
  for (const q of TRACK) { she = Math.min(she, Math.hypot(q.she[0] - r.at[0], q.she[1] - r.at[1], q.she[2] - r.at[2]) - r.r * 1.15); we = Math.min(we, Math.hypot(q.we[0] - r.at[0], q.we[1] - r.at[1], q.we[2] - r.at[2]) - r.r * 1.15); }
  return { she, we };
};
/** Her half length and ours, with a little to spare. */
export const CLEAR = { she: 62, we: 205 } as const;
/** Where the camera rides beside her (scenes/the-long-run.json): no rock may be there. */
const LENSES = ([[0, 9.6, [330, 70, 250], [190, 30, 170]], [53, 62, [260, 90, -240], [230, 60, -170]], [79, 86, [-60, 90, -230], [-90, 110, -330]]] as const).flatMap(([a, b, from, to]) => Array.from({ length: 33 }, (_, i): Vec => { const k = i / 32, [x, y, z] = along(RUN, a + (b - a) * k); return [x + from[0] + (to[0] - from[0]) * k, y + from[1] + (to[1] - from[1]) * k, z + from[2] + (to[2] - from[2]) * k]; }));
const seen = (r: Rock) => LENSES.every((l) => Math.hypot(l[0] - r.at[0], l[1] - r.at[1], l[2] - r.at[2]) > r.r * 1.3 + 14);
const fits = (r: Rock) => { const k = room(r); return k.she > CLEAR.she && k.we > CLEAR.we && seen(r); };

const ROCKS: readonly Rock[] = (() => {
  const out: Rock[] = [LAST], far = FAST * END;
  const free = (r: Rock) => fits(r) && out.every((o) => Math.hypot(o.at[0] - r.at[0], o.at[1] - r.at[1], o.at[2] - r.at[2]) > (o.r + r.r) * 1.05);
  for (let i = 0; i < 2600 && out.length < 520; i++) {
    // Close round the way first, then thinner and bigger further out.
    const near = i < 1500, x = chance(i, 1) * (far + 1400) - 900, a = chance(i, 2) * 6.283, d = near ? 110 + chance(i, 3) * 420 : 500 + chance(i, 3) ** 1.4 * 2400, r = near ? 9 + chance(i, 4) ** 3 * 120 : 40 + chance(i, 4) ** 3 * 420;
    const way = weave(x / FAST), rock: Rock = { at: [x, way[1] + Math.sin(a) * d * 0.62, way[2] * 0.6 + Math.cos(a) * d], r, seed: i };
    if (free(rock)) out.push(rock);
  }
  // Gravel: near enough to feel the speed, too small to matter.
  for (let i = 0; i < 700; i++) { const x = chance(i, 11) * far - 300, a = chance(i, 12) * 6.283, d = 60 + chance(i, 13) * 260, way = weave(x / FAST); const bit: Rock = { at: [x, way[1] + Math.sin(a) * d * 0.7, way[2] + Math.cos(a) * d], r: 0.8 + chance(i, 14) ** 2 * 4, seed: 5000 + i }; if (seen(bit)) out.push(bit); }
  return out;
})();

export const longRun: Staging = {
  sky: { deep: "#04060b", dust: "#33251c", glow: "#1c0f0a", sun: [-0.35, 0.42, 0.72], sunTint: "#ffd9ae", sunSize: 2.2, fill: 0.42 },
  grade: { ...CORE_GRADE, exposure: 1.2, bleach: 0.24 }, hand: 0.55,
  actors: [
    { id: "open-hand", kind: "carrier", at: [0, 0, 0], path: RUN, spin: [0.05, 0.03, 0.12], drive: 1, dark: BROKE - 0.2, shield: { until: 73.6, failing: 9 }, breaks: { at: BROKE, cuts: [-0.28, 0.24], apart: 0.9, lead: 0.7 }, wounds: [{ at: -20, where: [0.3, 0.3, 0.5], size: 13, quiet: true }, { at: CLIP, where: [-0.5, -0.1, 0.9], size: 24 }, { at: CLIP + 0.25, where: [-0.8, 0, 0.8], size: 20 }] },
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: CHASE, drive: 0.85 },
  ],
  blasts: [{ at: CLIP, where: { on: "open-hand", where: [-0.5, -0.2, 1] }, size: 16 }, { at: CLIP + 0.12, where: { on: "open-hand", where: [-0.75, -0.2, 1] }, size: 20 }],
  rocks: ROCKS,
};
