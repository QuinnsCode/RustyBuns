// Makes the generated files the spike Worker imports (all gitignored), from the app's own PGlite:
//   src/pglite.wasm                   copied from @electric-sql/pglite, its memory floor at 64 MB (memory.ts)
//   src/pglite.data                   stock pglite.data cut to what a preview opens (slim-data.ts)
//   src/pglite/                       a copy of PGlite's index.js whose file list matches it, with the package's
//                                     `browser` map beside it; wrangler.jsonc aliases @electric-sql/pglite to it
//   src/template.data                 an empty cluster: initdb run once here, since workerd can't run it;
//                                     1 MB WAL segments, only the `postgres` database, 16 MB shared buffers
//   src/cb/*.wasm, src/cb/index.ts    the modules PGlite compiles at runtime (addFunction's callbacks, plpgsql.so),
//                                     recorded here so the Worker ships them precompiled (src/shim.ts)
//
//   bun do/setup.ts        (from apps/borg-postgres)
import { PGlite } from "@electric-sql/pglite";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { INITDB_PARAMS, lowerMemoryFloor, SLIM_SQL, WASM_MEMORY } from "./memory.ts";
import { MODULES, slimFromPackage } from "./slim-data.ts";
import { bytesOf, digest } from "./src/precompiled.ts";
import { bool, obj, rec } from "@rustybuns/util/guard";

const StockPackage = obj({ browser: rec(bool(), 100) });

const src = join(import.meta.dir, "src");
const dist = dirname(Bun.resolveSync("@electric-sql/pglite", import.meta.dir));
const slim = slimFromPackage(dist);
writeFileSync(join(src, "pglite.data"), slim.data);
rmSync(join(src, "pglite"), { recursive: true, force: true });
mkdirSync(join(src, "pglite"));
writeFileSync(join(src, "pglite", "index.js"), slim.indexJs);
// esbuild reads `browser` (fs, zlib, module... as false) from the importer's package.json, so the copy needs one.
const { browser } = StockPackage(JSON.parse(readFileSync(join(dist, "..", "package.json"), "utf8")));
writeFileSync(join(src, "pglite", "package.json"), JSON.stringify({ name: "pglite-preview", private: true, type: "module", browser }, null, 2) + "\n");
// The wasm with its memory floor at 64 MB instead of 128 (memory.ts says why that's the whole change).
const wasm = lowerMemoryFloor(readFileSync(join(dist, "pglite.wasm")), WASM_MEMORY);
writeFileSync(join(src, "pglite.wasm"), wasm);
const pgliteWasmModule = new WebAssembly.Module(wasm);
const opts = { pgliteWasmModule, initialMemory: WASM_MEMORY };

// PGlite's own wasm is compiled above, so what's compiled from here on is what it compiles as it runs: a trampoline per
// callback signature, and each lib/postgresql module it loads. Keep their bytes, by size and digest as the shim does.
const seen = new Map<string, Uint8Array>();
const Orig = WebAssembly.Module;
// oxlint-disable-next-line anti-slop/no-chained-type-assertions -- stands in for the WebAssembly.Module constructor, which a plain function can't be typed as
const Recording = function (bytes: BufferSource) {
  const b = bytesOf(bytes).slice();
  seen.set(`bytes: ${b.length}, digest: ${digest(b)}`, b);
  return new Orig(b);
} as unknown as typeof WebAssembly.Module;
Recording.prototype = Orig.prototype;
Object.assign(Recording, { imports: Orig.imports, exports: Orig.exports, customSections: Orig.customSections });
WebAssembly.Module = Recording;

let t = performance.now();
const fresh = await PGlite.create({ ...opts, initDbStartParams: INITDB_PARAMS });
await fresh.exec("select 1");
const initdbMs = Math.round(performance.now() - t);
for (const sql of SLIM_SQL) await fresh.exec(sql);
const template = await fresh.dumpDataDir("gzip");
await fresh.close();
await Bun.write(join(src, "template.data"), template);

// The path the Durable Object takes, on the Worker's own PGlite copy and data: boot from a dump, write, dump again.
// initdb above needed stock PGlite's full data (postgres.bki and the catalog .sql files); a copy never runs it.
const { PGlite: SlimPGlite }: typeof import("@electric-sql/pglite") = await import(join(src, "pglite", "index.js"));
seen.clear();
t = performance.now();
const db = await SlimPGlite.create({ ...opts, fsBundle: new Blob([slim.data]), loadDataDir: template });
await db.exec(`create table t (id serial primary key, v text); insert into t (v) values ('a'); select * from t;
  create function seven() returns int language plpgsql as $$ begin return 7; end $$; select seven();
  set timezone = 'America/New_York'; select now();`);
const bootMs = Math.round(performance.now() - t);
const memoryMB = db.Module.HEAPU8.buffer.byteLength / 1048576;
if (memoryMB > WASM_MEMORY / 1048576) throw new Error(`a copy of the template grew to ${memoryMB} MB of wasm memory`);
await db.dumpDataDir("gzip");
await db.close();
WebAssembly.Module = Orig;

const callbacks = [...seen.values()].filter((b) => b.length < 256).length;
if (seen.size - callbacks !== MODULES.length) throw new Error(`the boot above loaded ${seen.size - callbacks} of ${MODULES.join(", ")}: each must load here to ship precompiled`);

const cb = join(src, "cb");
rmSync(cb, { recursive: true, force: true });
mkdirSync(cb);
const keys = [...seen.keys()];
keys.forEach((k, i) => writeFileSync(join(cb, `${i}.wasm`), seen.get(k)!));
writeFileSync(join(cb, "index.ts"), `// Generated by do/setup.ts.\n${keys.map((_, i) => `import m${i} from "./${i}.wasm";`).join("\n")}
import type { Precompiled } from "../precompiled.ts";
export const precompiled: Precompiled[] = [\n${keys.map((k, i) => `  { ${k}, module: m${i} },`).join("\n")}\n];\n`);
console.log(`pglite.data ${Math.round(slim.stockBytes / 1024)} KB -> ${Math.round(slim.data.byteLength / 1024)} KB (${slim.stockFiles} files -> ${slim.files})`);
console.log(`initdb in Bun ${initdbMs} ms, template ${Math.round(template.size / 1024)} KB, boot from it ${bootMs} ms, ${callbacks} callback modules and ${MODULES.join(", ")} precompiled`);
