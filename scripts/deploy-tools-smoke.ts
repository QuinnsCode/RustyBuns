// The shared deploy tools folder end to end, as a user meets it (#7301): a scratch app outside the
// repo, with no Alchemy of its own, runs `rustybuns plan --offline`. Checks that the set installs into
// RUSTYBUNS_HOME/tools, that .rustybuns/node_modules links to it (a junction on Windows) and resolves
// `alchemy` and `@alchemy.run/cloudflare`, that the generated stack type-checks (plan's --check), and
// that `tools prune` / `tools clean` delete the sets but leave the app and what isn't theirs alone.
// Downloads the deploy set (~575 MB) unless Bun's cache has it. The windows-tools workflow runs it.
//   bun scripts/deploy-tools-smoke.ts
import { existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repo = resolve(import.meta.dir, "..");
const cli = join(repo, "packages", "cli", "src", "index.ts");
const root = mkdtempSync(join(tmpdir(), "rb-tools-smoke-"));
const home = join(root, "home"), app = join(root, "app");
const env = { ...process.env, RUSTYBUNS_HOME: home, NO_COLOR: "1" };
const fails: string[] = [];
const check = (what: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(detail ? `${what}\n${detail}` : what);
};
// One spelling per path: realpathSync.native expands Windows 8.3 short names (tmpdir() can be
// C:\Users\RUNNER~1\...) that the JS realpath keeps, and Windows paths compare case-blind.
const real = (p: string) => {
  const r = realpathSync.native(p);
  return process.platform === "win32" ? r.toLowerCase() : r;
};
const under = (p: string, dir: string) => !!p && existsSync(p) && real(p).startsWith(real(dir));
const run = (args: string[], cwd = app) => {
  const r = Bun.spawnSync([process.execPath, ...args], { cwd, env, stdout: "pipe", stderr: "pipe" });
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() };
};

// The app: one Worker on Cloudflare, so the stack imports alchemy and @alchemy.run/cloudflare.
// Its @rustybuns/cli is this repo's, linked the way `bun link` would (a junction on Windows).
mkdirSync(join(app, "src"), { recursive: true });
mkdirSync(join(app, "node_modules", "@rustybuns"), { recursive: true });
symlinkSync(join(repo, "packages", "cli"), join(app, "node_modules", "@rustybuns", "cli"), process.platform === "win32" ? "junction" : "dir");
writeFileSync(join(app, "package.json"), JSON.stringify({ name: "tools-smoke", private: true, type: "module" }, null, 2));
writeFileSync(join(app, "src", "worker.ts"), `export default { fetch: () => new Response("hi") };\n`);
writeFileSync(join(app, "rustybuns.config.ts"), `import { defineConfig } from "@rustybuns/cli/config";
export default defineConfig({
  name: "tools-smoke",
  worker: { main: "src/worker.ts", compatibilityDate: "2026-06-01", compatibilityFlags: [] },
  bindings: {},
  targets: { edge: { provider: "cloudflare" } },
});
`);

try {
  const t0 = performance.now();
  const plan = run([cli, "plan", "--offline", "--check"]);
  check(`plan --offline --check exits 0 (${Math.round((performance.now() - t0) / 1000)} s)`, plan.code === 0, plan.out);
  check("plan says it is offline", plan.out.includes("FRESH (offline)"), plan.out);
  check("the generated stack type-checked against the set", /typecheck stack/.test(plan.out) && !plan.out.includes("skipped: no checker"), plan.out);

  const link = join(app, ".rustybuns", "node_modules");
  const stat = lstatSync(link, { throwIfNoEntry: false });
  check(`.rustybuns/node_modules is a link${process.platform === "win32" ? " (junction)" : ""}`, !!stat?.isSymbolicLink());
  const sets = join(home, "tools", "deploy");
  const target = stat ? realpathSync.native(link) : "";
  check("the link points into the tools folder", under(target, sets), target);
  check("the set is marked done", existsSync(join(link, ".rustybuns-tools")));

  // Resolved from the stack's folder, as the generated alchemy.run.ts does.
  const stackDir = join(app, ".rustybuns");
  for (const name of ["alchemy", "@alchemy.run/cloudflare"]) {
    const r = run(["-e", `console.log(Bun.resolveSync(${JSON.stringify(`${name}/package.json`)}, ${JSON.stringify(stackDir)}))`], stackDir);
    const where = r.out.trim();
    check(`${name} resolves through the link`, r.code === 0 && (where.includes(join(".rustybuns", "node_modules")) || under(where, sets)), `${r.out}\ntools folder: ${real(sets)}`);
  }
  const imp = run(["-e", `const m = await import("alchemy"); console.log(typeof m)`], stackDir);
  check("alchemy imports from the stack's folder", imp.code === 0 && imp.out.includes("object"), imp.out);

  const again = run([cli, "plan", "--offline"]);
  check("a second plan skips the install", again.code === 0 && !again.out.includes("installing the deploy tools"), again.out);

  // prune / clean: the sets go, the app and anything else in RUSTYBUNS_HOME stay.
  mkdirSync(join(sets, "0.0.0-old", "node_modules"), { recursive: true });
  writeFileSync(join(sets, "0.0.0-old", "node_modules", ".rustybuns-tools"), "");
  writeFileSync(join(home, "keep.txt"), "not a tool set");
  const prune = run([cli, "tools", "prune"]);
  check("tools prune removes the old version only", prune.code === 0 && !existsSync(join(sets, "0.0.0-old")) && existsSync(join(link, "alchemy", "package.json")), prune.out);
  const clean = run([cli, "tools", "clean"]);
  check("tools clean removes the current set", clean.code === 0 && !existsSync(target), clean.out);
  check("clean leaves the app, its link and other files alone", existsSync(join(app, "rustybuns.config.ts")) && existsSync(join(app, "src", "worker.ts")) && !!lstatSync(link, { throwIfNoEntry: false }) && existsSync(join(home, "keep.txt")));
  // Deleting the app must not follow its link into the tools folder.
  const back = run([cli, "plan", "--offline"]);
  check("the next plan installs and links it again", back.code === 0 && existsSync(join(link, "alchemy", "package.json")), back.out);
  rmSync(link, { recursive: true, force: true });
  check("deleting the app's link keeps the set it pointed to", existsSync(join(target, "alchemy", "package.json")) && !lstatSync(link, { throwIfNoEntry: false }));
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (fails.length) {
  console.error(`\n${fails.length} failed:\n\n${fails.join("\n\n")}`);
  process.exit(1);
}
console.log("\nthe shared deploy tools work here");
