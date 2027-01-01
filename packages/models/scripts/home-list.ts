// What a home still needs (#8640): `bun packages/models/scripts/home-list.ts` prints the counts and what to make next;
// `--all` prints every thing by room, with where a person uses it.
import { HOME_LIST, homeCount, ROOMS, type Room } from "../src/home-list.ts";
import { help } from "../../../scripts/help.ts";

help(import.meta.path);
const mark = { made: "✓", weak: "~", missing: "·" } as const, n = homeCount();
console.log(`${HOME_LIST.length} things: ${n.made} made, ${n.weak} weak, ${n.missing} missing\n`);
if (process.argv.includes("--all")) {
  for (const [room, name] of Object.entries(ROOMS) as [Room, string][]) {
    const here = HOME_LIST.filter((x) => x.room === room), c = homeCount(here);
    console.log(`${name}: ${c.made} made, ${c.weak} weak, ${c.missing} missing`);
    for (const x of here) console.log(`  ${mark[x.state]} ${x.name.padEnd(28)} ${x.size.join(" x ").padEnd(18)} ${x.use}${x.from ? `  [${x.from}]` : ""}`);
  }
} else {
  const next = HOME_LIST.filter((x) => x.state !== "made").toSorted((a, b) => a.need - b.need);
  console.log(`Next, most needed first:\n${next.slice(0, 20).map((x) => `  ${mark[x.state]} ${x.name} (${ROOMS[x.room]})`).join("\n")}`);
}
