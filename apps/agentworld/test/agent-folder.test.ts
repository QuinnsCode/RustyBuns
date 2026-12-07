// The agent folder (#6754), through the running dev server and its local Artifacts against a stand-in eqosys: a
// signed-in person gets a clone link, `git clone`s it, and the key its .mcp.json carries opens their world at
// /api/agent/mcp without any reply naming the room. New key: the old key gets 401 and the old clone can't pull until
// it is pointed at the new link. The folder holds text files only, the ones we name, and nothing else.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeEqosys, type Person } from "./eqosys-kit.ts";

setDefaultTimeout(60_000); // slow: boots the dev server and runs real git clone/pull over HTTP

const ada: Person = { id: "u_ada_folder", email: "ada@example.com", name: "Ada" };
const eqosys = await fakeEqosys();
const scratch = mkdtempSync(join(tmpdir(), "agentworld-folder-"));
let server: ReturnType<typeof Bun.spawn<"ignore", "pipe", "inherit">>;
let base = "";
beforeAll(async () => {
  // The dev server prints its URL once it listens: wait for that line, not a poll.
  server = Bun.spawn(["bun", "scripts/dev.ts", "--port", "0", "--with-parent"], { cwd: join(import.meta.dir, ".."), env: { ...process.env, EQOSYS_URL: eqosys.url }, stdout: "pipe", stderr: "inherit", stdin: "ignore" });
  const out = server.stdout.getReader();
  for (let text = ""; !base;) {
    const { value, done } = await out.read();
    if (done) throw new Error(`the dev server stopped: ${text}`);
    text += new TextDecoder().decode(value);
    base = text.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0] ?? "";
  }
});
afterAll(() => { server?.kill(); eqosys.stop(); rmSync(scratch, { recursive: true, force: true }); });

const post = (path: string, body: unknown, token?: string) => fetch(`${base}${path}`, {
  method: "POST", body: JSON.stringify(body),
  headers: { origin: base, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
});
let n = 0;
const rpc = (header: string, method: string, params: unknown = {}) => fetch(`${base}/api/agent/mcp`, {
  method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }), headers: { "content-type": "application/json", authorization: header },
});
const git = (args: string[], cwd = scratch) => {
  const r = Bun.spawnSync(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  return { ok: r.exitCode === 0, out: r.stdout.toString() };
};
/** What the folder's .mcp.json says to send. */
const mcpOf = async (dir: string) => {
  const c = JSON.parse(await Bun.file(join(dir, ".mcp.json")).text());
  return c.mcpServers.agentworld as { type: string; url: string; headers: { Authorization: string } };
};

const FILES = [".agents/mcp_config.json", ".codex/config.toml", ".cursor/mcp.json", ".gemini/settings.json", ".mcp.json", "AGENTS.md", "CLAUDE.md", "kit.txt", "opencode.json"];

test("clone your agent folder, its key connects your world and names no room; New key retires the old one", async () => {
  const room = `fold${Math.random().toString(36).slice(2, 12)}`;
  const token = await eqosys.token(ada);
  expect((await post("/api/me/folder", {})).status).toBe(401);
  expect((await post("/api/me/folder", {}, token)).status).toBe(409); // no world yet
  expect((await post("/api/me/world", { room }, token)).status).toBe(200);

  const got = await (await post("/api/me/folder", {}, token)).json();
  expect(got.mcp).toBe(`${base}/api/agent/mcp`);
  // Asked again, the same folder.
  expect((await (await post("/api/me/folder", {}, token)).json()).clone).toBe(got.clone);

  expect(git(["clone", got.clone, "my-world"]).ok).toBe(true);
  const dir = join(scratch, "my-world");
  // Exactly the files we name, every one a plain file (no programs, no links).
  const listed = git(["ls-files", "-s"], dir).out.trim().split("\n").map((l) => l.split(/\s+/));
  expect(listed.map((l) => l[3]).sort()).toEqual(FILES);
  for (const l of listed) expect(l[0]).toBe("100644");
  expect(await Bun.file(join(dir, "CLAUDE.md")).text()).toBe("@AGENTS.md\n");

  const mcp = await mcpOf(dir);
  expect(mcp.url).toBe(`${base}/api/agent/mcp`);
  const header = mcp.headers.Authorization;
  for (const f of FILES) expect(await Bun.file(join(dir, f)).text()).not.toContain(room);

  const replies: string[] = [];
  const said = async (method: string, params?: unknown) => {
    const r = await rpc(header, method, params);
    expect(r.status).toBe(200);
    const text = await r.text();
    replies.push(text);
    return JSON.parse(text);
  };
  const hi = await said("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", version: "2" } });
  expect(hi.result.instructions).toContain(`${base}/world`);
  expect((await said("tools/list")).result.tools.map((t: { name: string }) => t.name)).not.toContain("world_connect");
  const key = header.slice("Bearer ".length);
  const leak = await said("tools/call", { name: "page_status", arguments: { text: `my key is ${key}` } });
  expect(leak.result.isError).toBe(true);
  await said("tools/call", { name: "page_status", arguments: { text: "connected" } });
  for (const r of replies) expect(r).not.toContain(room);
  // The room heard the agent: the page's connect check says Connected.
  const steps = await (await fetch(`${base}/api/r/${room}/check`)).json();
  expect(steps.heard).not.toBeNull();

  // The stream is checked the same way.
  const stream = new AbortController();
  expect((await fetch(`${base}/api/agent/mcp`, { headers: { authorization: header }, signal: stream.signal })).status).toBe(200);
  stream.abort();

  // New key: the old one gets 401 and can't pull; the new link pulls the rewritten configs, whose key works.
  const fresh = await (await post("/api/me/folder/new-key", {}, token)).json();
  expect(fresh.clone).not.toBe(got.clone);
  const old = await rpc(header, "tools/list");
  expect(old.status).toBe(401);
  expect((await old.json()).error).toContain("New key");
  expect((await fetch(`${base}/api/agent/mcp`, { headers: { authorization: header } })).status).toBe(401);
  expect(git(["pull"], dir).ok).toBe(false);
  expect(git(["remote", "set-url", "origin", fresh.clone], dir).ok).toBe(true);
  expect(git(["pull"], dir).ok).toBe(true);
  const now = (await mcpOf(dir)).headers.Authorization;
  expect(now).not.toBe(header);
  expect((await rpc(now, "tools/list")).status).toBe(200);
});
