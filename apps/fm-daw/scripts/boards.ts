// Renders every Q Amp board (`circuits/*.tsx`) to the circuit JSON the solver reads
// and the schematic and PCB SVGs the board view shows. Run it after editing a board:
//   bun scripts/boards.ts            every board
//   bun scripts/boards.ts dist fuzz  just these
// It renders with the workspace's @tscircuit/core (the repo's one zod 4 tscircuit, see the root
// package.json overrides), one board per process (circuits/render.tsx). The app and its tests read
// only the files it writes.
// The orderable Q pedals (circuits/q-*.tsx) and the sound wall's modules (circuits/wall-*.tsx) have their own, routed
// pipeline: scripts/pcb.ts.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { help } from "../../../scripts/help.ts";

help(import.meta.path);

const here = join(import.meta.dir, "..", "circuits");
const asked = process.argv.slice(2);
// Every board but the q-*.tsx pedals and wall-*.tsx modules, which scripts/pcb.ts renders routed for a fab.
const isBoard = (f: string) => f.endsWith(".tsx") && f !== "render.tsx" && !f.startsWith("q-") && !f.startsWith("wall-");
const boards = readdirSync(here).filter(isBoard).map((f) => f.slice(0, -4)).filter((b) => !asked.length || asked.includes(b));
let failed = 0;
for (const b of boards) {
  const run = Bun.spawnSync(["bun", "render.tsx", `./${b}.tsx`, join(here, b)], { cwd: here, stdout: "inherit", stderr: "inherit" });
  if (run.exitCode !== 0) failed++;
}
if (failed) { console.error(`${failed} board(s) failed`); process.exit(1); }
