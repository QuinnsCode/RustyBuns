// Run tests on the builder Mac over SSH (#2329). The builder holds a few warm
// checkouts (slots, made by scripts/builder-setup.sh); each run claims a free one, so agents can share it.
// What runs is your working tree as it is, committed or not, untracked files included. Nothing goes to GitHub.
//
//   bun run builder <base-ref>                 the suites the branch touched (what apps.yml would run)
//   bun run builder run <dir> <cmd...>         one command in <dir>, e.g. run apps/skate-tech-park bun test test/ramp.test.ts
//   bun run builder all [base-ref]             everything GitHub's typecheck and apps checks run (base default origin/main),
//                                              with no GitHub; a pass of a committed HEAD is written down as ready to merge
//   bun run builder passed                     what Bob passed, newest first, and whether each branch moved since
//   bun run builder nightly                    the last nightly desktop build on the builder (builder-nightly.sh) and its failures
//   bun run builder off | on                   shut or open this Mac's valve; bare `bun run builder` says which, and if Bob answers
//   bun run builder queue [base-ref]           send the pushed HEAD's suites (what both required checks run) to the test swarm
//   bun run builder join [--slots N]           this Mac takes test jobs from the swarm, N at a time (default 1), until Ctrl-C
//   bun run builder serve                      on Bob: he takes runs until Ctrl-C (and stays awake while he does), and shows
//                                              what he runs on a live board (scripts/builder-board.ts)
//   bun run builder watch                      that board from this Mac, over ssh
//
// Bob says when he takes work, not the runs: nothing is sent to him until `bun run builder serve` is running on him,
// which keeps `serving` in his builder folder fresh. Off, asleep, or not serving (valve shut), a run says so in one line
// and exits NOT_RUN (125) at once; `bun run builder --wait <...>` waits for him instead (#5839).
// If he goes away mid-run (ssh drops, a push hangs), the run doesn't fail: it starts over once he is back (with --wait),
// or says he is gone and exits NOT_RUN.
//
// The test swarm (apps/test-swarm, #4758) is a queue any of our Macs pulls from when GitHub is slow: SWARM_URL is its
// Worker and SWARM_TOKEN its bearer token (the owner's, from 1Password). With both set, a run that finds no builder
// queues a pushed, clean HEAD there too. A joined Mac keeps its slots in SWARM_DIR (default ~/.rustybuns/swarm).
//
// The valve (~/.rustybuns/valve, per machine) is the water main for heavy work here. Shut, nothing heavy runs on this Mac:
// tests and native builds go to the builder, and wait for him while he is off. Open, a run with no builder runs here.
// With no file it is shut when BUILDER_HOST is set (this Mac coordinates, the builder builds) and open otherwise.
//
// BUILDER_HOST is an ssh name (user@max.local, or a Tailscale name). BUILDER_DIR is the builder's folder,
// relative to its home (default builder). BUILDER_WORKERS caps the suites one run starts at once (default 4).
// Exits with the worst code. Only send your own branches: the builder runs what it gets.
// No builder (unset, or not serving): `run` runs its command here; a base-ref run names the
// suites GitHub CI will run and exits 0, so you push and let `bun run pr <n>` wait for them.
// The trust dial (`dial` in ci-tier.ts, #5477): a base-ref run's pass or fail is written down per agent and tier in
// ~/.rustybuns/trust.jsonl (BUILDER_TRUST). Five clean tier 0 or 1 runs in a row in two weeks, and that agent's next run is
// only the test files its diff changed in each app; a failure puts it back on the whole suite. `all` is always whole.
// Each run leaves a record on the builder (runs/<slot>.json and .log, then runs/done) for its menu bar: scripts/builder-bar.ts.
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, relative, resolve } from "node:path";
import { arr, check, num, obj, opt, str, type Of } from "../packages/util/src/guard.ts";
import { appDir, upFrom } from "./app-dirs.ts";
import { Matrix, report } from "./builder-nightly.ts";
import { cutShort, pump, runsBunTest } from "./ci-test-count.ts";
import { classify, dial, readVerdicts, tierLine, type Tier } from "./ci-tier.ts";

/** A row of ci-apps' matrix: one without an app, test and prep isn't a job. A group row ("borg+qcrm") runs from `dir`, the root. */
const line = str(Infinity, { min: 0 });
const Row = obj({ app: line, test: line, prep: line, boot: (v: unknown) => v === true, shard: (v: unknown) => (typeof v === "string" ? v : ""), dir: opt(line) });
export type Job = Of<typeof Row>;

// The `apps=` line of `ci-apps.ts test`: the apps with a test command or a boot check.
export function parseJobs(out: string): Job[] {
  const line = out.split("\n").find((l) => l.startsWith("apps="));
  if (!line) throw new Error("no apps= line in ci-apps output");
  const parsed: unknown = JSON.parse(line.slice(5));
  const jobs: Job[] = [];
  for (const row of check(Matrix, parsed)?.include ?? []) {
    const j = check(Row, row);
    if (j && (j.test || j.boot)) jobs.push(j);
  }
  return jobs;
}

// A commit of the working tree (untracked files too, .gitignore respected), built in a scratch index so
// the real index and the stash stack are never touched. HEAD itself when nothing changed. `force` (paths from the top)
// go in although git ignores them: a GLB a Blender job reads out of blender/out.
export async function snapshot(cwd: string, force: string[] = []): Promise<string> {
  const git = (...args: string[]) => Bun.$`git ${args}`.cwd(cwd).quiet();
  const scratch = `${tmpdir()}/remote-ci-index-${process.pid}-${Date.now()}`;
  await Bun.write(scratch, Bun.file(resolve(cwd, (await git("rev-parse", "--git-path", "index")).text().trim())));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: scratch };
    await Bun.$`git add -A`.cwd(cwd).env(env).quiet();
    if (force.length) await Bun.$`git add -f -- ${force}`.cwd(cwd).env(env).quiet();
    const tree = (await Bun.$`git write-tree`.cwd(cwd).env(env).quiet()).text().trim();
    const head = (await git("rev-parse", "HEAD")).text().trim();
    if (tree === (await git("rev-parse", "HEAD^{tree}")).text().trim()) return head;
    return (await git("commit-tree", tree, "-p", head, "-m", "remote-ci snapshot")).text().trim();
  } finally {
    await Bun.file(scratch).delete().catch(() => {});
  }
}

