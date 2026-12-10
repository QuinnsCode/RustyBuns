// Where the generated stack's Alchemy state lives.
//
// Alchemy.localState() writes to `.alchemy/state` under the working directory,
// so a git worktree's state goes when the worktree does, and the next plan
// rediscovers (or duplicates) everything. With `state: "shared"` (the default)
// `.alchemy/state` is a symlink into the repo's common git dir, keyed by the
// app's path in the repo, so every worktree of the repo and the main checkout
// see one state per app. A lock beside it keeps two of them from running
// Alchemy against it at once.

import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { workerName, type RustyBunsConfig } from "./config.ts";
import { UsageError } from "./errors.ts";
import { check, field, int, isRecord, maybe, obj, str } from "@rustybuns/shell-bun/guard";

const pid = maybe(int(1, 2 ** 31));
/** The lock file a deploy holds, ours: who holds it. A field that's wrong reads as missing, a bad file as stale. */
const Held = obj({ pid, cwd: maybe(str(4096)), what: maybe(str(100)), child: pid });

/** `<git common dir>/rustybuns/alchemy/<app path in repo>`, or null outside git. */
export function sharedStateBase(projectDir: string): string | null {
  const git = (...args: string[]) => {
    const r = Bun.spawnSync(["git", "-C", projectDir, "rev-parse", ...args], { stderr: "ignore" });
    return r.exitCode === 0 ? r.stdout.toString().trim() : null;
  };
  const common = git("--path-format=absolute", "--git-common-dir");
  const prefix = git("--show-prefix");
  if (!common || prefix === null) return null;
  return join(common, "rustybuns", "alchemy", prefix.replace(/\/$/, "") || ".");
}

/**
 * Point `<projectDir>/.alchemy/state` at the shared dir. A real state dir left
 * from before moves there when the shared one is empty; otherwise this refuses
 * rather than pick one of two states. Returns the shared base, or null when the
 * state stays in the project.
 */
export function linkSharedState(projectDir: string): string | null {
  const base = sharedStateBase(projectDir);
  if (!base) return null;
  const shared = join(base, "state");
  const local = join(projectDir, ".alchemy", "state");
  const stat = lstatSync(local, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) {
    if (resolve(dirname(local), readlinkSync(local)) === shared) { mkdirSync(shared, { recursive: true }); return base; }
    rmSync(local);
  } else if (stat) {
    if (existsSync(shared) && readdirSync(shared).length)
      throw new Error(`${local} and the shared state in ${shared} both exist. Keep one: move the one you want to ${shared}, delete the other, then run again. Or set \`state: "project"\` in rustybuns.config.ts.`);
    mkdirSync(base, { recursive: true });
    rmSync(shared, { recursive: true, force: true });
    renameSync(local, shared);
    console.log(`moved .alchemy/state to ${shared}, shared by every worktree of this repo`);
  }
  mkdirSync(shared, { recursive: true });
  mkdirSync(dirname(local), { recursive: true });
  symlinkSync(shared, local, "dir");
  return base;
}

/** Record in the lock this process holds the pid of the child doing the work (alchemy). */
export function noteChild(base: string, pid: number) {
  const file = join(base, "lock");
  try {
    const held: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (isRecord(held) && field(held, "pid") === process.pid) writeFileSync(file, JSON.stringify({ ...held, child: pid }));
  } catch { /* no lock: nothing to note */ }
}

/** Turn a shared-state symlink back into a project-local dir (`state: "project"`). */
export function unlinkSharedState(projectDir: string) {
  const local = join(projectDir, ".alchemy", "state");
  if (!lstatSync(local, { throwIfNoEntry: false })?.isSymbolicLink()) return;
  rmSync(local);
  console.log(`.alchemy/state no longer points at the shared state; it starts empty here (the shared one is kept in ${sharedStateBase(projectDir)}/state)`);
}

const alive = (pid: number) => {
  try { process.kill(pid, 0); return true; } catch (e: any) { return e?.code === "EPERM"; }
};

/**
 * Take `<base>/lock` for this process, or throw naming who holds it. A lock
 * whose process is gone is taken over, unless the alchemy it started (noteChild)
 * is still running: a SIGKILLed deploy leaves that one writing the state.
 * Returns the release function.
 */
