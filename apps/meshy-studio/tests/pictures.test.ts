// The Pictures step, end to end through the host against a fake Gemini Batch API:
// key, queue, price and confirm, submit, poll, <file>.png to check, a miss, a redo on top,
// then the Asset Queue's export file, whose prefaces and style line reach every prompt.
import { test, expect, beforeAll, afterAll } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import host, { _reset } from "../desktop/host.ts";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64");
const root = mkdtempSync(join(tmpdir(), "meshy-pictures-"));
const ctx = { env: {}, dataDir: join(root, "data"), identity: {}, reporter: { breadcrumb() {}, report() {}, escaped() {} } } as any;
const call = async (path: string, init?: RequestInit) => (await host.fetch(new Request(`http://local${path}`, init), ctx))!;
const post = (path: string, body: unknown) => call(path, { method: "POST", body: JSON.stringify(body) });

const batches: { body: any; polls: number }[] = [];
let server: ReturnType<typeof Bun.serve>;

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      if (req.headers.get("x-goog-api-key") !== "AIza_good") return Response.json({ error: { code: 400, message: "API key not valid. Please pass a valid API key." } }, { status: 400 });
      if (url.pathname === "/v1beta/models/gemini-nano-banana-2.1") return Response.json({ name: "models/gemini-nano-banana-2.1" });
      if (url.pathname === "/v1beta/models/gemini-nano-banana-2.1:batchGenerateContent" && req.method === "POST") {
        batches.push({ body: await req.json(), polls: 0 });
        return Response.json({ name: `batches/b${batches.length}`, metadata: { state: "JOB_STATE_PENDING" } });
      }
      const m = url.pathname.match(/^\/v1beta\/batches\/b(\d+)$/);
      const b = m && batches[Number(m[1]) - 1];
      if (!b) return Response.json({ error: { message: "not found" } }, { status: 404 });
      if (++b.polls < 2) return Response.json({ name: `batches/b${m[1]}`, state: "JOB_STATE_RUNNING" });
      const reqs: any[] = b.body.batch.input_config.requests.requests;
      // Every answer is a picture, except the third, which Gemini blocks.
      const inlinedResponses = reqs.map((r, i) => i === 2
        ? { response: { promptFeedback: { blockReason: "OTHER" } } }
        : { response: { candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: PNG } }] } }] } });
      return Response.json({ name: `batches/b${m[1]}`, state: "JOB_STATE_SUCCEEDED", dest: { inlinedResponses } });
    },
  });
  process.env.GEMINI_API_BASE = `http://localhost:${server.port}/v1beta`;
  delete process.env.GEMINI_API_KEY;
  mkdirSync(ctx.dataDir, { recursive: true });
  _reset();
});
afterAll(() => { _reset(); server.stop(true); delete process.env.GEMINI_API_BASE; rmSync(root, { recursive: true, force: true }); });

