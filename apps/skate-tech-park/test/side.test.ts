// Meeting the side of a kit piece: coming down beside it rolls on along it (#6114 round 6); flying square into it fast throws the rider (round 7); a stair set rolled up is a step, not a vert lip (#7760 round 8).
import { expect, setDefaultTimeout, test } from "bun:test";
import { holdOf } from "../src/agent.ts";
import { DT, IDLE, kmh, start, step } from "../src/sim.ts";
import { level } from "./parks.ts";

setDefaultTimeout(60_000);

// scripts/feel-rides.ts's line, ridden after the 4 s the page settles
const LINE = [
  { seconds: 2.5, push: 1 }, { seconds: 1.5, push: 1, steer: 0.5 }, { seconds: 0.9, push: 1, ollie: true },
  { seconds: 1.5, push: 1, steer: -0.4 }, { seconds: 0.9, ollie: true, trick: "kickflip" }, { seconds: 2, push: 1, jets: true },
  { seconds: 1.5, push: 0, steer: 0.6 }, { seconds: 1, push: -1 },
];

test("Half Dome's dome run, flying square into a block's side at 120 km/h, throws the rider, who falls the rest of the way and slides", async () => {
  const lv = await level("half-dome"), sp = lv.spawns.find((p) => p.name === "dome run")!;
  const s = start(sp.x, sp.z, sp.yaw, lv, true);
  for (let i = 0; i < 4 / DT; i++) step(s, IDLE, lv);
  const thrown: string[] = [];
  let drop = 0, kept = 0;
  for (const m of LINE) {
    const h = holdOf(m);
    for (let k = 0; k < h.steps; k++) {
      const y = s.y, bailing = s.bail > 0;
      step(s, { ...IDLE, ...h.input, ...(k >= 2 ? { jump: false, flick: null } : {}) }, lv);
      if (s.bail > 0 && !bailing) { thrown.push(s.last?.name ?? ""); kept = Math.hypot(s.vx, s.vz); }
      if (s.bail > 0) drop = Math.max(drop, y - s.y);
    }
  }
  expect(thrown).toContain("Bail: hit the wall"); // main caught it as a wallride and kept the 7 m/s along the face
  expect(kept).toBeGreaterThan(5); // knocked back off the face, not stopped dead against it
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

test("Yosemite Falls' valley line meets a rock slab's side square at 120 km/h: thrown back off it to slide, not launched 18 m off it as off a kicker", async () => {
  const lv = await level("yosemite-falls"), sp = lv.spawns.find((p) => p.name === "valley line")!;
  const s = start(sp.x, sp.z, sp.yaw, lv, true);
  for (let i = 0; i < 4 / DT; i++) step(s, IDLE, lv);
  let high = 0, slide = 0, ground = 0;
  for (const m of LINE) {
    const h = holdOf(m);
    for (let k = 0; k < h.steps; k++) {
      const bailing = s.bail > 0;
      step(s, { ...IDLE, ...h.input, ...(k >= 2 ? { jump: false, flick: null } : {}) }, lv);
      ground = s.air ? ground : s.y;
      if (s.air) high = Math.max(high, s.y - ground);
      if (s.bail > 0 && !bailing) slide = kmh(s);
    }
  }
  expect(high).toBeLessThan(6); // main rode the 65 degree slab side as a ramp and flew 17.8 m
  expect(slide).toBeGreaterThan(10); // knocked back to slide, the readout showing it, not 122 to 0 in one step
});