export type Valve = "on" | "off";
export const valveFile = () => `${process.env.RUSTYBUNS_HOME ?? `${homedir()}/.rustybuns`}/valve`;
// The file's text ("" when there is none) and BUILDER_HOST: an explicit on/off wins, else shut once there is a builder.
export const valveOf = (text: string, host = process.env.BUILDER_HOST): Valve =>
  text.trim() === "on" ? "on" : text.trim() === "off" || host ? "off" : "on";
export const valve = async (): Promise<Valve> => valveOf(await Bun.file(valveFile()).text().catch(() => ""));

// `pmset -g batt`: on power (AC, charging or charged), or the battery's percent while it drains. No pmset (a Linux
// builder) or no battery reads as on power.
export type Battery = { onPower: boolean; pct: number };
export function battery(pmset: string): Battery {
  const pct = Number(pmset.match(/(\d+)%/)?.[1] ?? 100);
  const draining = /Battery Power/.test(pmset) || /;\s*discharging/.test(pmset);
  return { onPower: !draining, pct };
}

// Bob on battery (the owner's rule, 2026-11-24): up to BATTERY_CAP suites at once; under LOW_PCT no new suite starts
// (a run already going finishes); at CUT_PCT `serve` cuts every running suite off (`cutOff`), and the run waits and starts over.
export const BATTERY_CAP = 3, LOW_PCT = 20, CUT_PCT = 13;
export const cutNow = (b: Battery) => !b.onPower && b.pct <= CUT_PCT;

// Where a run goes: the builder (with how many suites at once), here, or wait for him. A builder draining under LOW_PCT counts as off.
export type Plan = { where: "bob" | "here" | "wait"; cap: number; why?: string };
export function plan(v: Valve, up: boolean, batt: Battery, cap: number): Plan {
  const low = up && !batt.onPower && batt.pct < LOW_PCT;
  if (!up || low) {
    const why = low ? `builder is on battery at ${batt.pct}%` : "Bob isn't taking runs (on him: bun run builder serve)";
    return v === "off" ? { where: "wait", cap, why: `valve shut, waiting for Bob (${why})` } : { where: "here", cap, why };
  }
  if (!batt.onPower) { const n = Math.min(cap, BATTERY_CAP); return { where: "bob", cap: n, why: `builder is on battery (${batt.pct}%): ${n} suite${n === 1 ? "" : "s"} at a time` }; }
  return { where: "bob", cap };
}

export const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
const BUSY = 75;
// A run touches its slot's lock every HEARTBEAT_MS while it holds it, however long its tests take. A lock untouched
// for STALE_MIN is a run that died (its worker sent home, its ssh dropped, its Mac asleep): the next claim takes it back.
// It was 90 minutes with no heartbeat, and one dead run held its slot that long while every other run waited.
export const STALE_MIN = 3;
export const HEARTBEAT_MS = 60_000;
// A push to a slot that hasn't finished in this long is hung (seen at over 2 hours): give up and give the slot back.
export const PUSH_MS = 5 * 60_000;

export type Builder = { host: string; dir: string; ssh: string[] };

/** How every ssh shell remote-ci starts begins: the builder board (builder-board.ts) knows its shells by it. */
export const REMOTE_PATH = `export PATH="$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"`;
export function remote(b: Builder, script: string) {
  return Bun.spawn([...b.ssh, b.host, remoteScript(b, script)], { stdout: "pipe", stderr: "pipe" });
}

export async function stream(p: { stdout: ReadableStream<Uint8Array>; stderr: ReadableStream<Uint8Array>; exited: Promise<number> }, label: string, quiet = false) {
  let out = "";
  const pipe = async (s: ReadableStream<Uint8Array>) => {
    let rest = "";
    const dec = new TextDecoder();
    for await (const chunk of s) {
      const lines = (rest + dec.decode(chunk, { stream: true })).split("\n");
      rest = lines.pop()!;
      for (const line of lines) { out += line + "\n"; if (!quiet) console.log(`[${label}] ${line}`); }
    }
    if (rest) { out += rest; if (!quiet) console.log(`[${label}] ${rest}`); }
  };
  await Promise.all([pipe(p.stdout as ReadableStream<Uint8Array>), pipe(p.stderr as ReadableStream<Uint8Array>)]);
  return { code: await p.exited, out };
}

