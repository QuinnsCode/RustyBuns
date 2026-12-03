// The PreToolUse hook Claude Code runs (wired in .claude/settings.json), and the door code mode's sh() goes through.
// It runs guard.ts in its own process and fails closed: Claude Code only blocks on exit 2, and treats any other
// failure (guard.ts throwing, not loading after a bad merge, bad input, hanging) as "go ahead". Here every answer
// but guard.ts's own 0 or 2 is a refusal. This file imports nothing from the repo, so a broken import can't break it.
import { resolve } from "node:path";

/** guard.ts gets this long; settings.json gives the hook 30 s, so the refusal lands before Claude Code's timeout. */
export const GUARD_MS = 20_000;
const GUARD = resolve(import.meta.dir, "guard.ts");

/**
 * While guard.ts can't answer, an Edit or Write inside the working folder still goes through (and nothing in a
 * `.git` or the office's data), so an agent can fix the file that broke it. Read, Bash and the rest stay shut.
 */
export function mendable(stdin: string): boolean {
  try {
    const v: unknown = JSON.parse(stdin);
    if (typeof v !== "object" || v === null || !("tool_name" in v) || !("tool_input" in v) || !("cwd" in v)) return false;
    const { tool_name, tool_input, cwd } = v;
    if ((tool_name !== "Edit" && tool_name !== "Write") || typeof cwd !== "string" || typeof tool_input !== "object" || tool_input === null) return false;
    const p = "file_path" in tool_input ? tool_input.file_path : null;
    if (typeof p !== "string") return false;
    const abs = resolve(cwd, p);
    return abs.startsWith(resolve(cwd) + "/") && !/\/\.git(\/|$)/.test(abs) && !/\/\.agent-office\/(?!worktrees\/)/.test(abs);
  } catch { return false; }
}

/** Runs guard.ts on one hook input: `{ code: 0 }` lets the call through, `{ code: 2, why }` refuses it. */
export function gate(stdin: string, guard = GUARD, ms = GUARD_MS): { code: 0 | 2; why: string } {
  const r = Bun.spawnSync([process.execPath, guard], { stdin: Buffer.from(stdin), stdout: "ignore", stderr: "pipe", timeout: ms });
  const said = r.stderr.toString().trim();
  if (r.exitCode === 0) return { code: 0, why: "" };
  if (r.exitCode === 2) return { code: 2, why: said };
  const how = r.exitCode === null ? `ran past ${ms / 1000}s` : `failed (exit ${r.exitCode}): ${said.split("\n").filter(Boolean).slice(-3).join(" | ").slice(0, 400)}`;
  if (mendable(stdin)) return { code: 0, why: "" };
  return { code: 2, why: `Blocked by .claude/hooks/gate.ts: guard.ts ${how}. Refused rather than let the call through unchecked. Fix guard.ts or what it imports (Edit and Write inside this folder still work), then try again.` };
}

if (import.meta.main) {
  const { code, why } = gate(await Bun.stdin.text());
  if (why) console.error(why);
  process.exit(code);
}
