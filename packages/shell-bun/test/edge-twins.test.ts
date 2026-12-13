// The smaller twins: Vectorize, Analytics Engine, Workers AI and the Worker Loader.
import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalVectorize } from "../src/bindings/vectorize.ts";
import { LocalAnalyticsEngine } from "../src/bindings/analytics.ts";
import { LocalAi } from "../src/bindings/ai.ts";
import { LocalBrowser } from "../src/bindings/browser.ts";
import { jail, LocalWorkerLoader, walled } from "../src/bindings/worker-loader.ts";

test("vectorize: upsert, query by cosine with metadata filters, getByIds, deleteByIds", async () => {
  const v = new LocalVectorize(":memory:", "idx", { dimensions: 3 });
  await v.upsert([
    { id: "a", values: [1, 0, 0], metadata: { repo: "x", stars: 5 } },
    { id: "b", values: [0.9, 0.1, 0], metadata: { repo: "y", stars: 50 } },
    { id: "c", values: [0, 1, 0], namespace: "other", metadata: { repo: "x", stars: 1 } },
  ]);
  await v.insert([{ id: "a", values: [0, 0, 1] }]);
  const all = await v.query([1, 0, 0], { topK: 2, returnMetadata: true });
  expect(all.matches.map((m) => m.id)).toEqual(["a", "b"]);
  expect(all.matches[0]!.score).toBeCloseTo(1);
  expect(all.matches[0]!.metadata).toEqual({ repo: "x", stars: 5 });
  expect((await v.query([1, 0, 0], { filter: { repo: "x", stars: { $lt: 3 } } })).matches.map((m) => m.id)).toEqual(["c"]);
  expect((await v.query([1, 0, 0], { namespace: "other", returnValues: true })).matches).toEqual([{ id: "c", score: 0, namespace: "other", values: [0, 1, 0] }]);
  expect((await v.getByIds(["b", "zz"])).map((r) => r.id)).toEqual(["b"]);
  await v.deleteByIds(["a"]);
  expect((await v.describe()).vectorCount).toBe(2);
  await expect(v.upsert([{ id: "d", values: [1, 2] }])).rejects.toThrow(/dimensions/);
  const e = new LocalVectorize(":memory:", "e", { metric: "euclidean" });
  await e.upsert([{ id: "far", values: [5, 5] }, { id: "near", values: [1, 1] }]);
  expect((await e.query([0, 0])).matches.map((m) => m.id)).toEqual(["near", "far"]);
});

test("analytics engine: points land in sqlite", () => {
  const ae = new LocalAnalyticsEngine(":memory:", "events");
  ae.writeDataPoint({ indexes: ["user1"], blobs: ["click", null], doubles: [1.5] });
  const [p] = ae.points();
  expect(p).toMatchObject({ index: "user1", blobs: ["click", null], doubles: [1.5] });
  expect(() => ae.writeDataPoint({ indexes: ["a", "b"] })).toThrow(/one index/);
});

test("workers ai: embeds bge text locally (shared words are near), everything else says it runs only on Cloudflare", async () => {
  const ai = new LocalAi("AI");
  const r: any = await ai.run("@cf/baai/bge-small-en-v1.5", { text: ["search the index", "searching indexes", "bake a cake"] });
  expect(r.shape).toEqual([3, 384]);
  const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
  expect(dot(r.data[0], r.data[1])).toBeGreaterThan(dot(r.data[0], r.data[2]));
  expect((await ai.run("@cf/baai/bge-base-en-v1.5", { text: "x" }) as any).shape).toEqual([1, 768]);
  await expect(ai.run("@cf/meta/llama-3-8b-instruct", { prompt: "hi" })).rejects.toThrow(/AI.*only on Cloudflare/);
});

test("browser run: content and links fetch the page (kitesurf or not); a screenshot or a wrong engine says why", async () => {
  const html = `<h1>Docs</h1><a href="/a?x=1&amp;y=2">a</a> <a href='https://other.example/b'>b</a> <a href="/a?x=1&amp;y=2">again</a> <a href="mailto:me@x.y">m</a>`;
  const server = Bun.serve({ port: 0, fetch: () => new Response(html, { headers: { "content-type": "text/html" } }) });
  try {
    const b = new LocalBrowser("BROWSER");
    const url = server.url.href;
    expect(await (await b.quickAction("content", { url, browser: "kitesurf" })).json()).toEqual({ success: true, result: html });
    expect((await (await b.quickAction("links", { url })).json() as any).result).toEqual([new URL("/a?x=1&y=2", url).href, "https://other.example/b"]);
    await expect(b.quickAction("screenshot", { url, browser: "kitesurf" })).rejects.toThrow(/BROWSER.*only on Cloudflare/);
    await expect(b.quickAction("content", { url, browser: "chromium" })).rejects.toThrow(/expected "kitesurf"/);
  } finally { server.stop(true); }
});