// What a run leaves on the builder for its menu bar (scripts/builder-bar.ts): runs/<slot>.json and .log while it
// runs, then both in runs/done, the last KEEP of them.
export type RunRecord = { who: string; cmd: string; started: number; ended?: number; code?: number };
const KEEP = 10;
export const LOG = (slot: string) => `L="$PWD/runs/${slot}.log"; `;
// The command's own exit code, not tee's, without pipefail (dash has none): each ssh shell has its own $$.
// A slot `serve` cut off has runs/<slot>.cut: nothing starts there, and what it killed exits CUT, not as a failure.
// Under LOW_PCT on battery nothing new starts either (plain sh, no tools but pmset: `p` is the number before the first %).
/** What a job or setup answers when Bob's battery stopped it: wait and start over, like LOST. */
export const CUT = 253;
export const GATE = `[ -e "\${L%.log}.cut" ] && exit ${CUT}; b=$(pmset -g batt 2>/dev/null); case "$b" in *"Battery Power"*) p=\${b%%\\%*}; p=\${p##*[!0-9]}; [ "\${p:-100}" -lt ${LOW_PCT} ] && exit ${CUT};; esac; `;
export const CUT_CHECK = `[ -e "\${L%.log}.cut" ] && exit ${CUT}; `;
/** How a suite's or run's exit code reads: a cut-off or a lost Bob is neither a pass nor a fail. */
export const outcome = (code: number) => code === CUT ? "cut off" : code === LOST ? "lost" : code ? "failed" : "passed";
export const teed = (cmd: string) => `${GATE}{ ${cmd}; echo $? > "$L.$$"; } 2>&1 | tee -a "$L"; c=$(cat "$L.$$"); rm -f "$L.$$"; ${CUT_CHECK}exit "\${c:-1}"`;
/** The script one suite runs in a slot over ssh, its output teed to the slot's log. */
export const jobScript = (slot: string, dir: string, cmd: string) => LOG(slot) + teed(`cd ${q(`${slot}/${dir}`)} && ${cmd}`);
/** What `remote` hands ssh for a script. */
export const remoteScript = (b: Pick<Builder, "dir">, script: string) => `${REMOTE_PATH}; cd ${q(b.dir)} && ${script}`;

// Claim a free slot, waiting while every slot is busy. The same round trip writes the slot's run record and
// reads the builder's battery. A claim that finds every slot busy leaves its record in runs/wait for the builder board
// (refreshed each try, gone once it gets a slot or a minute after it stops asking).
/** A builder slot's name, as the claim prints it. */
const SLOT = /^slot-[\w-]+$/;
// Taking a dead run's lock back ends what that run left running first: anything whose command line names the slot's
// folder (wrangler, workerd and esbuild from its node_modules, a hung `git-receive-pack '.../slot-3'`) or that sits in
// it (its `bun test`), and everything those started (a test's Chrome and its helpers, wherever they sit). They outlived
// their runs on Bob by days (#5337). $P is the slot's path as command lines name it, $R its real path (lsof reports cwds resolved).
const END_TREE = `{ pgrep -f -- "$P(/|'|[[:space:]]|$)"; pgrep -f -- "$R(/|'|[[:space:]]|$)"; `
  + `lsof -a -d cwd -Fpn 2>/dev/null | awk -v P="$R" '/^p/ { p = substr($0, 2) } /^n/ { n = substr($0, 2); if (n == P || index(n, P "/") == 1) print p }'; `
  + `echo --; ps -Ao pid=,ppid=; } 2>/dev/null | awk -v me=$$ 'x { pp[$1] = $2; next } $0 == "--" { x = 1; next } { k[$1] = 1 } `
  + `END { do { c = 0; for (p in pp) if (!(p in k) && (pp[p] in k)) { k[p] = 1; c = 1 } } while (c); for (p in k) if (p != me) print p }' | xargs kill -9 2>/dev/null; `;
const REAP = `for l in $(find locks -mindepth 1 -maxdepth 1 -type d -mmin +${STALE_MIN}); do P="$PWD/\${l#locks/}" R="$(pwd -P)/\${l#locks/}"; ${END_TREE}rmdir "$l"; done; `;
// Bob's battery at CUT_PCT: every held slot is marked cut first (so what dies exits CUT, and nothing new starts there),
// then its whole tree is killed and its run record goes. The lock stays for its run to give back (or REAP after STALE_MIN):
// freeing it here could hand a slot to a new claim that the old run's release then frees under it.
export const CUT_SCRIPT = `for l in locks/slot-*; do [ -d "$l" ] || continue; s="\${l#locks/}"; P="$PWD/$s" R="$(pwd -P)/$s"; : > "runs/$s.cut"; `
  + `${END_TREE}rm -f "runs/$s.json" "runs/$s.log"; echo "$s"; done`;
/** `serve`'s battery watcher, one reading: cut off every running suite in `dir` when `pmset` says CUT_PCT or under. The slots cut. */
export async function cutOff(dir: string, pmset: string): Promise<string[]> {
  if (!cutNow(battery(pmset))) return [];
  return (await Bun.$`sh -c ${CUT_SCRIPT}`.cwd(dir).quiet().nothrow().text()).split("\n").filter(Boolean);
}
export async function claim(b: Builder, rec?: RunRecord): Promise<{ slot: string; batt: Battery }> {
  const write = rec ? `printf '%s' ${q(JSON.stringify(rec))} > "runs/$d.json"; : > "runs/$d.log"; ` : "";
  const wait = rec ? `runs/wait/${rec.started}-${rec.who.replace(/[^\w.-]/g, "_")}.json` : "";
  // a lock is a folder; anything else there is junk (a heartbeat's touch after release once left a file at locks/slot-1, and
  // every claim after it read rmdir's complaint as its slot name and ran nowhere, over and over, for hours: 2026-11-22)
  const script = `mkdir -p locks runs/done runs/wait && find runs/wait -type f -mmin +1 -exec rm -f {} + 2>/dev/null; find locks -mindepth 1 -maxdepth 1 ! -type d -exec rm -f {} + 2>/dev/null; ${REAP}`
    + `for d in slot-*; do [ -d "$d/.git" ] && mkdir "locks/$d" 2>/dev/null && { rm -f "runs/$d.cut"; ${write}${wait && `rm -f ${wait}; `}echo "$d"; pmset -g batt 2>/dev/null; exit 0; }; done; `
    + `${wait && `printf '%s' ${q(JSON.stringify(rec))} > ${wait}; `}exit ${BUSY}`;
  for (let waited = false; ; waited = true) {
    const { code, out } = await stream(remote(b, script), "claim", true);
    if (code === 0) { const lines = out.trim().split("\n"), at = lines.findIndex((l) => SLOT.test(l)); return { slot: lines[at] ?? "", batt: battery(lines.slice(at + 1).join("\n")) }; }
    if (code !== BUSY) throw new Error(`could not reach the builder (${code}): ${out.trim() || "no slots? run scripts/builder-setup.sh there"}`);
    if (!waited) console.log("every builder slot is busy; waiting");
    await Bun.sleep(5000);
  }
}

