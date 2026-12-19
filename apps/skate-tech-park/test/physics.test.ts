// The board keeps its energy: a transition gives back what it takes, a landing keeps the speed along the
// ground, and a vert wall throws the board out over the coping.
import { expect, test } from "bun:test";
import { makeLevel, piece } from "../src/level.ts";
import { halfpipe, quarterPipe } from "../src/levels/pieces.ts";
import { DT, IDLE, type Input, start, step, type State } from "../src/sim.ts";

const flat = (extra: Partial<Parameters<typeof makeLevel>[0]>) => makeLevel({
  name: "t", pieces: [], rails: [], spawns: [], bounds: { minX: -300, maxX: 300, minZ: -300, maxZ: 300 }, ...extra,
});
const run = (s: State, seconds: number, level: ReturnType<typeof flat>, input: (s: State) => Partial<Input> = () => ({}), each?: (s: State) => void) => {
  for (let i = 0; i < seconds / DT; i++) { step(s, { ...IDLE, ...input(s) }, level); each?.(s); }
  return s;
};

test("rolling across a halfpipe it rides wall to wall, each wall a little lower", () => {
  const level = flat({ pieces: halfpipe({ x: 0, z: 0 }, {}).pieces });
  const p: number[] = [];
  let peak = 0, side = 0;
  run(Object.assign(start(0, 0, Math.PI / 2, level), { speed: 16 }), 12, level, () => ({}), (s) => {
    peak = Math.max(peak, s.y);
    if (Math.sign(s.x) !== side && Math.abs(s.x) > 0.5) { if (side) p.push(peak); peak = 0; side = Math.sign(s.x); }
  });
  expect(p.length).toBeGreaterThanOrEqual(3); // back and forth, not stopped on the first wall
  expect(p[0]).toBeGreaterThan(4.5); // 16 m/s climbs most of the way to v²/2g = 6.4 m
  expect(p[1]).toBeGreaterThan(p[0] * 0.5); // the second wall gets well over half the first
  expect(p[1]).toBeLessThan(p[0]); // and nothing comes for free
});

test("up a vert wall the board keeps its speed all the way up, and pushed with a little to spare it rolls out over the coping onto the deck", () => {
  const level = flat({ pieces: quarterPipe({ x: 0, z: 0 }, { w: 6, d: 4, h: 2, deck: 3 }).pieces });
  const s = Object.assign(start(0, -12, 0, level), { speed: 12 });
  let top = 0;
  run(s, 3, level, () => ({ throttle: 1 }), (st) => { top = Math.max(top, st.y); }); // pushing on carries it over rather than dropping it back in
  expect(top).toBeGreaterThan(4.5); // the wall is 4 m tall, and 15 m/s still has speed to spare at the lip
  expect(s.last?.name ?? "").not.toMatch(/Bail/);
  expect(s.z).toBeGreaterThan(0.75); // past the coping, on the deck
});

test("a drop onto a slope rolls away with the speed the fall gave it, not just what it had across the ground", () => {
  const level = flat({ pieces: [piece("ramp", "hill", 0, 0, Math.PI, 40, 120, 0, 60)] }); // falls toward +z
  const s = start(0, -20, 0, level);
  Object.assign(s, { air: true, y: level.height(0, -20) + 6, vz: 5, vy: 0 });
  while (s.air) step(s, IDLE, level);
  expect(s.last?.name ?? "").not.toMatch(/Bail/);
  expect(s.speed).toBeGreaterThan(12); // about 14.7 m/s down the slope from a 6 m fall at 5 m/s
});

test("the legs soak up a stair-set drop onto flat but fold under a cliff's; the same cliff onto a steep bank rides away", () => {
  const drop = (level: ReturnType<typeof flat>, h: number) => {
    const s = start(0, -20, 0, level);
    Object.assign(s, { air: true, y: level.height(0, -20) + h, vz: 10, speed: 10, vy: 0, airTime: 0.5 });
    while (s.air) step(s, IDLE, level);
    return s.last?.name ?? "";
  };
  const ground = flat({});
  expect(drop(ground, 15)).not.toMatch(/Bail/); // 3.4 board lengths: a big stair set
  expect(drop(ground, 40)).toBe("Bail: too big a drop");
  const bank = flat({ pieces: [piece("ramp", "bank", 0, 0, Math.PI, 40, 200, 0, 200)] }); // 45 degrees, falling toward +z
  expect(drop(bank, 40)).not.toMatch(/Bail/);
  // a park's named gap is a drop it means to be ridden (Half Dome Face lands 200 m down onto the valley floor): its landing rides away
  const named = { ...ground, gaps: [{ name: "Cliff", a: { x: 0, z: -20 }, b: { x: 0, z: 8 }, r: 5, rb: 15, bonus: 100, min: 10 }] };
  expect(drop(named, 40)).not.toMatch(/Bail/);
  expect(drop({ ...named, gaps: [{ ...named.gaps[0]!, b: { x: 60, z: 8 } }] }, 40)).toBe("Bail: too big a drop"); // landing short of it still folds
});
