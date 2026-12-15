import { expect, test } from "bun:test";
import { resolve } from "node:path";

// One journey through the server as Claude Code drives it: start it, list its tool, run a program that explores, and
// have the guard turn away a secret read and a push to main inside a program, and psychoscript keep it off the host.
test("repo code mode: one program reads, greps and lists, and the guard still holds", async () => {
  const p = Bun.spawn(["bun", resolve(import.meta.dir, "codemode-mcp.ts")], { cwd: resolve(import.meta.dir, ".."), stdin: "pipe", stdout: "pipe" });
  const call = (id: number, code: string) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "execute", arguments: { code } } });
  const msgs = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    call(3, `const hits = grep("^## Tools", "AGENTS.md"); console.log("seen"); return { hits: hits.length, first: read("AGENTS.md", 1, 1), mine: files("scripts").includes("scripts/codemode-mcp.ts") }`),
    call(4, `return read(".env")`),
    call(5, `return sh("git push origin HEAD:main")`),
    call(6, `return [typeof process, typeof Bun, typeof fetch].join()`),
    // node:vm let this reach the real process through any tool; psychoscript has no Function constructor
    call(7, `return typeof read.constructor("return process")()`),
    call(8, `return require("node:fs")`),
  ];
  p.stdin.write(msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
  p.stdin.end();
  const out = (await new Response(p.stdout).text()).trim().split("\n").map((l) => JSON.parse(l));
  const res = (id: number) => out.find((m) => m.id === id).result;
  expect(res(2).tools.map((t: { name: string }) => t.name)).toEqual(["execute"]);
  expect(res(3)).toEqual({ content: [{ type: "text", text: `{"hits":1,"first":"# RustyBuns","mine":true}\nseen` }], isError: false });
  expect(res(4).isError).toBe(true);
  expect(res(4).content[0].text).toContain("read .env");
  expect(res(5).isError).toBe(true);
  expect(res(5).content[0].text).toContain("push to main");
  expect(res(6).content[0].text).toBe("undefined,undefined,undefined");
  expect(res(7).isError).toBe(true);
  expect(res(7).content[0].text).toContain("Function constructor is not supported");
  expect(res(8).isError).toBe(true);
}, 30_000);

// sh() can't ask anyone: what a Bash ask or deny rule covers goes back to Bash, which can.
test("code mode's sh() turns away what a Bash ask rule covers, matched as Claude Code does", async () => {
  const { ruleFor, sh } = await import("./codemode-mcp.ts");
  const rules = ["Bash(git push:*)", "Bash(gh pr merge *)", "Bash(npm publish)", "Read(**/.env)"];
  for (const c of ["git push", "git push origin x", "cd a && git push -u origin x", "gh pr merge 5 --squash", "npm publish"])
    expect(ruleFor(c, rules)).not.toBeNull();
  for (const c of ["git pushy", "git status", "npm publish --dry-run", "echo git push"]) expect(ruleFor(c, rules)).toBeNull();
  expect(() => sh("git push origin office/x", () => rules)).toThrow("Bash(git push:*)");
  expect(sh("echo ok", () => rules)).toEqual({ code: 0, out: "ok" });
});

// A worker's Bash gets a second hook that holds a GitHub write for a person (askfirst/hook.ts); sh() must get it too.
test("code mode's sh() holds a GitHub write for the office, as a worker's Bash does", async () => {
  // the office in its own process: sh() blocks this one while the hook waits for an answer
  const office = Bun.spawn(["bun", "-e", `const s = Bun.serve({ port: 0, fetch: async (r) => (await r.text()).includes("gh issue create")
    ? new Response("held: nobody in the office said yes", { status: 403 }) : new Response("ok") }); console.log(s.port);`], { stdout: "pipe" });
  const port = (await office.stdout.getReader().read()).value;
  const was = { ...process.env };
  Object.assign(process.env, { AGENT_OFFICE_WORKER_ID: "w1", AGENT_OFFICE_HOOK_URL: `http://127.0.0.1:${new TextDecoder().decode(port).trim()}`, AGENT_OFFICE_HOOK_TOKEN: "t" });
  try {
    const { sh } = await import("./codemode-mcp.ts");
    expect(() => sh("gh issue create --title x --body y", () => [])).toThrow("held: nobody in the office said yes");
    expect(sh("echo git ok", () => [])).toEqual({ code: 0, out: "git ok" });
  } finally {
    for (const k of ["AGENT_OFFICE_WORKER_ID", "AGENT_OFFICE_HOOK_URL", "AGENT_OFFICE_HOOK_TOKEN"]) if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k];
    office.kill();
  }
}, 30_000);
