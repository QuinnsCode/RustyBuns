import { expect, test } from "bun:test";
import { nearestFirst } from "../src/nearestFirst.ts";

test("the land you walk onto is read next, before those that asked first, and a failed read frees its place", async () => {
  const read = nearestFirst(1), order: number[] = [];
  let me = 0;
  const first = Promise.withResolvers<void>();
  const at = (x: number, job = async () => {}) => read(() => Math.abs(x - me), async () => { order.push(x); await job(); });
  const all = [at(0, () => first.promise), at(1), at(2), at(9)];
  // You walk to 9 while 0 is still being read.
  me = 9;
  first.reject(new Error("no answer"));
  expect((await Promise.allSettled(all)).map((r) => r.status)).toEqual(["rejected", "fulfilled", "fulfilled", "fulfilled"]);
  expect(order).toEqual([0, 9, 2, 1]);
});

test("no more than its number run at once, and each that ends lets one more in", async () => {
  const read = nearestFirst(3), holds = Array.from({ length: 10 }, () => Promise.withResolvers<void>());
  let now = 0, most = 0;
  const all = holds.map((hold, i) => read(() => i, async () => { most = Math.max(most, ++now); await hold.promise; now--; }));
  for (const [i, hold] of holds.entries()) { hold.resolve(); await all[i]; }
  expect(most).toBe(3);
  expect(now).toBe(0);
});
