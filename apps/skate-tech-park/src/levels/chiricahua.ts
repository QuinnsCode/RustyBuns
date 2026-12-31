// Chiricahua: the street, the sky rail and the bowl laid out by scripts/survey.ts from the park's own ground, and on the bench
// at the signature spot (Echo Canyon) the Wonderland of Rocks: a field of rhyolite columns with one line up into it. The line
// climbs in stages (ramp, ledge, ramp), jumps the void between two stacks and comes back down in one long drop.
import { mulberry32 } from "@rustybuns/util";
import { type At, join, type Part, part, rockStack, shape, smooth, toWorld } from "./pieces.ts";
import { streetPark } from "./template.ts";

/** Where the line starts and which way it runs, and its stages in metres along it: where each ends and how high it stands. */
const START: Required<At> = { x: -166, z: 14, yaw: Math.PI / 2 }, W = 13;
const LOW = { from: 0, top: 44, end: 66, h: 9 }, HIGH = { top: 116, end: 140, h: 24 }, FAR = { from: 164, end: 218, h: 22 }, DOWN = 310;
const LIP = { len: 14, h: 2.6 };
const on = (d: number, side = 0): Required<At> => ({ ...toWorld(START, side, d), yaw: START.yaw });

/** A ramp along the line from `a` to `b`, easing out of one height and into the other. */
const ramp = (name: string, a: number, b: number, from: number, to: number, ease = smooth): Part =>
  part({ pieces: [shape("ramp", name, on((a + b) / 2), W, b - a, (_, lz) => from + (to - from) * ease((lz + (b - a) / 2) / (b - a)), { kind: "ramp" })] });
/** The top of a stage: columns standing shoulder to shoulder from `a` to `b`, their caps one floor. */
const caps = (a: number, b: number, h: number, n: number): Part =>
  join(...Array.from({ length: n }, (_, i) => rockStack(on(a + ((i + 0.5) * (b - a)) / n), { w: W + 1, d: (b - a) / n, h })));

const line: Part = join(
  ramp("rock ramp", LOW.from, LOW.top, 0, LOW.h),
  caps(LOW.top, LOW.end, LOW.h, 1),
  ramp("rock ramp", LOW.end, HIGH.top, LOW.h, HIGH.h),
  caps(HIGH.top, HIGH.end, HIGH.h, 1),
  ramp("Balanced Rock Gap launch", HIGH.end - LIP.len, HIGH.end, HIGH.h, HIGH.h + LIP.h, (t) => t ** 1.5),
  caps(FAR.from, FAR.end, FAR.h, 3),
  ramp("the way down", FAR.end, DOWN, FAR.h, 0),
  // the rock in the void, its top well under the flight
  rockStack(on((HIGH.end + FAR.from) / 2), { w: 8, h: 13, look: "balanced" }),
  part({ routes: [{ name: "Up the Stacks", within: 12, points: [
    { ...on(LOW.top + 11), r: 10 }, { ...on(HIGH.top + 6), r: 10 }, { ...on(FAR.end - 12), r: 16 }, { ...on(DOWN - 4), r: 12 },
  ] }] }),
);

/** The columns either side: thick on the ground and tallest beside the line, thinning out away from it, never within reach of a rider on it. */
function field(): Part {
  const r = mulberry32(64), spots: { side: number; d: number; w: number }[] = [], out: Part[] = [];
  for (let tries = 0; tries < 1500 && spots.length < 110; tries++) {
    const u = r(), side = (r() < 0.5 ? -1 : 1) * (15 + 62 * u ** 1.4), d = 8 + r() * 270, w = 5 + r() * 4.5;
    if (spots.some((s) => Math.hypot(s.side - side, s.d - d) < (s.w + w) / 2 + 2.5)) continue;
    spots.push({ side, d, w });
    const near = 1 - (Math.abs(side) - 15) / 62;
    out.push(rockStack({ ...on(d, side), yaw: r() * 6.28 }, { w, h: 12 + near * 16 + r() * 13, look: r() < 0.4 ? "balanced" : "column" }));
  }
  return join(...out);
}

/** The gap in the template's terms: the launch's middle, and where a rider at 28 to 32 m/s comes down. */
const lip = on(HIGH.end - LIP.len / 2), GAP = "Balanced Rock Gap";

const laid = streetPark("chiricahua", {
  street: { x: -143, z: -143, yaw: 0.785 },
  sky: { x: -203, z: 47, yaw: 2.356 },
  bowl: { x: -123, z: -93 },
  gap: { at: lip, run: on(-60), land: on(FAR.from + 22), rb: 20, min: 26 },
  view: { x: 0, z: 66 },
}, {
  gap: GAP, spot: false, launch: { parts: [line, field()] }, peak: { model: "stacks", tall: 70, y: 36 },
  blurb: "Ride up into the Wonderland of Rocks: ramp, ledge, ramp, a jump between two stacks, and one long way back down.",
  goals: [{ kind: "line", name: "Up the Stacks" }, { kind: "gap", name: GAP }, { kind: "score", target: 3000 }, { kind: "combo", target: 1200 }, { kind: "collect", count: 5 }],
});

/** A ride starts at the foot of the stacks, looking up the line: they are what the park is for. */
const foot = laid.spawns.filter((s) => s.name === `${GAP} run`);
export const chiricahua = { ...laid, spawns: [...foot, ...laid.spawns.filter((s) => !foot.includes(s))] };
