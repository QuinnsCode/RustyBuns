// Every call against every cover, and what keeping wings home saves: `bun scripts/calls.ts [seeds] [battles]` (`battles`: only those).
// Then whole battles: a commander who reads the cover against ones who always make the same call.
// The first table is the first strike only, averaged over seeds: the share of the Open Hand's strength it takes, then the share of our carriers' theirs takes.
import { fight, mean, reader, strike } from "../test/strike.ts";
import { CALLS, COVERS } from "../src/sim/alkatra.ts";

const seeds = Number(process.argv[2] ?? 30);
const pct = (n: number) => `${Math.round(n * 100)}%`.padStart(9);
for (const home of process.argv[3] === "battles" ? [] : [0, 1, 2]) {
  console.log(`\n${home} home  ${COVERS.map((c) => c.padStart(9)).join("")}     hits on us`);
  for (const call of CALLS) {
    const rs = COVERS.map((cover) => Array.from({ length: seeds }, (_, i) => strike(call, cover, home, i + 1)));
    console.log(call.padEnd(8) + rs.map((r) => pct(mean(r.map((x) => x.them)))).join("") + "   " + pct(mean(rs.flat().map((x) => x.us))));
  }
}

console.log("\nwhole battles: won, by wings kept home");
for (const [name, pick] of [["reads it", reader], ...CALLS.map((x) => [`all ${x}`, () => x] as const)] as const) {
  const by = [0, 1, 2].map((home) => Array.from({ length: seeds }, (_, i) => fight(pick, home, i + 1)));
  console.log(name.padEnd(11) + by.map((rs) => pct(rs.filter((r) => r.win).length / rs.length)).join("") + `   ${(by.flat().reduce((n, r) => n + r.calls, 0) / by.flat().length).toFixed(1)} calls`);
}
