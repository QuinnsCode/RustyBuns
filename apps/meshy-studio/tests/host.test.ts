import { test, expect, beforeAll, afterAll } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import host, { _reset } from "../desktop/host.ts";
import { fakeMeshy, PNG, type Fake } from "./fake-meshy.ts";

const root = mkdtempSync(join(tmpdir(), "meshy-host-"));
const ctx = { env: {}, dataDir: join(root, "data"), identity: {}, reporter: { breadcrumb() {}, report() {}, escaped() {} } } as any;
const call = async (path: string, init?: RequestInit) => (await host.fetch(new Request(`http://local${path}`, init), ctx))!;
const post = (path: string, body: unknown) => call(path, { method: "POST", body: JSON.stringify(body) });
let fake: Fake;

beforeAll(async () => { mkdirSync(ctx.dataDir, { recursive: true }); fake = await fakeMeshy("msy_good"); _reset(); delete process.env.MESHY_API_KEY; });
afterAll(() => { _reset(); fake.stop(); rmSync(root, { recursive: true, force: true }); });

test("not our route: falls through", async () => {
  expect(await host.fetch(new Request("http://local/index.html"), ctx)).toBeNull();
});

test("a bad key is refused and not saved; a good one is saved user-only", async () => {
  const bad = await post("/api/key", { key: "msy_bad" });
  expect(bad.status).toBe(401);
  expect((await bad.json()).error).toContain("rejected");
  expect(existsSync(join(ctx.dataDir, "meshy-key"))).toBe(false);

  const good = await post("/api/key", { key: "msy_good" });
  expect(await good.json()).toEqual({ balance: 1000 });
  expect(statSync(join(ctx.dataDir, "meshy-key")).mode & 0o777).toBe(0o600);
  const st = await (await call("/api/status")).json();
  expect(st.hasKey).toBe(true);
  // Not even the last characters: the key never comes back out.
  expect(JSON.stringify(st)).not.toContain("good");
});

test("workspace routes: open, upload, folders, image, no escapes", async () => {
  expect((await call("/api/jobs")).status).toBe(409);
  expect((await call("/api/workspace/open", { method: "POST", body: "null" })).status).toBe(400);
  const dir = join(root, "My Game");
  mkdirSync(dir);
  expect((await post("/api/workspace/open", { dir })).status).toBe(200);
  expect(existsSync(join(dir, "002_ready"))).toBe(true);

  expect((await post("/api/folders", { name: "forest" })).status).toBe(200);
  expect((await post("/api/folders", { name: "../escape" })).status).toBe(400);
  expect((await post("/api/folders", { name: "already done" })).status).toBe(400);

  const up = await call("/api/upload?folder=forest&name=flora_oak.png", { method: "POST", body: new Uint8Array([1, 2, 3]) });
  const sum = await up.json();
  expect(sum.folders).toEqual(["", "forest"]);
  expect(sum.jobs[0].key).toBe("forest/flora_oak.png");
  expect((await call("/api/upload?folder=..&name=x.png", { method: "POST", body: "x" })).status).toBe(400);
  expect((await call("/api/upload?folder=&name=notes.txt", { method: "POST", body: "x" })).status).toBe(400);
  expect(existsSync(join(root, "x.png"))).toBe(false);

  const img = await call(`/img/${encodeURIComponent("forest/flora_oak.png")}`);
  expect([img.status, img.headers.get("content-type")]).toEqual([200, "image/png"]);
  expect((await call("/img/..%2F..%2Fdata%2Fmeshy-key")).status).toBe(404);

  // A card action that can't happen is a 400 with a reason, not a crash.
  const r = await post("/api/jobs/cancel", { key: "forest/flora_oak.png" });
  expect([r.status, (await r.json()).error]).toEqual([400, "nothing to cancel"]);
  _reset();
});

