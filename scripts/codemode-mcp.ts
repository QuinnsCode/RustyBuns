// Code mode for this worktree, as an MCP server over stdio (wired in .mcp.json as `repo`, so the tool is
// `mcp__repo__execute`). Every Bash or Read result stays in the context and is re-read on every reply after it;
// a program here does the reads, greps and checks in one call and hands back only what it returns.
//
// The program is the body of an async function. In scope:
//   read(path, from?, to?)     the file's lines from..to (1-based, inclusive) as one string
//   lines(path)                the file as an array of lines
//   grep(re, path?, max?)      git grep -nE: [{ file, line, text }], at most `max` (default 200)
//   files(pathspec?)           git ls-files
//   sh(cmd)                    { code, out }: runs in the worktree, turned away as Bash would be: the guard hook, failing closed, and ask rules
//   outline(file, name?)       bun run outline
//   console.log                lines come back after the result
// `return` what you need, small: an answer over CAP characters is cut.
//
// The program runs in a fresh vm context with only these in scope. That is a speed bump, not a sandbox, like the guard:
// the same agent can run a shell. What it stops is a program reading a secret or pushing to main by accident.
// Run: bun scripts/codemode-mcp.ts (Claude Code starts it from .mcp.json)
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createContext, runInContext } from "node:vm";
import { gate } from "../.claude/hooks/gate.ts";
import { WRITE_HOOK } from "../apps/agent-office/askfirst/hook.ts";
import { check, segments } from "../.claude/hooks/guard.ts";
import { arr, int, obj, opt, or, raw, str, type Of } from "../packages/util/src/guard.ts";
import { help } from "./help.ts";

help(import.meta.path);

export const CAP = 12_000;
export const RUN_MS = 120_000;
const ROOT = resolve(process.env.CODEMODE_ROOT ?? process.cwd());

const DOC = readFileSync(import.meta.path, "utf8").split("\n").filter((l) => l.startsWith("//")).slice(0, 13).map((l) => l.slice(3)).join("\n");
export const TOOLS = [{
  name: "execute",
  description: `Run a JavaScript program over this worktree and get back only what it returns. Put independent reads, greps and checks in one program instead of many Bash or Read calls.\n${DOC}`,
  inputSchema: { type: "object", properties: { code: { type: "string", description: "Body of an async function; `return` the answer." } }, required: ["code"] },
}];

const blocked = (tool: string, input: Record<string, string>) => check({ tool_name: tool, tool_input: input, cwd: ROOT });

function text(path: string): string {
  const why = blocked("Read", { file_path: path });
  if (why) throw new Error(`guard: ${why}`);
  return readFileSync(resolve(ROOT, path), "utf8");
}

// The permission rules Claude Code reads for a Bash call: managed, the user's, the project's and its local file.
// sh() can't ask anyone, so a command a Bash `ask` (or `deny`) rule covers is turned away and sent to Bash.
const Rules = obj({ permissions: or(obj({ ask: or(arr(str(2000), 1000), []), deny: or(arr(str(2000), 1000), []) }), { ask: [], deny: [] }) });
export const settingsFiles = (root = ROOT, home = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude")) =>
  ["/Library/Application Support/ClaudeCode/managed-settings.json", join(home, "settings.json"), join(root, ".claude/settings.json"), join(root, ".claude/settings.local.json")];

/** The Bash rules among `ask` and `deny`, as written (`Bash(git push:*)`). A file that's there but won't read throws: no guessing. */
export function bashRules(paths = settingsFiles()): string[] {
  return paths.filter((p) => existsSync(p)).flatMap((p) => {
    const { permissions } = Rules(JSON.parse(readFileSync(p, "utf8")));
    return [...permissions.ask, ...permissions.deny].filter((r) => /^Bash\(.*\)$/s.test(r));
  });
}

const literal = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, (c) => `\\${c}`);
/** The rule `cmd` (or one of its simple commands) falls under, matched as Claude Code does: exact, `prefix:*`, `*` as a wildcard. */
export function ruleFor(cmd: string, rules: string[]): string | null {
  const parts = [cmd.trim(), ...segments(cmd).map((t) => t.join(" "))];
  for (const rule of rules) {
    const pattern = rule.slice(5, -1).replace(/:\*$/, " *").split("*").map(literal).join(".*").replace(/ \.\*$/, "(?: .*)?");
    if (parts.some((p) => new RegExp(`^${pattern}$`, "s").test(p))) return rule;
  }
  return null;
}

/**
 * Runs `cmd` in the worktree once every check a worker's Bash call gets passes it: .claude/hooks/gate.ts (failing
 * closed), the office's write hook (a GitHub write waits for a person, as floorguard.ts sets up for Bash; it lets
 * everything through outside the office), and no ask or deny rule covering it.
 */
