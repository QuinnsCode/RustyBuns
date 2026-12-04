import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

setDefaultTimeout(60_000);

const ROOT = new URL("../../../../", import.meta.url).pathname;

/** Lint one sample test file with only the three rules on; the rules that fired. */
function fired(source: string): string[] {
  const dir = mkdtempSync(join(tmpdir(), "test-slop-"));
  try {
    const config = join(dir, "oxlintrc.json");
    writeFileSync(config, JSON.stringify({
      jsPlugins: [{ name: "test-slop", specifier: join(ROOT, "scripts/lint/test-slop/index.ts") }],
      rules: { "test-slop/no-constant-pin": "error", "test-slop/no-source-text-assertions": "error", "test-slop/no-weak-only-assertions": "error" },
    }));
    writeFileSync(join(dir, "sample.test.ts"), source);
    const out = Bun.spawnSync([process.execPath, join(ROOT, "node_modules/oxlint/bin/oxlint"), "-c", config, "--format=json", dir], { cwd: dir });
    const report: { diagnostics: { code: string; message: string }[] } = JSON.parse(out.stdout.toString());
    return report.diagnostics.map((d) => d.code);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("no-source-text-assertions flags a source read that is asserted on, not a data file", () => {
  const bad = `import { it, expect } from "bun:test";
import { readFileSync } from "node:fs";
it("x", () => { expect(readFileSync("a/b.ts", "utf8")).toContain("foo"); });`;
  const good = `import { it, expect } from "bun:test";
import { readFileSync } from "node:fs";
it("x", () => { expect(JSON.parse(readFileSync("a/b.json", "utf8")).n).toBe(2); });`;
  expect(fired(bad)).toEqual(["test-slop(no-source-text-assertions)"]);
  expect(fired(good)).toEqual([]);
});

test("no-source-text-assertions flags the repo's source from the test file, not a scratch dir's output, a build, or source handed to the code", () => {
  const bad = `import { it, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
it("x", async () => {
  const src = readFileSync(join(import.meta.dir, "../src/a.ts"), "utf8");
  expect(src.split("\\n")).toContain("foo");
});`;
  const good = `import { it, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
it("x", async () => {
  writeMerge(out);
  expect(readFileSync(join(out, "a.ts"), "utf8")).toBe("A\\n");
  expect(await Bun.file(\`\${import.meta.dir}/../dist/worker.js\`).text()).toContain("x");
  const tsx = remake(await Bun.file(\`\${import.meta.dir}/../circuits/fuzz.tsx\`).text());
  expect(tsx).toContain("C5");
});`;
  expect(fired(bad)).toEqual(["test-slop(no-source-text-assertions)"]);
  expect(fired(good)).toEqual([]);
});

test("no-weak-only-assertions flags a test of only weak checks, not one with a real check too", () => {
  const bad = `import { it, expect } from "bun:test";
it("x", () => { expect(f()).toBeDefined(); expect(() => f()).not.toThrow(); });`;
  const good = `import { it, expect } from "bun:test";
it("x", () => { expect(f()).toBeDefined(); expect(f().n).toBe(2); });`;
  expect(fired(bad)).toEqual(["test-slop(no-weak-only-assertions)"]);
  expect(fired(good)).toEqual([]);
});

test("no-constant-pin flags an imported constant against a literal, not a local value", () => {
  const bad = `import { it, expect } from "bun:test";
import { LIMIT } from "./limit.ts";
it("x", () => { expect(LIMIT).toBe(5); });`;
  const good = `import { it, expect } from "bun:test";
import { LIMIT, clamp } from "./limit.ts";
it("x", () => { expect(clamp(99)).toBe(5); const n = 3; expect(n).toBe(3); expect(clamp(1)).toBe(LIMIT); });`;
  expect(fired(bad)).toEqual(["test-slop(no-constant-pin)"]);
  expect(fired(good)).toEqual([]);
});
