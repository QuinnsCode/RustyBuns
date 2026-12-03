// The Blender cleanup for shapes the Asset Queue tags "needs Blender" (#6925). Blender runs on the builder Mac only, as
// one Blender queue job (scripts/blender-queue.ts) for the whole batch:
//   bun engine/blender-fix.ts <workspace>   every tagged card with a model: cleaned GLB back into 001 (002 refit),
//                                            <name>.blender-before.png, .blender-after.png and .blender.json beside it
//   bun engine/blender-fix.ts --sample      the check: a made-up faulty shape (a hole, a floating piece) through the
//                                            same recipe, answers 0 only when it comes back one closed mesh
// The owner's note on the item steers it in words: "keep pieces", "keep holes", "keep origin", "flip normals", "merge 2 mm".
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { arr, bool, int, num, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { Queue, QUEUE_COPY } from "./pictures.ts";
import { Workspace } from "./workspace.ts";

export const SCRIPT = resolve(import.meta.dir, "../blender/cleanup.py");
/** Where a batch's files sit while the job runs: inside the repo (the builder Mac can't read the workspace), git-ignored. */
export const SCRATCH = resolve(import.meta.dir, "../.blender-fix");

export type FixOpts = { keepPieces: boolean; keepHoles: boolean; keepOrigin: boolean; flipNormals: boolean; mergeMm: number | null; note: string };

const RULES: [RegExp, (o: FixOpts, m: RegExpExecArray) => void, string][] = [
  [/\bkeep (?:the |all )?(?:loose |small |extra )?(?:pieces|parts|bits)\b/i, (o) => { o.keepPieces = true; }, "keeps every piece"],
  [/\b(?:keep|leave) (?:the |its )?(?:holes?|openings?)\b/i, (o) => { o.keepHoles = true; }, "leaves holes open"],
  [/\bkeep (?:the |its )?origin\b/i, (o) => { o.keepOrigin = true; }, "keeps Meshy's origin"],
  [/\b(?:flip(?:ped)? (?:the )?normals|inside[- ]out)\b/i, (o) => { o.flipNormals = true; }, "flips the normals"],
  [/\bmerge (?:at |within )?(\d+(?:\.\d+)?) ?mm\b/i, (o, m) => { o.mergeMm = Math.min(Number(m[1]), 100); }, "merges within the note's distance"],
];

/** The owner's note in words, as the recipe's switches, and what of it was understood (the rest is still kept with the facts). */
export function readNote(note = ""): { opts: FixOpts; understood: string[] } {
  const opts: FixOpts = { keepPieces: false, keepHoles: false, keepOrigin: false, flipNormals: false, mergeMm: null, note };
  const understood: string[] = [];
  for (const [re, set, said] of RULES) {
    const m = re.exec(note);
    if (m) { set(opts, m); understood.push(said); }
  }
  return { opts, understood };
}

const Stats = obj({ verts: int(0, 1e9), faces: int(0, 1e9), pieces: int(0, 1e9), holes: int(0, 1e9), closed: bool() });
/** What cleanup.py writes per model: the facts before and after, or why it failed. One guard for both ends (the .py writes it). */
export const Facts = obj({
  file: str(300), note: opt(str(1000, { min: 0 })), error: opt(str(1000, { min: 0 })),
  before: opt(Stats), after: opt(Stats),
  merged: opt(int(0, 1e9)), removedPieces: opt(int(0, 1e9)), filledHoles: opt(int(0, 1e9)),
  originMoved: opt(arr(num(-1e9, 1e9), 3)),
});
export type Facts = Of<typeof Facts>;

/** Did the model come back as the issue asks: one piece, no holes, every edge between two faces? Null when it did. */
export function fault(f: Facts, o: FixOpts): string | null {
  if (f.error) return f.error;
  if (!f.after) return "no facts came back";
  if (!o.keepPieces && f.after.pieces !== 1) return `${f.after.pieces} pieces`;
  if (!o.keepHoles && !f.after.closed) return f.after.holes ? `${f.after.holes} holes left` : "edges shared by more than two faces";
  return null;
}

/** A line for the owner: what changed. */
export function said(f: Facts): string {
  if (!f.before || !f.after) return f.error ?? "no facts";
  return `${f.before.pieces} → ${f.after.pieces} pieces, ${f.before.holes} → ${f.after.holes} holes, ${f.merged ?? 0} doubles merged, ${f.before.faces} → ${f.after.faces} faces`;
}

/** A made-up faulty Meshy shape: a cube with one side missing (a hole), every face on its own corners (doubles), the faces
 *  wound either way, a tetrahedron floating beside it, and the whole thing lifted off the ground. */
export async function faultyGlb(): Promise<Uint8Array> {
  const c = (x: number, y: number, z: number) => [x, y + 2, z];
  const quads = [
    [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], // back
    [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], // front
    [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], // left
    [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], // right
    [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], // bottom; the top is the hole
  ];
  const p: number[] = [], idx: number[] = [];
  for (const q of quads) {
    const at = p.length / 3;
    for (const v of q) p.push(...c(v[0]!, v[1]!, v[2]!));
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  const at = p.length / 3;
  for (const v of [[3, 0, 0], [3.3, 0, 0], [3, 0.3, 0], [3, 0, 0.3]]) p.push(...c(v[0]!, v[1]!, v[2]!));
  idx.push(at, at + 2, at + 1, at, at + 1, at + 3, at, at + 3, at + 2, at + 1, at + 2, at + 3);
  const doc = new Document(), buf = doc.createBuffer();
  const pos = doc.createAccessor().setType("VEC3").setArray(new Float32Array(p)).setBuffer(buf);
  const ind = doc.createAccessor().setType("SCALAR").setArray(new Uint16Array(idx)).setBuffer(buf);
  doc.createScene().addChild(doc.createNode("faulty").setMesh(doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute("POSITION", pos).setIndices(ind))));
  return new NodeIO().writeBinary(doc);
}

type Item = { name: string; glb: Uint8Array; note?: string };
type Done = { name: string; opts: FixOpts; understood: string[]; facts: Facts; glb: string; before: string; after: string };

/** One Blender queue job for the batch: each model's files under SCRATCH/<i>/, sent to the builder Mac and brought back. */
export async function runBatch(items: Item[], dir = SCRATCH): Promise<Done[]> {
  rmSync(dir, { recursive: true, force: true });
  const args: string[] = [], send: string[] = [], plan: Omit<Done, "facts">[] = [];
  for (const [i, it] of items.entries()) {
    const d = join(dir, String(i));
    mkdirSync(d, { recursive: true });
    const { opts, understood } = readNote(it.note);
    const f = (n: string) => join(d, n);
    writeFileSync(f("in.glb"), it.glb);
    writeFileSync(f("opts.json"), JSON.stringify(opts));
    args.push(f("in.glb"), f("out.glb"), f("facts.json"), f("opts.json"), f("before.png"), f("after.png"));
    send.push(f("in.glb"), f("opts.json"));
    plan.push({ name: it.name, opts, understood, glb: f("out.glb"), before: f("before.png"), after: f("after.png") });
  }
  const { blender } = await import("../../../scripts/blender-queue.ts");
  await blender({ script: SCRIPT, args, out: [dir], send, cwd: resolve(import.meta.dir, "..") });
  return plan.map((p, i) => {
    const at = join(dir, String(i), "facts.json");
    const facts = existsSync(at) ? Facts(JSON.parse(readFileSync(at, "utf8"))) : { file: p.name, error: "the job wrote no facts" };
    return { ...p, facts };
  });
}

/** Every card the Asset Queue tags "needs Blender": cleaned, written back, and its pictures and facts beside it in 001. */
export async function fixWorkspace(dir: string): Promise<number> {
  const ws = new Workspace(dir, () => null);
  await ws.open();
  const at = join(dir, QUEUE_COPY);
  const queue = existsSync(at) ? Queue(JSON.parse(readFileSync(at, "utf8"))) : [];
  const items: (Item & { key: string; raw: string })[] = [];
  for (const q of queue.filter((q) => q.flags.includes("blender"))) {
    const base = q.file.replace(/\.png$/i, ""), m = ws.modelFor(base);
    if (!m) { console.log(`${base}: tagged needs Blender, but has no model yet`); continue; }
    items.push({ name: base, key: m.key, raw: m.raw, glb: readFileSync(m.raw), note: q.note });
  }
  if (!items.length) { console.log("Nothing tagged needs Blender has a model."); ws.stop(); return 0; }
  const done = await runBatch(items);
  let bad = 0;
  for (const [i, d] of done.entries()) {
    const it = items[i]!, side = it.raw.replace(/\.glb$/, "");
    const why = fault(d.facts, d.opts);
    for (const [from, to] of [[d.before, ".blender-before.png"], [d.after, ".blender-after.png"]] as const) if (existsSync(from)) copyFileSync(from, side + to);
    writeFileSync(`${side}.blender.json`, JSON.stringify({ ...d.facts, understood: d.understood, fault: why }, null, 2));
    if (why || !existsSync(d.glb)) { bad++; console.log(`${it.name}: not written back (${why ?? "no GLB"})`); continue; }
    await ws.useCleaned(it.key, readFileSync(d.glb));
    console.log(`${it.name}: ${said(d.facts)}${d.understood.length ? ` (note: ${d.understood.join(", ")})` : ""}`);
  }
  ws.stop();
  return bad ? 1 : 0;
}

if (import.meta.main) {
  const [arg] = process.argv.slice(2);
  if (!arg || arg === "--help" || arg === "-h") {
    console.log("usage: bun engine/blender-fix.ts <workspace> | --sample   (Blender runs on the builder Mac through the queue)");
    process.exit(arg ? 0 : 1);
  }
  if (arg === "--sample") {
    const [d] = await runBatch([{ name: "faulty", glb: await faultyGlb() }]);
    const why = fault(d!.facts, d!.opts);
    console.log(`faulty: ${said(d!.facts)}`);
    console.log(why ? `FAILED: ${why}` : `one closed mesh; pictures ${d!.before} and ${d!.after}`);
    process.exit(why || !existsSync(d!.before) || !existsSync(d!.after) ? 1 : 0);
  }
  process.exit(await fixWorkspace(resolve(arg)));
}
