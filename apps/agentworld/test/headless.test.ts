// A room with no page open, through the real relay and home: a bot builds with curl and it is saved, a page that opens
// later hears the agent that came first and gets the world built without it, every tool answers over HTTP and MCP, and
// one room can't spend everyone's storage.
import { describe, expect, test } from "bun:test";
import { check, field } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { Effect } from "effect";
import { Budget, roomSpend } from "../src/budget.ts";
import { connectCheck, type Get } from "../src/connect.ts";
import { memoryBucket } from "../src/files.ts";
import { memoryKv } from "../src/galaxy.ts";
import { Home, UNCHECKED } from "../src/home.ts";
import { Page, starter } from "../src/page.ts";
import { linksFor, Relay } from "../src/relay.ts";
import { agentStream } from "../src/stream.ts";
import { Saved } from "../src/saved.ts";
import { ACTIVE_MS, Built, Bye, Hello, STALE_MS } from "../src/tools.ts";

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

  test("a new MCP session is told how to read the world someone else built, and reads it", async () => {
    const r = room();
    await r.post("/build", "// the first session's harbour");
    await r.mcp("initialize", { clientInfo: { name: "codex-mcp-client" } });
    const listed = (await r.mcp("tools/list")).result.tools.map((t: { name: string }) => t.name);
    expect(listed).toContain("page_read_file");
    const read = await r.mcp("tools/call", { name: "page_read_file", arguments: { path: "world.js" } });
    expect(JSON.parse(read.result.content[0].text)).toMatchObject({ text: "// the first session's harbour" });
  });

  test("a page that opens afterwards is given the world that was built, once", async () => {
    const r = room();
    const builtIn = async () => field(field((await r.opening()).map((f) => check(Built, f)).find(Boolean)?.page, "files"), "world.js");
    expect(await r.opening()).toEqual([]);
    await r.post("/build", "// built while you slept");
    expect(await builtIn()).toBe("// built while you slept");
    // The page's socket opens again before it has saved (a reload, a dropped socket): it has that world, and what the
    // agent wrote on it since. Handed the build again, the page would lose those writes (#7144).
    expect(await builtIn()).toBeUndefined();
    const save = await r.saved.http(new Request(`${links.api}/world`, { method: "PUT", headers: { origin: "http://localhost:4799" }, body: JSON.stringify(starter satisfies Page) }));
    expect(save.status).toBe(200);
    expect(await builtIn()).toBeUndefined();
    // A build made with no page open after that is handed to the next page.
    await r.post("/build", "// and again");
    expect(await builtIn()).toBe("// and again");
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
    expect(first!.ago).toBeLessThan(ACTIVE_MS);
    // A ping is hearing it again, still by name.
    r.wait(1000);
    await r.mcp("ping");
    expect(check(Hello, (await r.opening())[0])).toMatchObject({ agent: "Claude Code" });
  });
});

describe("an agent's MCP stream", () => {
  /** A room whose object can be put to sleep: a new Relay on the same storage, as the Durable Object wakes. */
  function held() {
    const frames: unknown[] = [], kv = memoryKv();
    let now = Date.now();
    const wake = () => new Relay(() => (f) => { frames.push(parseJson(f)); }, 100, new Home(kv, new Saved(kv), "testroom0001", null, () => now));
    let relay = wake();
    const get = async () => {
      const quit = new AbortController();
      const res = await agentStream(new Request(`${links.api}/mcp`, { signal: quit.signal }),
        (id, open) => (open ? relay.hold(id) : relay.release(id)), () => {}, { ping: 5, check: 20 });
      return { quit, res };
    };
    const opening = async () => { const got: unknown[] = []; await relay.greet((f) => got.push(parseJson(f))); return got.map((f) => check(Hello, f)); };
    return { frames, get, opening, relay: () => relay, sleep: () => { relay = wake(); }, wait: (ms: number) => { now += ms; } };
  }
  const byes = (frames: unknown[]) => frames.filter((f) => check(Bye, f)).length;

  test("says the agent is here while open, through the room sleeping, and that it has gone when it closes", async () => {
    const r = held();
    const init = await r.relay().mcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { clientInfo: { name: "claude-code" } } }, links);
    expect(init.headers.get("Mcp-Session-Id")).toBeTruthy();
    const first = await r.get(), second = await r.get();
    expect(first.res.headers.get("content-type")).toBe("text/event-stream");
    expect(new TextDecoder().decode((await first.res.body!.getReader().read()).value)).toBe(": ping\n\n");

    r.sleep();
    expect((await r.opening())[0]).toMatchObject({ agent: "Claude Code", live: true });
    // It checks in by itself.
    const sent = r.frames.length;
    await Bun.sleep(50);
    expect(r.frames.length).toBeGreaterThan(sent);

    // One of two closing says nothing; the last one says bye, and a page opening later isn't told it is here.
    first.quit.abort();
    await Bun.sleep(10);
    expect(byes(r.frames)).toBe(0);
    second.quit.abort();
    await Bun.sleep(10);
    expect(byes(r.frames)).toBe(1);
    expect(await r.opening()).toEqual([]);
  });

  test("that never said it closed stops counting after a while", async () => {
    const r = held();
    await r.relay().hold("lost");
    r.wait(STALE_MS - 1000);
    expect((await r.opening())[0]).toMatchObject({ live: true });
    r.wait(2000);
    expect((await r.opening())[0]).toMatchObject({ live: false });
  });
});

test("every action answers over HTTP, and over MCP on the full list, how to connect too; the unlisted file tools by name", async () => {
  const r = room();
  const names = (await r.mcp("tools/list", undefined, true)).result.tools.map((t: { name: string }) => t.name);
  expect(names).toEqual(["world_build", "world_edit", "page_read", "page_read_file", "page_write_file", "page_edit_file", "page_set_backdrop", "page_undo", "page_reset", "page_status", "world_connect"]);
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

describe("the connect check", () => {
  test("says whether Claude came since the Copy; a room that answers wrong is out of reach", async () => {
    const r = room();
    // The page's fetch, sent to this room's relay.
    const get: Get = (url) => r.relay.http(new Request(new URL(url, "http://localhost:4799")), "/check", links);
    const ask = (within: number) => Effect.runPromise(connectCheck("testroom0001", within, get));
    expect(await ask(60_000)).toBe("line");
    await r.mcp("initialize", { clientInfo: { name: "claude-code" } });
    expect(await ask(60_000)).toBe("ok");
    const wrong: Get = async () => new Response(JSON.stringify({ heard: "soon" }));
    expect(await Effect.runPromise(connectCheck("testroom0001", 60_000, wrong))).toBe("room");
  });
});
