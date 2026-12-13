// Rig sidecars for the baked beasts: run after `bun run bake mythic-masters --go`.
//
//   bun scripts/baked-rigs.ts          writes public/baked/models/<id>.rig.json, .lod1.rig.json, .lod2.rig.json
//
// A beast's sidecar (public/models/<id>.rig.json) holds four skin weights per vertex in the original GLB's vertex
// order. The bake welds and reorders vertices, and its lower-detail copies drop some, so each copy gets its own: every
// baked vertex takes the weights of the original vertex nearest it. That holds because the bake moves no vertex; it
// only merges and drops them. The sidecar also carries the original's box (`fitTo`), so a copy whose outermost points
// were simplified away still stands where the full beast does. And it carries the original GLB's hash (`from`), so
// test/baked.test.ts catches a beast rebuilt since its bake.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "@rustybuns/util/guard";
import { f32, toB64 } from "@rustybuns/rig";
import { loadGlb, type Model } from "@rustybuns/rig/model";
import { shapeLoader } from "@rustybuns/models/glb";
import { BeastRig } from "../src/beasts.ts";
import { bakedPath, DETAILS, type Detail } from "../src/baked.ts";
import { help } from "../../../scripts/help.ts";

const APP = join(import.meta.dir, ".."), PUB = join(APP, "public");

/** The sidecar's fields a rebind changes. */
export interface Rebound { skinIndex: string; skinWeight: string; fitTo: number[]; from: string }

/** The original GLB's hash, as a baked sidecar's `from` holds it. */
export const glbHash = (bytes: Uint8Array) => Bun.hash(bytes).toString(36);

const u16 = (b64: string) => new Uint16Array(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);

/** Each vertex of `copy` (loaded with `fitTo: original.bounds`) with the skin of the nearest vertex of `original`. */
export function rebind(original: Model, sheet: { skinIndex: string; skinWeight: string }, copy: Model, from: string): Rebound {
  const idx = u16(sheet.skinIndex), wt = f32(sheet.skinWeight);
  const a = original.positions, b = copy.positions, n = a.length / 3;
  if (idx.length !== n * 4 || wt.length !== n * 4) throw new Error(`${original.name}: the rig has ${idx.length / 4} vertices, the GLB ${n}`);
  // buckets about a vertex apart (the model's box diagonal is 2); a lookup widens ring by ring until it finds one
  const cell = 1 / Math.cbrt(n), at = (v: number) => Math.floor(v / cell), grid = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const k = `${at(a[i * 3]!)},${at(a[i * 3 + 1]!)},${at(a[i * 3 + 2]!)}`;
    const list = grid.get(k);
    if (list) list.push(i); else grid.set(k, [i]);
  }
  const m = b.length / 3, outIdx = new Uint16Array(m * 4), outWt = new Float32Array(m * 4);
  for (let j = 0; j < m; j++) {
    const x = b[j * 3]!, y = b[j * 3 + 1]!, z = b[j * 3 + 2]!, cx = at(x), cy = at(y), cz = at(z);
    let best = -1, bestD = Infinity;
    // once one is found, one ring more: a nearer vertex can sit just over a bucket's edge
    for (let r = 0, stop = Infinity; r <= stop; r++) {
      if (r > 64) throw new Error(`${original.name}: no vertex near baked vertex ${j}`);
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== r) continue; // this ring's shell only
        for (const i of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
          const d = (a[i * 3]! - x) ** 2 + (a[i * 3 + 1]! - y) ** 2 + (a[i * 3 + 2]! - z) ** 2;
          if (d < bestD) { bestD = d; best = i; }
        }
      }
      if (best >= 0 && stop === Infinity) stop = r + 1;
    }
    outIdx.set(idx.subarray(best * 4, best * 4 + 4), j * 4);
    outWt.set(wt.subarray(best * 4, best * 4 + 4), j * 4);
  }
  return { skinIndex: toB64(outIdx), skinWeight: toB64(outWt), fitTo: original.bounds.map((v) => +v.toFixed(6)), from };
}

const buf = (b: Uint8Array): ArrayBuffer => b.slice().buffer;

/** The baked sidecars for one beast: by detail, the original sheet with its skin rebound to that copy. */
export async function bakedRigs(id: string, pub = PUB): Promise<Map<Detail, BeastRig>> {
  const glb = readFileSync(join(pub, "models", `${id}.glb`)), sheet = check(BeastRig, JSON.parse(readFileSync(join(pub, "models", `${id}.rig.json`), "utf8")));
  if (!sheet) throw new Error(`${id}: its rig sidecar doesn't read`);
  const original = await loadGlb(buf(glb), id), from = glbHash(glb), loader = shapeLoader(), out = new Map<Detail, BeastRig>();
  for (const d of DETAILS) {
    const file = join(pub, `${bakedPath(id, d)}.glb`);
    if (!existsSync(file)) continue;
    const copy = await loadGlb(buf(readFileSync(file)), id, undefined, { loader, fitTo: original.bounds });
    out.set(d, { ...sheet, ...rebind(original, sheet, copy, from) });
  }
  return out;
}

async function main() {
  help(import.meta.path);
  const ids = readdirSync(join(PUB, "models")).filter((f) => f.endsWith(".rig.json")).map((f) => f.replace(/\.rig\.json$/, "")).sort();
  let n = 0;
  for (const id of ids) {
    const rigs = await bakedRigs(id);
    if (!rigs.size) { console.log(`${id}: not baked (bun run bake mythic-masters --go)`); continue; }
    for (const [d, rig] of rigs) writeFileSync(join(PUB, `${bakedPath(id, d)}.rig.json`), JSON.stringify(rig));
    n += rigs.size;
  }
  console.log(`${n} baked rig sidecars for ${ids.length} beasts`);
}

if (import.meta.main) await main();
