// Puts a model on its game's sheet without moving a vertex: every solid part goes into one mesh that reads one cell a
// triangle, and lit parts stay as they are. `bun study/atlas/build.ts` writes out/<id>.atlas.glb and prints both costs.
import { NodeIO, type Document, type Material, type Primitive } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { mkdirSync } from "node:fs";

type V3 = [number, number, number];
/** How a triangle takes its cell: `flat` from the side it faces, `x`/`y` wrapped round that axis; `size` metres a repeat, `round` repeats a turn. */
type Skin = { cell: number; how: "flat" | "x" | "y"; size: number; round?: number; turn?: boolean };
type Part = { name: string; mid: V3; size: V3; id: number; curved: boolean };
type Job = { id: string; from: string; lit: RegExp; skin: (p: Part, at: V3) => Skin };
const APPS = `${import.meta.dir}/../../..`;
const JOBS: Job[] = [
  { id: "bulwark", from: "fleet-commander/public/ships/bulwark.glb", lit: /^glow-/, skin: ({ name, size, id }) => {
    if (name === "rim-rust") return size[0] > 900 ? { cell: 9, how: "x", size: 520, round: 4 } : { cell: 8, how: "flat", size: 160 };
    if (name === "rim-ochre") return { cell: 10, how: "flat", size: 120 };
    if (name === "rim-iron") return { cell: 11, how: "flat", size: 150 };
    return { cell: name === "rim-plate" ? 12 : 13, how: "flat", size: 130 + (id % 3) * 10 };
  } },
  { id: "frigate", from: "fleet-commander/public/ships/frigate.glb", lit: /^glow-/, skin: ({ name, size, curved, mid }) => {
    if (curved && size[0] > 40 && size[2] > 40 && Math.abs(size[0] - size[2]) < 25) return { cell: 6, how: "y", size: 34, round: 3 };
    if (name === "navy-hull") return { cell: size[0] > 300 ? 0 : 1, how: "flat", size: 190 };
    if (name === "navy-plate") return { cell: 2, how: "flat", size: 170 + (Math.abs(mid[0]) % 3) * 8 };
    return { cell: name === "navy-dark" ? 3 : name === "navy-accent" ? 4 : 5, how: "flat", size: name === "navy-dark" ? 60 : 200 };
  } },
  { id: "flatwoods-monster", from: "mythic-masters/public/models/flatwoods-monster.glb", lit: /^(eye|face)$/, skin: ({ name }, at) => {
    if (name === "suit") return Math.hypot(at[0], at[2]) < 0.37 ? (at[1] < 1.95 ? { cell: 0, how: "y", size: 1.6, round: 2 } : { cell: 1, how: "y", size: 0.8, round: 2 }) : { cell: 14, how: "flat", size: 0.5 };
    if (name === "hood") return { cell: 1, how: "y", size: 0.8, round: 2 };
    return { cell: name === "claw" ? 3 : name === "mist" ? 5 : 14, how: "flat", size: name === "mist" ? 0.5 : 0.3 };
  } },
];

const io = async () => { await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]); return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder }); };

/** A primitive's loose pieces: which one each triangle is in, and what that piece is like. */
function pieces(p: Primitive, name: string): { of: number[]; parts: Part[] } {
  const pos = p.getAttribute("POSITION")!, nor = p.getAttribute("NORMAL")!, ix = p.getIndices()!, seen = new Map<string, number>(), up: number[] = [], spot: number[] = [], e: number[] = [];
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  for (let i = 0; i < pos.getCount(); i++) { const k = pos.getElement(i, e).map((x) => x.toFixed(2)).join(); let at = seen.get(k); if (at === undefined) { at = up.length; up.push(at); seen.set(k, at); } spot[i] = at; }
  for (let i = 0; i < ix.getCount(); i += 3) { const a = top(spot[ix.getScalar(i)]!); for (const o of [1, 2]) up[top(spot[ix.getScalar(i + o)]!)] = a; }
  const ids = new Map<number, number>(), of: number[] = [], lo: V3[] = [], hi: V3[] = [], faces: Set<string>[] = [];
  for (let i = 0; i < ix.getCount(); i += 3) {
    const r = top(spot[ix.getScalar(i)]!); let id = ids.get(r); if (id === undefined) { ids.set(r, id = ids.size); lo.push([1e9, 1e9, 1e9]); hi.push([-1e9, -1e9, -1e9]); faces.push(new Set()); }
    of.push(id);
    for (const o of [0, 1, 2]) { const v = ix.getScalar(i + o); pos.getElement(v, e); for (const a of [0, 1, 2] as const) { lo[id]![a] = Math.min(lo[id]![a], e[a]!); hi[id]![a] = Math.max(hi[id]![a], e[a]!); } faces[id]!.add(nor.getElement(v, e).map((x) => Math.round(x * 5)).join()); }
  }
  return { of, parts: lo.map((l, id) => ({ name, id, curved: faces[id]!.size > 24, mid: l.map((x, a) => (x + hi[id]![a as 0]) / 2) as V3, size: l.map((x, a) => hi[id]![a as 0] - x) as V3 })) };
}

