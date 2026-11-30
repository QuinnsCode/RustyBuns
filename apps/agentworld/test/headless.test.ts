// A room with no page open, through the real relay and home: a bot builds with curl and it is saved, a page that opens
// later hears the agent that came first and gets the world built without it, every tool answers over HTTP and MCP, and
// one room can't spend everyone's storage.
import { describe, expect, test } from "bun:test";
import { check, field } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { Budget, roomSpend } from "../src/budget.ts";
import { memoryBucket } from "../src/files.ts";
import { memoryKv } from "../src/galaxy.ts";
import { Home, UNCHECKED } from "../src/home.ts";
import { Page, starter } from "../src/page.ts";
import { linksFor, Relay } from "../src/relay.ts";
import { Saved } from "../src/saved.ts";
import { Built, Hello, HEARD_MS } from "../src/tools.ts";

const links = linksFor("http://localhost:4799", "testroom0001");

function room() {
  const kv = memoryKv(), saved = new Saved(kv), budget = new Budget(memoryKv());
  let now = Date.now();
  const home = new Home(kv, saved, "testroom0001", { bucket: memoryBucket(), repos: null, spend: roomSpend(kv, budget.spend, "r:models") }, () => now);
  const relay = new Relay(() => null, 100, home);
  const post = (path: string, body: string) => relay.http(new Request(`${links.api}${path}`, { method: "POST", body }), path, links);
  const tool = async (name: string, args: object = {}) => (await post(`/tools/${name}`, JSON.stringify(args))).json() as Promise<Record<string, unknown>>;
  const mcp = async (method: string, params?: object, all = false) => (await relay.mcp({ jsonrpc: "2.0", id: 1, method, params }, links, all)).json();
  /** What a page socket opening now is sent. */
  const opening = async () => { const got: unknown[] = []; await relay.greet((f) => got.push(parseJson(f))); return got; };
  return { kv, saved, relay, post, tool, mcp, opening, wait: (ms: number) => { now += ms; } };
}

describe("with no page open", () => {
  test("a bot's curl build is saved to the world, says nothing ran it, and one undo takes it back", async () => {
    const r = room();
    expect(await (await r.post("/build", "// a bot's night city")).text()).toBe(`ok\nnote: ${UNCHECKED}\n`);
    expect((await r.saved.read())?.files["world.js"]).toBe("// a bot's night city");
    expect(await r.tool("world_edit", { find: "night", replace: "rainy" })).toMatchObject({ ok: true, errors: [], note: UNCHECKED });
    expect(await r.tool("page_read_file", { path: "world.js" })).toMatchObject({ text: "// a bot's rainy city" });
    expect((await r.tool("page_read")).said).toEqual([UNCHECKED]);
    expect(await r.tool("page_undo")).toMatchObject({ ok: true });
    expect((await r.saved.read())?.files["world.js"]).toBe("// a bot's night city");
  });

  test("a page that opens afterwards is given the world that was built, until it saves it", async () => {
    const r = room();
    expect(await r.opening()).toEqual([]);
    await r.post("/build", "// built while you slept");
    const built = (await r.opening()).map((f) => check(Built, f)).find(Boolean);
    expect(field(field(built?.page, "files"), "world.js")).toBe("// built while you slept");
    const save = await r.saved.http(new Request(`${links.api}/world`, { method: "PUT", headers: { origin: "http://localhost:4799" }, body: JSON.stringify(starter satisfies Page) }));
    expect(save.status).toBe(200);
    expect((await r.opening()).filter((f) => check(Built, f))).toEqual([]);
  });

  test("a change that can't be made says why and saves nothing", async () => {
    const r = room();
    expect(await r.tool("world_edit", { find: "no such text", replace: "x" })).toMatchObject({ ok: false });
    expect(await r.saved.read()).toBeNull();
  });
});

describe("an agent that started before the page", () => {
  test("is remembered: the page that opens hears who and how long ago", async () => {
    const r = room();
    await r.mcp("initialize", { clientInfo: { name: "claude-code" } });
    const first = check(Hello, (await r.opening())[0]);
    expect(first).toMatchObject({ agent: "Claude Code" });
    expect(first!.ago).toBeLessThan(HEARD_MS);
    // A ping is hearing it again, still by name.
    r.wait(1000);
    await r.mcp("ping");
    expect(check(Hello, (await r.opening())[0])).toMatchObject({ agent: "Claude Code" });
  });
});

test("every action answers over HTTP, and over MCP on the full list: models and how to connect too", async () => {
  const r = room();
  const names = (await r.mcp("tools/list", undefined, true)).result.tools.map((t: { name: string }) => t.name);
  expect(names).toEqual(["world_build", "world_edit", "page_read", "page_read_file", "page_write_file", "page_edit_file", "page_set_backdrop", "page_undo", "page_reset", "page_status", "world_files", "world_upload", "world_connect"]);
  const glb = btoa("glTF-a-little-model");
  expect(await r.tool("world_upload", { name: "hero.glb", data: glb })).toMatchObject({ ok: true, name: "hero.glb" });
  expect(await r.tool("world_files")).toMatchObject({ files: ["hero.glb"] });
  expect(await r.tool("world_upload", { name: "hero.glb", data: "" })).toMatchObject({ ok: true });
  expect(await r.tool("world_connect")).toMatchObject({ mcp: links.mcp, add: { Codex: `codex mcp add agentworld --url ${links.mcp}` } });
});

test("one room's share of a day is its own, so it can't spend everyone's", async () => {
  const all = new Budget(memoryKv());
  const spend = roomSpend(memoryKv(), all.spend, "r:day", 20_000);
  expect(await spend(10_000)).toBeNull();
  expect(await spend(10_000)).toContain("this world has stored all it may today");
  expect(await roomSpend(memoryKv(), all.spend, "r:day", 20_000)(10_000)).toBeNull();
});
