// What a CI job tests, and whether a change could have broken it: shared by scripts/ci-report.ts (its "untouched"
// column) and Ester's red-check verdict (apps/agent-office/live/not-yours.ts, #7262).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { check, obj, opt, rec, str } from "../packages/util/src/guard.ts";
import { appDir, appDirs, appOf as appOfPath } from "./app-dirs.ts";

const ROOT = join(import.meta.dir, "..");

/** The app a job tests, from its name: "test two-fronts 2/4" is two-fronts; the plain jobs map to the folder they test. */
export function appOf(job: string, root = ROOT): string | undefined {
  const m = job.match(/^(?:test|containers) (\S+)/);
  if (m) return `${appDir(m[1]!, root)}/`;
  return ({ packages: "packages/", scripts: "scripts/", hooks: ".claude/" } as Record<string, string>)[job];
}

const Deps = obj({ name: opt(str(200)), dependencies: opt(rec(str(200), 200)), devDependencies: opt(rec(str(200), 200)) });

/** Which apps import each package, directly or through another package: what a packages/ change can actually break. */
export function appsUsing(root = ROOT): Map<string, Set<string>> {
  const deps = (file: string) => { try { const d = check(Deps, JSON.parse(readFileSync(join(root, file), "utf8"))); return d && { name: d.name, deps: Object.keys({ ...d.dependencies, ...d.devDependencies }) }; } catch { return undefined; } };
  const pkgs = new Map<string, string[]>(), apps = new Map<string, string[]>();
  for (const f of new Bun.Glob("packages/*/package.json").scanSync({ cwd: root })) { const d = deps(f); if (d?.name) pkgs.set(f.split("/")[1]!, d.deps); }
  for (const [id, dir] of appDirs(root)) { const d = deps(`${dir}/package.json`); if (d) apps.set(id, d.deps); }
  const nameOf = (dir: string) => `@rustybuns/${dir}`;
  const out = new Map<string, Set<string>>();
  for (const dir of pkgs.keys()) {
    const hit = new Set([nameOf(dir)]);
    for (let grew = true; grew;) { grew = false; for (const [d, ds] of pkgs) if (!hit.has(nameOf(d)) && ds.some((x) => hit.has(x))) { hit.add(nameOf(d)); grew = true; } }
    out.set(dir, new Set(apps.entries().filter(([, ds]) => ds.some((x) => hit.has(x))).map(([a]) => a)));
  }
  return out;
}

/** The apps a change can break, the way scripts/ci-apps.ts decides it but scoped by imports: an app it touched, an app
 * that imports a package it touched, or "all" for the lockfile, the apps workflow, ci-apps.ts and root package.json. */
export function reach(files: string[], using: Map<string, Set<string>>): Set<string> | "all" {
  if (files.some((f) => /^(bun\.lock|package\.json|\.github\/workflows\/apps\.yml|scripts\/ci-apps\.ts)$/.test(f))) return "all";
  const out = new Set<string>();
  for (const f of files) {
    const a = appOfPath(f), p = f.match(/^packages\/([^/]+)\//)?.[1];
    if (a) out.add(a);
    if (p) for (const x of using.get(p) ?? []) out.add(x);
  }
  return out;
}

/** Whether a failed job's code was in the change's reach; undefined for typecheck and when the change is unknown. */
export function touchedBy(job: string, files: string[] | undefined, using: Map<string, Set<string>>, root = ROOT): boolean | undefined {
  const dir = appOf(job, root);
  if (!files || !dir) return undefined;
  const r = reach(files, using);
  if (r === "all") return true;
  const app = appOfPath(dir);
  return app ? r.has(app) : files.some((f) => f.startsWith(dir));
}
