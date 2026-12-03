// A preview database boots on the slim pglite.data do/setup.ts writes for the Worker (#6252): a copy of the
// template answers plpgsql and America/New_York, and a zone the cut left out is refused rather than hanging.
import { expect, setDefaultTimeout, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { INITDB_PARAMS, lowerMemoryFloor, SLIM_SQL, WASM_MEMORY } from "../do/memory.ts";
import { fileList, slimFromPackage, slimPglite } from "../do/slim-data.ts";

setDefaultTimeout(120_000); // an initdb and a boot

const dist = dirname(Bun.resolveSync("@electric-sql/pglite", import.meta.dir));

test("a copy of the template boots on the slim data and runs a preview's queries", async () => {
  const pgliteWasmModule = new WebAssembly.Module(lowerMemoryFloor(readFileSync(join(dist, "pglite.wasm")), WASM_MEMORY));
  const opts = { pgliteWasmModule, initialMemory: WASM_MEMORY };
  const fresh = await PGlite.create({ ...opts, initDbStartParams: INITDB_PARAMS });
  for (const sql of SLIM_SQL) await fresh.exec(sql);
  const template = await fresh.dumpDataDir("gzip");
  await fresh.close();

  const slim = slimFromPackage(dist);
  expect(slim.data.byteLength).toBeLessThan(slim.stockBytes / 10);
  const dir = mkdtempSync(join(tmpdir(), "pglite-slim-"));
  writeFileSync(join(dir, "index.js"), slim.indexJs);
  const { PGlite: Slim }: typeof import("@electric-sql/pglite") = await import(join(dir, "index.js"));
  const db = await Slim.create({ ...opts, fsBundle: new Blob([slim.data]), loadDataDir: template });

  await db.exec("create function seven() returns int language plpgsql as $$ begin return 7; end $$");
  expect((await db.query("select seven() as n")).rows).toEqual([{ n: 7 }]);
  await db.exec("set timezone = 'America/New_York'");
  expect((await db.query("select to_char('2026-07-01 12:00Z'::timestamptz, 'HH24 TZ') as t")).rows).toEqual([{ t: "08 EDT" }]);
  await expect(db.query("set timezone = 'Asia/Ulaanbaatar'")).rejects.toThrow("invalid value");
  expect(db.Module.HEAPU8.buffer.byteLength).toBe(WASM_MEMORY);
  await db.close();
});

test("a PGlite whose index.js carries no file list is refused", () => {
  expect(() => fileList("export const nothing = 1;")).toThrow("no pglite.data file list");
  expect(() => fileList(`a({files:[{filename:"/x",start:"0",end:4}],remote_package_size:4})`)).toThrow();
  expect(() => slimPglite(new Uint8Array(3), `a({files:[{filename:"/x",start:0,end:4}],remote_package_size:4})`, dist)).toThrow("index.js expects");
});
