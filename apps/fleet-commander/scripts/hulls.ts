// Builds the hulls of both sides in Blender (blender/hulls.py), each from its drawing sheet (src/view/sheets.ts), and
// writes public/ships/<kind>.glb, which the battle and ships.html wear in place of the sheet-built pieces
// (src/view/hull-glb.ts). Stills to judge them by (three-quarter, top, RTS distance, far level) and a triangle report
// land in blender/out/hulls/. Blender runs on the builder Mac, never here: this queues itself and waits.
//
//   bun scripts/hulls.ts               every hull (from apps/fleet-commander)
//   bun scripts/hulls.ts destroyer     only the ones named
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runBlender } from "@rustybuns/cli/blender";
import { queued } from "../../../scripts/blender-queue.ts";
import { help } from "../../../scripts/help.ts";
import { isShip } from "../src/view/ships.ts";
import { SHEETS } from "../src/view/sheets.ts";
import { dressAll } from "./hull-cells.ts";

help(import.meta.path);
const APP = join(import.meta.dir, "..");
const kinds = process.argv.slice(2);
const bad = kinds.filter((k) => !isShip(k));
if (bad.length) throw new Error(`no sheet for ${bad.join(", ")}: ${Object.keys(SHEETS).join(", ")}`);
await queued(["public/ships", "blender/out/hulls"]);

const shots = join(APP, "blender/out/hulls"), json = join(shots, "sheets.json");
mkdirSync(shots, { recursive: true });
writeFileSync(json, JSON.stringify((kinds.length ? kinds.filter(isShip) : (Object.keys(SHEETS) as (keyof typeof SHEETS)[])).map((k) => SHEETS[k])));
await runBlender({ script: "blender/hulls.py", args: [json, "public/ships", "blender/out/hulls"], cwd: APP, onLine: (l) => l.startsWith("hulls:") && console.log(l) });
// The plain ones then go on the shared texture sheet.
await dressAll(kinds.length ? kinds : Object.keys(SHEETS), join(APP, "public/ships"));
