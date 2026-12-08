// Layout: deploys: settings, the log, the desktop runner
// Deploy for real: the repo's own Rusty Buns stack, shipped to the stage its
// owner picks and left up. The same steps as a preview (preview.ts) minus the
// destroy: clone, install, deploy, check.
//
// Only a person ships: the owner presses Deploy, or, when they turn it on, the
// owner's own commit to main ships it. A commit is what pushes to the git
// remote the deploy clones, so a merge ships once it's committed. Crew and
// agents (the dependency doctor too) can change code on branches and even on
// main, but nothing they do starts a deploy; their changes go out with the
// owner's next one.
//
// On the desktop it runs the repo's code and deploys with the logins on this
// machine. On the site it can run hosted instead (deploy-runner.ts), with a
// deploy keys the owner stores (deploy-keys.ts); that's off by default. Each
// deploy is logged in D1: who, which commit, which stage, where it ran (and
// which key), the result; each repo keeps its last 50. A stack with `adopt: true` takes over live
// resources under their real names, so it's refused unless the owner has
// said this repo is production.
//
// A deploy runs the repo's code with the owner's keys (the stored ones when
// hosted, this machine's logins on the desktop), so code that isn't the owner's
// own since their last approved deploy waits for them to read the diff and
// approve it (deploy-review.ts). A button press answers 409 with what's waiting;
// an owner's commit doesn't start one until then. The clone has to be the
// commit that was checked.
//
// `dir` is the app's folder in a monorepo ('' for the root): install, the config
// read and rustybuns deploy run there. Previews use it too.
//
//   GET  /api/repos/:o/:r/deploy   settings, the run going now, the last 20 deploys (owner only)
//   PUT  /api/repos/:o/:r/deploy   {stage, dir, on_commit, production}
//   POST /api/repos/:o/:r/deploy   ship it now; {approve: sha}: approve main up to sha (its tip) first;
//                                  by cookie only; a diff cut short needs {approve_unseen: true} too;
//                                  {approve, approve_only: true}: only approve, no deploy (a preview may then run);
//                                  {allow_delete: true} / {force: true}: the CLI's --allow-delete / --force, for this deploy only
//                                  {plan: id}: deploy only the commit that stage plan ran on (409 once main moved past it)
//                                  {commit: sha}: Redeploy or Roll back, a commit an earlier deploy here shipped
//   GET  /api/repos/:o/:r/deploy/infra    the infra page (map.html?repo=o/r): each deployed stage, its resources,
//                                  bindings, live and previous deploy, and health now
//   GET  /api/repos/:o/:r/deploy/review   what a deploy waits on, with the diff since the last approval
//   GET  /api/repos/:o/:r/deploy/plan     the last plan against the stage (desktop only)
//   POST /api/repos/:o/:r/deploy/plan     plan main against the stage, with its kept Alchemy state: its rows
//                                  (create, update, delete, unbind) in run.plan, so deletes show before Deploy
//   POST /api/repos/:o/:r/deploy/destroy  {stage}: tear the stage down (the name must match the settings'; a
//                                  stage marked Real is destroyed with --real). Runs in the deploy's slot.
//   .../deploy/key[/:provider]     the stored deploy keys (deploy-keys.ts)

import { access as artifactAccess, fileDoc, handleFor } from "./archive.ts";
import { text } from "./lines.ts";
import { ARM_BOX_WARNING, armBox } from "./needs.ts";
import { fail, json, readBody, type Env } from "./env.ts";
import type { ErrorTag } from "./openapi.ts";
import { byToken } from "./tokens.ts";
import { deployKeyRoutes, hostedWhy, keysInfo } from "./deploy-keys.ts";
import { approve, cutShort, diff, isCleared, review, waitingNote, type Review } from "./deploy-review.ts";
import { emit } from "./hooks.ts";
import { dirState, history, logEnd, logStart, preview, runnerFor, RunReply, StartReply, type Run, type Runner, type StepKey } from "./preview.ts";
import { check } from "@rustybuns/util/guard";
import { repoRow } from "./repos.ts";
import { charge } from "./limits.ts";
import { rollbacks } from "./watchdog.ts";
import { appCards, healthOf, type DeployRow } from "./deploy-map.ts";

