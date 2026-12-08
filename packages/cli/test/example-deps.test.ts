// Every example must still install and deploy once it is copied out of the monorepo (#3353):
// a deploy app gets its deploy tools from the first plan (or keeps the pinned set, see KEEPS_DEPLOY_SET), and a published
// @rustybuns/* package is a version range the workspace satisfies, not `workspace:*`.
import { test, expect } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEPLOY_DEPS, DEPLOY_OVERRIDES } from "../src/glue/deploy-deps.ts";

const repo = join(import.meta.dir, "../../..");

type Deps = Record<string, string>;
function deps(v: unknown): Deps {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string"));
}
function readPkg(file: string): { name: string; version: string; private: boolean; all: Deps; overrides: Deps } {
  const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
  const p = raw && typeof raw === "object" && !Array.isArray(raw) ? new Map(Object.entries(raw)) : new Map<string, unknown>();
  const str = (k: string) => { const v = p.get(k); return typeof v === "string" ? v : ""; };
  return {
    name: str("name"), version: str("version"), private: p.get("private") === true,
    all: { ...deps(p.get("dependencies")), ...deps(p.get("devDependencies")) },
    overrides: deps(p.get("overrides")),
  };
}
// apps/frameworks/ holds a level more: its samples' dir is "frameworks/<name>".
const kids = (dir: string) => readdirSync(join(repo, dir)).flatMap((d) => dir === "apps" && d === "frameworks" ? readdirSync(join(repo, dir, d)).map((f) => `${d}/${f}`) : [d]);
const pkgs = (dir: string) => kids(dir)
  .map((d) => ({ d, f: join(repo, dir, d, "package.json") })).filter(({ f }) => existsSync(f))
  .map(({ d, f }) => ({ dir: d, ...readPkg(f) }));

const published = new Map(pkgs("packages").filter((p) => !p.private).map((p) => [p.name, p.version]));
const apps = pkgs("apps");

/** An app deploys when its rustybuns.config.ts has a `worker` or a box target (tscircuit-desktop is parked, not installed). */
async function deploys(dir: string): Promise<boolean> {
  const file = join(repo, "apps", dir, "rustybuns.config.ts");
  if (dir === "tscircuit-desktop" || !existsSync(file)) return false;
  const mod: unknown = await import(file);
  const config: unknown = mod && typeof mod === "object" && "default" in mod ? mod.default : null;
  if (!config || typeof config !== "object") return false;
  const targets: unknown = "targets" in config ? config.targets : null;
  return ("worker" in config && !!config.worker) || (!!targets && typeof targets === "object" && "box" in targets && !!targets.box);
}

/**
 * The apps that keep the deploy set in their own package.json, and why. Every other app gets it from
 * the shared tools folder the first time it plans (deploy-tools.ts), so a fresh copy downloads ~575 MB less.
 */
const KEEPS_DEPLOY_SET: Record<string, string> = {
  "eqosys": "test/deploy-route.test.ts imports Alchemy",
  "hippo-tycoon": "scripts/check-alchemy-bundle.ts bundles with Alchemy's own rolldown",
  "borg-postgres": "state: \"postgres\" imports @alchemy.run/sql, which needs Alchemy beside it",
  "frameworks/elysia-conduit": "state: \"postgres\" imports @alchemy.run/sql, which needs Alchemy beside it",
};
// effect stays wherever an app's own code imports it; the rest is only the deploy tools.
const deployOnly = (n: string) => n in DEPLOY_DEPS && n !== "effect";

test("an app that deploys carries no deploy set, unless it keeps one for a reason, and then the pinned one", async () => {
  const deployers = (await Promise.all(apps.map(async (a) => ("alchemy" in a.all || await deploys(a.dir) ? [a] : [])))).flat();
  expect(deployers.length).toBeGreaterThan(10);
  const wrong = deployers.flatMap((a) => a.dir in KEEPS_DEPLOY_SET ? [
    ...Object.entries(DEPLOY_DEPS).filter(([n, v]) => a.all[n] !== v).map(([n, v]) => `${a.dir}: ${n} is ${a.all[n] ?? "missing"}, want ${v}`),
    ...Object.entries(DEPLOY_OVERRIDES).filter(([n, v]) => a.overrides[n] !== v).map(([n, v]) => `${a.dir}: overrides.${n} is ${a.overrides[n] ?? "missing"}, want ${v}`),
  ] : Object.keys(a.all).filter(deployOnly).map((n) => `${a.dir}: lists ${n}; plan brings the deploy tools now (or add it to KEEPS_DEPLOY_SET with a reason)`));
  expect(wrong).toEqual([]);
});

test("a published @rustybuns package is a range the workspace satisfies, never workspace:", () => {
  const wrong = apps.flatMap((a) => Object.entries(a.all).flatMap(([n, range]) => {
    const version = published.get(n);
    if (!version) return [];
    return Bun.semver.satisfies(version, range) && !range.startsWith("workspace:") ? [] : [`${a.dir}: ${n} is ${range}, workspace has ${version}`];
  }));
  expect(wrong).toEqual([]);
});
