// The battle's goal line follows the takedown in a quick battle: shields, then the drive before they jump, then the
// engines, then the kill; and in the Theater it is the board, not a ship still in the fog.
import { expect, test } from "bun:test";
import { quick } from "../src/sim/scenarios.ts";
import { theater } from "../src/sim/theater.ts";
import { goalLine } from "../src/view/goal.ts";

test("the goal line changes as their carrier's shields, drive and engines go", () => {
  const w = quick(3);
  const c = w.ships.find((s) => s.side === "rim" && s.core?.spool)!;
  const seen = [goalLine(w)];
  c.shield = 0; seen.push(goalLine(w));
  c.core!.drive = 0; seen.push(goalLine(w));
  c.core!.engine = 0; seen.push(goalLine(w));
  // The hunt's beat comes first on the line (#6824): before anything launches, both decks hold.
  expect(seen.map((l) => l.split(" · ")[0])).toEqual(Array(4).fill("Decks holding"));
  expect(seen.map((l) => l.split(" · ")[1])).toEqual([
    `Strip the ${c.name}'s shields before they jump`,
    `Shields down. Kill the ${c.name}'s drive before they jump`,
    `Drive dead. Now kill the ${c.name}'s engines`,
    `The ${c.name} is dead in the water: break her or board her`,
  ]);
});

test("in the Theater the goal never names a ship you have not found", () => {
  expect(goalLine(theater(3))).toBe("Take the strongpoints, or find their fleet and break it");
});