// Give the slot back; with its record, mark the run done and keep only the last KEEP finished ones. Without one
// (a slot claimed and handed back unrun), its record goes.
// A run that didn't finish (stopped: code 130; lost or cut off: no record) may still be running there: killing the local
// ssh doesn't end its command on Bob. Its tree ends first, as REAP ends a dead run's, so the next claim never resets
// the slot under a suite that is still going (#6192).
export function release(b: Builder, slot: string, rec?: RunRecord) {
  const s = q(slot), id = q(`done/${rec?.started ?? 0}-${slot}`);
  const end = !rec || rec.code === undefined || rec.code === 130 ? `P="$PWD/"${s} R="$(pwd -P)/"${s}; ${END_TREE}` : "";
  const done = rec ? `printf '%s' ${q(JSON.stringify(rec))} > runs/${id}.json; mv -f runs/${s}.log runs/${id}.log 2>/dev/null; rm -f runs/${s}.json; `
    + `ls -t runs/done/*.json 2>/dev/null | tail -n +${KEEP + 1} | while read -r f; do rm -f "$f" "${"$"}{f%.json}.log"; done; `
    : `rm -f runs/${s}.json runs/${s}.log; `;
  return stream(remote(b, `${end}${done}rm -f runs/${s}.cut; rmdir locks/${s}`), "release", true);
}

// One push to the builder at a time from this Mac: each is a git pack-objects of up to 440 MB, and seven at once
// restarted the 16 GB office Mac (2026-11-23). A lock whose process is gone is taken back.
export async function pushLock(dir = `${process.env.RUSTYBUNS_HOME ?? `${homedir()}/.rustybuns`}/builder-push.lock`) {
  mkdirSync(dirname(dir), { recursive: true });
  for (let said = false; ; await Bun.sleep(500)) {
    try {
      mkdirSync(dir);
      writeFileSync(`${dir}/pid`, String(process.pid));
      return () => rmSync(dir, { recursive: true, force: true });
    } catch {
      if (!alive(dir)) { rmSync(dir, { recursive: true, force: true }); continue; }
      if (!said) console.log("waiting for another push to the builder");
      said = true;
    }
  }
}
function alive(dir: string) {
  let pid: number;
  try { pid = Number(readFileSync(`${dir}/pid`, "utf8")); } catch { return Date.now() - (statSync(dir, { throwIfNoEntry: false })?.mtimeMs ?? 0) < 30_000; }
  try { process.kill(pid, 0); return true; } catch (e) { return e instanceof Error && "code" in e && e.code === "EPERM"; }
}

/**
 * What runs on Bob before a push into the repo at `path` (#8180). A push packs all that repo's refs don't reach: with
 * its refs 160 commits behind main that was 650 MB, killed at PUSH_MS and sent again, forever. slot-1 has nearly all of
 * it from ordinary runs, so the newest of `commits` (the pushed one and its ancestors, newest first) that slot-1 holds is
 * fetched from there and kept at refs/cache/slot-1. And what killed pushes left in the repo (131 folders, 85 GB) goes
 * once a day old, only while no push is being received (pgrep's exit 1: it looked and found none).
 */
const catchUp = (path: string, commits: string[]) => `pgrep -f '[r]eceive-pack|[i]ndex-pack|[u]npack-objects' >/dev/null; [ $? -eq 1 ] && `
  + `find ${q(path)}/.git/objects -mindepth 1 -maxdepth 1 -type d -name 'tmp_objdir-incoming-*' -mmin +1440 -exec rm -rf {} +; `
  + `c=$(printf '%s\\n' ${commits.join(" ")} | git -C slot-1 cat-file --batch-check='%(objecttype) %(objectname)' | awk '$1 == "commit" { print $2; exit }'); `
  + `[ -z "$c" ] || git -C ${q(path)} -c gc.auto=0 fetch -q --no-tags "$PWD/slot-1" "+$c:refs/cache/slot-1"`;

/** Push `sha` to `ref` in the repo at `path` under Bob's builder folder, one push at a time from this Mac (pushLock),
 *  once Bob has caught that repo up from his slot-1 (`catchUp`; the push goes on if he couldn't). Both together are given
 *  up after PUSH_MS. Answers git's exit code: not 0 means Bob went away or the push hung. */
export async function pushTo(b: Builder, path: string, sha: string, ref: string, cwd: string): Promise<number> {
  const commits = (await Bun.$`git rev-list -n 500 ${sha}`.cwd(cwd).quiet().text()).trim().split("\n");
  const unlock = await pushLock();
  let going: { kill(): void } | undefined, late = false;
  const hung = setTimeout(() => { late = true; console.error(`the push to ${path} hung for ${PUSH_MS / 60_000} minutes; giving up`); going?.kill(); }, PUSH_MS);
  try {
    const caught = remote(b, catchUp(path, commits));
    going = caught;
    await stream(caught, "catch up", true);
    if (late) return 1;
    const push = Bun.spawn(["nice", "git", "push", "-q", `${b.host}:${b.dir}/${path}`, `+${sha}:${ref}`], {
      cwd, stdout: "inherit", stderr: "inherit", env: { ...process.env, GIT_SSH_COMMAND: b.ssh.join(" ") },
    });
    going = push;
    return await push.exited;
  } finally { clearTimeout(hung); unlock(); }
}

