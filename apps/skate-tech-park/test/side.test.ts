// Meeting the side of a kit piece: coming down beside it rolls on along it (#6114 round 6); flying square into it fast throws the rider (round 7); a stair set rolled up is a step, not a vert lip (#7760 round 8).
import { expect, setDefaultTimeout, test } from "bun:test";
import { holdOf } from "../src/agent.ts";
import { DT, IDLE, kmh, start, step } from "../src/sim.ts";
import { makeLevel, piece } from "../src/level.ts";
import { level } from "./parks.ts";

setDefaultTimeout(60_000);

// scripts/feel-rides.ts's line, ridden after the 4 s the page settles
const LINE = [
  { seconds: 2.5, push: 1 }, { seconds: 1.5, push: 1, steer: 0.5 }, { seconds: 0.9, push: 1, ollie: true },
  { seconds: 1.5, push: 1, steer: -0.4 }, { seconds: 0.9, ollie: true, trick: "kickflip" }, { seconds: 2, push: 1, jets: true },
  { seconds: 1.5, push: 0, steer: 0.6 }, { seconds: 1, push: -1 },
];

test("off Half Dome's dome run, flying square into a block's side at 120 km/h throws the rider on over the top of it to slide", async () => {
  const lv = await level("half-dome");
  // the air the feel ride's dome run had as it came down on the tabletop (round 12's BEFORE)
  const s = Object.assign(start(385.2, 149, Math.atan2(-19.6, 27.2), lv), { air: true, airTime: 0.5, y: 352.8, vx: -19.6, vy: -13, vz: 27.2 });
  let thrown = "", drop = 0, kept = 0;
  for (let i = 0; i < 1.5 / DT; i++) {
    const y = s.y, bailing = s.bail > 0;
    step(s, IDLE, lv);
    if (s.bail > 0 && !bailing) { thrown = s.last?.name ?? ""; kept = Math.hypot(s.vx, s.vz); }
    if (s.bail > 0) drop = Math.max(drop, y - s.y);
  }
  expect(thrown).toBe("Bail: over the front"); // its top edge is under half a board above the deck: end over end across it, not knocked back off it
  expect(kept).toBeGreaterThan(12); // half its speed carried on, not stopped dead against the face
  expect(drop).toBeLessThan(1); // falls under gravity, never snapped down to the ground in one step
});

test("Half Dome's flat line rolls up a stair set at 120 km/h and stays near the ground, not thrown 30 m up as off a vert lip", async () => {
  const lv = await level("half-dome"), sp = lv.spawns.find((p) => p.name === "flat line")!;
  const s = start(sp.x, sp.z, sp.yaw, lv, true);
  for (let i = 0; i < 4 / DT; i++) step(s, IDLE, lv);
  let climb = 0;
  for (const m of LINE) {
    const h = holdOf(m);
    for (let k = 0; k < h.steps; k++) {
      step(s, { ...IDLE, ...h.input, ...(k >= 2 ? { jump: false, flick: null } : {}) }, lv);
      if (s.air) climb = Math.max(climb, s.vy);
    }
  }
  expect(climb).toBeLessThan(10); // main read a 26 cm riser as a 69 degree wall and left its flat tread at 35 m/s upward
});

test("on Yosemite Falls' valley line, a knee-high slab met square at 122 km/h: the board hops up over it and rides on, not stopped dead or launched", async () => {
  const lv = await level("yosemite-falls");
  const s = Object.assign(start(198.7, 152.2, Math.atan2(8.4, -0.95), lv), { speed: 33.9 }); // where the feel ride's valley line came at it (round 12's BEFORE)
  let high = 0, slowest = Infinity, hopped = false;
  for (let i = 0; i < 0.6 / DT; i++) {
    step(s, IDLE, lv);
    hopped ||= s.over !== null;
    high = Math.max(high, s.y - lv.height(s.x, s.z));
    slowest = Math.min(slowest, kmh(s));
    expect(s.bail).toBeLessThanOrEqual(0);
  }
  expect(hopped).toBe(true);
  expect(high).toBeLessThan(3); // once it rode the slab's side as a ramp and flew 17.8 m
  expect(slowest).toBeGreaterThan(80); // main threw the rider: 122 to 31 km/h, then to 0
});

