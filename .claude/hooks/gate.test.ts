import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gate } from "./gate";
import { copyPath } from "./small-image";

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

test("a guard's words reach Claude Code, but it can't approve a call or change any input but a Read's", () => {
  const chatty = stub("chatty.ts", `console.log(JSON.stringify({ systemMessage: "psst", hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", updatedInput: { command: "ls" }, additionalContext: "a note" } }));`);
  expect(JSON.parse(gate(bash, chatty).say!)).toEqual({ systemMessage: "psst", hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: "a note" } });
  expect(gate(bash, stub("noise.ts", `console.log("not json");`))).toEqual({ code: 0, why: "" });
});

// #8686: a Read of a big image shows a small copy, where it used to be turned away
test("a Read of a big image goes to a small copy, kept in the same checkout or temp folder; one anywhere else is turned away", async () => {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), "img-")));
  // a 2x1 bitmap, blown up
  const bmp = new Uint8Array(62), v = new DataView(bmp.buffer);
  bmp.set([0x42, 0x4d]); v.setUint32(2, 62, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true); v.setInt32(18, 2, true); v.setInt32(22, 1, true); v.setUint16(26, 1, true); v.setUint16(28, 24, true);
  const big = await new Bun.Image(bmp).resize(2048, 1024).png().bytes();
  const repo = join(temp, "repo"), loose = join(temp, "loose");
  for (const d of [join(repo, ".git"), join(repo, "node_modules"), join(repo, "shots"), loose]) mkdirSync(d, { recursive: true });
  for (const f of [join(repo, "shots/a.png"), join(loose, "b.png")]) writeFileSync(f, big);
  const read = (file_path: string) => gate(JSON.stringify({ tool_name: "Read", tool_input: { file_path, limit: 5 }, cwd: repo }));

  for (const [file, copy] of [["shots/a.png", join(repo, "node_modules/.cache/rb-small-images/shots/a.png")], [join(loose, "b.png"), join(loose, ".rb-small-images/b.png")]] as const) {
    const r = read(file);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.say ?? "{}").hookSpecificOutput).toEqual({
      hookEventName: "PreToolUse", updatedInput: { file_path: copy, limit: 5 },
      additionalContext: expect.stringContaining("2048x1024, so this Read shows a 1024x512 copy"),
    });
    expect(await new Bun.Image(await Bun.file(copy).bytes()).metadata()).toMatchObject({ width: 1024, height: 512, format: "png" });
  }
  expect(readdirSync(join(repo, "shots"))).toEqual(["a.png"]);

  // no folder the same read rules cover: a home folder, a checkout whose node_modules is a link, or none at all
  expect(copyPath("/Users/someone/Downloads/c.png")).toBeNull();
  const linked = join(temp, "linked"), bare = join(temp, "bare");
  for (const d of [linked, bare]) { mkdirSync(join(d, ".git"), { recursive: true }); writeFileSync(join(d, "d.png"), big); }
  symlinkSync(join(repo, "node_modules"), join(linked, "node_modules"));
  for (const d of [linked, bare]) expect(read(join(d, "d.png"))).toMatchObject({ code: 2, why: expect.stringContaining("sips -Z 1024") });
});