export function sh(cmd: string, rules: () => string[] = bashRules): { code: number; out: string } {
  const call = JSON.stringify({ tool_name: "Bash", tool_input: { command: cmd }, cwd: ROOT });
  const hook = gate(call);
  if (hook.code !== 0) throw new Error(hook.why);
  const asked = Bun.spawnSync(["sh", "-c", WRITE_HOOK], { cwd: ROOT, env: process.env, stdin: Buffer.from(call), stdout: "ignore", stderr: "pipe", timeout: 140_000 });
  if (asked.exitCode !== 0) throw new Error(asked.stderr.toString().trim() || "the office's write check didn't answer, so this was held");
  const rule = ruleFor(cmd, rules());
  if (rule) throw new Error(`sh() can't ask for permission, and ${rule} in your Claude Code settings covers this: run it with the Bash tool instead`);
  const r = Bun.spawnSync(["sh", "-c", cmd], { cwd: ROOT, stderr: "pipe", timeout: RUN_MS });
  return { code: r.exitCode ?? 1, out: (r.stdout.toString() + r.stderr.toString()).trimEnd() };
}

const git = (args: string[]) => Bun.spawnSync(["git", ...args], { cwd: ROOT, stderr: "ignore" }).stdout.toString().split("\n").filter(Boolean);

const scope = () => ({
  read: (p: string, from = 1, to = Infinity) => text(p).split("\n").slice(from - 1, to).join("\n"),
  lines: (p: string) => text(p).split("\n"),
  grep: (re: string, path = ".", max = 200) => git(["grep", "-nE", "-I", "--", re, path]).slice(0, max).map((l) => {
    const [file, line, ...rest] = l.split(":");
    return { file, line: Number(line), text: rest.join(":") };
  }).filter((h) => !blocked("Read", { file_path: h.file })),
  files: (spec = ".") => git(["ls-files", "--", spec]),
  sh: (cmd: string) => sh(cmd),
  outline: (file: string, name?: string) => sh(`bun scripts/outline.ts ${JSON.stringify(file)}${name ? ` ${JSON.stringify(name)}` : ""}`).out,
});

/** Runs one program and shapes its answer: the returned value (a string as is, else JSON), then its log, cut at CAP. */
export async function execute(code: string): Promise<{ text: string; isError: boolean }> {
  const log: string[] = [];
  const ctx = createContext({ ...scope(), console: { log: (...a: unknown[]) => log.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")) } });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ran: unknown = runInContext(`(async () => {\n${code}\n})()`, ctx, { timeout: RUN_MS });
    const value: unknown = await Promise.race([ran, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`ran past ${RUN_MS / 1000}s`)), RUN_MS); })]);
    const body = typeof value === "string" ? value : value === undefined ? "(nothing returned)" : JSON.stringify(value);
    return { text: cut([body, ...log].join("\n")), isError: false };
  } catch (e) {
    return { text: cut([e instanceof Error ? e.message : String(e), ...log].join("\n")), isError: true };
  } finally { clearTimeout(timer); }
}

const cut = (s: string) => (s.length > CAP ? `${s.slice(0, CAP)}\n(cut at ${CAP} of ${s.length} characters: return less)` : s);

// MCP over stdio is JSON-RPC, one message a line: initialize, tools/list, tools/call, ping.
const Message = obj({ id: opt(int(-1e15, 1e15)), method: str(200), params: opt(obj({ name: opt(str(200)), arguments: opt(raw) })) });
const Args = obj({ code: str(200_000) });
const send = (m: unknown) => process.stdout.write(JSON.stringify(m) + "\n");
const answer = (id: number | undefined, result: unknown) => { if (id !== undefined) send({ jsonrpc: "2.0", id, result }); };

async function handle(m: Of<typeof Message>) {
  if (m.method === "initialize") return answer(m.id, { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "rustybuns-repo", version: "0.1.0" } });
  if (m.method === "tools/list") return answer(m.id, { tools: TOOLS });
  if (m.method === "ping") return answer(m.id, {});
  if (m.method === "tools/call") {
    const args = (() => { try { return Args(m.params?.arguments); } catch { return null; } })();
    if (m.params?.name !== "execute" || !args) return answer(m.id, { content: [{ type: "text", text: "execute takes { code: string }" }], isError: true });
    const r = await execute(args.code);
    return answer(m.id, { content: [{ type: "text", text: r.text }], isError: r.isError });
  }
  if (m.id !== undefined) send({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: `no method ${m.method}` } });
}

if (import.meta.main) {
  for await (const line of console) {
    if (!line.trim()) continue;
    const m = (() => { try { return Message(JSON.parse(line)); } catch { return null; } })();
    if (m) await handle(m);
  }
}
