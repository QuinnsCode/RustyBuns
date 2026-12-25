// Whole nights on the committed src/sim.wasm, so CI checks the Blood sim with no Blood compiler.
import { expect, test } from "bun:test";
import { DAWN, KNOCK, loadSim, type Input, type Night } from "../src/sim.ts";
import { bot } from "./bot.ts";

const wasm = await Bun.file(`${import.meta.dir}/../src/sim.wasm`).arrayBuffer();
const sim = await loadSim(wasm);
function run(seed: number, steer: (n: Night) => Input, s = sim) {
  s.start(seed);
  let n = s.read(), knocks = 0;
  while (n.phase === "playing") { s.tick(steer(n)); n = s.read(); if (n.events & KNOCK) knocks++; }
  return { n, knocks };
}

test("a night can be won: a careful player lights all five on every one of 60 seeds", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { n } = run(seed, bot);
    expect([seed, n.phase, n.lit]).toEqual([seed, "won", 5]);
    expect(n.tick).toBeLessThan(DAWN);
  }
});

test("a night can be lost: drifting ends at dawn, and three knocks put the lantern out", () => {
  const idle = run(4, () => ({ how: "none" })).n;
  expect([idle.phase, idle.tick]).toEqual(["dawn", DAWN]);
  // Row straight at the nearest rock, back off, and do it again.
  const { n, knocks } = run(4, (w) => {
    const r = [...w.rocks].sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))[0]!;
    return w.safe > 0.3 ? { how: "way", x: w.x - r.x, y: w.y - r.y } : { how: "to", x: r.x, y: r.y };
  });
  expect([n.phase, n.knocks, knocks]).toEqual(["dark", 3, 3]);
});

test("the same seed and the same hands give the same bytes; another seed is another night", async () => {
  const other = await loadSim(wasm);
  run(77, bot); run(77, bot, other);
  expect(other.bytes()).toEqual(sim.bytes());
  sim.start(77); const a = sim.read().buoys;
  sim.start(78); expect(sim.read().buoys).not.toEqual(a);
});
