// The made screen's "How your land is built": the kit parts a world.js calls, counted from its source text (parts.ts).
import { expect, test } from "bun:test";
import { countParts } from "../src/parts.ts";

const fixture = (name: string) => Bun.file(new URL(`./fixtures/${name}`, import.meta.url)).text();

test("the night village: five houses from one loop, thirty trees, and the rest one each", async () => {
  expect(countParts(await fixture("night-village.js"))).toEqual([
    { part: "water", count: 1 }, { part: "building", count: 5 }, { part: "path", count: 1 }, { part: "trees", count: 30 }, { part: "lamp", count: 1 },
  ]);
});

test("the rain city builds two buildings on each of the four blocks streets() hands back", async () => {
  expect(countParts(await fixture("rain-city.js")).find((p) => p.part === "building")).toEqual({ part: "building", count: 8 });
});

test("a renamed import, a default count, a counted for loop; a comment and a kit name not imported count nothing", () => {
  const src = `import { trees as pines, rocks } from "@world/kit";
// rocks(99)
pines();
for (let i = 0; i < 3; i++) { rocks(4, { size: 2 }); }
lamp();`;
  expect(countParts(src)).toEqual([{ part: "trees", count: 30 }, { part: "rocks", count: 12 }]);
});

test("the placed parts count one a call, and the new scatters by what they ask for or their default", () => {
  const src = `import { windmill, ferris, palms, mushrooms } from "@world/kit";
for (const x of [-40, 0, 40]) windmill({ x });
ferris({ z: 30 });
palms(12);
mushrooms();`;
  expect(countParts(src)).toEqual([{ part: "windmill", count: 3 }, { part: "ferris", count: 1 }, { part: "palms", count: 12 }, { part: "mushrooms", count: 30 }]);
});