test("spend guards: confirmed amount, batch limit and balance are checked by the host", async () => {
  const dir = join(root, "Guarded");
  mkdirSync(dir);
  await post("/api/workspace/open", { dir });
  for (const n of ["environ_a.png", "environ_b.png", "item_c.png"]) {
    await call(`/api/upload?folder=&name=${n}`, { method: "POST", body: new Uint8Array([1]) });
  }
  // 30 + 30 + 15 = 75 credits
  const changed = await post("/api/jobs/send", { credits: 60 });
  expect([changed.status, (await changed.json()).error]).toEqual([402, expect.stringContaining("more than the 60 you confirmed")]);

  expect((await (await post("/api/settings", { batchCap: 50 })).json()).batchCap).toBe(50);
  const capped = await post("/api/jobs/send", { credits: 75 });
  expect([capped.status, (await capped.json()).error]).toEqual([402, expect.stringContaining("over your 50-credit batch limit")]);

  // Under the limit: goes through (the fake account has 1000).
  const one = await post("/api/jobs/send", { keys: ["item_c.png"], credits: 15 });
  expect(one.status).toBe(200);
  expect((await one.json()).jobs.find((j: any) => j.key === "item_c.png").state).not.toBe("new");

  await post("/api/settings", { batchCap: 0 });
  const st = await (await call("/api/status")).json();
  expect([st.settings.batchCap, st.settings.confirmSends]).toEqual([0, true]);
  _reset();
});

test("engine sync: refuses a folder inside the workspace", async () => {
  const dir = join(root, "Synced");
  mkdirSync(dir);
  await post("/api/workspace/open", { dir });
  expect((await post("/api/sync", { dir: join(dir, "002_ready"), engine: "unity" })).status).toBe(400);
  const ok = await post("/api/sync", { dir: join(root, "UnityProject", "Assets", "Meshy"), engine: "unity" });
  expect((await ok.json()).sync.engine).toBe("unity");
  expect(existsSync(join(root, "UnityProject", "Assets", "Meshy"))).toBe(true);
  // Picked here, so reopening keeps it; a folder only the workspace's config names waits.
  expect((await (await post("/api/workspace/open", { dir })).status)).toBe(200);
  expect((await (await call("/api/jobs")).json()).sync.engine).toBe("unity");
  await Bun.write(join(dir, "meshy-studio.json"), JSON.stringify({ sync: { dir: join(root, "Elsewhere"), engine: "unity" } }));
  await post("/api/workspace/open", { dir });
  const sum = await (await call("/api/jobs")).json();
  expect([sum.sync, sum.pendingSync.dir]).toEqual([null, join(root, "Elsewhere")]);
  expect((await (await post("/api/sync", { off: true })).json()).sync).toBeNull();
  _reset();
});

test("uploads over 50 MB are refused", async () => {
  const dir = join(root, "Uploads");
  mkdirSync(dir);
  await post("/api/workspace/open", { dir });
  const big = await call("/api/upload?folder=&name=huge.png", { method: "POST", body: new Uint8Array(50 * 1024 * 1024 + 1) });
  expect(big.status).toBe(413);
  expect(existsSync(join(dir, "000_to_be_meshyd", "huge.png"))).toBe(false);
  // No length header: still stopped while reading.
  const stream = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(8 * 1024 * 1024)); } });
  expect((await call("/api/upload?folder=&name=endless.png", { method: "POST", body: stream, duplex: "half" } as RequestInit)).status).toBe(413);
  _reset();
});

test("new routes: steps and concepts go through the spend guards; text cards, library, usage", async () => {
  const dir = join(root, "Routes");
  mkdirSync(dir);
  await post("/api/workspace/open", { dir });
  await post("/api/settings", { batchCap: 300 });

  const t = await post("/api/create/text", { folder: "", name: "char_knight", prompt: "a stout knight" });
  expect((await t.json()).jobs[0]).toMatchObject({ key: "char_knight.prompt.txt", source: "text", prompt: "a stout knight" });
  expect((await post("/api/create/text", { folder: "", name: "char_knight", prompt: "again" })).status).toBe(400);
  expect((await post("/api/create/text", { folder: "../x", name: "a", prompt: "b" })).status).toBe(400);

  // A step on a card that isn't finished is skipped and costs nothing.
  const op = await post("/api/jobs/op", { keys: ["char_knight.prompt.txt"], kind: "remesh", params: {}, credits: 0 });
  expect((await op.json()).skipped).toEqual(["char_knight: The card needs a finished model first."]);
  expect((await post("/api/jobs/op", { keys: [], kind: "explode", params: {} })).status).toBe(400);

  // Concepts: confirmed amount and batch limit are checked.
  const c1 = await post("/api/concepts", { kind: "text-to-image", params: { ai_model: "nano-banana-pro", prompt: "a lamp" }, name: "item_lamp", folder: "", credits: 3 });
  expect([c1.status, (await c1.json()).error]).toEqual([402, expect.stringContaining("more than the 3 you confirmed")]);
  await post("/api/settings", { batchCap: 5 });
  const c2 = await post("/api/concepts", { kind: "text-to-image", params: { ai_model: "nano-banana-pro", prompt: "a lamp" }, name: "item_lamp", folder: "", credits: 9 });
  expect((await c2.json()).error).toContain("over your 5-credit batch limit");
  await post("/api/settings", { batchCap: 300 });
  const c3 = await post("/api/concepts", { kind: "text-to-image", params: { ai_model: "nano-banana", prompt: "a lamp" }, name: "item_lamp", folder: "", credits: 3 });
  expect((await c3.json()).concepts[0]).toMatchObject({ kind: "text-to-image", name: "item_lamp", estimate: 3 });

  expect((await (await call("/api/animations?search=pun")).json()).map((a: any) => a.action_id)).toEqual([42]);
  const u = await call("/api/usage");
  expect([u.status, (await u.json()).error]).toEqual([403, "Usage history comes with Meshy's Studio and Enterprise plans."]);
  _reset();
});

