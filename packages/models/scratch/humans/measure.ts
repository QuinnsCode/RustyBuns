// The skull of human("average") (the skin tube of the head, without the nose, ears, eyes and mouth) measured as
// anthropometry measures a head, in cm, for checking it against the adult norms it is built to (`HEAD_CM` in
// src/human.ts): `bun packages/models/scratch/humans/measure.ts [build]`.
import { help } from "../../../../scripts/help.ts";
import { BUILD_NAMES, human, type BuildName } from "../../src/human.ts";

help(import.meta.path);
const arg = process.argv[2] ?? "average";
if (!BUILD_NAMES.some((n) => n === arg)) throw new Error(`no build "${arg}": ${BUILD_NAMES.join(", ")}`);
const build: BuildName = BUILD_NAMES.find((n) => n === arg)!;
const body = human(build, { top: "tee", hair: "bald", hat: "none" }, {}, 1, { jaw: 0, brow: 0, cheeks: 0, nose: 0, noseWidth: 0, eyes: 0, eyeGap: 0, lips: 0 });
const g = body.mesh.geometry, pos = g.getAttribute("position"), idx = g.getIndex()!;
const headIx = body.mesh.skeleton.bones.findIndex((b) => b.name === "head");
const skin = g.getAttribute("skinIndex"), wt = g.getAttribute("skinWeight");

// connected pieces of the mesh; the skull is the head piece that holds the topmost point
const parent = Int32Array.from({ length: pos.count }, (_, i) => i);
const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!; return i; };
for (let t = 0; t < idx.count; t += 3) { const a = root(idx.getX(t)); for (const k of [1, 2]) parent[root(idx.getX(t + k))] = a; }
let topI = -1;
for (let i = 0; i < pos.count; i++) if (skin.getX(i) === headIx && wt.getX(i) > 0.99 && (topI < 0 || pos.getY(i) > pos.getY(topI))) topI = i;
const skull = root(topI);
const pts: [number, number, number][] = [];
for (let i = 0; i < pos.count; i++) if (root(i) === skull && skin.getX(i) === headIx && wt.getX(i) > 0.99) pts.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);

const cm = (v: number) => +(v * 100).toFixed(1);
const band = (y0: number, y1: number) => pts.filter((p) => p[1] >= y0 && p[1] <= y1);
const widest = (ps: typeof pts) => (ps.length ? 2 * Math.max(...ps.map((p) => Math.abs(p[0]))) : 0);
const mid = (y: number) => pts.filter((p) => Math.abs(p[0]) < 0.005 && Math.abs(p[1] - y) < 0.004);
const eyeY = body.height - 0.117 * Math.pow(body.height / 1.75, 0.35);
const top = Math.max(...pts.map((p) => p[1]));
const chin = Math.min(...pts.flatMap((p) => (p[2] > 0.05 && Math.abs(p[0]) < 0.01 ? [p[1]] : [])));
const front = Math.max(...band(eyeY + 0.005, eyeY + 0.04).filter((p) => Math.abs(p[0]) < 0.01).map((p) => p[2]));
const back = Math.min(...pts.map((p) => p[2]));
const rows: string[] = [];
for (let y = top - 0.005; y > chin - 0.05; y -= 0.01) {
  const m = mid(y), b = band(y - 0.003, y + 0.003);
  if (!b.length) continue;
  rows.push(`${cm(y - eyeY).toFixed(1).padStart(6)}  width ${cm(widest(b)).toFixed(1).padStart(5)}  front ${m.length ? cm(Math.max(...m.map((p) => p[2]))).toFixed(1).padStart(5) : "    -"}  back ${m.length ? cm(Math.min(...m.map((p) => p[2]))).toFixed(1).padStart(5) : "    -"}`);
}
console.log(`${build}, skull only (cm; y from the eye line, z forward from the neck's axis)
vertex to chin ${cm(top - chin)}   breadth ${cm(widest(pts.filter((p) => p[1] > eyeY)))}   length ${cm(front - back)}
cheekbones ${cm(widest(band(eyeY - 0.03, eyeY - 0.01).filter((p) => p[2] > 0.03)))}   jaw angles ${cm(widest(band(eyeY - 0.085, eyeY - 0.075)))}
${rows.join("\n")}`);
