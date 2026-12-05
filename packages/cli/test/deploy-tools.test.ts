import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureDeployTools, listTools, removeTools, type ToolSet } from "../src/deploy-tools.ts";

setDefaultTimeout(60_000);

const root = mkdtempSync(join(tmpdir(), "rb-tools-"));
const home = process.env.RUSTYBUNS_HOME;
process.env.RUSTYBUNS_HOME = join(root, "home");
afterAll(() => {
  if (home === undefined) delete process.env.RUSTYBUNS_HOME; else process.env.RUSTYBUNS_HOME = home;
  rmSync(root, { recursive: true, force: true });
});

// A one-file package stands in for Alchemy, so the install runs offline.
const pkg = join(root, "fixture-tool");
mkdirSync(pkg);
writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "fixture-tool", version: "1.0.0", main: "index.js" }));
writeFileSync(join(pkg, "index.js"), `module.exports = "from the tools folder";\n`);
const set: ToolSet = { name: "deploy/test", deps: { "fixture-tool": `file:${pkg}` } };

const app = (name: string) => {
  const dir = join(root, name);
  mkdirSync(join(dir, ".rustybuns"), { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name, private: true }));
  writeFileSync(join(dir, ".rustybuns", "stack.ts"), `import v from "fixture-tool";\nconsole.log(v);\n`);
  return dir;
};
const runStack = (dir: string) => Bun.spawnSync([process.execPath, join(dir, ".rustybuns", "stack.ts")], { cwd: dir, stdout: "pipe", stderr: "pipe" });

test("two apps without Alchemy share one install, and the generated stack loads it through .rustybuns/node_modules", () => {
  const logs: string[] = [];
  const a = app("a"), b = app("b");
  const dir = ensureDeployTools(a, set, (s) => logs.push(s));
  expect(dir).toBe(join(root, "home", "tools", "deploy", "test"));
  expect(runStack(a).stdout.toString().trim()).toBe("from the tools folder");

  expect(ensureDeployTools(b, set, (s) => logs.push(s))).toBe(dir);
  expect(runStack(b).stdout.toString().trim()).toBe("from the tools folder");
  expect(logs.length).toBe(1);
  // Nothing half-done is left beside it.
  expect(existsSync(`${dir}.tmp-${process.pid}`)).toBe(false);
});

test("an app that brings its own Alchemy gets no link, and a link left from before goes", () => {
  const c = app("c");
  ensureDeployTools(c, set, () => {});
  expect(lstatSync(join(c, ".rustybuns", "node_modules")).isSymbolicLink()).toBe(true);
  mkdirSync(join(c, "node_modules", ".bin"), { recursive: true });
  writeFileSync(join(c, "node_modules", ".bin", "alchemy"), "#!/bin/sh\n");
  chmodSync(join(c, "node_modules", ".bin", "alchemy"), 0o755);
  expect(ensureDeployTools(c, set, () => {})).toBeNull();
  expect(existsSync(join(c, ".rustybuns", "node_modules"))).toBe(false);
});

test("a failed install says why and leaves no folder behind", () => {
  const bad: ToolSet = { name: "deploy/bad", deps: { "fixture-tool": `file:${join(root, "no-such-package")}` } };
  expect(() => ensureDeployTools(app("d"), bad, () => {})).toThrow(/couldn't install the deploy tools/);
  expect(existsSync(join(root, "home", "tools", "deploy", "bad"))).toBe(false);
});

test("prune keeps the version in use and sweeps old ones and half-done installs; clean sweeps all; an app gets it back on its next plan", () => {
  const e = app("e");
  ensureDeployTools(e, set, () => {});
  const tools = join(root, "home", "tools", "deploy");
  mkdirSync(join(tools, "old", "node_modules"), { recursive: true });
  writeFileSync(join(tools, "old", "node_modules", ".rustybuns-tools"), "");
  mkdirSync(join(tools, "test.tmp-123"));
  writeFileSync(join(root, "home", "keep.txt"), "not a tool set");

  expect(removeTools("prune", set).map((x) => x.name).sort()).toEqual([join("deploy", "old"), join("deploy", "test.tmp-123")]);
  expect(listTools(set).map((x) => x.name)).toEqual([join("deploy", "test")]);
  expect(runStack(e).stdout.toString().trim()).toBe("from the tools folder");

  removeTools("clean", set);
  expect(listTools(set)).toEqual([]);
  expect(existsSync(join(root, "home", "keep.txt"))).toBe(true);
  ensureDeployTools(e, set, () => {});
  expect(runStack(e).stdout.toString().trim()).toBe("from the tools folder");
});