test("pictures: a test batch is priced, confirmed, sent, polled and saved as <file>.png to check; a redo goes on top", async () => {
  // The key: a bad one refused, a good one saved user-only and never shown.
  expect((await post("/api/gemini-key", { key: "AIza_bad" })).status).toBe(401);
  expect(existsSync(join(ctx.dataDir, "gemini-key"))).toBe(false);
  expect((await post("/api/gemini-key", { key: "AIza_good" })).status).toBe(200);
  expect(statSync(join(ctx.dataDir, "gemini-key")).mode & 0o777).toBe(0o600);
  const st = await (await call("/api/status")).json();
  expect([st.hasGeminiKey, JSON.stringify(st).includes("AIza")]).toEqual([true, false]);

  // A workspace with one picture made by hand already.
  const dir = join(root, "Game");
  mkdirSync(join(dir, "000_to_be_meshyd", "props"), { recursive: true });
  writeFileSync(join(dir, "000_to_be_meshyd", "props", "hand_made.png"), "x");
  expect((await post("/api/workspace/open", { dir })).status).toBe(200);

  const queue = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: i, file: `hero_${i}`, text: `hero number ${i}`, kind: i % 2 ? "npc" : "boss", realm: "forest", see: i < 2 ? 1 : 0 })),
    ...Array.from({ length: 21 }, (_, i) => ({ id: 10 + i, file: `prop_${i}.png`, text: `a crate, style ${i}`, realm: i % 3 ? "cave" : "town" })),
    { id: 99, file: "hand_made", text: "made by hand" },
    { id: 100, file: "../escape", text: "never" },
    { id: 101, nofile: true },
  ];
  const loaded = await (await call("/api/pictures/queue", { method: "POST", body: JSON.stringify(queue) })).json();
  expect(loaded.loaded).toEqual({ items: 30, dropped: 2 });
  expect([loaded.test.label, loaded.full.count]).toEqual(["20 pictures, $0.34", 29]);

  // Nothing goes without a confirmed price, or for less than it costs.
  expect((await post("/api/pictures/send", { test: true })).status).toBe(402);
  expect((await post("/api/pictures/send", { test: true, dollars: 0.2 })).status).toBe(400);
  expect(batches.length).toBe(0);

  const sent = await (await post("/api/pictures/send", { test: true, dollars: 0.34 })).json();
  expect(sent.sent.count).toBe(20);
  const reqs: any[] = batches[0].body.batch.input_config.requests.requests;
  const keys = reqs.map((r) => r.metadata.key);
  expect(keys.length).toBe(20);
  expect(keys).not.toContain("hand_made");
  expect(keys.slice(0, 2)).toEqual(["hero_0", "hero_1"]); // the `see` items lead
  expect(keys.some((k) => k.startsWith("prop_"))).toBe(true);
  const heroPrompt = reqs[0].request.contents[0].parts[0].text, propPrompt = reqs.find((r) => r.metadata.key.startsWith("prop_")).request.contents[0].parts[0].text;
  expect(heroPrompt.startsWith("This will be a white background, full-body, front-facing view")).toBe(true);
  expect(propPrompt.startsWith("This will be a white background isometric view")).toBe(true);
  expect((await post("/api/pictures/send", { test: true, dollars: 1 })).status).toBe(400); // one batch at a time

  // First poll: still running. Second: back, saved by name, the blocked one a miss.
  expect((await (await call("/api/pictures")).json()).batch.name).toBe("batches/b1");
  const back = await (await call("/api/pictures")).json();
  expect(back.batch).toBeNull();
  const check = join(dir, "000_pictures_to_check");
  for (const k of keys.filter((_, i) => i !== 2)) expect(readFileSync(join(check, `${k}.png`)).toString("base64")).toBe(PNG);
  expect(existsSync(join(check, `${keys[2]}.png`))).toBe(false);
  expect(back.misses).toEqual([{ file: keys[2], why: "no picture (OTHER)" }]);
  expect(back.made).toBe(20); // 19 drawn + 1 by hand
  expect(existsSync(join(dir, "000_to_be_meshyd", `${keys[0]}.png`))).toBe(false); // never straight into 000

  // A redo with a new prompt and an example goes to the top of the next batch; the miss comes along.
  const redo = await post("/api/pictures/redo", { file: keys[5], prompt: "a taller crate", example: { name: "ref.jpg", data: PNG } });
  const plan = (await redo.json()).test;
  expect(plan.files[0]).toBe(keys[5]);
  expect(plan.files).toContain(keys[2]);
  expect(existsSync(join(check, `${keys[5]}.miss.png`))).toBe(true);
  await post("/api/pictures/send", { test: true, dollars: plan.dollars });
  const first = batches[1].body.batch.input_config.requests.requests[0];
  expect([first.metadata.key, first.request.contents[0].parts[0].text.endsWith("a taller crate"), first.request.contents[0].parts[1].inlineData.mimeType])
    .toEqual([keys[5], true, "image/jpeg"]);

  // The Asset Queue's export file: its prefaces and style line replace the panel's and wrap every prompt.
  await call("/api/pictures"); await call("/api/pictures"); // the redo batch comes back
  const exported = {
    prefaces: { props: "Props on white.", character: "One character on white." }, suffix: "Soft clay style.",
    items: [{ id: 1, file: "lamp", text: "a brass lamp", realm: "town" }, { id: 2, file: "elf", text: "an elf", kind: "npc", see: 1 }],
  };
  const fromFile = await (await call("/api/pictures/queue", { method: "POST", body: JSON.stringify(exported) })).json();
  expect([fromFile.loaded, fromFile.prefaces, fromFile.suffix, fromFile.test.files.sort()])
    .toEqual([{ items: 2, dropped: 0 }, exported.prefaces, "Soft clay style.", ["elf", "lamp"]]);
  await post("/api/pictures/send", { test: true, dollars: fromFile.test.dollars });
  const prompts = Object.fromEntries(batches[2].body.batch.input_config.requests.requests.map((r: any) => [r.metadata.key, r.request.contents[0].parts[0].text]));
  expect(prompts).toEqual({ elf: "One character on white.\n\nan elf\n\nSoft clay style.", lamp: "Props on white.\n\na brass lamp\n\nSoft clay style." });
});
