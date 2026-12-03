import { expect, test } from "bun:test";
import { cpuWatch, percent, type Ticks } from "../live/cpu.ts";

test("the CPU warns only after 5 s at 90% or more, and the sampler stops once nobody asks", async () => {
  let clock = 0, idle = 0, total = 0, reads = 0;
  // each read: 1000 ticks pass, `busy` of them working
  let busy = 950;
  const read = (): Ticks => { reads++; total += 1000; idle += 1000 - busy; return { idle, total }; };
  const ask = cpuWatch({ read, now: () => clock, everyMs: 5, idleMs: 1_000, stub: undefined });
  const step = async (ms: number) => { clock += ms; await Bun.sleep(8); };

  expect(ask()).toBeNull();
  await step(1_000);
  expect(ask()).toMatchObject({ cpu: 95, high: false });
  for (let i = 0; i < 6; i++) { ask(); await step(1_000); }
  expect(ask()).toMatchObject({ cpu: 95, high: true });
  busy = 30;
  await step(1_000);
  expect(ask()).toMatchObject({ cpu: 3, high: false });

  await step(2_000); // nobody asked for longer than idleMs: it stops reading
  const after = reads;
  await Bun.sleep(30);
  expect(reads).toBe(after);
});

test("a percent of the whole machine, one decimal", () => {
  expect(percent({ idle: 0, total: 0 }, { idle: 1, total: 1000 })).toBe(99.9);
  expect(percent({ idle: 5, total: 5 }, { idle: 5, total: 5 })).toBe(0);
});
