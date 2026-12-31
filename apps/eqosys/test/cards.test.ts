import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { arr, check, obj, opt, str } from "@rustybuns/util/guard";
import { APPS } from "../src/apps.ts";
import { cardIds, cardOf } from "../src/cards.ts";

test("every app has its card copy, the names agree, and cards.json names no app that isn't listed", () => {
  for (const app of APPS) {
    const card = cardOf(app.id);
    expect(card.name).toBe(app.name);
    expect(card.blurb.length).toBeGreaterThan(0);
  }
  expect(cardIds().filter((id) => !APPS.some((a) => a.id === id))).toEqual([]);
});

test("every app on the playground's shelf is in the Library", async () => {
  // A quoted "../" path, so CI checks the playground out for this lane too (reachedApps, scripts/ci-apps.ts).
  const shelf = check(arr(obj({ app: opt(str(80)) }), 200), await Bun.file(join(import.meta.dir, "../../playground/public/apps.json")).json());
  // eqosys and Qollab are the Library itself; TerraViz is someone else's app.
  const not = new Set(["eqosys", "qollab", "terraviz-demo"]);
  const ids = shelf!.flatMap((a) => a.app ?? []);
  expect(ids.length).toBeGreaterThan(20);
  expect(ids.filter((id) => !not.has(id) && !APPS.some((a) => a.id === id))).toEqual([]);
});

test("an app that says it has a screenshot has the picture, and the card-shots script knows how to shoot it again", async () => {
  const { APPS: SHOTS } = await import("../../../scripts/card-shots.ts");
  const withShot = APPS.filter((a) => a.shot).map((a) => a.id);
  expect(withShot.filter((id) => !existsSync(`${import.meta.dir}/../public/cards/${id}.jpg`))).toEqual([]);
  expect(withShot.filter((id) => !(id in SHOTS))).toEqual([]);
});
