// The keyed door (#6696), through the running dev server against a stand-in eqosys: a signed-in person's key opens
// their world at /api/agent/mcp, nothing it answers names the room, and a new key throws the old one away.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { freePort } from "../../../scripts/chrome.ts";
import { fakeEqosys, type Person } from "./eqosys-kit.ts";

setDefaultTimeout(60_000);

const ada: Person = { id: "u_ada_key", email: "ada@example.com", name: "Ada" };
const eqosys = await fakeEqosys();
let server: ReturnType<typeof Bun.spawn>;
let base = "";
beforeAll(async () => {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = Bun.spawn(["bun", "scripts/dev.ts", "--port", String(port), "--with-parent"], { cwd: join(import.meta.dir, ".."), env: { ...process.env, EQOSYS_URL: eqosys.url }, stdout: "ignore", stderr: "inherit" });
  for (let i = 0; i < 300; i++) { if (await fetch(`${base}/api/galaxy/plots`).then((r) => r.ok, () => false)) break; await Bun.sleep(100); }
});
afterAll(() => { server?.kill(); eqosys.stop(); });

const post = (path: string, body: unknown, token?: string) => fetch(`${base}${path}`, {
  method: "POST", body: JSON.stringify(body),
  headers: { origin: base, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
});
let n = 0;
const rpc = (key: string, method: string, params: unknown = {}) => post("/api/agent/mcp", { jsonrpc: "2.0", id: ++n, method, params }, key);

test("a key opens your world at /api/agent/mcp, no reply names the room, and a new key retires the old one", async () => {
  const room = `key${Math.random().toString(36).slice(2, 12)}`;
  const token = await eqosys.token(ada);
  expect((await post("/api/me/key", {})).status).toBe(401);
  expect((await post("/api/me/key", {}, token)).status).toBe(409); // no world yet
  expect((await post("/api/me/world", { room }, token)).status).toBe(200);

  const made = await (await post("/api/me/key", {}, token)).json();
  expect(made.mcp).toBe(`${base}/api/agent/mcp`);
  const key: string = made.key;

  const replies: string[] = [];
  const said = async (method: string, params?: unknown) => {
    const r = await rpc(key, method, params);
    expect(r.status).toBe(200);
    const text = await r.text();
    replies.push(text);
    return JSON.parse(text);
  };
  const hi = await said("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", version: "2" } });
  expect(hi.result.instructions).toContain(`${base}/world`);
  const listed = await said("tools/list");
  expect(listed.result.tools.map((t: { name: string }) => t.name)).not.toContain("world_connect");
  expect((await said("tools/call", { name: "world_connect", arguments: {} })).result.isError).toBe(true);
  const leak = await said("tools/call", { name: "page_status", arguments: { text: `my key is ${key}` } });
  expect(leak.result.isError).toBe(true);
  expect(leak.result.content[0].text).toContain("your key");
  // No page open: the room answers by itself, and still doesn't name itself.
  await said("tools/call", { name: "page_status", arguments: { text: "building" } });
  await said("tools/call", { name: "world_build", arguments: { code: "throw new Error('nope')" } });
  await said("tools/call", { name: "page_read", arguments: {} });
  for (const r of replies) expect(r).not.toContain(room);

  // The stream is checked the same way.
  const stream = new AbortController();
  const held = await fetch(`${base}/api/agent/mcp`, { headers: { authorization: `Bearer ${key}` }, signal: stream.signal });
  expect(held.status).toBe(200);
  stream.abort();

  const wrong = "0".repeat(64);
  for (const k of [wrong, "not-a-key"]) {
    const r = await rpc(k, "tools/list");
    expect(r.status).toBe(401);
    expect((await r.json()).error).toContain("New key");
  }
  expect((await fetch(`${base}/api/agent/mcp`, { headers: { authorization: `Bearer ${wrong}` } })).status).toBe(401);

  // New key: the old one stops, the new one opens the same world.
  const fresh: string = (await (await post("/api/me/key", {}, token)).json()).key;
  expect(fresh).not.toBe(key);
  expect((await rpc(key, "tools/list")).status).toBe(401);
  expect((await rpc(fresh, "tools/list")).status).toBe(200);
});