export interface Settings { stage: string; dir: string; on_commit: boolean; production: boolean }
const DEFAULTS: Settings = { stage: "prod", dir: "", on_commit: false, production: false };
const STAGE = /^[a-z0-9][a-z0-9-]{0,30}$/;
/** A folder inside the repo: plain path segments, no `.` or `..`, no leading or trailing slash. */
export const validDir = (d: string) => d === "" || (d.length <= 200 && d.split("/").every((x) => /^[\w@.-]+$/.test(x) && x !== "." && x !== ".."));
const STEPS: StepKey[] = ["clone", "install", "deploy", "check"];

/** Each folder's Alchemy state is kept apart from the others': '' for the root, `~apps~web` for apps/web. */
export const stateSuffix = (dir: string | undefined) => dir ? `~${dir.replaceAll("/", "~")}` : "";

/** The deploy going now per repo, and whether a commit landed while it ran. */
const live = new Map<string, { run: Run; again?: string }>();
/** The last plan against the stage per repo: Deploy is armed for its commit. */
const plans = new Map<string, Run>();

/** Where the desktop keeps a stage's Alchemy state between runs: a deploy's clone is a temp dir. */
async function stateRunner(env: Env, runner: Runner, owner: string, repo: string, dir: string): Promise<Runner> {
  if (runner.state) return runner;
  const { homedir } = await import("node:os");
  return { ...runner, state: dirState(`${env.DEPLOY_STATE_DIR ?? `${homedir()}/.codesplitters/alchemy`}/${owner}/${repo}${stateSuffix(dir)}`) };
}

export async function settings(env: Env, owner: string, repo: string): Promise<Settings> {
  const r = await env.DB.prepare("SELECT stage, dir, on_commit, production FROM deploy_settings WHERE owner = ? AND repo = ?").bind(owner, repo).first<{ stage: string; dir: string; on_commit: number; production: number }>();
  return r ? { stage: r.stage, dir: r.dir, on_commit: !!r.on_commit, production: !!r.production } : { ...DEFAULTS };
}

/** The repo's git remote (the crew's, with private lines in it, when it has one) with an hour-long read token in it, or null before its first commit. */
export async function remoteFor(env: Env, owner: string, repo: string): Promise<string | null> {
  const h = await handleFor(env, owner, repo, true);
  const art = h && await artifactAccess(h.handle, h.remote, "read", 3600);
  return art ? art.remote.replace("://", `://x:${art.token.split("?")[0]}@`) : null;
}

/** Log a new deploy as running, and make its run. */
export async function begin(env: Env, owner: string, repo: string, by: string, trigger: "button" | "commit", runner: "desktop" | "hosted", keyLast4?: string) {
  const s = await settings(env, owner, repo);
  const id = crypto.randomUUID().slice(0, 8);
  const run: Run = { id, at: Date.now(), stage: s.stage, steps: STEPS.map((key) => ({ key, status: "waiting", out: "" })), done: false };
  await logStart(env, owner, repo, run, by, trigger, runner, keyLast4);
  return { run, production: s.production, dir: s.dir };
}