test("the Asset Queue's approvals: only an approved shape is textured; older queue files still load", async () => {
  await post("/api/key", { key: "msy_good" });
  await post("/api/settings", { batchCap: 0 });
  const dir = join(root, "Approvals");
  mkdirSync(dir);
  await post("/api/workspace/open", { dir });

  // The export after #6926: every item with its status and tags. Only what needs a picture is drawn.
  const queue = {
    items: [
      { file: "crate", text: "a crate", status: "approved" },
      { file: "barrel", text: "a barrel", status: "shape", note: "too squat" },
      { file: "lamp", text: "a lamp", status: "picture" },
      { file: "stool", text: "a stool", status: "todo" },
      { file: "vase", text: "a vase", status: "picture", flags: ["badpic"] },
      { file: "bell", text: "a bell", status: "sideways", flags: ["shiny", "blender"] },
    ],
  };
  const loaded = await (await call("/api/pictures/queue", { method: "POST", body: JSON.stringify(queue) })).json();
  expect([loaded.loaded, loaded.test.files.sort()]).toEqual([{ items: 6, dropped: 0 }, ["bell", "stool", "vase"]]);

  for (const n of ["crate.png", "barrel.png"]) await call(`/api/upload?folder=&name=${n}`, { method: "POST", body: PNG });
  await post("/api/jobs/send", { keys: ["crate.png", "barrel.png"] });
  let jobs: any[] = [];
  for (let i = 0; i < 100 && !(jobs.length === 2 && jobs.every((j) => j.state === "done")); i++) {
    await post("/api/jobs/texture", { keys: ["none.png"] }); // a no-op that runs the work loop
    await Bun.sleep(20);
    jobs = (await (await call("/api/jobs")).json()).jobs;
  }
  const card = (k: string) => jobs.find((j) => j.key === k);
  expect([card("crate.png").state, card("barrel.png").state]).toEqual(["done", "done"]);
  // The unapproved shape still goes to Meshy, untextured.
  expect(fake.created.find((c) => c.id === card("barrel.png").taskId).should_texture).toBe(false);
  expect(card("barrel.png").waits).toBe("Waits for the owner to approve the shape on the Asset Queue (too squat).");
  expect(card("crate.png").waits).toBeUndefined();

  const op = await (await post("/api/jobs/op", { keys: ["crate.png", "barrel.png"], kind: "retexture", params: { style: "image" }, credits: 100 })).json();
  expect(op.skipped).toEqual([expect.stringContaining("Waits for the owner to approve the shape")]);
  const kinds = (k: string) => (op.jobs.find((j: any) => j.key === k).ops ?? []).map((o: any) => o.kind);
  expect([kinds("crate.png"), kinds("barrel.png")]).toEqual([["retexture"], []]);

  // An older file (the bare list, no status): it loads, and a shape it doesn't hold back works as before.
  const old = await (await call("/api/pictures/queue", { method: "POST", body: JSON.stringify([{ file: "stool", text: "a stool" }]) })).json();
  expect([old.loaded, old.test.files]).toEqual([{ items: 1, dropped: 0 }, ["stool"]]);
  const again = await (await post("/api/jobs/op", { keys: ["barrel.png"], kind: "remesh", params: {}, credits: 100 })).json();
  expect([again.skipped, again.jobs.find((j: any) => j.key === "barrel.png").waits]).toEqual([[], undefined]);
  _reset();
});
