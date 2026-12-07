// Spike for #7302 (results: notes/ALCHEMY_SLIM_SPIKE.md). Builds a slim Alchemy from the shared deploy
// set: one tree-shaken, code-split bundle of only what our generated stacks import, laid out as a
// node_modules with package.json shims, so the stack and the alchemy CLI share one copy of every module.
//
//   bun scripts/alchemy-slim-spike.ts <out dir> [--min]
//
// Nothing uses the result: it is for measuring. Try it with
//   HOME=<scratch> node <out>/node_modules/alchemy/bin/cli.js plan alchemy.run.ts --no-input
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { obj, str } from "../packages/util/src/guard.ts";
import { installTools } from "../packages/cli/src/deploy-tools.ts";

const out = process.argv[2];
if (!out) { console.error("usage: bun scripts/alchemy-slim-spike.ts <out dir> [--min]"); process.exit(1); }
const N = join(installTools(), "node_modules");
const nm = join(out, "node_modules");
rmSync(out, { recursive: true, force: true });

// Every public module the generator (gen/alchemy.ts) and state-store.ts import, plus the files Alchemy
// finds by name at run time (import.meta.resolve) or spawns. Hetzner, Railway and Neon don't bundle
// as they are (a JSX pragma, an optional mongodb peer), so they are left out.
const ENTRIES: Record<string, string[]> = {
  alchemy: ["", "State", "Command", "Local/Sidecar", "bin/cli.js", "bin/register-oxc.js", "bin/alchemy.js", "bin/exec.js"],
  "@alchemy.run/cloudflare": [""],
  effect: ["Effect", "Config", "Layer", "Redacted"],
};
// Native binaries, and what only `dev` or other providers load: not bundled.
const EXTERNAL = ["rolldown", "rolldown/*", "@rolldown/*", "workerd", "esbuild", "sharp", "fsevents", "cloudflare:*", "vite",
  "react-devtools-core", "@alchemy.run/frontend-frameworks", "@alchemy.run/frontend-frameworks/*"];

// bin/* files are not in alchemy's exports map: resolve them by path.
const spec = (pkg: string, sub: string) => (sub.startsWith("bin/") ? join(N, pkg, sub) : sub ? `${pkg}/${sub}` : pkg);
const res = await Bun.build({
  entrypoints: Object.entries(ENTRIES).flatMap(([pkg, subs]) => subs.map((s) => Bun.resolveSync(spec(pkg, s), N))),
  root: N, outdir: nm, target: "node", format: "esm", splitting: true, minify: process.argv.includes("--min"), external: EXTERNAL, throw: false,
});
if (!res.success) { for (const l of res.logs.slice(0, 20)) console.error(String(l)); process.exit(1); }

const Pkg = obj({ version: str() });
for (const [pkg, subs] of Object.entries(ENTRIES)) {
  const { version } = Pkg(JSON.parse(readFileSync(join(N, pkg, "package.json"), "utf8")));
  const exports: Record<string, string> = { "./package.json": "./package.json" };
  for (const s of subs) exports[s ? `./${s}` : "."] = "./" + Bun.resolveSync(spec(pkg, s), N).slice(join(N, pkg).length + 1).replace(/\.tsx?$/, ".js");
  writeFileSync(join(nm, pkg, "package.json"), JSON.stringify({ name: pkg, version, type: "module", exports }, null, 2));
}
writeFileSync(join(nm, "package.json"), `{"type":"module"}`);

// workerd is imported at load but only run by `dev`: a stub that carries the real compatibility date.
const { compatibilityDate } = obj({ compatibilityDate: str() })(await import(join(N, "workerd", "lib", "main.js")));
mkdirSync(join(nm, "workerd"));
writeFileSync(join(nm, "workerd", "package.json"), `{"name":"workerd","type":"module","exports":{".":"./index.js"}}`);
writeFileSync(join(nm, "workerd", "index.js"), `export default "workerd-is-not-in-the-slim-copy";\nexport const compatibilityDate = ${JSON.stringify(compatibilityDate)};\n`);

// rolldown bundles the Worker and loads the stack's TypeScript: kept whole (its native binding is most of it).
for (const p of ["rolldown", "@rolldown", "@oxc-project"]) cpSync(join(N, p), join(nm, p), { recursive: true, dereference: true });

const mb = (n: number) => +(n / 1e6).toFixed(1);
console.log(JSON.stringify({ files: res.outputs.length, bundleMB: mb(res.outputs.reduce((n, o) => n + o.size, 0)) }));
