// A smaller pglite.data for a preview database's Durable Object (#6252).
//
// Stock PGlite bundles 6 MB of files that its Emscripten runtime unpacks into an in-memory /pglite, each one a
// `subarray` of the single buffer, so all of it stays in the JS heap for the life of the DO and deleting
// files after boot frees nothing. Most of it is for initdb (postgres.bki, the catalog .sql files), for ICU
// collations, for every time zone, or for modules a preview never loads. A preview never runs initdb: it
// boots from the template setup.ts made with stock PGlite, so the Worker's copy keeps only what that boot and
// a preview's queries open.
//
// The file list lives inside PGlite's own index.js (`{files:[{filename,start,end}...],remote_package_size}`),
// and its loader refuses a bundle whose size doesn't match. So `slimPglite` writes both: the cut data and
// a copy of index.js with the new list, which wrangler.jsonc aliases `@electric-sql/pglite` to. The stock
// package in node_modules is never changed.
import { arr, int, obj, str } from "@rustybuns/util/guard";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Time zones a preview keeps: UTC (the template's own), its aliases, and the common ones an app sets. */
export const ZONES = [
  "UTC", "GMT", "Etc/UTC", "Etc/GMT", "Zulu", "Universal",
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Sao_Paulo",
  "Europe/London", "Europe/Paris", "Europe/Berlin", "Asia/Tokyo", "Asia/Singapore", "Asia/Kolkata", "Australia/Sydney",
];

/** Modules in lib/postgresql a preview loads; workerd can't compile them, so setup.ts loads each one and ships it
 *  precompiled. The rest are encoding conversions (clients speak UTF8, the
 *  server's encoding), replication (pgoutput, libpqwalreceiver), snowball stemmers (full text search with a
 *  language config; `simple` still works) and pgxs build files. */
export const MODULES = ["plpgsql.so"];

const PG = "/pglite/share/postgresql/";

/** Whether a preview's Postgres needs `path` from stock pglite.data. */
export function keep(path: string): boolean {
  if (path.startsWith("/pglite/icu/")) return false; // the cluster collates with libc C.UTF-8, not ICU
  if (path.startsWith("/pglite/lib/postgresql/")) return MODULES.includes(path.slice("/pglite/lib/postgresql/".length));
  if (path.startsWith(PG + "timezone/")) return ZONES.includes(path.slice(PG.length + "timezone/".length));
  if (path.startsWith(PG + "timezonesets/")) return path === PG + "timezonesets/Default"; // timezone_abbreviations, read at boot
  if (path.startsWith(PG + "extension/")) return path.startsWith(PG + "extension/plpgsql");
  if (path.startsWith(PG)) return false; // initdb's inputs, the .sample configs, tsearch dictionaries
  return true; // .pgpass, the bin stubs, stdin/stdout, locale-a: a few hundred bytes
}

const FileList = arr(obj({ filename: str(300, { min: 1 }), start: int(0, 1e9), end: int(0, 1e9) }), 10_000);
export type BundledFile = ReturnType<typeof FileList>[number];

const LIST = /\{files:(\[\{filename:[^\]]*\]),remote_package_size:(\d+)\}/;

/** The file list PGlite's index.js carries for its pglite.data. Throws if this PGlite doesn't carry one. */
export function fileList(indexJs: string): { files: BundledFile[]; size: number } {
  const m = LIST.exec(indexJs);
  if (!m) throw new Error("no pglite.data file list in this index.js: has PGlite's build changed?");
  // The list is a JS literal with bare keys; quote them and it reads as JSON.
  const files = FileList(JSON.parse(m[1]!.replace(/([{,])(filename|start|end):/g, '$1"$2":')));
  for (const f of files) if (f.end < f.start) throw new Error(`${f.filename} ends before it starts`);
  return { files, size: Number(m[2]) };
}

/** `data` cut to the files `want` keeps, and the list that describes it. */
export function slimData(data: Uint8Array, files: BundledFile[], want = keep): { data: Uint8Array<ArrayBuffer>; files: BundledFile[] } {
  const kept = files.filter((f) => want(f.filename));
  const out = new Uint8Array(kept.reduce((n, f) => n + f.end - f.start, 0));
  let at = 0;
  const list = kept.map((f) => {
    out.set(data.subarray(f.start, f.end), at);
    const moved = { filename: f.filename, start: at, end: at + f.end - f.start };
    at = moved.end;
    return moved;
  });
  return { data: out, files: list };
}

/** Stock PGlite's index.js, made to load `files` from a bundle of `size` bytes. Its relative imports point
 *  back at `dist` (the stock package), so the copy can live anywhere. */
export function retargetIndex(indexJs: string, files: BundledFile[], size: number, dist: string): string {
  if (!LIST.test(indexJs)) throw new Error("no pglite.data file list in this index.js: has PGlite's build changed?");
  const list = `{files:${JSON.stringify(files)},remote_package_size:${size}}`;
  return indexJs
    .replace(LIST, () => list)
    .replace(/((?:from|import)\s*\(?\s*)"\.\/([^"]+)"/g, (_, lead: string, rel: string) => `${lead}${JSON.stringify(`${dist}/${rel}`)}`)
    .replace(/\n\/\/# sourceMappingURL=.*$/, "");
}

/** Stock pglite.data and index.js, cut to what a preview needs: the two files setup.ts writes. Throws if they disagree. */
export function slimPglite(data: Uint8Array, indexJs: string, dist: string, want = keep): { data: Uint8Array<ArrayBuffer>; indexJs: string; stockFiles: number; files: number } {
  const stock = fileList(indexJs);
  if (stock.size !== data.byteLength) throw new Error(`pglite.data is ${data.byteLength} bytes; index.js expects ${stock.size}`);
  const slim = slimData(data, stock.files, want);
  return { data: slim.data, indexJs: retargetIndex(indexJs, slim.files, slim.data.byteLength, dist), stockFiles: stock.files.length, files: slim.files.length };
}

/** `slimPglite` on the PGlite package whose dist folder is `dist`, with the stock data's size. */
export function slimFromPackage(dist: string, want = keep) {
  const data = readFileSync(join(dist, "pglite.data"));
  return { stockBytes: data.byteLength, ...slimPglite(data, readFileSync(join(dist, "index.js"), "utf8"), dist, want) };
}
