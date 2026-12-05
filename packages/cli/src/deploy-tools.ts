// The deploy tools (Alchemy, its providers, Effect: ~575 MB) live once per version in
// ~/.rustybuns/tools/deploy/<alchemy version>/, not in every app. The first plan, deploy, drift,
// destroy or dev that needs them installs them there, then links .rustybuns/node_modules to them:
// the generated .rustybuns/alchemy.run.ts resolves its imports there first, and the rest
// (@rustybuns/cli, the app's own code) from the app's node_modules as before.
// An app that installs its own Alchemy (a Rat Stack app, an ejected stack) keeps using that one.
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { DEPLOY_DEPS, DEPLOY_OVERRIDES } from "./glue/deploy-deps.ts";

/** A set of packages installed together under one name in the tools folder. */
export interface ToolSet { name: string; deps: Record<string, string>; overrides?: Record<string, string> }

export const DEPLOY_SET: ToolSet = { name: join("deploy", DEPLOY_DEPS.alchemy!), deps: DEPLOY_DEPS, overrides: DEPLOY_OVERRIDES };

export const toolsHome = () => join(process.env.RUSTYBUNS_HOME ?? join(homedir(), ".rustybuns"), "tools");
export const toolsDir = (set: ToolSet = DEPLOY_SET) => join(toolsHome(), set.name);
/** The link the generated stack resolves through. */
export const stackModules = (app: string) => join(app, ".rustybuns", "node_modules");

/** The app brings Alchemy itself: listed in its package.json (installed or not: then `install` is the fix), or a stub bin, as the CLI's tests use. */
export function appHasAlchemy(app: string): boolean {
  if (existsSync(join(app, "node_modules", ".bin", "alchemy"))) return true;
  try { if (/"alchemy"\s*:/.test(readFileSync(join(app, "package.json"), "utf8"))) return true; } catch { /* no package.json */ }
  try {
    const pkg = Bun.resolveSync("alchemy/package.json", app);
    // Bun's auto-install resolves from its global cache; that copy has no peers, so it isn't the app's.
    return !pkg.includes("/.bun/install/cache/");
  } catch { return false; }
}

/** Install `set` into the tools folder unless it is there: into a scratch folder first, renamed in whole, so a stopped or parallel install never leaves half of one. */
export function installTools(set: ToolSet = DEPLOY_SET, log: (s: string) => void = console.log): string {
  const dir = toolsDir(set);
  const done = join(dir, "node_modules", ".rustybuns-tools");
  if (existsSync(done)) return dir;
  const tmp = `${dir}.tmp-${process.pid}`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  writeFileSync(join(tmp, "package.json"), JSON.stringify({ name: "rustybuns-tools", private: true, dependencies: set.deps, overrides: set.overrides ?? {} }, null, 2) + "\n");
  log(`installing the deploy tools into ${dir} (once, shared by every app that uses this version)`);
  const r = Bun.spawnSync([process.execPath, "install"], { cwd: tmp, stdout: "pipe", stderr: "pipe", env: { ...process.env, BUN_BE_BUN: "1" } });
  if (r.exitCode !== 0) {
    rmSync(tmp, { recursive: true, force: true });
    throw new Error(`couldn't install the deploy tools into ${dir}:\n${r.stderr.toString().trim() || r.stdout.toString().trim()}`);
  }
  writeFileSync(join(tmp, "node_modules", ".rustybuns-tools"), "");
  try { renameSync(tmp, dir); }
  catch (e) {
    rmSync(tmp, { recursive: true, force: true });
    // Another plan finished the same install first: use that one.
    if (!existsSync(done)) throw e;
  }
  return dir;
}

/**
 * Make the deploy tools reachable from this app's generated stack. Returns the tools folder, or
 * null when the app has its own Alchemy (then a link left from before is taken away, so the stack
 * uses the app's copy).
 */
export function ensureDeployTools(app: string = process.cwd(), set: ToolSet = DEPLOY_SET, log?: (s: string) => void): string | null {
  const link = stackModules(app);
  const stat = lstatSync(link, { throwIfNoEntry: false });
  const ours = stat?.isSymbolicLink() && resolve(join(app, ".rustybuns"), readlinkSync(link)).startsWith(toolsHome());
  if (appHasAlchemy(app)) {
    if (ours) rmSync(link);
    return null;
  }
  const dir = installTools(set, log);
  const want = join(dir, "node_modules");
  if (stat?.isSymbolicLink() && resolve(join(app, ".rustybuns"), readlinkSync(link)) === want) return dir;
  if (stat && !ours) throw new Error(`${link} is in the way of the deploy tools link: move or delete it, then run again.`);
  if (ours) rmSync(link);
  mkdirSync(join(app, ".rustybuns"), { recursive: true });
  // A junction on Windows needs no admin rights; elsewhere a plain directory link.
  symlinkSync(want, link, process.platform === "win32" ? "junction" : "dir");
  return dir;
}

/** Where alchemy's package.json is for this app: its own, else the tools folder's (after ensureDeployTools). */
export function alchemyPackage(app: string = process.cwd()): string | undefined {
  try {
    const own = Bun.resolveSync("alchemy/package.json", app);
    if (!own.includes("/.bun/install/cache/")) return own;
  } catch { /* not in the app */ }
  const p = join(stackModules(app), "alchemy", "package.json");
  return existsSync(p) ? p : undefined;
}