const FLAT = makeLevel({ name: "flat", pieces: [], rails: [], spawns: [], bounds: { minX: -900, maxX: 900, minZ: -900, maxZ: 900 } });
const roll = (s: ReturnType<typeof start>, seconds: number, inp: Partial<typeof IDLE>, seen: (s: ReturnType<typeof start>) => void = () => {}) => {
  for (let i = 0; i < seconds / DT; i++) { step(s, { ...IDLE, ...inp }, FLAT); seen(s); }
  return s;
};

test("the jets ease into their top speed: the last quarter comes in slowly and nothing pins it, a quarter second to the next", () => {
  const s = Object.assign(start(0, -800, 0, FLAT), { speed: 12 }), at: number[] = [];
  for (let i = 0; i < 8; i++) at.push(roll(s, 0.25, { throttle: 1, boost: true }).speed * 3.6);
  const gain = at.slice(1).map((v, i) => v - at[i]!);
  expect(at.at(-1)!).toBeGreaterThan(110); // still the real speed
  for (let i = 1; i < gain.length; i++) expect(gain[i]!).toBeLessThanOrEqual(gain[i - 1]! + 0.01); // softer and softer
  expect(gain.at(-1)!).toBeGreaterThan(0.2); // main: 21 km/h a quarter second, then 0
  expect(gain.at(-1)!).toBeLessThan(5);
});

test("let go of the jets and carve: the wheels scrub some of the speed, not most of it", () => {
  const s = roll(Object.assign(start(0, 0, 0, FLAT), { speed: 34 }), 1.5, { steer: 0.6 });
  expect(kmh(s)).toBeGreaterThan(80); // main: 53 km/h
  expect(kmh(s)).toBeLessThan(118);
});

test("a push carves without bogging down: at a slow roll the wheels hardly skid", () => {
  const push = (steer: number) => roll(Object.assign(start(0, 0, 0, FLAT), { speed: 5 }), 1.5, { throttle: 1, steer }).speed;
  expect(push(0.5)).toBeGreaterThan(push(0) * 0.8); // 0.87 of it; a skid as wide as at jet speed left 0.72
});

test("an ollie on the flat reads the speed it rolls at, all the way through the air", () => {
  const s = Object.assign(start(0, 0, 0, FLAT), { speed: 7.2 }), seen: number[] = [];
  roll(s, 1, { jump: true }, (now) => { if (now.air) seen.push(kmh(now)); });
  expect(seen.length).toBeGreaterThan(20);
  expect(Math.max(...seen) - Math.min(...seen)).toBeLessThanOrEqual(1); // main: 26 to 34 as it pops
});

test("a box a board could be thrown over (2 m, half its length) throws the rider on across its top at jet speed; at pushing speed any box is still a stop, so it wants an ollie", () => {
  const meet = (tall: number, speed: number) => {
    const lv = makeLevel({ name: "box", pieces: [piece("box", "box", 0, 30, 0, 12, 40, tall, tall)], rails: [], spawns: [], bounds: { minX: -99, maxX: 99, minZ: -99, maxZ: 99 } });
    const s = Object.assign(start(0, 0, 0, lv), { speed });
    let bailed = false;
    for (let i = 0; i < 2 / DT; i++) { step(s, IDLE, lv); bailed ||= s.bail > 0; }
    return { bailed, past: s.z > 12, back: s.z < 6 };
  };
  expect(meet(0.6, 32)).toEqual({ bailed: false, past: true, back: false });
  expect(meet(2, 32)).toEqual({ bailed: true, past: true, back: false });
  expect(meet(4, 32)).toEqual({ bailed: true, past: false, back: true }); // too tall: knocked back off it
  expect(meet(0.6, 14)).toMatchObject({ bailed: false, past: false });
});