/** One mesh's solid primitives as one, each vertex with its place in the repeat and its cell. */
function onSheet(doc: Document, prims: Primitive[], job: Job, mat: Material): Primitive {
  const P: number[] = [], N: number[] = [], C: number[] = [], T: number[] = [], L: number[] = [], tone = prims.some((p) => p.getAttribute("COLOR_0"));
  for (const p of prims) {
    const m = p.getMaterial()!, { of, parts } = pieces(p, m.getName()), pos = p.getAttribute("POSITION")!, nor = p.getAttribute("NORMAL")!, col = p.getAttribute("COLOR_0"), ix = p.getIndices()!, base = m.getBaseColorFactor();
    for (let t = 0; t < ix.getCount() / 3; t++) {
      const part = parts[of[t]!]!, vs = [0, 1, 2].map((o) => ix.getScalar(t * 3 + o)), ps = vs.map((v) => pos.getElement(v, []) as V3), ns = vs.map((v) => nor.getElement(v, []) as V3);
      const at = [0, 1, 2].map((a) => (ps[0]![a]! + ps[1]![a]! + ps[2]![a]!) / 3) as V3, s = job.skin(part, at);
      const [a, b, c] = ps as [V3, V3, V3], e1 = b.map((x, i) => x - a[i]!), e2 = c.map((x, i) => x - a[i]!), n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!].map(Math.abs);
      const face = n[1]! >= n[0]! && n[1]! >= n[2]! ? 1 : n[0]! > n[2]! ? 0 : 2, shift = (part.id * 0.618) % 1;
      const uv = ps.map(([x, y, z]): [number, number] => {
        if (s.how === "x") return [x / s.size, (Math.atan2((z - part.mid[2]) / part.size[2], (y - part.mid[1]) / part.size[1]) / (2 * Math.PI)) * s.round!];
        if (s.how === "y") return [(Math.atan2(z - part.mid[2], x - part.mid[0]) / (2 * Math.PI)) * s.round!, y / s.size];
        return face === 1 ? [x / s.size + shift, z / s.size] : face === 0 ? [z / s.size + shift, y / s.size] : [x / s.size + shift, y / s.size];
      });
      // a triangle over the join of a wrap takes the turn its first corner is on
      if (s.how !== "flat") { const k = s.how === "x" ? 1 : 0, w = s.round!; for (const o of [1, 2]) uv[o]![k] -= Math.round((uv[o]![k] - uv[0]![k]) / w) * w; }
      for (const o of [0, 1, 2]) {
        P.push(...ps[o]!); N.push(...ns[o]!); T.push(...uv[o]!); L.push((s.cell + 0.5) / 16, 0);
        if (tone) { const k = col ? col.getElement(vs[o]!, []) : [1, 1, 1]; C.push(k[0]! * base[0]!, k[1]! * base[1]!, k[2]! * base[2]!); }
      }
    }
  }
  const buf = doc.getRoot().listBuffers()[0]!, acc = (a: number[], type: "VEC2" | "VEC3") => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
  const out = doc.createPrimitive().setMaterial(mat).setAttribute("POSITION", acc(P, "VEC3")).setAttribute("NORMAL", acc(N, "VEC3")).setAttribute("TEXCOORD_0", acc(T, "VEC2")).setAttribute("TEXCOORD_1", acc(L, "VEC2"));
  return tone ? out.setAttribute("COLOR_0", acc(C, "VEC3")) : out;
}

const nio = await io(), out = `${import.meta.dir}/out`; mkdirSync(out, { recursive: true });
for (const job of JOBS) {
  const src = await Bun.file(`${APPS}/${job.from}`).bytes(), plain = await nio.readBinary(src), doc = await nio.readBinary(src), mat = doc.createMaterial("sheet");
  for (const mesh of doc.getRoot().listMeshes()) {
    const solid = mesh.listPrimitives().filter((p) => !job.lit.test(p.getMaterial()!.getName()));
    const one = onSheet(doc, solid, job, mat); for (const p of solid) p.dispose(); mesh.addPrimitive(one);
  }
  await doc.transform(weld(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await plain.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const [now, sheet] = await Promise.all([nio.writeBinary(plain), nio.writeBinary(doc)]);
  await Bun.write(`${out}/${job.id}.now.glb`, now); await Bun.write(`${out}/${job.id}.atlas.glb`, sheet);
  console.log(job.id, "now", Math.round(now.length / 1024), "KB, on the sheet", Math.round(sheet.length / 1024), "KB");
}
