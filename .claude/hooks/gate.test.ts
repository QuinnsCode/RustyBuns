import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gate } from "./gate";

// Stand-in guards: one per way guard.ts can fail to answer.
const dir = mkdtempSync(join(tmpdir(), "gate-"));
const stub = (name: string, body: string) => { const p = join(dir, name); writeFileSync(p, body); return p; };
const throws = stub("throws.ts", `throw new Error("boom");`);
const broken = stub("broken.ts", `import { gone } from "./nowhere.ts";\nconsole.log(gone);`);
const hangs = stub("hangs.ts", `while (true) {}`);
const yes = stub("yes.ts", `process.exit(0);`);
const no = stub("no.ts", `console.error("Blocked: no"); process.exit(2);`);
const bash = JSON.stringify({ tool_name: "Bash", tool_input: { command: "git push" }, cwd: "/repo" });

test("the gate refuses whenever the guard can't answer: a throw, a broken import, a hang", () => {
  for (const g of [throws, broken]) expect(gate(bash, g)).toMatchObject({ code: 2, why: expect.stringContaining("guard.ts failed") });
  expect(gate(bash, hangs, 500)).toMatchObject({ code: 2, why: expect.stringContaining("ran past") });
  expect(gate("not json", join(import.meta.dir, "guard.ts")).code).toBe(2);
  expect(gate(bash, yes)).toEqual({ code: 0, why: "" });
  expect(gate(bash, no)).toEqual({ code: 2, why: "Blocked: no" });
});

test("a broken guard still lets an agent Edit the file that broke it, nothing else", () => {
  const edit = (file_path: string, tool_name = "Edit") => gate(JSON.stringify({ tool_name, tool_input: { file_path }, cwd: "/repo" }), broken).code;
  expect(edit("packages/util/src/guard.ts")).toBe(0);
  expect(edit("/repo/.claude/hooks/guard.ts", "Write")).toBe(0);
  for (const p of ["/repo/.git/hooks/pre-push", "../other/x.ts", "/etc/hosts", "/repo/.agent-office/office.json"]) expect(edit(p)).toBe(2);
  expect(edit("x.ts", "Read")).toBe(2);
});