/** The file `bun run builder serve` keeps fresh in Bob's builder folder while he takes runs, and how often. */
export const SERVING = "serving";
const SERVE_BEAT_MS = 20_000;
const CUT_EVERY_MS = 15_000;
/** An ssh exit that means the connection, not the command: Bob went away. */
export const LOST = 255;

// One quick ssh round trip: true only while Bob is serving (`serving` touched in the last 2 minutes). Off, asleep,
// or not serving reads false, so nothing is sent to him until he says he takes runs.
export async function reachable(b: Builder): Promise<boolean> {
  const p = remote(b, `[ -n "$(find ${SERVING} -mmin -2 2>/dev/null)" ]`);
  const timer = setTimeout(() => p.kill(), 10_000);
  try { return (await p.exited) === 0; } finally { clearTimeout(timer); }
}

// typecheck.yml's steps, one after another, as one job: keep it in step with the workflow.
export const TYPECHECK = [
  "bun run typecheck", "bun scripts/conflict-markers.ts", "bun scripts/boundary-audit.ts", "bun scripts/migration-numbers.ts",
  "bun test ./scripts/conflict-markers.test.ts ./scripts/boundary-audit.test.ts ./scripts/ci-test-count.test.ts ./scripts/trial-github-cache.test.ts ./scripts/trial-flags.test.ts ./scripts/migration-numbers.test.ts",
  "bun run docs --check", "bun run site --check", "bun scripts/ci-guard.ts",
].join(" && ");

type RemoteJob = { label: string; dir: string; cmd: string };

/**
 * The jobs for `ci-apps.ts test`'s output: each touched app's suite, as apps.yml runs it. With `all`, everything both
 * required checks run: typecheck.yml as one job, apps.yml's packages, hooks and scripts suites when the branch touched
 * them, and each app's boot check. Not run: apps.yml's container images (Docker for linux/amd64); GitHub still builds those.
 */
export function ciJobs(out: string, all = false): RemoteJob[] {
  const apps = parseJobs(out).flatMap((j) => {
    const dir = j.dir || appDir(j.app);
    const steps = [j.test, all && j.boot ? `bun ${upFrom(dir)}scripts/boot.ts` : ""].filter(Boolean);
    // A shard's label is the test swarm's suite name for it ("codesplitter:2/3").
    return steps.length ? [{ label: j.shard ? `${j.app}:${j.shard}` : j.app, dir, cmd: [j.prep, ...steps].filter(Boolean).join(" && ") }] : [];
  });
  if (!all) return apps;
  const flag = (k: string) => out.split("\n").includes(`${k}=true`);
  return [
    { label: "typecheck", dir: ".", cmd: TYPECHECK },
    ...(flag("packages") ? [{ label: "packages", dir: ".", cmd: "bun test packages" }] : []),
    ...(flag("hooks") ? [{ label: "hooks", dir: ".", cmd: "bun test ./.claude/hooks" }] : []),
    ...(flag("scripts") ? [{ label: "scripts", dir: ".", cmd: "bun test ./scripts" }] : []),
    ...apps,
  ];
}

// The suites the branch touched, as apps.yml would run them (`all`: everything both checks run).
const touched = async (base: string, cwd: string, all = false) => ciJobs(await matrix(base, cwd), all);
const matrix = (base: string, cwd: string) => Bun.$`bun scripts/ci-apps.ts test ${base}`.cwd(cwd).text();

/**
 * The trust dial's targeted run: each touched app runs only the test files the diff changed in it, its shards folded into
 * one job. An app whose tests the diff didn't touch keeps its whole suite.
 */
export function targetedJobs(out: string, files: string[]): RemoteJob[] {
  const whole = ciJobs(out);
  const seen = new Set<string>();
  return parseJobs(out).flatMap((j) => {
    const dir = j.dir || appDir(j.app);
    const tests = files.flatMap((f) => (f.startsWith(`${dir}/`) && /\.test\.[cm]?[jt]sx?$/.test(f) ? [`./${relative(dir, f)}`] : []));
    const label = j.shard ? `${j.app}:${j.shard}` : j.app;
    if (!tests.length) return whole.filter((r) => r.label === label);
    if (seen.has(dir)) return [];
    seen.add(dir);
    return [{ label: j.app, dir, cmd: [j.prep, `bun test ${tests.map(q).join(" ")}`].filter(Boolean).join(" && ") }];
  });
}

// What `all` passed, one JSON line per commit, on this Mac beside the valve: the list to merge from when GitHub is back.
export const Pass = obj({ sha: str(64, { re: /^[0-9a-f]{40,64}$/ }), branch: str(200), base: str(200), at: num(0, 1e15), jobs: arr(str(200), 500) });
export type Pass = Of<typeof Pass>;
export const passedFile = () => process.env.BUILDER_PASSED ?? `${homedir()}/.rustybuns/passed.jsonl`;
export async function recordPass(p: Pass) {
  const file = Bun.file(passedFile());
  await Bun.write(file, ((await file.exists()) ? await file.text() : "") + JSON.stringify(p) + "\n");
}
export async function readPasses(): Promise<Pass[]> {
  const file = Bun.file(passedFile());
  if (!(await file.exists())) return [];
  return (await file.text()).split("\n").flatMap((line) => {
    try { const p = check(Pass, JSON.parse(line)); return p ? [p] : []; } catch { return []; }
  });
}

