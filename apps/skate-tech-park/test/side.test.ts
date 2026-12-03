// Coming down beside the side of a kit piece: the board rolls on along it instead of stopping dead (#6114 round 6).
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

test("Half Dome's dome run comes down off its wallride beside the face still rolling, not stopped dead", async () => {
  const lv = await level("half-dome"), sp = lv.spawns.find((p) => p.name === "dome run")!;
  const s = start(sp.x, sp.z, sp.yaw, lv, true);
  for (let i = 0; i < 4 / DT; i++) step(s, IDLE, lv);
  let worst = 1;
  for (const m of LINE) {
    const h = holdOf(m);
    for (let k = 0; k < h.steps; k++) {
      const flying = s.air, before = kmh(s);
      step(s, { ...IDLE, ...h.input, ...(k >= 2 ? { jump: false, flick: null } : {}) }, lv);
      if (flying && !s.air && s.bail <= 0 && before > 40) worst = Math.min(worst, kmh(s) / before); // a fast landing that wasn't a bail
    }
  }
  expect(worst).toBeGreaterThan(0.3); // main kept 11 of 80 km/h coming off the wall
});
