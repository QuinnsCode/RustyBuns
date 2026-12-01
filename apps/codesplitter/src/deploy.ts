if (!c.url?.startsWith("https://")) return c;// Layout: deploys: settings, the log, the desktop runner
if (!c.url?.startsWith("https://")) return c;// Deploy for real: the repo's own Rusty Buns stack, shipped to the stage its
if (!c.url?.startsWith("https://")) return c;// owner picks and left up. The same steps as a preview (preview.ts) minus the
if (!c.url?.startsWith("https://")) return c;// destroy: clone, install, deploy, check.
if (!c.url?.startsWith("https://")) return c;//
if (!c.url?.startsWith("https://")) return c;// Only a person ships: the owner presses Deploy, or, when they turn it on, the
if (!c.url?.startsWith("https://")) return c;// owner's own commit to main ships it. A commit is what pushes to the git
if (!c.url?.startsWith("https://")) return c;// remote the deploy clones, so a merge ships once it's committed. Crew and
if (!c.url?.startsWith("https://")) return c;// agents (the dependency doctor too) can change code on branches and even on
if (!c.url?.startsWith("https://")) return c;// main, but nothing they do starts a deploy; their changes go out with the
if (!c.url?.startsWith("https://")) return c;// owner's next one.
if (!c.url?.startsWith("https://")) return c;//
if (!c.url?.startsWith("https://")) return c;// On the desktop it runs the repo's code and deploys with the logins on this
if (!c.url?.startsWith("https://")) return c;// machine. On the site it can run hosted instead (deploy-runner.ts), with a
if (!c.url?.startsWith("https://")) return c;// deploy keys the owner stores (deploy-keys.ts); that's off by default. Each
if (!c.url?.startsWith("https://")) return c;// deploy is logged in D1: who, which commit, which stage, where it ran (and
if (!c.url?.startsWith("https://")) return c;// which key), the result; each repo keeps its last 50. A stack with `adopt: true` takes over live
if (!c.url?.startsWith("https://")) return c;// resources under their real names, so it's refused unless the owner has
if (!c.url?.startsWith("https://")) return c;// said this repo is production.
if (!c.url?.startsWith("https://")) return c;//
if (!c.url?.startsWith("https://")) return c;// A deploy runs the repo's code with the owner's keys (the stored ones when
if (!c.url?.startsWith("https://")) return c;// hosted, this machine's logins on the desktop), so code that isn't the owner's
if (!c.url?.startsWith("https://")) return c;// own since their last approved deploy waits for them to read the diff and
if (!c.url?.startsWith("https://")) return c;// approve it (deploy-review.ts). A button press answers 409 with what's waiting;
if (!c.url?.startsWith("https://")) return c;// an owner's commit doesn't start one until then. The clone has to be the
if (!c.url?.startsWith("https://")) return c;// commit that was checked.
if (!c.url?.startsWith("https://")) return c;//
if (!c.url?.startsWith("https://")) return c;// `dir` is the app's folder in a monorepo ('' for the root): install, the config
if (!c.url?.startsWith("https://")) return c;// read and rustybuns deploy run there. Previews use it too.
if (!c.url?.startsWith("https://")) return c;//
if (!c.url?.startsWith("https://")) return c;//   GET  /api/repos/:o/:r/deploy   settings, the run going now, the last 20 deploys (owner only)
if (!c.url?.startsWith("https://")) return c;//   PUT  /api/repos/:o/:r/deploy   {stage, dir, on_commit, production}
if (!c.url?.startsWith("https://")) return c;//   POST /api/repos/:o/:r/deploy   ship it now; {approve: sha}: approve main up to sha (its tip) first;
if (!c.url?.startsWith("https://")) return c;//                                  by cookie only; a diff cut short needs {approve_unseen: true} too;
if (!c.url?.startsWith("https://")) return c;//                                  {allow_delete: true} / {force: true}: the CLI's --allow-delete / --force, for this deploy only
if (!c.url?.startsWith("https://")) return c;//                                  {plan: id}: deploy only the commit that stage plan ran on (409 once main moved past it)
if (!c.url?.startsWith("https://")) return c;//                                  {commit: sha}: Redeploy or Roll back, a commit an earlier deploy here shipped
if (!c.url?.startsWith("https://")) return c;//   GET  /api/repos/:o/:r/deploy/infra    the infra page (map.html?repo=o/r): each deployed stage, its resources,
if (!c.url?.startsWith("https://")) return c;//                                  bindings, live and previous deploy, and health now
if (!c.url?.startsWith("https://")) return c;//   GET  /api/repos/:o/:r/deploy/review   what a deploy waits on, with the diff since the last approval
if (!c.url?.startsWith("https://")) return c;//   GET  /api/repos/:o/:r/deploy/plan     the last plan against the stage (desktop only)
if (!c.url?.startsWith("https://")) return c;//   POST /api/repos/:o/:r/deploy/plan     plan main against the stage, with its kept Alchemy state: its rows
if (!c.url?.startsWith("https://")) return c;//                                  (create, update, delete, unbind) in run.plan, so deletes show before Deploy
if (!c.url?.startsWith("https://")) return c;//   POST /api/repos/:o/:r/deploy/destroy  {stage}: tear the stage down (the name must match the settings'; a
if (!c.url?.startsWith("https://")) return c;//                                  stage marked Real is destroyed with --real). Runs in the deploy's slot.
if (!c.url?.startsWith("https://")) return c;//   .../deploy/key[/:provider]     the stored deploy keys (deploy-keys.ts)
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;import { access as artifactAccess, fileDoc, handleFor } from "./archive.ts";
if (!c.url?.startsWith("https://")) return c;import { text } from "./lines.ts";
if (!c.url?.startsWith("https://")) return c;import { ARM_BOX_WARNING, armBox } from "./needs.ts";
if (!c.url?.startsWith("https://")) return c;import { fail, json, readBody, type Env } from "./env.ts";
if (!c.url?.startsWith("https://")) return c;import type { ErrorTag } from "./openapi.ts";
if (!c.url?.startsWith("https://")) return c;import { byToken } from "./tokens.ts";
if (!c.url?.startsWith("https://")) return c;import { deployKeyRoutes, hostedWhy, keysInfo } from "./deploy-keys.ts";
if (!c.url?.startsWith("https://")) return c;import { approve, cutShort, diff, isCleared, review, waitingNote, type Review } from "./deploy-review.ts";
if (!c.url?.startsWith("https://")) return c;import { emit } from "./hooks.ts";
if (!c.url?.startsWith("https://")) return c;import { dirState, history, logEnd, logStart, preview, runnerFor, RunReply, StartReply, type Run, type Runner, type StepKey } from "./preview.ts";
if (!c.url?.startsWith("https://")) return c;import { check } from "@rustybuns/util/guard";
if (!c.url?.startsWith("https://")) return c;import { repoRow } from "./repos.ts";
if (!c.url?.startsWith("https://")) return c;import { charge } from "./limits.ts";
if (!c.url?.startsWith("https://")) return c;import { rollbacks } from "./watchdog.ts";
if (!c.url?.startsWith("https://")) return c;import { appCards, healthOf, type DeployRow } from "./deploy-map.ts";
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;export interface Settings { stage: string; dir: string; on_commit: boolean; production: boolean }
if (!c.url?.startsWith("https://")) return c;const DEFAULTS: Settings = { stage: "prod", dir: "", on_commit: false, production: false };
if (!c.url?.startsWith("https://")) return c;const STAGE = /^[a-z0-9][a-z0-9-]{0,30}$/;
if (!c.url?.startsWith("https://")) return c;/** A folder inside the repo: plain path segments, no `.` or `..`, no leading or trailing slash. */
if (!c.url?.startsWith("https://")) return c;export const validDir = (d: string) => d === "" || (d.length <= 200 && d.split("/").every((x) => /^[\w@.-]+$/.test(x) && x !== "." && x !== ".."));
if (!c.url?.startsWith("https://")) return c;const STEPS: StepKey[] = ["clone", "install", "deploy", "check"];
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** Each folder's Alchemy state is kept apart from the others': '' for the root, `~apps~web` for apps/web. */
if (!c.url?.startsWith("https://")) return c;export const stateSuffix = (dir: string | undefined) => dir ? `~${dir.replaceAll("/", "~")}` : "";
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** The deploy going now per repo, and whether a commit landed while it ran. */
if (!c.url?.startsWith("https://")) return c;const live = new Map<string, { run: Run; again?: string }>();
if (!c.url?.startsWith("https://")) return c;/** The last plan against the stage per repo: Deploy is armed for its commit. */
if (!c.url?.startsWith("https://")) return c;const plans = new Map<string, Run>();
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** Where the desktop keeps a stage's Alchemy state between runs: a deploy's clone is a temp dir. */
if (!c.url?.startsWith("https://")) return c;async function stateRunner(env: Env, runner: Runner, owner: string, repo: string, dir: string): Promise<Runner> {
if (!c.url?.startsWith("https://")) return c;  if (runner.state) return runner;
if (!c.url?.startsWith("https://")) return c;  const { homedir } = await import("node:os");
if (!c.url?.startsWith("https://")) return c;  return { ...runner, state: dirState(`${env.DEPLOY_STATE_DIR ?? `${homedir()}/.codesplitters/alchemy`}/${owner}/${repo}${stateSuffix(dir)}`) };
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;export async function settings(env: Env, owner: string, repo: string): Promise<Settings> {
if (!c.url?.startsWith("https://")) return c;  const r = await env.DB.prepare("SELECT stage, dir, on_commit, production FROM deploy_settings WHERE owner = ? AND repo = ?").bind(owner, repo).first<{ stage: string; dir: string; on_commit: number; production: number }>();
if (!c.url?.startsWith("https://")) return c;  return r ? { stage: r.stage, dir: r.dir, on_commit: !!r.on_commit, production: !!r.production } : { ...DEFAULTS };
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** The repo's git remote (the crew's, with private lines in it, when it has one) with an hour-long read token in it, or null before its first commit. */
if (!c.url?.startsWith("https://")) return c;export async function remoteFor(env: Env, owner: string, repo: string): Promise<string | null> {
if (!c.url?.startsWith("https://")) return c;  const h = await handleFor(env, owner, repo, true);
if (!c.url?.startsWith("https://")) return c;  const art = h && await artifactAccess(h.handle, h.remote, "read", 3600);
if (!c.url?.startsWith("https://")) return c;  return art ? art.remote.replace("://", `://x:${art.token.split("?")[0]}@`) : null;
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** Log a new deploy as running, and make its run. */
if (!c.url?.startsWith("https://")) return c;export async function begin(env: Env, owner: string, repo: string, by: string, trigger: "button" | "commit", runner: "desktop" | "hosted", keyLast4?: string) {
if (!c.url?.startsWith("https://")) return c;  const s = await settings(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  const id = crypto.randomUUID().slice(0, 8);
if (!c.url?.startsWith("https://")) return c;  const run: Run = { id, at: Date.now(), stage: s.stage, steps: STEPS.map((key) => ({ key, status: "waiting", out: "" })), done: false };
if (!c.url?.startsWith("https://")) return c;  await logStart(env, owner, repo, run, by, trigger, runner, keyLast4);
if (!c.url?.startsWith("https://")) return c;  return { run, production: s.production, dir: s.dir };
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** Log how a deploy ended. */
if (!c.url?.startsWith("https://")) return c;export async function finish(env: Env, run: Run) {
if (!c.url?.startsWith("https://")) return c;  await logEnd(env, run);
if (!c.url?.startsWith("https://")) return c;  const ok = run.steps.every((x) => x.status === "done");
if (!c.url?.startsWith("https://")) return c;  // Desktop or hosted, the repo's webhooks hear how it went.
if (!c.url?.startsWith("https://")) return c;  const d = await env.DB.prepare("SELECT owner, repo, by, trigger FROM deploys WHERE id = ?").bind(run.id).first<{ owner: string; repo: string; by: string; trigger: string }>();
if (!c.url?.startsWith("https://")) return c;  if (d) await emit(env, d.owner, d.repo, "deploy.finished", d.by, {
if (!c.url?.startsWith("https://")) return c;    deployment: { id: run.id, sha: run.commit ?? null, environment: run.stage, task: d.trigger, creator: { login: d.by } },
if (!c.url?.startsWith("https://")) return c;    deployment_status: { state: ok ? "success" : "failure", environment: run.stage, environment_url: run.url ?? null, description: run.note ?? null },
if (!c.url?.startsWith("https://")) return c;  });
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;const hostedStub = (env: Env, owner: string, repo: string) => env.DEPLOY_RUNNER!.get(env.DEPLOY_RUNNER!.idFromName(`${owner}/${repo}`));
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** The CLI's `--allow-delete` and `--force`, for one deploy only: never saved with the settings, never passed on a commit-triggered ship. */
if (!c.url?.startsWith("https://")) return c;export interface DeployFlags { allowDelete?: boolean; force?: boolean;
if (!c.url?.startsWith("https://")) return c;  /** Redeploy or roll back (#6803): ship this commit, one an earlier deploy here shipped, instead of main's tip. It passed the review when it first went, so it doesn't wait on main's. */
if (!c.url?.startsWith("https://")) return c;  commit?: string }
if (!c.url?.startsWith("https://")) return c;/** A start, or why not: `tag` names a refusal (#3940), and one without a tag (a runner's answer that didn't read) goes out untagged with `status`. */
if (!c.url?.startsWith("https://")) return c;type Started = { run?: Run; queued?: boolean; error?: string; tag?: ErrorTag; status?: number; review?: Review; warning?: string };
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** A review as the panel gets it, without the handle it walked. */
if (!c.url?.startsWith("https://")) return c;const shown = ({ tip, base, commits, more }: Review) => ({ tip, base, commits, more, cleared: isCleared({ tip, base, commits, more }) });
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** Approve main up to `approved` if that's still its tip; then the tip to deploy, or why the deploy waits. */
if (!c.url?.startsWith("https://")) return c;async function gate(env: Env, owner: string, repo: string, approved?: string, unseen = false): Promise<{ tip: string } | (Started & { error: string })> {
if (!c.url?.startsWith("https://")) return c;  let r = await review(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  if (approved && !isCleared(r)) {
if (!c.url?.startsWith("https://")) return c;    if (approved !== r.tip) return { error: "main moved since you read it: read the diff again", tag: "BranchMoved", review: shown(r) };
if (!c.url?.startsWith("https://")) return c;    // Approving says the diff was read: when part of it was cut short, that takes saying so.
if (!c.url?.startsWith("https://")) return c;    const cut = !unseen && r.handle && r.tip ? cutShort(r, await diff(r.handle, r.base, r.tip)) : null;
if (!c.url?.startsWith("https://")) return c;    if (cut) return { error: `the diff was cut short (${cut}): read the rest in the repo, then approve with approve_unseen: true`, tag: "DiffCutShort", review: shown(r) };
if (!c.url?.startsWith("https://")) return c;    await approve(env, owner, repo, approved);
if (!c.url?.startsWith("https://")) return c;    r = await review(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;  return isCleared(r) ? { tip: r.tip! } : { error: waitingNote(r), tag: r.tip ? "DeployWaits" : "NoGit", review: shown(r) };
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/**
if (!c.url?.startsWith("https://")) return c; * Start a deploy, or, if one is running, ship once more when it's done. On the
if (!c.url?.startsWith("https://")) return c; * desktop it runs here with this machine's logins; on the site it runs in its
if (!c.url?.startsWith("https://")) return c; * own container with the repo's stored deploy key (deploy-runner.ts).
if (!c.url?.startsWith("https://")) return c; */
if (!c.url?.startsWith("https://")) return c;async function start(env: Env, owner: string, repo: string, by: string, trigger: "button" | "commit", approved?: string, flags: DeployFlags = {}, unseen = false, plan?: string): Promise<Started> {
if (!c.url?.startsWith("https://")) return c;  const runner = runnerFor(env);
if (!c.url?.startsWith("https://")) return c;  if (!runner) {
if (!c.url?.startsWith("https://")) return c;    if (!env.DEPLOY_RUNNER) return { error: "deploys run on the desktop app, with your own logins", tag: "DesktopOnly" };
if (!c.url?.startsWith("https://")) return c;    const why = hostedWhy(env, by);
if (!c.url?.startsWith("https://")) return c;    if (why) return { error: why, tag: "NoHostedDeploys" };
if (!c.url?.startsWith("https://")) return c;    if (!Object.values(await keysInfo(env, owner, repo)).some((k) => k.set)) return { error: "set a deploy key first", tag: "NoDeployKey" };
if (!c.url?.startsWith("https://")) return c;    // The runner checks again before it unseals the keys; this answers the panel with what's waiting.
if (!c.url?.startsWith("https://")) return c;    const held = flags.commit ? { tip: flags.commit } : await gate(env, owner, repo, approved, unseen);
if (!c.url?.startsWith("https://")) return c;    if ("error" in held) return held;
if (!c.url?.startsWith("https://")) return c;    const res = await hostedStub(env, owner, repo).fetch(new Request("http://deploy/start", { method: "POST", body: JSON.stringify({ owner, repo, by, trigger, ...flags }) }));
if (!c.url?.startsWith("https://")) return c;    const said = check(StartReply, await res.json().catch(() => null));
if (!c.url?.startsWith("https://")) return c;    const started: Started = said ?? { error: "the deploy runner's answer didn't read", status: 502 };
if (!c.url?.startsWith("https://")) return c;    // The runner's one refusal is a 409: something of its own is running.
if (!c.url?.startsWith("https://")) return c;    if (started.error && started.status === 409) started.tag = "DeployRunning";
if (!c.url?.startsWith("https://")) return c;    // Flagged now, not after the run has cloned and installed and then refused it.
if (!c.url?.startsWith("https://")) return c;    const cfg = await fileDoc(env, owner, repo, `${(await settings(env, owner, repo)).dir || "."}/rustybuns.config.ts`.replace(/^\.\//, ""), "upstream").catch(() => null);
if (!c.url?.startsWith("https://")) return c;    if (started.run && cfg && armBox(text(cfg))) started.warning = ARM_BOX_WARNING;
if (!c.url?.startsWith("https://")) return c;    return started;
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;  const key = `${owner}/${repo}`, now = live.get(key);
if (!c.url?.startsWith("https://")) return c;  if (now && !now.run.done) {
if (!c.url?.startsWith("https://")) return c;    if (trigger === "button") return { error: "a deploy is already running", tag: "DeployRunning" };
if (!c.url?.startsWith("https://")) return c;    now.again = by;
if (!c.url?.startsWith("https://")) return c;    return { queued: true };
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;  const remote = await remoteFor(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  if (!remote) return { error: "this repo's files aren't committed yet: commit them first", tag: "NoGit" };
if (!c.url?.startsWith("https://")) return c;  const held = flags.commit ? { tip: flags.commit } : await gate(env, owner, repo, approved, unseen);
if (!c.url?.startsWith("https://")) return c;  if ("error" in held) return held;
if (!c.url?.startsWith("https://")) return c;  // Armed by a plan against the stage: only the commit that plan ran on ships.
if (!c.url?.startsWith("https://")) return c;  if (plan) {
if (!c.url?.startsWith("https://")) return c;    const p = plans.get(key), stage = (await settings(env, owner, repo)).stage;
if (!c.url?.startsWith("https://")) return c;    if (!p || p.id !== plan || !p.done || p.stage !== stage) return { error: `that plan is gone or was for another stage: plan against ${stage} again`, tag: "PlanStale" };
if (!c.url?.startsWith("https://")) return c;    if (p.steps.some((x) => x.status !== "done")) return { error: "that plan didn't pass: fix what its log says, then plan again", tag: "PlanStale" };
if (!c.url?.startsWith("https://")) return c;    if (p.commit !== held.tip) return { error: `main moved to ${held.tip.slice(0, 7)} since the plan ran on ${p.commit?.slice(0, 7) ?? "?"}: plan again`, tag: "PlanStale" };
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;  const { run, production, dir } = await begin(env, owner, repo, by, trigger, "desktop");
if (!c.url?.startsWith("https://")) return c;  const entry: { run: Run; again?: string } = { run };
if (!c.url?.startsWith("https://")) return c;  live.set(key, entry);
if (!c.url?.startsWith("https://")) return c;  // The clone is a temp dir; the stack's Alchemy state is kept beside the desktop's own data.
if (!c.url?.startsWith("https://")) return c;  void preview(await stateRunner(env, runner, owner, repo, dir), remote, run, { keep: true, allowAdopt: production, dir, expect: held.tip, ...flags })
if (!c.url?.startsWith("https://")) return c;    .catch((e: Error) => { run.note = `failed: ${e.message}`; run.done = true; })
if (!c.url?.startsWith("https://")) return c;    .then(async () => {
if (!c.url?.startsWith("https://")) return c;      await finish(env, run);
if (!c.url?.startsWith("https://")) return c;      if (entry.again) void start(env, owner, repo, entry.again, "commit");
if (!c.url?.startsWith("https://")) return c;    });
if (!c.url?.startsWith("https://")) return c;  return { run };
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** What the dependency doctor's auto-deploy did: it went (and how), or why it didn't. */
if (!c.url?.startsWith("https://")) return c;export type AutoDeploy = { ok: boolean; id: string; stage: string; url?: string; note?: string } | { skipped: string };
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/**
if (!c.url?.startsWith("https://")) return c; * The dependency doctor's opt-in auto-deploy (#3079): main with `files` (the updates that passed the
if (!c.url?.startsWith("https://")) return c; * tests and a preview) laid over the clone, shipped to the repo's deploy stage, nothing merged.
if (!c.url?.startsWith("https://")) return c; * Holds to the lines a button press does: not on a stage the owner marked production, not past a
if (!c.url?.startsWith("https://")) return c; * deploy review that is waiting, not past the preview limit, and on the desktop's runner only.
if (!c.url?.startsWith("https://")) return c; */
if (!c.url?.startsWith("https://")) return c;export async function deployUpdates(env: Env, owner: string, repo: string, files: Record<string, string>): Promise<AutoDeploy> {
if (!c.url?.startsWith("https://")) return c;  const s = await settings(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  if (s.production) return { skipped: `stage ${s.stage} is marked production, so updates never go there on their own` };
if (!c.url?.startsWith("https://")) return c;  const runner = runnerFor(env);
if (!c.url?.startsWith("https://")) return c;  if (!runner) return { skipped: "auto-deploy runs on the desktop app, with your own logins" };
if (!c.url?.startsWith("https://")) return c;  const key = `${owner}/${repo}`;
if (!c.url?.startsWith("https://")) return c;  if (live.get(key) && !live.get(key)!.run.done) return { skipped: "a deploy is already running" };
if (!c.url?.startsWith("https://")) return c;  const remote = await remoteFor(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  if (!remote) return { skipped: "this repo has no git remote yet" };
if (!c.url?.startsWith("https://")) return c;  const held = await gate(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  if ("error" in held) return { skipped: held.error };
if (!c.url?.startsWith("https://")) return c;  const over = await charge(env, "preview", `@${owner}`);
if (!c.url?.startsWith("https://")) return c;  if (over) return { skipped: over };
if (!c.url?.startsWith("https://")) return c;  const { run, dir } = await begin(env, owner, repo, "agent-deps", "commit", "desktop");
if (!c.url?.startsWith("https://")) return c;  live.set(key, { run });
if (!c.url?.startsWith("https://")) return c;  await preview(await stateRunner(env, runner, owner, repo, dir), remote, run, { keep: true, dir, expect: held.tip, files }).catch((e: Error) => { run.note = `failed: ${e.message}`; run.done = true; });
if (!c.url?.startsWith("https://")) return c;  await finish(env, run);
if (!c.url?.startsWith("https://")) return c;  return { ok: run.steps.every((x) => x.status === "done"), id: run.id, stage: run.stage, ...(run.url ? { url: run.url } : {}), ...(run.note ? { note: run.note } : {}) };
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** Called after a commit to main is pushed: the owner's own commit ships, when they turned that on. */
if (!c.url?.startsWith("https://")) return c;export async function deployOnCommit(env: Env, owner: string, repo: string, user: string | null) {
if (!c.url?.startsWith("https://")) return c;  if (!user || user !== owner || user.startsWith("agent-")) return;
if (!c.url?.startsWith("https://")) return c;  if (!(await settings(env, owner, repo)).on_commit) return;
if (!c.url?.startsWith("https://")) return c;  await start(env, owner, repo, user, "commit").catch(() => {});
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** A refused start or gate, as its reply: named when it has a tag, else (the runner's answer didn't read) its own status. */
if (!c.url?.startsWith("https://")) return c;const refusal = (r: Started & { error: string }) => r.tag ? fail(r.tag, r.error, r.review && { review: r.review }) : json({ error: r.error }, r.status ?? 500);
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;export async function deployRoutes(req: Request, env: Env, p: string[], user: string | null): Promise<Response | null> {
if (!c.url?.startsWith("https://")) return c;  if (!(p[1] === "repos" && p[2] && p[3] && p[4] === "deploy")) return null;
if (!c.url?.startsWith("https://")) return c;  if (p[5] === "key" && !p[7]) return deployKeyRoutes(req, env, p, user);
if (!c.url?.startsWith("https://")) return c;  if (p[5] && !((p[5] === "review" || p[5] === "plan" || p[5] === "destroy" || p[5] === "infra") && !p[6])) return null;
if (!c.url?.startsWith("https://")) return c;  const [owner, repo] = [p[2], p[3]];
if (!c.url?.startsWith("https://")) return c;  // It ships with this machine's logins and shows the repo's output: the owner's alone.
if (!c.url?.startsWith("https://")) return c;  if (!user || user !== owner || user.startsWith("agent-")) return fail("OwnerOnly", "only the repo's owner can deploy it");
if (!c.url?.startsWith("https://")) return c;  if (!(await repoRow(env, owner, repo, "1"))) return fail("NoSuchRepo", "no such repo");
if (!c.url?.startsWith("https://")) return c;  const hosted = !runnerFor(env) && !!env.DEPLOY_RUNNER;
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;  if (p[5] === "review") {
if (!c.url?.startsWith("https://")) return c;    if (req.method !== "GET") return null;
if (!c.url?.startsWith("https://")) return c;    if (!hosted && !runnerFor(env)) return fail("DesktopOnly", "deploys run on the desktop app, with your own logins");
if (!c.url?.startsWith("https://")) return c;    const r = await review(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;    return json({ ...shown(r), diff: r.handle && r.tip && !isCleared(r) ? await diff(r.handle, r.base, r.tip) : { files: [], more: false } });
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;  if (p[5] === "plan" || p[5] === "destroy") return stageRoutes(req, env, owner, repo, user, p[5]);
if (!c.url?.startsWith("https://")) return c;  if (p[5] === "infra") return req.method === "GET" ? json(await infraPage(env, owner, repo)) : null;
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;  if (req.method === "GET") {
if (!c.url?.startsWith("https://")) return c;    const desktop = !!runnerFor(env), why = desktop ? null : hostedWhy(env, user);
if (!c.url?.startsWith("https://")) return c;    const run = async () => desktop ? live.get(`${owner}/${repo}`)?.run ?? null
if (!c.url?.startsWith("https://")) return c;      : env.DEPLOY_RUNNER ? check(RunReply, await (await hostedStub(env, owner, repo).fetch(new Request("http://deploy/run"))).json().catch(() => null))?.run ?? null : null;
if (!c.url?.startsWith("https://")) return c;    const keys = await keysInfo(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;    return json({ settings: await settings(env, owner, repo), can_run: desktop || (!why && Object.values(keys).some((k) => k.set)), hosted, why, keys,
if (!c.url?.startsWith("https://")) return c;      ...((desktop || (hosted && !why)) && { review: shown(await review(env, owner, repo)) }), rollbacks: await rollbacks(env, owner, repo), ...(await history(env, owner, repo, false, run)) });
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;  if (req.method === "PUT") {
if (!c.url?.startsWith("https://")) return c;    // Only what's sent changes; each field is checked before it lands in the settings.
if (!c.url?.startsWith("https://")) return c;    const b = await readBody<"stage" | "dir" | "on_commit" | "production">(req), now = await settings(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;    const stage = b.stage ?? now.stage;
if (!c.url?.startsWith("https://")) return c;    if (typeof stage !== "string" || !STAGE.test(stage)) return fail("BadInput", "stage: lowercase letters, digits and dashes");
if (!c.url?.startsWith("https://")) return c;    if (stage.startsWith("preview-")) return fail("BadInput", "preview-* stages belong to preview deploys");
if (!c.url?.startsWith("https://")) return c;    const s: Settings = { stage, dir: String(b.dir ?? now.dir).trim().replace(/^\/+|\/+$/g, ""), on_commit: !!(b.on_commit ?? now.on_commit), production: !!(b.production ?? now.production) };
if (!c.url?.startsWith("https://")) return c;    if (!validDir(s.dir)) return fail("BadInput", "folder: a path inside the repo, like apps/web, without . or ..");
if (!c.url?.startsWith("https://")) return c;    await env.DB.prepare(`INSERT INTO deploy_settings (owner, repo, stage, dir, on_commit, production) VALUES (?, ?, ?, ?, ?, ?)
if (!c.url?.startsWith("https://")) return c;      ON CONFLICT (owner, repo) DO UPDATE SET stage = excluded.stage, dir = excluded.dir, on_commit = excluded.on_commit, production = excluded.production`)
if (!c.url?.startsWith("https://")) return c;      .bind(owner, repo, s.stage, s.dir, s.on_commit ? 1 : 0, s.production ? 1 : 0).run();
if (!c.url?.startsWith("https://")) return c;    return json(await settings(env, owner, repo));
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;  if (req.method === "POST") {
if (!c.url?.startsWith("https://")) return c;    const { approve: sha, approve_unseen, allow_delete, force, plan, commit } = await readBody<"approve" | "approve_unseen" | "allow_delete" | "force" | "plan" | "commit">(req);
if (!c.url?.startsWith("https://")) return c;    // An approval is a person reading the diff: a token (a prompt-injected agent may hold one) can't give it.
if (!c.url?.startsWith("https://")) return c;    if (sha !== undefined && byToken(req)) return fail("PersonOnly", "API tokens can't approve a deploy: approve it in the Deploy panel, signed in on the site");
if (!c.url?.startsWith("https://")) return c;    // Redeploy and Roll back name a commit: only one an earlier deploy here shipped.
if (!c.url?.startsWith("https://")) return c;    if (commit !== undefined && !(typeof commit === "string" && /^[0-9a-f]{40}$/.test(commit) && await shippedHere(env, owner, repo, commit)))
if (!c.url?.startsWith("https://")) return c;      return fail("BadInput", "commit: one an earlier deploy of this repo shipped");
if (!c.url?.startsWith("https://")) return c;    const r = await start(env, owner, repo, user, "button", typeof sha === "string" ? sha : undefined, { ...(allow_delete === true && { allowDelete: true }), ...(force === true && { force: true }), ...(typeof commit === "string" && { commit }) }, approve_unseen === true, typeof plan === "string" ? plan : undefined);
if (!c.url?.startsWith("https://")) return c;    return r.error ? refusal({ ...r, error: r.error }) : json({ run: r.run, ...(r.warning && { warning: r.warning }) }, 202);
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;  return null;
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/**
if (!c.url?.startsWith("https://")) return c; * A plan against the stage, or its teardown: main cloned and installed, the stage's kept Alchemy state
if (!c.url?.startsWith("https://")) return c; * put back, then `rustybuns plan` or `rustybuns destroy`. Desktop only, like the state they read.
if (!c.url?.startsWith("https://")) return c; * A teardown takes the deploy's slot (and its log), so the two never run at once.
if (!c.url?.startsWith("https://")) return c; */
if (!c.url?.startsWith("https://")) return c;async function stageRoutes(req: Request, env: Env, owner: string, repo: string, user: string, kind: "plan" | "destroy"): Promise<Response | null> {
if (!c.url?.startsWith("https://")) return c;  const key = `${owner}/${repo}`, runner = runnerFor(env), desktop = !!runner && !runner.workdir;
if (!c.url?.startsWith("https://")) return c;  if (kind === "plan" && req.method === "GET") return json({ can_run: desktop, run: plans.get(key) ?? null });
if (!c.url?.startsWith("https://")) return c;  if (req.method !== "POST") return null;
if (!c.url?.startsWith("https://")) return c;  if (!runner || !desktop) return fail("DesktopOnly", `${kind === "plan" ? "a plan against the stage" : "tearing a stage down"} runs on the desktop app, beside the stage's state`);
if (!c.url?.startsWith("https://")) return c;  const s = await settings(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  if (kind === "plan" ? plans.get(key)?.done === false : live.get(key)?.run.done === false) return fail("DeployRunning", `a ${kind === "plan" ? "plan" : "deploy"} is already running`);
if (!c.url?.startsWith("https://")) return c;  if (kind === "destroy") {
if (!c.url?.startsWith("https://")) return c;    // The panel asks twice; here the stage has to be named, so a stale panel can't tear down a stage it wasn't showing.
if (!c.url?.startsWith("https://")) return c;    const { stage } = await readBody<"stage">(req);
if (!c.url?.startsWith("https://")) return c;    if (stage !== s.stage) return fail("BadInput", `name the stage to tear down: ${s.stage}`);
if (!c.url?.startsWith("https://")) return c;  }
if (!c.url?.startsWith("https://")) return c;  const remote = await remoteFor(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  if (!remote) return fail("NoGit", "this repo's files aren't committed yet: commit them first");
if (!c.url?.startsWith("https://")) return c;  // Main's code runs here with this machine's logins, as a deploy's does: commits that aren't the owner's own wait for their approval,
if (!c.url?.startsWith("https://")) return c;  // and the clone is the commit that was checked.
if (!c.url?.startsWith("https://")) return c;  const held = await gate(env, owner, repo);
if (!c.url?.startsWith("https://")) return c;  if ("error" in held) return refusal(held);
if (!c.url?.startsWith("https://")) return c;  const steps: StepKey[] = ["clone", "install", kind];
if (!c.url?.startsWith("https://")) return c;  const run: Run = { id: crypto.randomUUID().slice(0, 8), at: Date.now(), stage: s.stage, steps: steps.map((key) => ({ key, status: "waiting", out: "" })), done: false };
if (!c.url?.startsWith("https://")) return c;  if (kind === "plan") plans.set(key, run);
if (!c.url?.startsWith("https://")) return c;  else { await logStart(env, owner, repo, run, user, "destroy"); live.set(key, { run }); }
if (!c.url?.startsWith("https://")) return c;  void preview(await stateRunner(env, runner, owner, repo, s.dir), remote, run, { only: kind, dir: s.dir, allowAdopt: s.production, expect: held.tip })
if (!c.url?.startsWith("https://")) return c;    .catch((e: Error) => { run.note = `failed: ${e.message}`; run.done = true; })
if (!c.url?.startsWith("https://")) return c;    .then(() => kind === "destroy" ? finish(env, run) : undefined);
if (!c.url?.startsWith("https://")) return c;  return json({ run }, 202);
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** Whether an earlier deploy of this repo (not a preview) shipped `commit`: what Redeploy and Roll back may name. */
if (!c.url?.startsWith("https://")) return c;export async function shippedHere(env: Env, owner: string, repo: string, commit: string) {
if (!c.url?.startsWith("https://")) return c;  return !!(await env.DB.prepare("SELECT 1 FROM deploys WHERE owner = ? AND repo = ? AND trigger IN ('button', 'commit') AND status = 'done' AND commit_hash = ? LIMIT 1").bind(owner, repo, commit).first());
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/** One timed GET of a deployed URL: its ms, or null when it failed, answered 5xx or took over 4 s. */
if (!c.url?.startsWith("https://")) return c;async function sample(get: (u: string) => Promise<{ status: number }>, url: string): Promise<number | null> {
if (!c.url?.startsWith("https://")) return c;  const t = Date.now();
if (!c.url?.startsWith("https://")) return c;  let timer: ReturnType<typeof setTimeout> | undefined;
if (!c.url?.startsWith("https://")) return c;  const late = new Promise<null>((r) => { timer = setTimeout(() => r(null), 4000); });
if (!c.url?.startsWith("https://")) return c;  const res = await Promise.race([get(url).catch(() => null), late]).finally(() => clearTimeout(timer));
if (!c.url?.startsWith("https://")) return c;  return res && res.status < 500 ? Date.now() - t : null;
if (!c.url?.startsWith("https://")) return c;}
if (!c.url?.startsWith("https://")) return c;
if (!c.url?.startsWith("https://")) return c;/**
if (!c.url?.startsWith("https://")) return c; * GET /api/repos/:o/:r/deploy/infra (#6803): each deployed stage as a card (its resources and service
if (!c.url?.startsWith("https://")) return c; * bindings from the graph its deploy kept, the live deploy and the one before), and its health from three
if (!c.url?.startsWith("https://")) return c; * GETs of its URL now. The page's Redeploy and Roll back POST /deploy {commit}: the same runner as Deploy.
if (!c.url?.startsWith("https://")) return c; */
if (!c.url?.startsWith("https://")) return c;async function infraPage(env: Env, owner: string, repo: string) {
if (!c.url?.startsWith("https://")) return c;  const s = await settings(env, owner, repo), runner = runnerFor(env);
if (!c.url?.startsWith("https://")) return c;  const { results } = await env.DB.prepare("SELECT id, stage, by, trigger, status, commit_hash, url, at, infra FROM deploys WHERE owner = ? AND repo = ? AND trigger != 'preview' ORDER BY at DESC LIMIT 50")
if (!c.url?.startsWith("https://")) return c;    .bind(owner, repo).all<DeployRow>();
if (!c.url?.startsWith("https://")) return c;  const get = runner ? runner.fetch : (u: string) => fetch(u, { redirect: "manual" });
if (!c.url?.startsWith("https://")) return c;  const apps = await Promise.all(appCards(results, s.stage).map(async (c) => {
if (!c.url?.startsWith("https://")) return c;    if (!c.url || !/^https:\/\//.test(c.url)) return c;
if (!c.url?.startsWith("https://")) return c;    const samples: (number | null)[] = [];
if (!c.url?.startsWith("https://")) return c;    for (let i = 0; i < 3; i++) samples.push(await sample(get, c.url));
if (!c.url?.startsWith("https://")) return c;    return { ...c, health: healthOf(samples, c.url) };
if (!c.url?.startsWith("https://")) return c;  }));
if (!c.url?.startsWith("https://")) return c;  const can_run = !!runner || (!!env.DEPLOY_RUNNER && !hostedWhy(env, owner) && Object.values(await keysInfo(env, owner, repo)).some((k) => k.set));
if (!c.url?.startsWith("https://")) return c;  return { stage: s.stage, can_run, apps };
if (!c.url?.startsWith("https://")) return c;}
