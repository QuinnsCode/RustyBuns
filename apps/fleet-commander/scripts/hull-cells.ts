// Gives the plain hulls their places on the shared sheet (src/view/ship-sheet.ts): every solid part of a level becomes one
// mesh, each face with its spot in a repeat and its cell. No point moves: positions go out as they came in. It reads a hull
// fresh from Blender (scripts/hulls.ts runs this after it) or one it dressed before, so change a rule and run it again.
//
//   bun scripts/hull-cells.ts            every hull in RULES (from apps/fleet-commander)
//   bun scripts/hull-cells.ts frigate    only the ones named
import { type Document, NodeIO, type Primitive } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { join } from "node:path";
import { help } from "../../../scripts/help.ts";
import type { ShipKind } from "../src/names.ts";
import { type Paint, Paints } from "../src/view/ship-sheet.ts";
import { CELLS, type CellName } from "./ship-sheet.ts";

type V3 = [number, number, number];
/** A part that hangs together: its paint, its box, and whether it is round. */
type Part = { paint: string; id: number; mid: V3; size: V3; round: boolean; /** Metres from the nearest drive's fire. */ fire: number };
/** Which cell, and how it goes on: by the side a face looks to, or wrapped `turns` times round the part along x or up y. `m` is metres a repeat. */
type Skin = { cell: CellName; m: number; wrap?: "x" | "y"; turns?: number };
const across = (p: Part) => Math.max(...p.size);

/** The navy: big pale armour, grey fittings, blue and white bands. Domes and drums are ribbed casings. */
const navy = (p: Part): Skin => {
  if (p.round && p.paint === "navy-plate" && p.size[0] > 40 && p.size[2] > 40 && Math.abs(p.size[0] - p.size[2]) < 25) return { cell: "ribbed casing", m: 40, wrap: "y", turns: 3 };
  switch (p.paint) {
    case "navy-hull": return across(p) > 260 ? { cell: "navy plate", m: 230 } : { cell: "navy plate, worn", m: 190 };
    case "navy-plate": return { cell: "grey plate", m: 200 };
    case "navy-dark": return { cell: across(p) > 60 ? "machinery" : "vents and pipes", m: 80 };
    case "navy-accent": return { cell: "blue paint", m: 220 };
    default: return { cell: "white trim", m: 300 };
  }
};
/** The Liberation: plate from other ships, ochre tanks, bare girders, and soot where a drive burns. */
const rim = (p: Part): Skin => {
  switch (p.paint) {
    case "rim-rust": return across(p) > 320 ? { cell: "rust plate", m: 300 } : { cell: p.id % 3 ? "rust plate" : "rust plate, patched", m: 300 };
    case "rim-ochre": return { cell: "ochre tank", m: 260 };
    case "rim-iron": return p.fire < 40 && across(p) < 200 ? { cell: "soot", m: 120 } : { cell: "iron girder", m: across(p) > 200 ? 320 : 220 };
    case "rim-plate": return { cell: "salvage plate", m: 340 };
    default: return { cell: "red paint", m: 170 };
  }
};
export const RULES: Partial<Record<ShipKind, (p: Part) => Skin>> = {
  frigate: navy, sensor: navy, tender: navy, station: rim,
  // The bulwark's shell is one egg: its plates run round it, and its two ends are capped flat.
  bulwark: (p) => (p.paint === "rim-rust" && p.size[0] > 900 ? { cell: "rust plate", m: 560, wrap: "x", turns: 4 } : rim(p)),
  minelayer: (p) => (p.paint === "rim-accent" ? { cell: "hazard stripe", m: 60 } : rim(p)),
};