export function lockState(base: string, what: string): () => void {
  const file = join(base, "lock");
  mkdirSync(base, { recursive: true });
  for (let tries = 0; tries < 2; tries++) {
    let fd: number;
    try {
      fd = openSync(file, "wx");
    } catch (e: any) {
      if (e?.code !== "EEXIST") throw e;
      let held: ReturnType<typeof Held> = {};
      try { held = check(Held, JSON.parse(readFileSync(file, "utf8"))) ?? {}; } catch { /* half-written: a stale lock */ }
      if (held.pid && held.pid !== process.pid && alive(held.pid))
        throw new Error(`another \`rustybuns ${held.what ?? "deploy"}\` (pid ${held.pid}, in ${held.cwd ?? "?"}) is using this app's shared Alchemy state. Wait for it, or stop it.`);
      if (held.child && alive(held.child))
        throw new Error(`the alchemy a stopped \`rustybuns ${held.what ?? "deploy"}\` started (pid ${held.child}, in ${held.cwd ?? "?"}) is still running against this app's shared Alchemy state. Wait for it to finish, or stop it (kill -INT ${held.child}).`);
      rmSync(file, { force: true });
      continue;
    }
    writeSync(fd, JSON.stringify({ pid: process.pid, cwd: process.cwd(), what }));
    closeSync(fd);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      try { if (JSON.parse(readFileSync(file, "utf8")).pid === process.pid) rmSync(file, { force: true }); } catch { /* gone */ }
    };
    process.on("exit", release);
    return release;
  }
  throw new Error(`could not take the state lock ${file}`);
}

/**
 * The stage Alchemy will use: `--stage`, else $ALCHEMY_STAGE, else `live_$USER`. A `--stage`
 * with no name after it is a usage error: it used to read the next flag (`--stage --yes` was
 * stage "--yes"), so the deploy guards checked a stage other than the one Alchemy deployed.
 */
export function alchemyStage(args: string[], env: Record<string, string | undefined> = process.env): string {
  const at = args.findIndex((a) => a === "--stage" || a.startsWith("--stage="));
  if (at < 0) return env.ALCHEMY_STAGE || `live_${env.USER ?? ""}`;
  const v = args[at]!.includes("=") ? args[at]!.slice("--stage=".length) : args[at + 1];
  if (!v || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v))
    throw new UsageError({ message: `--stage needs a name (letters, digits, _ and -), got ${v === undefined ? "nothing" : JSON.stringify(v)}` });
  return v;
}

/**
 * With `targets.edge.adopt` and no Worker in this stage's state, Alchemy's plan
 * says `create` for resources it will take over by name. Say so, naming them,
 * so the plan isn't read as a fresh install. Null when there's nothing to say.
 */
export function adoptNote(projectDir: string, cfg: Pick<RustyBunsConfig, "name" | "bindings" | "targets">, stage: string): string | null {
  if (!cfg.targets.edge?.adopt) return null;
  const dir = join(projectDir, ".alchemy", "state", cfg.name, stage);
  if (existsSync(join(dir, "Worker.json"))) return null;
  const names = [`Worker ${workerName(cfg)}`];
  for (const b of Object.values(cfg.bindings ?? {})) {
    if (b.type === "d1") names.push(`D1 ${b.databaseName}`);
    if (b.type === "r2") names.push(`R2 ${b.bucketName}`);
  }
  return `no Alchemy state for stage ${stage} yet, and targets.edge.adopt is on: where the plan says \`create\` for ${names.join(", ")}, ` +
    `a deploy takes over the one already there by that name, if there is one. Anything else marked \`create\` is new.`;
}

/** App `app`'s (the rustybuns app beside `projectDir`, in `apps/<app>`) Worker state file in stage `stage`, if it has one. */
function workerState(projectDir: string, app: string, stage: string): string | undefined {
  const dir = resolve(projectDir, "..", app);
  const base = sharedStateBase(dir);
  return [base && join(base, "state"), join(dir, ".alchemy", "state")]
    .map((s) => s && join(s, app, stage, "Worker.json")).find((f): f is string => !!f && existsSync(f));
}

/** Whether app `app` (the rustybuns app beside `projectDir`, in `apps/<app>`) has a Worker in stage `stage`'s Alchemy state. */
export function deployedIn(projectDir: string, app: string, stage: string): boolean {
  return workerState(projectDir, app, stage) !== undefined;
}

/**
 * Durable Object bindings into another app (`app`) whose class that app's last deploy in `stage` doesn't export,
 * as "BINDING (class C in app)" (#4013). Cloudflare refuses the whole upload for one, so the deploy that binds it waits
 * for the other app's. An app not deployed in the stage is left to the ref (or a bootstrap stage), and a state file
 * that names no classes can't say, so neither is listed.
 */
export function unexportedClasses(projectDir: string, cfg: Pick<RustyBunsConfig, "bindings">, stage: string): { binding: string; className: string; app: string }[] {
  const out: { binding: string; className: string; app: string }[] = [];
  for (const [binding, b] of Object.entries(cfg.bindings ?? {})) {
    if (b.type !== "durable_object" || !b.app || b.scriptName) continue;
    const file = workerState(projectDir, b.app, stage);
    let state: unknown = null;
    try { state = file ? JSON.parse(readFileSync(file, "utf8")) : null; } catch { /* unreadable: can't say */ }
    const attr = isRecord(state) ? state.attr : undefined;
    const classes = isRecord(attr) ? attr.durableObjectNamespaces : undefined;
    if (isRecord(classes) && !(b.className in classes)) out.push({ binding, className: b.className, app: b.app });
  }
  return out;
}

