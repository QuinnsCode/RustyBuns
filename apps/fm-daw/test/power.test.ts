// Battery (src/power.ts): when the 3D rooms draw less. The cases people hit: still at the desk on the mains, still on
// battery, playing on battery (never slowed below 60), Full power, and a record from before the setting.
import { describe, expect, test } from "bun:test";
import { due, IDLE_MS, lowerCap, powerCap } from "../src/power.ts";
import { youOf } from "../src/you.ts";

describe("the cap", () => {
  test("idle, playing, on battery or not, each pick", () => {
    const still = IDLE_MS + 1, now = 0;
    const cases: [string, Parameters<typeof powerCap>[0], { cap: number; scale: number }][] = [
      ["mains, moving", { power: "auto", battery: false, idleMs: now, busy: false }, { cap: 0, scale: 0 }],
      ["mains, still", { power: "auto", battery: false, idleMs: still, busy: false }, { cap: 30, scale: 0 }],
      ["mains, still but the band plays", { power: "auto", battery: false, idleMs: still, busy: true }, { cap: 0, scale: 0 }],
      ["battery, moving", { power: "auto", battery: true, idleMs: now, busy: false }, { cap: 60, scale: 1.25 }],
      ["battery, still", { power: "auto", battery: true, idleMs: still, busy: false }, { cap: 20, scale: 1.25 }],
      ["battery, still, playing", { power: "auto", battery: true, idleMs: still, busy: true }, { cap: 60, scale: 1.25 }],
      ["browser won't say", { power: "auto", battery: null, idleMs: now, busy: false }, { cap: 0, scale: 0 }],
      ["saver on the mains", { power: "saver", battery: false, idleMs: now, busy: false }, { cap: 60, scale: 1.25 }],
      ["full power on battery, still", { power: "full", battery: true, idleMs: still, busy: false }, { cap: 0, scale: 0 }],
    ];
    for (const [name, need, want] of cases) expect([name, powerCap(need)]).toEqual([name, want]);
  });
  test("the lower of two caps wins, 0 is none; 60 on a 60 Hz screen keeps every frame", () => {
    expect([lowerCap(0, 30), lowerCap(60, 0), lowerCap(60, 30), lowerCap(0, 0)]).toEqual([30, 60, 30, 0]);
    expect(due(1016.7, 1000, 60)).toBe(true); // one 60 Hz frame later
    expect(due(1008.3, 1000, 60)).toBe(false); // one 120 Hz frame later: skipped
    expect(due(1001, 1000, 0)).toBe(true);
  });
  test("a You record from before the setting reads Auto; a wrong pick reads Auto", () => {
    expect(youOf({ theme: "dark" }).power).toBe("auto");
    expect(youOf({ power: "turbo" }).power).toBe("auto");
    expect(youOf({ power: "saver" }).power).toBe("saver");
  });
});