type Solid = { paint: number; pos: V3[]; nor: V3[] };
/** A level's solid triangles, by paint, from a hull that has the sheet on or not. */
function solids(prims: readonly Primitive[], paints: Paint[]): Solid[] {
  const out = new Map<number, Solid>(), at = (n: number) => { let s = out.get(n); if (!s) out.set(n, s = { paint: n, pos: [], nor: [] }); return s; };
  const known = (p: Paint) => { let i = paints.findIndex((q) => q.name === p.name); if (i < 0) i = paints.push(p) - 1; return i; };
  for (const p of prims) {
    const m = p.getMaterial()!, dressed = m.getName() === "sheet" ? Paints(m.getExtras()).paints : null, uv1 = p.getAttribute("TEXCOORD_1"), pos = p.getAttribute("POSITION")!, nor = p.getAttribute("NORMAL")!, ix = p.getIndices()!;
    const own = dressed ? 0 : known({ name: m.getName(), rgb: m.getBaseColorFactor().slice(0, 3), rough: m.getRoughnessFactor(), metal: m.getMetallicFactor() });
    for (let i = 0; i < ix.getCount(); i++) {
      const v = ix.getScalar(i), s = at(dressed ? known(dressed[Math.round(uv1!.getElement(v, [])[1]!)]!) : own);
      s.pos.push(pos.getElement(v, []) as V3); s.nor.push(nor.getElement(v, []) as V3);
    }
  }
  return [...out.values()];
}

/** Which part each triangle is in, and what that part is like. */
function partsOf(s: Solid, paint: string, fires: readonly V3[]): { of: number[]; parts: Part[] } {
  const seen = new Map<string, number>(), up: number[] = [];
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  const spot = s.pos.map((p) => { const k = p.map((x) => x.toFixed(2)).join(); let i = seen.get(k); if (i === undefined) { seen.set(k, i = up.length); up.push(i); } return i; });
  for (let t = 0; t < spot.length; t += 3) for (const o of [1, 2]) up[top(spot[t + o]!)] = top(spot[t]!);
  const ids = new Map<number, number>(), of: number[] = [], lo: V3[] = [], hi: V3[] = [], looks: Set<string>[] = [];
  for (let t = 0; t < spot.length; t += 3) {
    const r = top(spot[t]!); let id = ids.get(r);
    if (id === undefined) { ids.set(r, id = ids.size); lo.push([1e9, 1e9, 1e9]); hi.push([-1e9, -1e9, -1e9]); looks.push(new Set()); }
    of.push(id);
    for (const o of [0, 1, 2]) { const p = s.pos[t + o]!; for (const a of [0, 1, 2] as const) { lo[id]![a] = Math.min(lo[id]![a], p[a]); hi[id]![a] = Math.max(hi[id]![a], p[a]); } looks[id]!.add(s.nor[t + o]!.map((x) => x.toFixed(1)).join()); }
  }
  const parts = lo.map((l, id): Part => {
    const h = hi[id]!, off = (f: V3) => Math.hypot(...[0, 1, 2].map((a) => Math.max(l[a as 0] - f[a as 0], 0, f[a as 0] - h[a as 0])));
    return { paint, id, round: looks[id]!.size > 24, mid: [0, 1, 2].map((a) => (l[a as 0] + h[a as 0]) / 2) as V3, size: [0, 1, 2].map((a) => h[a as 0] - l[a as 0]) as V3, fire: fires.reduce((d, f) => Math.min(d, off(f)), Infinity) };
  });
  return { of, parts };
}

