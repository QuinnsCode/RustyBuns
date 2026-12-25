import { describe, expect, test } from "bun:test";
import { local as boot } from "./app-kit.ts";
import { bridgeCall, tools } from "../src/mcp.ts";
import { csProps, edge } from "../src/codemode.ts";
import { bridgeDispatch } from "../src/worker.ts";
import { openapi } from "../src/openapi.ts";
import { stillClock } from "./still-clock.ts";

/** The app with ryan signed in, a private repo with a file, a read and a write token, and an MCP client for each. */
async function app(extra: Record<string, unknown> = {}) {
  const call = await boot({ GH_CLI: "off", ...extra });
  const send = (url: string, body: unknown) => call("ryan", url, { method: "POST", body: JSON.stringify(body) });
  await send("/api/login", { name: "ryan" });
  await send("/api/repos", { name: "lab", visibility: "private" });
  await send("/api/repos/ryan/lab/files", { path: "a.ts", content: "one\ntwo" });
  const token = async (scope: string) => ((await (await send("/api/tokens", { label: "mcp", scope })).json()) as { token: string }).token;
  const read = await token("read"), write = await token("write");
  let n = 0;
  const raw = (auth: string | null, body: unknown, headers: Record<string, string> = {}) =>
    call(null, "/api/mcp", { method: "POST", body: JSON.stringify(body), headers: { ...headers, ...auth && { authorization: `Bearer ${auth}` } } });
  const rpc = async (auth: string, method: string, params?: unknown) => ((await (await raw(auth, { jsonrpc: "2.0", id: ++n, method, params })).json()) as any);
  const tool = async (auth: string, name: string, args: unknown) => (await rpc(auth, "tools/call", { name, arguments: args })).result;
  return { read, write, raw, rpc, tool, env: call.env };
}

