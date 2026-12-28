// Every call against every cover, and what keeping wings home saves: `bun scripts/calls.ts [seeds] [battles]` (`battles`: only those).
// Then whole battles: a commander who reads the cover against ones who always make the same call.
// The first table is the first strike only, averaged over seeds: the share of the Open Hand's strength it takes, then the share of our carriers' theirs takes.
import { mean, strike } from "../test/strike.ts";
import { BEATS, CALLS, COVERS, alkatra, makeCall, ready, theirCaptain } from "../src/sim/alkatra.ts";
import { step, type World } from "../src/sim/world.ts";

const seeds = Number(process.argv[2] ?? 30);
const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(9);
for (const home of process.argv[3] === "battles" ? [] : [0, 1, 2]) {
  console.log(`\n${home} home  ${COVERS.map((c) => c.padStart(9)).join("")}     hits on us`);
  for (const call of CALLS) {
    const rs = COVERS.map((cover) => Array.from({ length: seeds }, (_, i) => strike(call, cover, home, i + 1)));
    console.log(call.padEnd(8) + rs.map((r) => pct(mean(r.map((x) => x.them)))).join("") + "   " + pct(mean(rs.flat().map((x) => x.us))));
  }
}

/** A whole battle: call as soon as the bombers are racked and the cover is read. */
function fight(pick: (w: World) => (typeof CALLS)[number], home: number | ((w: World) => number), seed: number) {
  const w = alkatra(seed), c = w.call!;
  while (!w.outcome && w.t < w.limit) {
    step(w, [theirCaptain]);
    if (w.t > c.readAt && c.readAt > c.calledAt && ready(w)) makeCall(w, pick(w), typeof home === "number" ? home : home(w));
  }
  return { win: w.outcome === "win", t: w.t, calls: c.calls };
}
console.log("\nwhole battles: won, by wings kept home");
const reader = (w: World) => CALLS.find((x) => BEATS[x] === w.call!.cover)!;
for (const [name, pick] of [["reads it", reader], ...CALLS.map((x) => [`all ${x}`, () => x] as const)] as const) {
  const by = [0, 1, 2].map((home) => Array.from({ length: seeds }, (_, i) => fight(pick, home, i + 1)));
  console.log(name.padEnd(11) + by.map((rs) => pct(rs.filter((r) => r.win).length / rs.length)).join("") + `   ${(by.flat().reduce((n, r) => n + r.calls, 0) / by.flat().length).toFixed(1)} calls`);
}
// The best of it: read the cover and keep home only what that call can spare.
const SPARE = { hammer: 2, apart: 0, flood: 2 };
const best = Array.from({ length: seeds }, (_, i) => fight(reader, (w) => SPARE[reader(w)], i + 1));
console.log("reads it, and keeps home what the call can spare: " + pct(mean(best.map((r) => Number(r.win)))).trim());
