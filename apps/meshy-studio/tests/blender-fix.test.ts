// The Blender cleanup (#6925) without Blender: the owner's note read as switches, the facts guard, the check that a
// model came back closed, and a cleaned model going on to texturing as the uploaded file, not Meshy's task id.
// The Blender run itself is checked on the builder Mac: `bun engine/blender-fix.ts --sample`.
import { test, expect, beforeAll, afterAll, setDefaultTimeout } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { Facts, fault, faultyGlb, readNote } from "../engine/blender-fix.ts";
import { INBOX, RAW, Workspace } from "../engine/workspace.ts";
import { fakeMeshy, PNG, type Fake } from "./fake-meshy.ts";

setDefaultTimeout(20_000);
let root: string, fake: Fake;
beforeAll(async () => { root = mkdtempSync(join(tmpdir(), "blender-fix-")); fake = await fakeMeshy(); });
afterAll(() => { fake.stop(); rmSync(root, { recursive: true, force: true }); });

test("the owner's note steers the recipe in words; the rest is only kept", () => {
  const a = readNote("Keep the pieces, it's a chair with loose legs. Merge 2.5 mm");
  expect([a.opts.keepPieces, a.opts.keepHoles, a.opts.mergeMm, a.understood.length]).toEqual([true, false, 2.5, 2]);
  const b = readNote("inside-out; leave the holes, keep origin");
  expect([b.opts.flipNormals, b.opts.keepHoles, b.opts.keepOrigin, b.opts.keepPieces]).toEqual([true, true, true, false]);
  const c = readNote("looks lumpy");
  expect([c.understood, c.opts.note]).toEqual([[], "looks lumpy"]);
});

test("facts: a wrong shape is turned away; a model still open or in pieces is not written back", () => {
  expect(() => Facts({ file: "x", after: { verts: "8" } })).toThrow();
  const s = (pieces: number, holes: number) => ({ verts: 8, faces: 12, pieces, holes, closed: holes === 0 });
  const { opts } = readNote();
  expect(fault(Facts({ file: "x", before: s(2, 1), after: s(1, 0) }), opts)).toBeNull();
  expect(fault(Facts({ file: "x", before: s(2, 1), after: s(2, 0) }), opts)).toBe("2 pieces");
  expect(fault(Facts({ file: "x", after: s(1, 1) }), opts)).toBe("1 holes left");
  expect(fault(Facts({ file: "x", after: s(1, 1) }), readNote("keep holes").opts)).toBeNull();
  expect(fault(Facts({ file: "x", error: "no mesh in the file" }), opts)).toBe("no mesh in the file");
});

test("a cleaned model goes on to texturing as the file, Meshy's own kept beside it", async () => {
  const dir = join(root, "ws");
  const ws = new Workspace(dir, () => "msy_test", 10);
  await ws.open();
  writeFileSync(join(dir, INBOX, "flora_fern_h2.png"), PNG);
  await ws.scan();
  await ws.send(undefined, { draft: true });
  for (let i = 0; i < 4; i++) await ws.tick();
  const m = ws.modelFor("flora_fern_h2")!;
  expect(m.key).toBe("flora_fern_h2.png");

  const cleaned = await faultyGlb();
  await ws.useCleaned(m.key, cleaned);
  expect(existsSync(join(dir, RAW, "flora_fern.meshy.glb"))).toBe(true);
  expect((await new NodeIO().readBinary(await Bun.file(m.raw).bytes())).getRoot().listNodes()[0]!.getName()).toBe("faulty");

  await ws.textureModels([m.key]);
  for (let i = 0; i < 4; i++) await ws.tick();
  const rt = fake.retextured.at(-1);
  expect([rt.input_task_id, rt.model_url?.startsWith("data:application/octet-stream;base64,")]).toEqual([undefined, true]);
  expect(ws.get(m.key).cleaned).toBeUndefined();
  ws.stop();
});