/** Log how a deploy ended. */
export async function finish(env: Env, run: Run) {
  await logEnd(env, run);
  const ok = run.steps.every((x) => x.status === "done");
  // Desktop or hosted, the repo's webhooks hear how it went.
  const d = await env.DB.prepare("SELECT owner, repo, by, trigger FROM deploys WHERE id = ?").bind(run.id).first<{ owner: string; repo: string; by: string; trigger: string }>();
  if (d) await emit(env, d.owner, d.repo, "deploy.finished", d.by, {
    deployment: { id: run.id, sha: run.commit ?? null, environment: run.stage, task: d.trigger, creator: { login: d.by } },
    deployment_status: { state: ok ? "success" : "failure", environment: run.stage, environment_url: run.url ?? null, description: run.note ?? null },
  });
  // A starter game's first real deploy fills in its eqosys listing and its SIGN_IN_FROM, for its maker (eqosys-ship.ts, #6833).
  if (d && ok && run.url && (d.trigger === "button" || d.trigger === "commit")) {
    const dir = (await settings(env, d.owner, d.repo)).dir;
    const untold = await (await import("./eqosys-ship.ts")).afterRealDeploy(env, d.owner, d.repo, d.by, { stage: run.stage, url: run.url, commit: run.commit, dir })
      .catch((e: Error) => { console.error(`codeSplitter: after ${d.owner}/${d.repo}'s deploy: ${e.message}`); return null; });
    // eqosys didn't hear of it: the panel's note says so and how to fix it (#7116), on the live run and in the log.
    if (untold) {
      run.note = run.note ? `${run.note}. ${untold}` : untold;
      await env.DB.prepare("UPDATE deploys SET note = ? WHERE id = ?").bind(run.note, run.id).run();
    }
  }
}

const hostedStub = (env: Env, owner: string, repo: string) => env.DEPLOY_RUNNER!.get(env.DEPLOY_RUNNER!.idFromName(`${owner}/${repo}`));

/** The CLI's `--allow-delete` and `--force`, for one deploy only: never saved with the settings, never passed on a commit-triggered ship. */
export interface DeployFlags { allowDelete?: boolean; force?: boolean;
  /** Redeploy or roll back (#6803): ship this commit, one an earlier deploy here shipped, instead of main's tip. It passed the review when it first went, so it doesn't wait on main's. */
  commit?: string }
/** A start, or why not: `tag` names a refusal (#3940), and one without a tag (a runner's answer that didn't read) goes out untagged with `status`. */
type Started = { run?: Run; queued?: boolean; error?: string; tag?: ErrorTag; status?: number; review?: Review; warning?: string };

/** A review as the panel gets it, without the handle it walked. */
const shown = ({ tip, base, commits, more }: Review) => ({ tip, base, commits, more, cleared: isCleared({ tip, base, commits, more }) });

/** Approve main up to `approved` if that's still its tip; then the tip to deploy, or why the deploy waits. */
async function gate(env: Env, owner: string, repo: string, approved?: string, unseen = false): Promise<{ tip: string } | (Started & { error: string })> {
  let r = await review(env, owner, repo);
  if (approved && !isCleared(r)) {
    if (approved !== r.tip) return { error: "main moved since you read it: read the diff again", tag: "BranchMoved", review: shown(r) };
    // Approving says the diff was read: when part of it was cut short, that takes saying so.
    const cut = !unseen && r.handle && r.tip ? cutShort(r, await diff(r.handle, r.base, r.tip)) : null;
    if (cut) return { error: `the diff was cut short (${cut}): read the rest in the repo, then approve with approve_unseen: true`, tag: "DiffCutShort", review: shown(r) };
    await approve(env, owner, repo, approved);
    r = await review(env, owner, repo);
  }
  return isCleared(r) ? { tip: r.tip! } : { error: waitingNote(r), tag: r.tip ? "DeployWaits" : "NoGit", review: shown(r) };
}

/**
 * Start a deploy, or, if one is running, ship once more when it's done. On the
 * desktop it runs here with this machine's logins; on the site it runs in its
 * own container with the repo's stored deploy key (deploy-runner.ts).
 */