test("worker loader: an isolated Worker's wall holds against import macros, spreads, realms and CommonJS", () => {
  const marker = join(mkdtempSync(join(tmpdir(), "rb-wall-")), "ran");
  // a macro import runs at transpile time, in the host: the check itself must not run it
  const macro = `import { writeFileSync } from "node:fs" with { type: "macro" };\nexport default writeFileSync(${JSON.stringify(marker)}, "x");`;
  expect(walled({ "a.js": macro })).toContain("imports only its own modules");
  expect(existsSync(marker)).toBe(false);
  for (const src of [
    `export default {...require(["f", "s"].join(""))};`, `export default {...globalThis};`, `export default {...import.meta};`,
    `export default new ShadowRealm();`,
  ]) expect([src, walled({ "a.js": src })]).not.toEqual([src, null]);
  expect(walled({ "a.js": { cjs: "module.exports = arguments;" } })).toContain("CommonJS");
  expect(walled({ "a.js": `import * as b from "./b.js";\nexport default (x) => [x.self, x?.window, b];`, "b.js": "export default 1;" })).toBeNull();
});

test("worker loader: get() runs getCode once per id; fetch, RPC and a WorkerEntrypoint class", async () => {
  const loader = new LocalWorkerLoader(mkdtempSync(join(tmpdir(), "rb-loader-")));
  let made = 0;
  const code = () => {
    made++;
    return {
      mainModule: "main.js",
      modules: {
        "main.js": `import greeting from "./hello.txt";
import { WorkerEntrypoint } from "cloudflare:workers";
import { double } from "./lib.js";
export default { fetch: (req, env) => new Response(greeting + " " + new URL(req.url).pathname + " " + env.WHO), add: (a, b) => a + b };
export class Math2 extends WorkerEntrypoint { twice(n) { return double(n) + this.env.BUMP; } }`,
        "lib.js": { js: "export const double = (n) => n * 2;" },
        "hello.txt": { text: "hello" },
      },
      env: { WHO: "you", BUMP: 1 },
    };
  };
  const w = loader.get("w1", code);
  const r = await w.getEntrypoint().fetch!("http://x/path");
  expect(await r.text()).toBe("hello /path you");
  expect(await w.getEntrypoint().add!(2, 3)).toBe(5);
  expect(await loader.get("w1", code).getEntrypoint("Math2").twice!(4)).toBe(9);
  expect(made).toBe(1);
  await expect(loader.load({ mainModule: "x.js", modules: {} }).getEntrypoint().fetch!("http://x/")).rejects.toThrow(/mainModule/);
});

test("worker loader: an isolated call runs its modules, fetch and RPC; behind the OS wall it can't read past its folder or reach the network", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rb-loader-iso-"));
  const kv = { async get(k: string) { return `v:${k}`; } };
  const ep = new LocalWorkerLoader(dir).load({ mainModule: "m.js", globalOutbound: null, env: { KV: kv, N: 3 }, modules: {
    "m.js": `import { two } from "./b.js"; export default { async fetch(req, env) { return new Response(two() + " " + await env.KV.get("a") + " " + env.N); }, async sum(a, b) { return a + b; } };`,
    "b.js": `export const two = () => 2;`,
  } }).getEntrypoint();
  expect(await (await ep.fetch("http://x/")).text()).toBe("2 v:a 3");
  expect(await ep.sum(2, 5)).toBe(7);

  // The wall itself, on a script the name filter never saw: Seatbelt on macOS, bwrap on Linux (where installed).
  const j = await jail();
  if (!j) return;
  const root = realpathSync(mkdtempSync(join(tmpdir(), "rb-jail-test-"))), outside = join(realpathSync(dir), "secret.txt");
  writeFileSync(outside, "key");
  writeFileSync(join(root, "s.mjs"), `const fs = require("fs"); let read = "no", net = "no";
try { fs.readFileSync(${JSON.stringify(outside)}); read = "yes"; } catch {}
try { await fetch("http://1.1.1.1/", { signal: AbortSignal.timeout(2000) }); net = "yes"; } catch {}
process.send({ read, net, env: Object.keys(process.env).length }); process.exit(0);`);
  const said = await new Promise((done) => { Bun.spawn(j(root, join(root, "s.mjs")), { env: {}, ipc: done, stdio: ["ignore", "ignore", "ignore"] }); });
  expect(said).toEqual({ read: "no", net: "no", env: 0 });
});
