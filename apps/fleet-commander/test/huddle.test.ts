// The huddle's read (#7707): with their bombers out, the officers offer Hunt first, and a play the player hasn't
// opened is never on the sheet.
import { expect, test } from "bun:test";
import { brains } from "../src/sim/ai.ts";
import { suggest } from "../src/sim/huddle.ts";
import { quick } from "../src/sim/scenarios.ts";
import { DT, alive, step } from "../src/sim/world.ts";

test("their bombers out: Hunt is offered first, and only open plays are", () => {
  const w = quick(1);
  expect(suggest(w, "navy").map((c) => c.play)).not.toContain("hunt");
  const out = () => w.wings.some((g) => g.side === "rim" && g.role === "bomber" && g.state === "out" && alive(g).length > 0);
  for (let i = 0; i < 120 / DT && !out(); i++) step(w, brains);
  expect(out()).toBe(true);
  const calls = suggest(w, "navy");
  expect(calls).toHaveLength(3);
  expect(calls[0].play).toBe("hunt");
  expect(calls.every((c) => c.line.length > 0 && c.line.length <= 60)).toBe(true);
  expect(suggest(w, "navy", { can: (id) => id !== "hunt" }).map((c) => c.play)).not.toContain("hunt");
});
