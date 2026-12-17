// `bun run get <app>`: download one example app, plus only what it needs, and install only its packages.
//
// The repo has 50-odd apps. Most people want one. After a slim clone,
//
//   git clone --depth 1 --filter=blob:none --sparse https://github.com/QuinnsCode/RustyBuns.git
//   cd RustyBuns
//   git sparse-checkout add scripts
//   bun run get voxmodel
//
// this checks out apps/<app>, the shared folders every app uses (packages, patches, scripts), and any other app
// whose files it points at, then runs `bun install` for that app alone. Run it again for another app: the ones you
// already have stay. In a full clone it skips the checkout part. With no app name it lists them.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, sep } from "node:path";
import { $ } from "bun";

/** Folders outside apps/ that every app may use. */
const SHARED = ["packages", "patches", "scripts"];
const SKIP = new Set(["node_modules", "dist", ".rustybuns", ".wrangler", ".venv", "target"]);
const CODE = /\.(ts|tsx|js|mjs|cjs|jsx|json|html|css|toml)$/;
/** Tests only run in the repo: a test needs no app it names, and naming another app's test (a tsconfig typechecking it) needs no app either. */
const TEST = /(^|\/)(tests?|__tests__)\/|\.(test|spec)\.[a-z]+$/;
/** Tests, and a JSON file that isn't config, which is data (a catalog, a level) naming paths as text. */
const LISTS_ONLY = new RegExp(`${TEST.source}|(?<!(^|\\/)(package|tsconfig[^/]*|[^/]*\\.config))\\.json$`);

/** What one file points at in other apps: `imports` it loads as code, `files` it only names (data, assets). */
export function refsIn(file: string, text: string, apps: ReadonlySet<string>, self: string): { imports: Set<string>; files: Set<string> } {
  const imports = new Set<string>(), files = new Set<string>();
  if (LISTS_ONLY.test(file)) return { imports, files };
  const appOf = (spec: string): string | null => {
    if (spec.startsWith("apps/")) return spec.split("/")[1] ?? null;
    if (!spec.startsWith("../")) return null;
    const parts = normalize(join(dirname(file), spec)).split(sep);
    return parts[0] === "apps" && parts[1] ? parts[1] : null;
  };
  const add = (to: Set<string>, spec: string) => { if (TEST.test(spec)) return; const a = appOf(spec); if (a && a !== self && apps.has(a)) to.add(a); };
  for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|require\s*\(\s*)["'`]([^"'`]+)["'`]/g)) add(imports, m[1]!);
  for (const m of text.matchAll(/["'`]((?:\.\.\/)+[^"'`\s]*|apps\/[a-z0-9-]+\/[^"'`\s]*)["'`]/g)) add(files, m[1]!);
  for (const a of imports) files.delete(a);
  return { imports, files };
}

function* codeFiles(dir: string): Generator<string> {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) yield* codeFiles(p);
    else if (CODE.test(name) && s.size < 2_000_000) yield p;
  }
}

/** Every app `app` needs, by following what its files point at. Calls `fetch` before reading an app it hasn't seen. */
export async function closure(root: string, app: string, apps: ReadonlySet<string>, fetch: (app: string) => Promise<void> = async () => {}) {
  const imports = new Set<string>([app]), all = new Set<string>([app]);
  const queue = [app];
  while (queue.length) {
    const a = queue.shift()!;
    await fetch(a);
    for (const f of codeFiles(join(root, "apps", a))) {
      const r = refsIn(relative(root, f), readFileSync(f, "utf8"), apps, a);
      for (const b of r.imports) { if (imports.has(a)) imports.add(b); if (!all.has(b)) { all.add(b); queue.push(b); } }
      for (const b of r.files) if (!all.has(b)) { all.add(b); queue.push(b); }
    }
  }
  return { all: [...all], install: [...imports] };
}

/** The command that starts an app, from its package.json. No imports: this runs before anything is installed. */
function startOf(root: string, app: string): string {
  let pkg: unknown;
  try { pkg = JSON.parse(readFileSync(join(root, "apps", app, "package.json"), "utf8")); } catch { return "see its README.md"; }
  const scripts = typeof pkg === "object" && pkg !== null && "scripts" in pkg ? pkg.scripts : null;
  const have = new Set(typeof scripts === "object" && scripts !== null ? Object.keys(scripts) : []);
  const name = ["desktop:dev", "dev", "start"].find((k) => have.has(k));
  return name ? `bun run ${name}` : "see its README.md";
}

if (import.meta.main) {
  const root = (await $`git rev-parse --show-toplevel`.quiet().text()).trim();
  process.chdir(root);
  const apps = new Set((await $`git ls-tree -d --name-only HEAD apps/`.quiet().text()).trim().split("\n").map((p) => p.replace(/^apps\//, "")).filter((a) => a && a !== "frameworks"));
  const app = process.argv[2];
  if (!app || !apps.has(app)) {
    if (app) console.log(`There is no app named "${app}".`);
    console.log(`Type: bun run get <name>\n\nThe apps:\n  ${[...apps].sort().join("\n  ")}\n\nEXAMPLES.md says what each one is.`);
    process.exit(app ? 1 : 0);
  }
  const sparse = (await $`git config --get core.sparseCheckout`.quiet().nothrow().text()).trim() === "true";
  const fetch = async (a: string) => { if (sparse && !existsSync(join(root, "apps", a))) await $`git sparse-checkout add apps/${a}`.quiet(); };
  if (sparse) { console.log(`Getting ${app}...`); await $`git sparse-checkout add ${SHARED}`.quiet(); }
  // Only ever adds: apps you got before stay, so you can collect several.
  const need = await closure(root, app, apps, fetch);
  const also = need.all.filter((a) => a !== app);
  if (also.length) console.log(`${app} also uses: ${also.join(", ")}`);
  console.log("Installing its packages (a minute or two the first time)...");
  // In a slim clone, install for every app already here too, so getting a second app keeps the first one working.
  const here = sparse ? readdirSync(join(root, "apps")).filter((a) => apps.has(a) && existsSync(join(root, "apps", a, "package.json"))) : [];
  const filters = [...new Set([...need.install, ...here])].flatMap((a) => ["--filter", `./apps/${a}`]);
  // An app the root workspace leaves out ("!apps/x" in package.json) installs in its own folder.
  const own = readFileSync(join(root, "package.json"), "utf8").includes(`"!apps/${app}"`);
  const done = own ? await $`bun install`.cwd(join(root, "apps", app)).nothrow() : await $`bun install ${filters}`.nothrow();
  if (done.exitCode !== 0) { console.log("\nThe install stopped. Read the red text above, then type the same command again."); process.exit(done.exitCode); }
  console.log(`\nDone. Now type:\n\n  cd apps/${app}\n  ${startOf(root, app)}\n`);
}
