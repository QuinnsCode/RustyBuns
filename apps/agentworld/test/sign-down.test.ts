// Taking a sign down for everyone: each person who hides it counts once, its owner not at all, and once enough
// different people have, it is gone from the map until its owner signs again.
import { expect, test } from "bun:test";
import { memoryKv } from "../src/galaxy.ts";
import { Signs, TAKE_DOWN } from "../src/sign.ts";

const strokes = [Array.from({ length: 8 }, (_, i) => ({ x: i * 10, y: 100 }))];
const sign = (signs: Signs, owner: string) => signs.http(new Request("http://x/api/galaxy/sign", { method: "POST", body: JSON.stringify({ strokes }) }), owner);

test("enough different people hiding a sign take it down, until its owner signs again", async () => {
  const signs = new Signs(memoryKv());
  await sign(signs, "eq:ann");
  const [before] = await signs.versions(["eq:ann"]);
  expect(await signs.hide("eq:ann", "eq:ann")).toEqual({ down: false });
  for (let i = 0; i < 5; i++) expect(await signs.hide("eq:ann", "eq:bo")).toEqual({ down: false });
  for (let i = 2; i < TAKE_DOWN; i++) expect(await signs.hide("eq:ann", `eq:p${i}`)).toEqual({ down: false });
  expect(await signs.read("eq:ann")).not.toBeNull();
  expect(await signs.hide("eq:ann", "eq:last")).toEqual({ down: true });
  expect([await signs.read("eq:ann"), await signs.versions(["eq:ann"])]).toEqual([null, [0]]);
  // Signed again: a new version, so no page shows the old strokes, and the count starts over.
  await sign(signs, "eq:ann");
  expect((await signs.versions(["eq:ann"]))[0]).toBeGreaterThan(before!);
  expect(await signs.hide("eq:ann", "eq:bo")).toEqual({ down: false });
  expect(await signs.read("eq:ann")).not.toBeNull();
});