/** One triangle's places in the repeat. */
function place(ps: readonly V3[], part: Part, s: Skin): [number, number][] {
  const [a, b, c] = ps as [V3, V3, V3], e1 = b.map((x, i) => x - a[i]!), e2 = c.map((x, i) => x - a[i]!);
  const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!].map(Math.abs) as V3, shift = (part.id * 0.618) % 1;
  // How far out from the part's own middle line: near the ends of an egg a wrap would pinch, so those go on flat.
  const out = Math.max(...ps.map((p) => Math.hypot((p[2] - part.mid[2]) / part.size[2], (p[1] - part.mid[1]) / part.size[1]))) * 2;
  const wrap = s.wrap === "x" && out < 0.62 ? undefined : s.wrap;
  if (wrap) {
    const turns = s.turns ?? 1, uv = ps.map(([x, y, z]): [number, number] => wrap === "x"
      ? [x / s.m, (Math.atan2((z - part.mid[2]) / part.size[2], (y - part.mid[1]) / part.size[1]) / (2 * Math.PI)) * turns]
      : [(Math.atan2(z - part.mid[2], x - part.mid[0]) / (2 * Math.PI)) * turns, y / s.m]);
    // a triangle over the join of a wrap takes the turn its first corner is on
    const k = wrap === "x" ? 1 : 0;
    for (const o of [1, 2]) uv[o]![k] -= Math.round((uv[o]![k] - uv[0]![k]) / turns) * turns;
    return uv;
  }
  const flat: (p: V3) => [number, number] = n[1] >= n[0] && n[1] >= n[2] ? ([x, , z]) => [x, z] : n[0] > n[2] ? ([, y, z]) => [z, y] : ([x, y]) => [x, y];
  return ps.map((p) => { const [u, v] = flat(p); return [u / s.m + shift, v / s.m]; });
}

export async function dressHull(doc: Document, rule: (p: Part) => Skin) {
  const root = doc.getRoot(), buf = root.listBuffers()[0]!, paints: Paint[] = [], mat = doc.createMaterial("sheet").setDoubleSided(true).setRoughnessFactor(0.6).setMetallicFactor(0.25);
  for (const mesh of root.listMeshes()) {
    const prims = mesh.listPrimitives(), solid = prims.filter((p) => !p.getMaterial()!.getName().startsWith("glow-")), fires: V3[] = [];
    for (const p of prims) if (/^glow-(fire|engine)$/.test(p.getMaterial()!.getName())) { const pos = p.getAttribute("POSITION")!; for (let i = 0; i < pos.getCount(); i++) fires.push(pos.getElement(i, []) as V3); }
    const P: number[] = [], N: number[] = [], T: number[] = [], L: number[] = [];
    for (const s of solids(solid, paints)) {
      const { of, parts } = partsOf(s, paints[s.paint]!.name, fires), skins = parts.map(rule);
      for (let t = 0; t < of.length; t++) {
        const part = parts[of[t]!]!, skin = skins[of[t]!]!, ps = s.pos.slice(t * 3, t * 3 + 3), uv = place(ps, part, skin);
        for (const o of [0, 1, 2]) { P.push(...ps[o]!); N.push(...s.nor[t * 3 + o]!); T.push(...uv[o]!); L.push(CELLS.findIndex((c) => c.name === skin.cell), s.paint); }
      }
    }
    const acc = (a: number[], type: "VEC2" | "VEC3") => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
    const ix = doc.createAccessor().setType("SCALAR").setArray(Uint32Array.from({ length: P.length / 3 }, (_, i) => i)).setBuffer(buf);
    for (const p of solid) p.dispose();
    mesh.addPrimitive(doc.createPrimitive().setMaterial(mat).setIndices(ix).setAttribute("POSITION", acc(P, "VEC3")).setAttribute("NORMAL", acc(N, "VEC3")).setAttribute("TEXCOORD_0", acc(T, "VEC2")).setAttribute("TEXCOORD_1", acc(L, "VEC2")));
  }
  mat.setExtras({ paints });
  await doc.transform(weld(), prune({ keepAttributes: true, keepExtras: true }));
}

/** Dresses the GLBs of `kinds` in `dir`, in place. */
export async function dressAll(kinds: readonly string[], dir: string) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
  for (const [kind, rule] of Object.entries(RULES)) {
    if (!kinds.includes(kind)) continue;
    const file = join(dir, `${kind}.glb`), doc = await io.read(file);
    await dressHull(doc, rule);
    const out = await io.writeBinary(doc);
    await Bun.write(file, out);
    console.log(`${kind}: ${Math.round(out.length / 1024)} KB`);
  }
}
if (import.meta.main) {
  help(import.meta.path);
  const named = process.argv.slice(2);
  await dressAll(named.length ? named : Object.keys(RULES), join(import.meta.dir, "../public/ships"));
}
