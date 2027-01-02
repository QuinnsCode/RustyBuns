import { expect, test } from "bun:test";
import { mulberry32 } from "../src/index.ts";
import { Near } from "../src/near.ts";
import { SIZE, settle } from "../pieces/samples/crowd.ts";

type Thing = { id: number; x: number; z: number; r: number };
const rand = mulberry32(8636), spot = () => (rand() - 0.5) * 200;
const things: Thing[] = Array.from({ length: 800 }, (_, id) => ({ id, x: spot(), z: spot(), r: rand() * 12 }));

/** The numbers of the things that pass, in the order they come. */
const ids = (from: Thing[], pass: (t: Thing) => boolean) => from.flatMap((t) => (pass(t) ? [t.id] : []));

test("within a distance: nobody is missed, on either side of nought, and few of the others are asked", () => {
  const near = new Near<Thing>(8);
  for (const t of things) near.add(t, t.x, t.z);
  let asked = 0;
  for (let i = 0; i < 500; i++) {
    const x = spot(), z = spot(), reach = rand() * 20, close = (t: Thing) => Math.hypot(t.x - x, t.z - z) <= reach, got = near.within(x, z, reach);
    asked += got.length;
    expect(ids(got, close).sort((a, b) => a - b)).toEqual(ids(things, close));
  }
  expect(asked / 500).toBeLessThan(things.length / 10);
});

test("at a spot: everything that covers it, each once, in the order it was filed", () => {
  const near = new Near<Thing>(16);
  for (const t of things) near.add(t, t.x, t.z, t.r);
  for (let i = 0; i < 500; i++) {
    const x = spot(), z = spot(), covers = (t: Thing) => Math.hypot(t.x - x, t.z - z) <= t.r;
    expect(ids(near.at(x, z), covers)).toEqual(ids(things, covers));
  }
  expect(near.at(9000, 9000)).toEqual([]);
});

test("a crowd packed into one spot spreads out until nobody overlaps much", () => {
  const dots = Array.from({ length: 300 }, () => ({ x: 190 + rand() * 20, z: 190 + rand() * 20, pushed: false }));
  let looked = 0;
  for (let i = 0; i < 400; i++) looked = settle(dots, 400, 400);
  const closest = Math.min(...dots.flatMap((a, i) => dots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
  expect(closest).toBeGreaterThan(SIZE * 0.8);
  expect(looked).toBeLessThan((dots.length * dots.length) / 10);
});