/** The newest pass per branch, newest first, each with what the branch's head is now ("" when the branch is gone). */
export async function passes(cwd: string): Promise<(Pass & { now: string })[]> {
  const latest = new Map<string, Pass>();
  for (const p of await readPasses()) latest.set(p.branch, p);
  const head = async (b: string) => {
    for (const ref of [b, `origin/${b}`]) {
      const r = await Bun.$`git rev-parse --verify --quiet ${ref}^{commit}`.cwd(cwd).quiet().nothrow();
      if (r.exitCode === 0) return r.text().trim();
    }
    return "";
  };
  const sorted = [...latest.values()].sort((a, b) => b.at - a.at);
  return Promise.all(sorted.map(async (p) => ({ ...p, now: await head(p.branch) })));
}

async function passed(cwd: string): Promise<number> {
  const list = await passes(cwd);
  if (!list.length) console.log(`nothing passed yet (${passedFile()})`);
  for (const p of list) {
    const state = !p.now ? "branch gone" : p.now === p.sha ? "ready" : "moved since: run it again";
    console.log(`${p.sha.slice(0, 8)} ${p.branch}: ${state} (${new Date(p.at).toLocaleString()}; ${p.jobs.join(", ")})`);
  }
  return 0;
}

// A `run` here is held to the same end as one on the builder: its output passes through and is read (#6591).
async function runHere(cmd: string[], cwd: string): Promise<number> {
  const line = cmd.join(" ");
  if (!runsBunTest(line)) return Bun.spawn(cmd, { cwd, stdio: ["inherit", "inherit", "inherit"] }).exited;
  const child = Bun.spawn(cmd, { cwd, stdin: "inherit", stdout: "pipe", stderr: "pipe" });
  let out = "";
  const add = (text: string) => { out += text; };
  await Promise.all([pump(child.stdout, process.stdout, add), pump(child.stderr, process.stderr, add)]);
  const code = await child.exited;
  const cut = code ? undefined : cutShort(line, out);
  if (cut) console.error(`cut short: ${cut}`);
  return cut ? 1 : code;
}

// No builder: one command runs here; every touched suite is GitHub CI's job, so say which and move on. With a swarm, a
// pushed HEAD is queued there as well, so whichever answers first (GitHub or one of our Macs) posts the checks.
export async function fallback(argv: string[], cwd: string, why: string): Promise<number> {
  if (argv[0] === "run") {
    console.log(`${why}: running here`);
    return runHere(argv.slice(2), resolve(cwd, argv[1]!));
  }
  const jobs = await touched(argv[0]!, cwd);
  console.log(`${why}: GitHub CI runs ${jobs.length ? jobs.map((j) => j.label).join(", ") : "no app suites"} for this branch`);
  if (swarm()) await queue(argv[0]!, cwd, true);
  console.log("push, then `bun run pr <n>` waits for them");
  return 0;
}

// The test swarm's Worker and token, when this Mac has them.
const swarm = () => (process.env.SWARM_URL && process.env.SWARM_TOKEN ? { url: process.env.SWARM_URL, token: process.env.SWARM_TOKEN } : undefined);
// Imported when used: build scripts import this file for `offload`, and their CI install may not have the swarm app's packages.
const runner = () => import("../apps/test-swarm/src/runner.ts");

/** `bun run builder queue`: HEAD's suites, as both required checks would run them, onto the swarm. Only a clean HEAD
 *  that origin has: a runner fetches the SHA from GitHub, and the statuses land on what the PR merges. `quiet`: from a
 *  fallback run, where not being pushed yet is normal and just skips it. */
export async function queue(base: string, cwd: string, quiet = false): Promise<number> {
  const s = swarm();
  if (!s) { console.error("SWARM_URL and SWARM_TOKEN aren't set: no test swarm to send to"); return 2; }
  const say = (why: string) => { (quiet ? console.log : console.error)(`not sent to the swarm: ${why}`); return quiet ? 0 : 1; };
  const branch = (await Bun.$`git rev-parse --abbrev-ref HEAD`.cwd(cwd).quiet().nothrow().text()).trim();
  const sha = (await Bun.$`git rev-parse HEAD`.cwd(cwd).quiet().text()).trim();
  if (!branch || branch === "HEAD") return say("HEAD isn't on a branch");
  if ((await Bun.$`git status --porcelain --untracked-files=no`.cwd(cwd).quiet().text()).trim()) return say("the working tree has uncommitted changes");
  const pushed = (await Bun.$`git ls-remote origin refs/heads/${branch}`.cwd(cwd).quiet().nothrow().text()).split(/\s/)[0];
  if (pushed !== sha) return say(`origin's ${branch} isn't at ${sha.slice(0, 8)}: push first`);
  const suites = (await touched(base, cwd, true)).map((j) => j.label);
  const res = await (await runner()).enqueue(s, { sha, branch, suites });
  if (!res?.ok) { say(`the swarm answered ${res ? res.status : "nothing"}`); return 1; }
  console.log(`queued ${suites.join(", ")} for ${sha.slice(0, 8)} on the swarm; its typecheck and apps statuses land on the PR`);
  return 0;
}

/** `bun run builder join [--slots N]`: this Mac takes jobs until Ctrl-C. Each slot looks its suite up with
 *  `ci-apps.ts test <root commit>` (every suite, as apps.yml asks when it has no base) at the job's own SHA, so a suite
 *  runs what that commit's checks would. */