/**
 * Make each app in `apps` (beside `projectDir`, in `apps/<app>`) readable from this app's state, so a
 * `Worker.ref`/`D1.Database.ref` into its stack resolves: Alchemy's local state only reads
 * `<cwd>/.alchemy/state/<stack>`, and each app's state is its own dir. Adds a relative symlink
 * `<our state>/<app>` -> `<their state>/<app>`. A real dir there is left alone (never moved or
 * replaced), as is a link to somewhere else that still resolves; a dangling one is repointed.
 * An app with no state yet gets nothing, so the ref still says it isn't deployed. Returns the links it made.
 */
export function linkReferencedStates(projectDir: string, apps: string[]): string[] {
  const made: string[] = [];
  const ours = join(projectDir, ".alchemy", "state");
  for (const app of apps) {
    const dir = resolve(projectDir, "..", app);
    const base = sharedStateBase(dir);
    const theirs = [base && join(base, "state", app), join(dir, ".alchemy", "state", app)]
      .find((s): s is string => !!s && existsSync(s));
    if (!theirs) continue;
    mkdirSync(ours, { recursive: true });
    const real = realpathSync(ours), link = join(real, app), target = realpathSync(theirs);
    if (target === link) continue;
    const stat = lstatSync(link, { throwIfNoEntry: false });
    if (stat && !stat.isSymbolicLink()) continue;
    if (stat) {
      if (!existsSync(link)) rmSync(link);
      else {
        if (realpathSync(link) !== target) console.log(`${link} points at ${readlinkSync(link)}, not ${app}'s state in ${target}; leaving it`);
        continue;
      }
    }
    symlinkSync(relative(real, target), link, "dir");
    made.push(link);
  }
  return made;
}

/**
 * A `bootstrap` stage's config with every binding into an app not yet deployed in that stage left out,
 * and the apps it waited on. Two apps that bind each other can't otherwise make a new stage: each one's
 * plan needs the other's Worker.
 */
export function bootstrapped<C extends Pick<RustyBunsConfig, "bindings">>(cfg: C, deployed: (app: string) => boolean): { cfg: C; waiting: string[] } {
  const waiting = new Set<string>();
  const bindings = Object.fromEntries(Object.entries(cfg.bindings ?? {}).filter(([, b]) => {
    const app = "app" in b ? b.app : undefined;
    if (!app || deployed(app)) return true;
    waiting.add(app);
    return false;
  }));
  return { cfg: { ...cfg, bindings }, waiting: [...waiting].sort() };
}

/**
 * `cfg` with each `optional` service binding left out unless its app is deployed (`deployed`; the caller says no
 * for every app in `dev`), and the apps left out. Without it the Worker still works, over the public internet.
 */
export function withoutAbsentOptional<C extends Pick<RustyBunsConfig, "bindings">>(cfg: C, deployed: (app: string) => boolean): { cfg: C; absent: string[] } {
  const absent = new Set<string>();
  const bindings = Object.fromEntries(Object.entries(cfg.bindings ?? {}).filter(([, b]) => {
    if (b.type !== "service" || !b.optional || deployed(b.app)) return true;
    absent.add(b.app);
    return false;
  }));
  return { cfg: { ...cfg, bindings }, absent: [...absent].sort() };
}

/**
 * Alchemy's plan says `create` for a Worker whose Durable Objects come over from another app (`transferredFrom`):
 * whether they move is only decided at upload, from what the account hosts. Say what will happen, and where the
 * deploy says it did, so the plan isn't read as empty classes. Null once this stage's Worker is in state.
 */
export function transferNote(projectDir: string, cfg: Pick<RustyBunsConfig, "name" | "bindings">, stage: string): string | null {
  if (existsSync(join(projectDir, ".alchemy", "state", cfg.name, stage, "Worker.json"))) return null;
  const moves = Object.entries(cfg.bindings ?? {}).flatMap(([k, b]) =>
    b.type === "durable_object" && b.transferredFrom ? [`${k} (class ${b.className}) from ${b.transferredFrom}`] : []);
  if (!moves.length) return null;
  return `first deploy of stage ${stage}: ${moves.join(", ")} move with their data if that Worker still hosts them ` +
    `(Cloudflare's transferred_classes); where it doesn't (a new stage), they start empty. The plan below still says \`create\`. ` +
    `The deploy's "durable object reconciliation" line names them under transferredClasses when they moved.`;
}