describe("POST /api/mcp", () => {
  test("has a tool for every OpenAPI operation, each schema standing alone", () => {
    const ops = Object.values(openapi("").paths).flatMap((m) => Object.values(m).map((o: any) => o.operationId));
    const ts = tools();
    expect(ts.map((t) => t.name).sort()).toEqual(ops.sort());
    expect(JSON.stringify(ts.map((t) => t.inputSchema))).not.toContain("$ref");
    expect(ts.find((t) => t.name === "delete_repo")!.annotations.destructiveHint).toBe(true);
    expect(ts.find((t) => t.name === "read_file")!.inputSchema.required).toEqual(["owner", "repo", "path"]);
    // Line claims, for agents sharing a file (#926).
    for (const name of ["list_claims", "claim_lines", "release_claim"]) expect(ts.find((t) => t.name === name)?.annotations.destructiveHint).toBe(false);
    // What ships code, changes who sees what, or can't be undone says so, so an MCP client asks first (agentic attack audit)
    for (const name of ["set_protect_main", "set_check_settings", "make_tag", "delete_tag", "share_lines", "beam_branch", "take_upstream", "run_cut", "claim_invite", "delete_branch_file", "start_agent", "record_check", "update_check",
      // State a program could change with nobody asked: a public repo, a public city or profile, a runner clone, a deletion.
      "create_repo", "set_city", "update_me", "start_try", "delete_program", "unfollow", "unstamp_line"])
      expect(ts.find((t) => t.name === name)?.annotations.destructiveHint).toBe(true);
    expect(ts.find((t) => t.name === "edit_lines")!.inputSchema.properties.body.properties.claim).toBeDefined();
  });

  test("a tool call from the internet counts against the rate limits, as the HTTP call would", stillClock(async () => {
    const { write, raw } = await app();
    const create = async (i: number) => (await (await raw(write, { jsonrpc: "2.0", id: i, method: "tools/call", params: { name: "create_repo", arguments: { body: { name: `r${i}` } } } }, { "cf-connecting-ip": "203.0.113.7" })).json() as any).result;
    // Ten repos a day each.
    for (let i = 0; i < 10; i++) expect((await create(i)).isError).toBe(false);
    const over = await create(10);
    expect(over.isError).toBe(true);
    expect(over.content[0].text).toMatch(/^429/);
  }));

  test("a program's tool calls count against the same address, through the edge's bridge", stillClock(async () => {
    const { write, raw, env } = await app({ LOADER: true });
    // The edge's CSBridge, as worker.ts makes it; under Bun there is no stub unless a test sets one.
    edge.stub = (props) => { const p = csProps(props); return { call: (name: string, json: string) => bridgeCall(p, name, json, bridgeDispatch(p, env)) }; };
    try {
      const code = "let n = 0; for (let i = 0; i < 61; i++) { try { await tools.start_branch({ owner: 'ryan', repo: 'lab', body: { name: 'b' + i } }); n++; } catch (e) { return [n, e.status]; } } return [n];";
      const r = await (await raw(write, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "execute", arguments: { code } } }, { "cf-connecting-ip": "203.0.113.9" })).json() as any;
      expect(JSON.parse(r.result.content[0].text).result).toEqual([60, 429]);
    } finally { delete edge.stub; }
  }));

  test("needs a good token", async () => {
    const { raw } = await app();
    const init = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } };
    const none = await raw(null, init);
    expect(none.status).toBe(401);
    expect(none.headers.get("www-authenticate")).toContain("Bearer");
    expect((await raw("cst_nonsense", init)).status).toBe(401);
  });

  test("initializes, and lists only reads to a read token", async () => {
    const { read, write, raw, rpc } = await app();
    const init = await rpc(read, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    expect(init.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "codesplitter" } });
    expect((await raw(read, { jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    const r = (await rpc(read, "tools/list")).result.tools as any[], w = (await rpc(write, "tools/list")).result.tools as any[];
    expect(r.every((t) => t.annotations.readOnlyHint)).toBe(true);
    expect(r.map((t) => t.name)).toContain("read_file");
    expect(w.map((t) => t.name)).toContain("edit_lines");
    expect(w.length).toBeGreaterThan(r.length);
    expect((await rpc(read, "tools/call", { name: "edit_lines", arguments: {} })).error.message).toContain("write token");
    expect((await rpc(read, "nope")).error.code).toBe(-32601);
  });

  test("a tool call is the HTTP call, as the token's owner", async () => {
    const { read, write, tool } = await app();
    const file = await tool(read, "read_file", { owner: "ryan", repo: "lab", path: "a.ts" });
    expect(file.isError).toBe(false);
    const doc = JSON.parse(file.content[0].text);
    expect(doc.lines.map((l: any) => l.text)).toEqual(["one", "two"]);
    const l = doc.lines[1];
    const edit = await tool(write, "edit_lines", { owner: "ryan", repo: "lab", path: "a.ts", body: { ops: [{ kind: "set", line: l.id, base: l.rev, text: "TWO" }] } });
    expect(edit.isError).toBe(false);
    const after = JSON.parse((await tool(read, "read_file", { owner: "ryan", repo: "lab", path: "a.ts" })).content[0].text);
    expect(after.lines[1]).toMatchObject({ text: "TWO", by: "ryan" });
    // A failure is its status, its tag and a sentence to act on, then the reply's fields (the conflicts) to act with.
    const stale = await tool(write, "edit_lines", { owner: "ryan", repo: "lab", path: "a.ts", body: { ops: [{ kind: "set", line: l.id, base: l.rev, text: "x" }] } });
    expect(stale).toMatchObject({ isError: true });
    const [head, fields] = stale.content[0].text.split("\n");
    expect(head).toMatch(/^409 LinesChanged: A line changed since you read it.*read the file again/);
    expect(JSON.parse(fields)).toMatchObject({ conflicts: [{ index: 0 }] });
    // A terse sentence gets what its tag means; a missing argument says which.
    expect((await tool(read, "read_file", { owner: "ryan", repo: "nope", path: "a.ts" })).content[0].text).toBe("404 NoSuchRepo: not found: no such repo, or it's private and you can't see it");
    expect((await tool(read, "read_file", { owner: "ryan", repo: "lab" })).content[0].text).toBe("path is required");
  });
});

describe("GET /api/mcp/tools", () => {
  test("lists every tool in words, to anyone", async () => {
    const call = await boot({ GH_CLI: "off" });
    const r = await call(null, "/api/mcp/tools");
    expect(r.status).toBe(200);
    const list = (await r.json()) as any[];
    expect(list.map((t) => t.name).sort()).toEqual(tools().map((t) => t.name).sort());
    expect(list.find((t) => t.name === "merge_branch")).toMatchObject({ scope: "write", risky: true, tag: "Branches", http: "POST /api/repos/{owner}/{repo}/branches/{branch}/merge" });
  });
});