async function joinSwarm(argv: string[], cwd: string): Promise<number> {
  const s = swarm();
  if (!s) { console.error("SWARM_URL and SWARM_TOKEN aren't set: no test swarm to join"); return 2; }
  const i = argv.indexOf("--slots"), slots = i < 0 ? 1 : Number(argv[i + 1]);
  if (!Number.isInteger(slots) || slots < 1 || slots > 16) { console.error("--slots takes 1 to 16"); return 2; }
  const remote = (await Bun.$`git remote get-url origin`.cwd(cwd).quiet().text()).trim();
  const stop = new AbortController();
  process.once("SIGINT", () => { console.log("leaving the swarm: running suites stop, and their jobs go back on the queue"); stop.abort(); });
  process.once("SIGTERM", () => stop.abort());
  await (await runner()).join({
    swarm: s, slots, source: cwd, remote, signal: stop.signal,
    name: (process.env.SWARM_NAME || (await Bun.$`hostname -s`.quiet().text()).trim()).slice(0, 70),
    home: process.env.SWARM_DIR ?? `${homedir()}/.rustybuns/swarm`,
    resolve: async (slot, suite) => {
      const root = (await Bun.$`git rev-list --max-parents=0 HEAD`.cwd(slot).quiet().nothrow().text()).split("\n")[0]!;
      const out = await Bun.$`bun scripts/ci-apps.ts test ${root}`.cwd(slot).quiet().nothrow();
      if (out.exitCode) return { why: `ci-apps.ts test failed at this commit:\n${out.stderr.toString().slice(-2000)}` };
      const job = ciJobs(out.text(), true).find((j) => j.label === suite);
      return job ? { dir: job.dir, cmd: job.cmd } : { why: `no suite "${suite}" at this commit (ci-apps.ts doesn't list it)` };
    },
  });
  return 0;
}

/** `bun run builder serve`, on Bob: he takes runs until Ctrl-C. `serving` stays fresh while this runs (a run is sent only
 *  then), and caffeinate keeps him awake so a run isn't cut off by sleep. Stopping lets running runs finish; new ones wait. */
async function serve(): Promise<number> {
  const dir = resolve(homedir(), process.env.BUILDER_DIR ?? "builder"), file = `${dir}/${SERVING}`;
  if (!(await Bun.file(`${dir}/slot-1/.git/HEAD`).exists())) { console.error(`no slots in ${dir}: run scripts/builder-setup.sh here first`); return 2; }
  const beat = () => Bun.write(file, `${new Date().toISOString()}\n`);
  await beat();
  const timer = setInterval(beat, SERVE_BEAT_MS);
  // His battery, his watcher: a client's ssh may be gone by the time he drains, so the cut-off happens here (CUT_PCT).
  const cut = Bun.which("pmset") ? setInterval(async () => { await cutOff(dir, await Bun.$`pmset -g batt`.quiet().nothrow().text()); }, CUT_EVERY_MS) : undefined;
  const awake = Bun.which("caffeinate") ? Bun.spawn(["caffeinate", "-i", "-w", String(process.pid)], { stdout: "ignore", stderr: "ignore" }) : null;
  console.log(`taking runs (${dir}); Ctrl-C to stop: runs already going finish, new ones wait for the next serve`);
  // What he is doing, live: a board on a terminal, one line per event when piped (scripts/builder-board.ts).
  const stop = new AbortController();
  process.once("SIGINT", () => stop.abort());
  process.once("SIGTERM", () => stop.abort());
  // The Blender queue (scripts/blender-queue.ts, #6007): one job at a time, in order, while he serves.
  const blender = (await import("./blender-queue.ts")).drain(dir, stop.signal, { log: () => {} });
  const { GATHER, show, swarmQueue } = await import("./builder-board.ts");
  const s = swarm();
  await show(() => Bun.$`sh -c ${GATHER}`.cwd(dir).quiet().nothrow().text(), stop.signal, { every: 1000, title: `${(await Bun.$`hostname -s`.quiet().nothrow().text()).trim() || "builder"} · taking runs · Ctrl-C to stop`, swarm: s && (() => swarmQueue(s)) });
  await blender;
  clearInterval(timer);
  clearInterval(cut);
  awake?.kill();
  await Bun.$`rm -f ${file}`.quiet().nothrow();
  console.log("not taking runs");
  return 0;
}

/** `bun run builder watch`: the same board as `serve` draws on Bob, from here, one ssh read every two seconds. */
async function watch(host: string | undefined): Promise<number> {
  if (!host) { console.error("BUILDER_HOST is not set: no builder to watch"); return 2; }
  const b = builder(host), stop = new AbortController();
  process.once("SIGINT", () => stop.abort());
  const { GATHER, show, swarmQueue } = await import("./builder-board.ts");
  const s = swarm();
  await show(async () => {
    // sh, not his login shell: zsh neither splits ${PS:-ps ...} nor lets a glob match nothing
    const r = await stream(remote(b, `sh -c ${q(GATHER)}`), "watch", true);
    return r.code === 0 ? r.out : `@error ssh to ${host} answered ${r.code}`;
  }, stop.signal, { every: 2000, title: `${host} · watching · Ctrl-C to stop`, swarm: s && (() => swarmQueue(s)) });
  return 0;
}

export const builder = (host: string): Builder =>
  ({ host, dir: process.env.BUILDER_DIR ?? "builder", ssh: (process.env.BUILDER_SSH ?? "ssh -o BatchMode=yes -o ConnectTimeout=5 -o ServerAliveInterval=15 -o ServerAliveCountMax=4").split(" ") });

// `bun run builder off|on` sets the valve; bare `bun run builder` says which way it is and whether the builder answers.
async function setValve(arg: string | undefined): Promise<number> {
  if (arg === "on" || arg === "off") await Bun.write(valveFile(), `${arg}\n`);
  const v = await valve(), host = process.env.BUILDER_HOST;
  const bob = host ? ((await reachable(builder(host))) ? `builder ${host} is taking runs` : `builder ${host} isn't taking runs (off, asleep, or not serving: bun run builder serve on him)`) : "no BUILDER_HOST";
  console.log(`valve ${v === "off" ? "shut: heavy work goes to the builder, and stops when he isn't serving (--wait to wait)" : "open: with no builder, work runs here"}; ${bob}`);
  return 0;
}

/** What `main` answers when it was given a commit (`at`) and the builder couldn't take it now: nothing ran. */
export const NOT_RUN = 125;