async function start(env: Env, owner: string, repo: string, by: string, trigger: "button" | "commit", approved?: string, flags: DeployFlags = {}, unseen = false, plan?: string): Promise<Started> {
  const runner = runnerFor(env);
  if (!runner) {
    if (!env.DEPLOY_RUNNER) return { error: "deploys run on the desktop app, with your own logins", tag: "DesktopOnly" };
    const why = hostedWhy(env, by);
    if (why) return { error: why, tag: "NoHostedDeploys" };
    if (!Object.values(await keysInfo(env, owner, repo)).some((k) => k.set)) return { error: "set a deploy key first", tag: "NoDeployKey" };
    // The runner checks again before it unseals the keys; this answers the panel with what's waiting.
    const held = flags.commit ? { tip: flags.commit } : await gate(env, owner, repo, approved, unseen);
    if ("error" in held) return held;
    const res = await hostedStub(env, owner, repo).fetch(new Request("http://deploy/start", { method: "POST", body: JSON.stringify({ owner, repo, by, trigger, ...flags }) }));
    const said = check(StartReply, await res.json().catch(() => null));
    const started: Started = said ?? { error: "the deploy runner's answer didn't read", status: 502 };
    // The runner's one refusal is a 409: something of its own is running.
    if (started.error && started.status === 409) started.tag = "DeployRunning";
    // Flagged now, not after the run has cloned and installed and then refused it.
    const cfg = await fileDoc(env, owner, repo, `${(await settings(env, owner, repo)).dir || "."}/rustybuns.config.ts`.replace(/^\.\//, ""), "upstream").catch(() => null);
    if (started.run && cfg && armBox(text(cfg))) started.warning = ARM_BOX_WARNING;
    return started;
  }
  const key = `${owner}/${repo}`, now = live.get(key);
  if (now && !now.run.done) {
    if (trigger === "button") return { error: "a deploy is already running", tag: "DeployRunning" };
    now.again = by;
    return { queued: true };
  }
  const remote = await remoteFor(env, owner, repo);
  if (!remote) return { error: "this repo's files aren't committed yet: commit them first", tag: "NoGit" };
  const held = flags.commit ? { tip: flags.commit } : await gate(env, owner, repo, approved, unseen);
  if ("error" in held) return held;
  // Armed by a plan against the stage: only the commit that plan ran on ships.
  if (plan) {
    const p = plans.get(key), stage = (await settings(env, owner, repo)).stage;
    if (!p || p.id !== plan || !p.done || p.stage !== stage) return { error: `that plan is gone or was for another stage: plan against ${stage} again`, tag: "PlanStale" };
    if (p.steps.some((x) => x.status !== "done")) return { error: "that plan didn't pass: fix what its log says, then plan again", tag: "PlanStale" };
    if (p.commit !== held.tip) return { error: `main moved to ${held.tip.slice(0, 7)} since the plan ran on ${p.commit?.slice(0, 7) ?? "?"}: plan again`, tag: "PlanStale" };
  }
  const { run, production, dir } = await begin(env, owner, repo, by, trigger, "desktop");
  const entry: { run: Run; again?: string } = { run };
  live.set(key, entry);
  // The clone is a temp dir; the stack's Alchemy state is kept beside the desktop's own data.
  void preview(await stateRunner(env, runner, owner, repo, dir), remote, run, { keep: true, allowAdopt: production, dir, expect: held.tip, ...flags })
    .catch((e: Error) => { run.note = `failed: ${e.message}`; run.done = true; })
    .then(async () => {
      await finish(env, run);
      if (entry.again) void start(env, owner, repo, entry.again, "commit");
    });
  return { run };
}

/** What the dependency doctor's auto-deploy did: it went (and how), or why it didn't. */
export type AutoDeploy = { ok: boolean; id: string; stage: string; url?: string; note?: string } | { skipped: string };

/**
 * The dependency doctor's opt-in auto-deploy (#3079): main with `files` (the updates that passed the
 * tests and a preview) laid over the clone, shipped to the repo's deploy stage, nothing merged.
 * Holds to the lines a button press does: not on a stage the owner marked production, not past a
 * deploy review that is waiting, not past the preview limit, and on the desktop's runner only.
 */
export async function deployUpdates(env: Env, owner: string, repo: string, files: Record<string, string>): Promise<AutoDeploy> {
  const s = await settings(env, owner, repo);
  if (s.production) return { skipped: `stage ${s.stage} is marked production, so updates never go there on their own` };
  const runner = runnerFor(env);
  if (!runner) return { skipped: "auto-deploy runs on the desktop app, with your own logins" };
  const key = `${owner}/${repo}`;
  if (live.get(key) && !live.get(key)!.run.done) return { skipped: "a deploy is already running" };
  const remote = await remoteFor(env, owner, repo);
  if (!remote) return { skipped: "this repo has no git remote yet" };
  const held = await gate(env, owner, repo);
  if ("error" in held) return { skipped: held.error };
  const over = await charge(env, "preview", `@${owner}`);
  if (over) return { skipped: over };
  const { run, dir } = await begin(env, owner, repo, "agent-deps", "commit", "desktop");
  live.set(key, { run });
  await preview(await stateRunner(env, runner, owner, repo, dir), remote, run, { keep: true, dir, expect: held.tip, files }).catch((e: Error) => { run.note = `failed: ${e.message}`; run.done = true; });
  await finish(env, run);
  return { ok: run.steps.every((x) => x.status === "done"), id: run.id, stage: run.stage, ...(run.url ? { url: run.url } : {}), ...(run.note ? { note: run.note } : {}) };
}

/** Called after a commit to main is pushed: the owner's own commit ships, when they turned that on. */
export async function deployOnCommit(env: Env, owner: string, repo: string, user: string | null) {
  if (!user || user !== owner || user.startsWith("agent-")) return;
  if (!(await settings(env, owner, repo)).on_commit) return;
  await start(env, owner, repo, user, "commit").catch(() => {});
}

/** A refused start or gate, as its reply: named when it has a tag, else (the runner's answer didn't read) its own status. */
const refusal = (r: Started & { error: string }) => r.tag ? fail(r.tag, r.error, r.review && { review: r.review }) : json({ error: r.error }, r.status ?? 500);

export async function deployRoutes(req: Request, env: Env, p: string[], user: string | null): Promise<Response | null> {
  if (!(p[1] === "repos" && p[2] && p[3] && p[4] === "deploy")) return null;
  if (p[5] === "key" && !p[7]) return deployKeyRoutes(req, env, p, user);
  if (p[5] && !((p[5] === "review" || p[5] === "plan" || p[5] === "destroy" || p[5] === "infra") && !p[6])) return null;
  const [owner, repo] = [p[2], p[3]];
  // It ships with this machine's logins and shows the repo's output: the owner's alone.
  if (!user || user !== owner || user.startsWith("agent-")) return fail("OwnerOnly", "only the repo's owner can deploy it");
  if (!(await repoRow(env, owner, repo, "1"))) return fail("NoSuchRepo", "no such repo");
  const hosted = !runnerFor(env) && !!env.DEPLOY_RUNNER;

  if (p[5] === "review") {
    if (req.method !== "GET") return null;
    if (!hosted && !runnerFor(env)) return fail("DesktopOnly", "deploys run on the desktop app, with your own logins");
    const r = await review(env, owner, repo);
    return json({ ...shown(r), diff: r.handle && r.tip && !isCleared(r) ? await diff(r.handle, r.base, r.tip) : { files: [], more: false } });
  }

  if (p[5] === "plan" || p[5] === "destroy") return stageRoutes(req, env, owner, repo, user, p[5]);
  if (p[5] === "infra") return req.method === "GET" ? json(await infraPage(env, owner, repo)) : null;

  if (req.method === "GET") {
    const desktop = !!runnerFor(env), why = desktop ? null : hostedWhy(env, user);
    const run = async () => desktop ? live.get(`${owner}/${repo}`)?.run ?? null
      : env.DEPLOY_RUNNER ? check(RunReply, await (await hostedStub(env, owner, repo).fetch(new Request("http://deploy/run"))).json().catch(() => null))?.run ?? null : null;
    const keys = await keysInfo(env, owner, repo);
    return json({ settings: await settings(env, owner, repo), can_run: desktop || (!why && Object.values(keys).some((k) => k.set)), hosted, why, keys,
      ...((desktop || (hosted && !why)) && { review: shown(await review(env, owner, repo)) }), rollbacks: await rollbacks(env, owner, repo), ...(await history(env, owner, repo, false, run)) });
  }
  if (req.method === "PUT") {
    // Only what's sent changes; each field is checked before it lands in the settings.
    const b = await readBody<"stage" | "dir" | "on_commit" | "production">(req), now = await settings(env, owner, repo);
    const stage = b.stage ?? now.stage;
    if (typeof stage !== "string" || !STAGE.test(stage)) return fail("BadInput", "stage: lowercase letters, digits and dashes");
    if (stage.startsWith("preview-")) return fail("BadInput", "preview-* stages belong to preview deploys");
    const s: Settings = { stage, dir: String(b.dir ?? now.dir).trim().replace(/^\/+|\/+$/g, ""), on_commit: !!(b.on_commit ?? now.on_commit), production: !!(b.production ?? now.production) };
    if (!validDir(s.dir)) return fail("BadInput", "folder: a path inside the repo, like apps/web, without . or ..");
    await env.DB.prepare(`INSERT INTO deploy_settings (owner, repo, stage, dir, on_commit, production) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (owner, repo) DO UPDATE SET stage = excluded.stage, dir = excluded.dir, on_commit = excluded.on_commit, production = excluded.production`)
      .bind(owner, repo, s.stage, s.dir, s.on_commit ? 1 : 0, s.production ? 1 : 0).run();
    return json(await settings(env, owner, repo));
  }
  if (req.method === "POST") {
    const { approve: sha, approve_only, approve_unseen, allow_delete, force, plan, commit } = await readBody<"approve" | "approve_only" | "approve_unseen" | "allow_delete" | "force" | "plan" | "commit">(req);
    // An approval is a person reading the diff: a token (a prompt-injected agent may hold one) can't give it.
    if (sha !== undefined && byToken(req)) return fail("PersonOnly", "API tokens can't approve a deploy: approve it in the Deploy panel, signed in on the site");
    // Approve alone: the review cleared so a preview can run, and nothing deploys.
    if (approve_only === true) {
      if (typeof sha !== "string") return fail("BadInput", "approve_only: name the commit to approve");
      const held = await gate(env, owner, repo, sha, approve_unseen === true);
      return "error" in held ? refusal({ ...held, error: held.error }) : json({ approved: held.tip });
    }
    // Redeploy and Roll back name a commit: only one an earlier deploy here shipped.
    if (commit !== undefined && !(typeof commit === "string" && /^[0-9a-f]{40}$/.test(commit) && await shippedHere(env, owner, repo, commit)))
      return fail("BadInput", "commit: one an earlier deploy of this repo shipped");
    const r = await start(env, owner, repo, user, "button", typeof sha === "string" ? sha : undefined, { ...(allow_delete === true && { allowDelete: true }), ...(force === true && { force: true }), ...(typeof commit === "string" && { commit }) }, approve_unseen === true, typeof plan === "string" ? plan : undefined);
    return r.error ? refusal({ ...r, error: r.error }) : json({ run: r.run, ...(r.warning && { warning: r.warning }) }, 202);
  }
  return null;
}

/**
 * A plan against the stage, or its teardown: main cloned and installed, the stage's kept Alchemy state
 * put back, then `rustybuns plan` or `rustybuns destroy`. Desktop only, like the state they read.
 * A teardown takes the deploy's slot (and its log), so the two never run at once.
 */
async function stageRoutes(req: Request, env: Env, owner: string, repo: string, user: string, kind: "plan" | "destroy"): Promise<Response | null> {
  const key = `${owner}/${repo}`, runner = runnerFor(env), desktop = !!runner && !runner.workdir;
  if (kind === "plan" && req.method === "GET") return json({ can_run: desktop, run: plans.get(key) ?? null });
  if (req.method !== "POST") return null;
  if (!runner || !desktop) return fail("DesktopOnly", `${kind === "plan" ? "a plan against the stage" : "tearing a stage down"} runs on the desktop app, beside the stage's state`);
  const s = await settings(env, owner, repo);
  if (kind === "plan" ? plans.get(key)?.done === false : live.get(key)?.run.done === false) return fail("DeployRunning", `a ${kind === "plan" ? "plan" : "deploy"} is already running`);
  if (kind === "destroy") {
    // The panel asks twice; here the stage has to be named, so a stale panel can't tear down a stage it wasn't showing.
    const { stage } = await readBody<"stage">(req);
    if (stage !== s.stage) return fail("BadInput", `name the stage to tear down: ${s.stage}`);
  }
  const remote = await remoteFor(env, owner, repo);
  if (!remote) return fail("NoGit", "this repo's files aren't committed yet: commit them first");
  // Main's code runs here with this machine's logins, as a deploy's does: commits that aren't the owner's own wait for their approval,
  // and the clone is the commit that was checked.
  const held = await gate(env, owner, repo);
  if ("error" in held) return refusal(held);
  const steps: StepKey[] = ["clone", "install", kind];
  const run: Run = { id: crypto.randomUUID().slice(0, 8), at: Date.now(), stage: s.stage, steps: steps.map((key) => ({ key, status: "waiting", out: "" })), done: false };
  if (kind === "plan") plans.set(key, run);
  else { await logStart(env, owner, repo, run, user, "destroy"); live.set(key, { run }); }
  void preview(await stateRunner(env, runner, owner, repo, s.dir), remote, run, { only: kind, dir: s.dir, allowAdopt: s.production, expect: held.tip })
    .catch((e: Error) => { run.note = `failed: ${e.message}`; run.done = true; })
    .then(() => kind === "destroy" ? finish(env, run) : undefined);
  return json({ run }, 202);
}

/** Whether an earlier deploy of this repo (not a preview) shipped `commit`: what Redeploy and Roll back may name. */
export async function shippedHere(env: Env, owner: string, repo: string, commit: string) {
  return !!(await env.DB.prepare("SELECT 1 FROM deploys WHERE owner = ? AND repo = ? AND trigger IN ('button', 'commit') AND status = 'done' AND commit_hash = ? LIMIT 1").bind(owner, repo, commit).first());
}

/** One timed GET of a deployed URL: its ms, or null when it failed, answered 5xx or took over 4 s. */
async function sample(get: (u: string) => Promise<{ status: number }>, url: string): Promise<number | null> {
  const t = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((r) => { timer = setTimeout(() => r(null), 4000); });
  const res = await Promise.race([get(url).catch(() => null), late]).finally(() => clearTimeout(timer));
  return res && res.status < 500 ? Date.now() - t : null;
}

/**
 * GET /api/repos/:o/:r/deploy/infra (#6803): each deployed stage as a card (its resources and service
 * bindings from the graph its deploy kept, the live deploy and the one before), and its health from three
 * GETs of its URL now. The page's Redeploy and Roll back POST /deploy {commit}: the same runner as Deploy.
 */
async function infraPage(env: Env, owner: string, repo: string) {
  const s = await settings(env, owner, repo), runner = runnerFor(env);
  const { results } = await env.DB.prepare("SELECT id, stage, by, trigger, status, commit_hash, url, at, infra FROM deploys WHERE owner = ? AND repo = ? AND trigger != 'preview' ORDER BY at DESC LIMIT 50")
    .bind(owner, repo).all<DeployRow>();
  const get = runner ? runner.fetch : (u: string) => fetch(u, { redirect: "manual" });
  const apps = await Promise.all(appCards(results, s.stage).map(async (c) => {
    if (!c.url?.startsWith("https://")) return c;
    const samples: (number | null)[] = [];
    for (let i = 0; i < 3; i++) samples.push(await sample(get, c.url));
    return { ...c, health: healthOf(samples, c.url) };
  }));
  const can_run = !!runner || (!!env.DEPLOY_RUNNER && !hostedWhy(env, owner) && Object.values(await keysInfo(env, owner, repo)).some((k) => k.set));
  return { stage: s.stage, can_run, apps };
}
