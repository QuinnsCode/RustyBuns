// Every board Qollab Studio ships (the q-*.tsx pedals, the wall-*.tsx modules) still routes and passes tscircuit's
// DRC and connectivity checks, without routing it here: scripts/pcb.ts records what it found in
// circuits/<board>/checks.json, and this says the record is clean and was made from the board's files as they are.
// A board edited (or a tscircuit bumped) without rerunning `bun scripts/pcb.ts <board>` fails here.
import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CIRCUITS, FabCheck, boardInputs, coreVersion, hashFiles, shippedBoards } from "../src/kit/fab-check.ts";
import { readBom } from "../src/kit/kit.ts";
import { packageOf, sourceOf } from "../src/kit/parts.ts";
import { arr, obj, opt, str } from "@rustybuns/util/guard";

const BOARDS = shippedBoards(readdirSync(CIRCUITS));
const core = coreVersion();

test("the shipped boards are the pedals and the sound wall's modules", () => {
  expect(BOARDS.filter((b) => b.startsWith("q-")).length).toBeGreaterThanOrEqual(14);
  expect(BOARDS.filter((b) => b.startsWith("wall-")).length).toBeGreaterThanOrEqual(12);
});

test.each(BOARDS)("%s: routed, DRC clean, from its files as they are, with its Gerbers and a BOM of its parts", (id) => {
  const file = join(CIRCUITS, id, "checks.json");
  expect([id, existsSync(file) ? "recorded" : "rerun bun scripts/pcb.ts " + id]).toEqual([id, "recorded"]);
  const r = FabCheck(JSON.parse(readFileSync(file, "utf8")));
  expect({ id, errors: r.errors }).toEqual({ id, errors: [] });
  expect({ id, stale: r.inputs !== boardInputs(id) || r.core !== core }).toEqual({ id, stale: false });
  expect(r.traces).toBeGreaterThan(r.parts);

  for (const g of ["F_Cu.gbr", "B_Cu.gbr", "F_Mask.gbr", "Edge_Cuts.gbr", "drill-L1-L2.drl"]) expect(existsSync(join(CIRCUITS, id, "gerbers", g))).toBe(true);
  // The parts list a fab is sent is the board's own parts, no more, no fewer.
  const named = arr(obj({ type: str(80), name: opt(str(80)) }), 100_000)(JSON.parse(readFileSync(join(CIRCUITS, `${id}.circuit.json`), "utf8")));
  const parts = named.filter((e) => e.type === "source_component").map((e) => e.name ?? "").sort();
  expect(readBom(readFileSync(join(CIRCUITS, id, "bom.csv"), "utf8")).map((row) => row.Designator).sort()).toEqual(parts);
});

// #8418: on Windows all 28 boards read as stale, from the path's backslashes and a checkout's CRLF, either one enough.
test("a board's files hash the same on Windows, and a changed one does not", () => {
  const mac = [["/circuits/q-a.tsx", "a\nb\n"], ["/circuits/q-box.tsx", "box\n"], ["/circuits/q/c.ts", "c\n"]] as const;
  const back = mac.map(([p, t]) => [p.replaceAll("/", "\\"), t] as const), crlf = mac.map(([p, t]) => [p, t.replaceAll("\n", "\r\n")] as const);
  const both = back.map(([p, t]) => [p, t.replaceAll("\n", "\r\n")] as const).reverse();
  expect([back, crlf, both].map(hashFiles)).toEqual(Array(3).fill(hashFiles(mac)));
  expect(hashFiles([...mac.slice(1), ["/circuits/q-a.tsx", "a\nB\n"]])).not.toBe(hashFiles(mac));
});

test("every part a kit orders fits its footprint: a DIP-14 TL074 for a DIP-14 socket, an 0805 for 0805 pads", () => {
  const wrong: string[] = [];
  for (const id of BOARDS) {
    for (const row of readBom(readFileSync(join(CIRCUITS, id, "bom.csv"), "utf8"))) {
      const s = sourceOf(row);
      if (s && packageOf(row.Footprint) !== packageOf(s.what)) wrong.push(`${id} ${row.Designator}: ${row.Footprint}, ordered ${s.mpn} (${s.what})`);
    }
  }
  expect(wrong).toEqual([]);
});