/** `at`: run that commit (it must be in `cwd`'s repo) instead of the working tree, on the builder only: no builder now
 *  (unset, off, charging) answers NOT_RUN at once instead of running here or waiting. scripts/ring-red.ts bisects with it. */
export async function main(argv: string[], cwd: string, at?: string): Promise<number> {
  if (argv[0] === "--help" || argv[0] === "-h") { console.log(help()); return 0; }
  const host = process.env.BUILDER_HOST;
  const wait = argv[0] === "--wait";
  if (wait) argv = argv.slice(1);
  const usage = "usage: bun run builder [on|off]  |  bun run builder --wait <base-ref|all|run ...>  |  bun run builder queue [base-ref]  |  bun run builder join [--slots N]  |  bun run builder serve  |  bun run builder watch  |  bun run builder <base-ref>  |  bun run builder all [base-ref]  |  bun run builder passed  |  bun run builder run <dir> <cmd...>  |  bun run builder nightly";
  if (!argv.length || argv[0] === "on" || argv[0] === "off") return setValve(argv[0]);
  if (argv[0] === "nightly") return nightly(host);
  if (argv[0] === "passed") return passed(cwd);
  if (argv[0] === "queue") return queue(argv[1] ?? "origin/main", cwd);
  if (argv[0] === "join") return joinSwarm(argv, cwd);
  if (argv[0] === "serve") return serve();
  if (argv[0] === "watch") return watch(host);
  const all = argv[0] === "all";
  if (all) argv = [argv[1] ?? "origin/main"];
  if (argv[0] === "run" && argv.length < 3) { console.error(usage); return 2; }
  const v = await valve();
  if (!host) {
    if (at) { console.error("BUILDER_HOST is not set: a run at a commit needs the builder"); return NOT_RUN; }
    if (v === "off") { console.error(`valve shut but BUILDER_HOST is not set, so nothing runs: \`bun run builder on\` to run here`); return 1; }
    return fallback(argv, cwd, "BUILDER_HOST is not set, so there is no builder (scripts/builder-setup.sh sets one up)");
  }
  const b = builder(host);
  const branch = (await Bun.$`git rev-parse --abbrev-ref HEAD`.cwd(cwd).quiet().nothrow().text()).trim();
  // Who, for the builder's menu bar and the trust dial: the worker (office/<name>), or the worktree's folder on a detached HEAD.
  const who = process.env.BUILDER_WHO || (branch && branch !== "HEAD" ? branch.replace(/^office\//, "") : basename(cwd));
  let tier: Tier | undefined;
  let jobs: { label: string; dir: string; cmd: string }[];
  if (argv[0] === "run") {
    jobs = [{ label: argv[1]!, dir: argv[1]!, cmd: argv.slice(2).map(q).join(" ") }];
  } else {
    const files = (await Bun.$`git diff --name-only ${argv[0]!}...HEAD`.cwd(cwd).quiet().nothrow().text()).split("\n").filter(Boolean);
    console.log(tierLine(files));
    const out = await matrix(argv[0]!, cwd);
    tier = classify(files);
    const d = all ? undefined : dial(await readVerdicts(), who, tier);
    if (d) console.log(d.why);
    jobs = d?.targeted ? targetedJobs(out, files) : ciJobs(out, all);
    if (!jobs.length) { console.log("no suites touched"); return 0; }
  }

  const rec: RunRecord = { who, started: Date.now(),
    cmd: argv[0] === "run" ? `${argv[1]}: ${argv.slice(2).join(" ")}` : `suites: ${jobs.map((j) => j.label).join(", ")}` };
  // the slot, its heartbeat, the push and every ssh, given back whatever ends the run (remote-ci-run.ts, #5736)
  return (await import("./remote-ci-run.ts")).run({ b, host, v, at, wait, all, tier, who, branch, argv, cwd, jobs, rec });
}

// `bun run builder nightly`: the last nightly desktop build's failures, read from the builder (or this Mac, when it is one).
async function nightly(host: string | undefined): Promise<number> {
  let text = "";
  if (host) {
    const b = builder(host);
    if (!(await reachable(b))) { console.log(`builder ${host} isn't taking runs`); return 1; }
    text = (await stream(remote(b, "cat nightly/results.json"), "nightly", true)).out;
  } else {
    const f = Bun.file(resolve(homedir(), "builder", "nightly", "results.json"));
    text = (await f.exists()) ? await f.text() : "";
  }
  const r = report(text);
  console.log(r.text);
  return r.ok ? 0 : 1;
}

/** The comment block at the top of this file, without its `//`: what `bun run builder --help` prints (#7001). */
function help(): string {
  const lines = readFileSync(import.meta.path, "utf8").split("\n");
  const end = lines.findIndex((l) => !l.startsWith("//"));
  return lines.slice(0, end).map((l) => l.replace(/^\/\/ ?/, "")).join("\n");
}

const top = async () => (await Bun.$`git rev-parse --show-toplevel`.cwd(process.cwd()).text()).trim();

// For a heavy build script, first thing: with the valve shut, run this same command on the builder instead and exit with
// its code. Open, or already on the builder (no BUILDER_HOST there), it returns and the build runs here.
// --optional is the web build's own call (`bun run build`, which a deploy runs and needs here), so it stays here.
export async function offload(): Promise<void> {
  if (!process.env.BUILDER_HOST || process.argv.includes("--optional") || (await valve()) === "on") return;
  const root = await top();
  const cmd = ["bun", relative(process.cwd(), process.argv[1]!), ...process.argv.slice(2)];
  process.exit(await main(["run", relative(root, process.cwd()) || ".", ...cmd], root));
}

if (import.meta.main) process.exit(await main(process.argv.slice(2), await top()));
