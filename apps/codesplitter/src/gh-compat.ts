// External CI reports here the way it reports to GitHub (#533). Most CI tools post
// their results through GitHub's API at a base URL you can set (the "GitHub
// Enterprise" option): point that at /api/gh/v3 on this site, hand it a repo's CI
// token as its GitHub token, and its statuses and check runs land in our checks as
// `external` runs, gating merges like any other. Only what status reporters call
// is here, not the rest of GitHub's API.
//
// A commit status is one run per context: posting the same context again moves
// that run on, or starts a new one once it has finished (a re-run). GitHub's states
// map to ours: pending is running, success passed, failure and error failed. A
// sha's ref is the one its runs or its push upstream were on, else main.
//
// A CI token reaches one repo's checks and nothing else. The owner makes and
// revokes them; only the SHA-256 is kept, and the secret is shown once. Each
// expires, 90 days out unless it was made with days (1 to 365), and is then a 401. It's sent
// as `Authorization: token …` or `Bearer …`, as tools send a GitHub PAT. Each
// token's calls count against the `ci` rate limit (limits.ts), and its label is
// the runner_label of the runs it reports, so the checks pill names the CI.
//
//   GET    /api/repos/:o/:r/checks/tokens       the repo's CI tokens, without their secrets (owner only)
//   POST   /api/repos/:o/:r/checks/tokens {label, days?}  make one: the secret is shown this once (owner only)
//   DELETE /api/repos/:o/:r/checks/tokens/:id   revoke it (owner only)
//
//   POST   /api/gh/v3/repos/:o/:r/statuses/:sha      {state, context?, target_url?, description?}
//   GET    /api/gh/v3/repos/:o/:r/commits/:sha/status       the combined status, as GitHub answers it
//   POST   /api/gh/v3/repos/:o/:r/check-runs         {name, head_sha, status?, conclusion?, details_url?, output?}
//   PATCH  /api/gh/v3/repos/:o/:r/check-runs/:id     {status?, conclusion?, details_url?, output?}
//   GET    /api/gh/v3/repos/:o/:r/commits/:sha/check-runs   {total_count, check_runs}

import { DONE, fromCheckRun, fromState, get, headOf, logsAreCrews, recordRun, shaped, updateRun, type CheckRun, type Status } from "./checks.ts";
import { audit } from "./audit.ts";
import { errorIn, fail as tagged, json, type Env, readBody } from "./env.ts";
import { limit } from "./limits.ts";
import { DAY, MAX_DAYS } from "./tokens.ts";
import { arr, Bad, bool, check, int, num, obj, oneOf, opt, str, type Guard, type Of } from "@rustybuns/util/guard";
import { GRAPH_MAX } from "./graph.ts";
import { isDoc, text } from "./lines.ts";
import { httpUrl, b64, b64url, hex, sha256 } from "./util.ts";

const MAX_TOKENS = 20;
export const CI_TOKEN_DAYS = 90;
const DOCS = "https://docs.github.com/rest";
/** GitHub's errors are {message, documentation_url}; clients read message. */
const fail = (message: string, status: number, headers?: Record<string, string>) => json({ message, documentation_url: DOCS }, status, headers);

/** /api/repos/:o/:r/checks/tokens: the owner's to make and revoke. */
export async function ciTokenRoutes(req: Request, env: Env, p: string[], owner: string, repo: string, user: string | null): Promise<Response | null> {
  if (p[4] !== "checks" || p[5] !== "tokens") return null;
  if (user !== owner) return tagged("OwnerOnly", "owner only");
  if (!p[6] && req.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, label, last4, created_by, created_at, expires_at, last_used_at FROM ci_tokens WHERE owner = ? AND repo = ? ORDER BY created_at DESC").bind(owner, repo).all();
    return json(results.map((t: any) => ({ ...t, expired: t.expires_at <= Date.now() })));
  }
  if (!p[6] && req.method === "POST") {
    const b = await readBody<"label" | "days">(req);
    const label = typeof b.label === "string" ? b.label.trim().slice(0, 60) : "";
    if (!label) return tagged("BadInput", "label: which CI it's for, like jenkins");
    const days = b.days ?? CI_TOKEN_DAYS;
    if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > MAX_DAYS) return tagged("BadInput", `days: 1 to ${MAX_DAYS}`);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM ci_tokens WHERE owner = ? AND repo = ?").bind(owner, repo).first();
    if ((n?.n as number ?? 0) >= MAX_TOKENS) return tagged("TooManyCiTokens", `at most ${MAX_TOKENS} CI tokens a repo: revoke one first`);
    const secret = "csci_" + b64url(crypto.getRandomValues(new Uint8Array(32)));
    const now = Date.now();
    const t = { id: crypto.randomUUID().slice(0, 8), label, last4: secret.slice(-4), created_by: user, created_at: now, expires_at: now + days * DAY };
    await env.DB.prepare("INSERT INTO ci_tokens (id, owner, repo, label, hash, last4, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(t.id, owner, repo, t.label, await sha256(secret), t.last4, t.created_by, t.created_at, t.expires_at).run();
    await audit(env, req, { actor: user, action: "ci_token.create", owner, repo, target: t.id, detail: label });
    return json({ ...t, token: secret }, 201);
  }
  if (p[6] && !p[7] && req.method === "DELETE") {
    const r = await env.DB.prepare("DELETE FROM ci_tokens WHERE id = ? AND owner = ? AND repo = ?").bind(p[6], owner, repo).run();
    if (!r.meta?.changes) return tagged("NoSuchToken", "no such token");
    await audit(env, req, { actor: user, action: "ci_token.revoke", owner, repo, target: p[6] });
    return json({ ok: true });
  }
  return null;
}

/** The repo's live CI token a request carries, as `token …` or `Bearer …`, or null (an expired one too). */
async function ciToken(req: Request, env: Env, owner: string, repo: string) {
  const secret = /^(?:token|bearer)\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!secret) return null;
  const t = await env.DB.prepare("SELECT id, label, last_used_at FROM ci_tokens WHERE hash = ? AND owner = ? AND repo = ? AND expires_at > ?").bind(await sha256(secret), owner, repo, Date.now()).first<{ id: string; label: string; last_used_at: number | null }>();
  // Last used, to the minute.
  if (t && (!t.last_used_at || Date.now() - t.last_used_at > 60_000)) await env.DB.prepare("UPDATE ci_tokens SET last_used_at = ? WHERE id = ?").bind(Date.now(), t.id).run();
  return t;
}

/** The ref a sha belongs to: the one its runs are on, or it went upstream from, else main. */
async function refOf(env: Env, owner: string, repo: string, sha: string) {
  const run = await env.DB.prepare("SELECT ref FROM check_runs WHERE owner = ? AND repo = ? AND sha = ? ORDER BY id DESC LIMIT 1").bind(owner, repo, sha).first();
  const watch = run ? null : await env.DB.prepare("SELECT ref FROM check_watches WHERE owner = ? AND repo = ? AND sha = ?").bind(owner, repo, sha).first();
  if (run || watch) return (run?.ref ?? watch?.ref) as string;
  // Main's tip is main's. A sha the repo has never shown is filed under itself, so it can't pass for main's newest commit
  // and hide the real one's runs; `commits/:sha/status` still reads it back.
  return sha === await headOf(env, owner, repo, "main") ? "main" : sha;
}

const iso = (t: number | null) => t ? new Date(t).toISOString() : null;
const ms = (s: unknown) => typeof s === "string" && !Number.isNaN(Date.parse(s)) ? Date.parse(s) : null;

/**
 * A run that came in as a commit status, shaped like GitHub's status object. Its description is its log's first line, which
 * a CI token (never crew) reads only on a repo without private lines (`logsAreCrews`): `hide` leaves it out.
 */
const asStatus = (r: CheckRun, base: string, hide: boolean) => ({
  id: r.id, url: `${base}/statuses/${r.sha}`, context: r.name,
  state: r.status === "passed" ? "success" : r.status === "failed" || r.status === "cancelled" ? "failure" : "pending",
  description: hide ? null : r.log.split("\n").find(Boolean) ?? null, target_url: r.url,
  created_at: iso(r.created_at), updated_at: iso(r.finished_at ?? r.started_at ?? r.created_at),
});

/** GitHub's check-run status and conclusion as ours (none when it gave neither), or what's wrong with them. */
function checkStatus(b: { status?: unknown; conclusion?: unknown }): { status?: Status } | { error: string } {
  if (typeof b.conclusion === "string" && b.conclusion) return { status: fromCheckRun({ status: "completed", conclusion: b.conclusion }) };
  if (b.conclusion) return { error: "conclusion: a GitHub check-run conclusion" };
  if (b.status === undefined) return {};
  if (b.status === "completed") return { error: "conclusion: required when status is completed" };
  const status = (["queued", "in_progress"] as const).find((s) => s === b.status);
  return status ? { status: fromCheckRun({ status, conclusion: null }) } : { error: "status: queued, in_progress or completed" };
}

/** A check run's output, as its log: title, summary and text. */
const outputLog = (o: unknown) => {
  const x = (o ?? {}) as { title?: unknown; summary?: unknown; text?: unknown };
  return [x.title, x.summary, x.text].filter((s) => typeof s === "string" && s).join("\n\n") || undefined;
};

/** /api/gh/v3/…: GitHub's read routes (with a personal token), and its status and check-run writes and their reads (with a CI token), for external CI. */
export async function ghCompatRoutes(req: Request, env: Env, path: string[], url: URL, inner: Inner): Promise<Response | null> {
  // /api/v3 too: where `gh` with GH_HOST (and any GitHub Enterprise client given only the host) looks.
  const p = path[1] === "v3" ? ["api", "gh", ...path.slice(1)] : path;
  if (p[1] !== "gh" || p[2] !== "v3") return null;
  const read = await ghReads(req, p, url, inner);
  if (read) return read;
  if (p[3] !== "repos" || !p[4] || !p[5]) return fail("Not Found", 404);
  const [owner, repo] = [p[4], p[5]], rest = p.slice(6);
  const t = await ciToken(req, env, owner, repo);
  // A token for another repo, or none, can't tell this one exists.
  if (!t) return req.headers.get("authorization") ? fail("Bad credentials", 401) : fail("Not Found", 404);
  // Each token counts on its own, so a leaked one can only flood so far before it's revoked.
  const slow = await limit(req, env, "ci", `${owner}/${repo}#${t.id}`, false);
  if (slow) return fail(await errorIn(slow, "Slow down"), 429, { "retry-after": slow.headers.get("retry-after") ?? "60" });
  const by = `ci:${t.label}`, base = `${url.origin}/api/gh/v3/repos/${owner}/${repo}`;
  const body = () => readBody<"state" | "context" | "target_url" | "description" | "name" | "head_sha" | "status" | "conclusion" | "details_url" | "external_id" | "started_at" | "completed_at" | "output">(req);

  // POST statuses/:sha: one run per context, moved on or (once finished) started again.
  if (rest[0] === "statuses" && rest[1] && !rest[2] && req.method === "POST") {
    const b = await body(), sha = rest[1];
    const state = (["pending", "success", "failure", "error"] as const).find((x) => x === b.state);
    if (!state) return fail("state: pending, success, failure or error", 422);
    const context = String(b.context ?? "default").slice(0, 100), status = fromState(state);
    const target = httpUrl(b.target_url), about = typeof b.description === "string" ? b.description.slice(0, 140) : "";
    const had = await env.DB.prepare("SELECT * FROM check_runs WHERE owner = ? AND repo = ? AND sha = ? AND external_id = ? AND runner = 'external' ORDER BY id DESC LIMIT 1")
      .bind(owner, repo, sha, `status:${context}`).first<CheckRun>();
    const run = had && !DONE.has(had.status)
      ? await updateRun(env, had, { status, url: target, log: about }, by)
      : await recordRun(env, { owner, repo, ref: await refOf(env, owner, repo, sha), sha, name: context, runner: "external", runner_label: t.label, status, url: target, external_id: `status:${context}` }, by)
        .then((r) => about ? updateRun(env, r, { log: about }, by) : r);
    return json(asStatus(run!, base, await logsAreCrews(env, owner, repo)), 201);
  }

  // POST check-runs: a new run.
  if (rest[0] === "check-runs" && !rest[1] && req.method === "POST") {
    const b = await body();
    if (typeof b.name !== "string" || !b.name || b.name.length > 100 || typeof b.head_sha !== "string" || !b.head_sha) return fail("name and head_sha, please", 422);
    const s = checkStatus(b);
    if ("error" in s) return fail(s.error, 422);
    const sha = b.head_sha;
    let run = await recordRun(env, {
      owner, repo, ref: await refOf(env, owner, repo, sha), sha, name: b.name, runner: "external", runner_label: t.label, status: s.status,
      url: httpUrl(b.details_url), external_id: typeof b.external_id === "string" ? `check:${b.external_id}` : null,
      started_at: ms(b.started_at), finished_at: ms(b.completed_at),
    }, by);
    const log = outputLog(b.output);
    if (log) run = (await updateRun(env, run, { log }, by))!;
    return json(shaped(run), 201);
  }

  // PATCH check-runs/:id: move it on. A finished run stays finished.
  if (rest[0] === "check-runs" && rest[1] && !rest[2] && req.method === "PATCH") {
    const id = Number(rest[1]);
    const run = Number.isInteger(id) && id > 0 ? await get(env, id) : null;
    if (!run || run.owner !== owner || run.repo !== repo || run.runner !== "external") return fail("Not Found", 404);
    const b = await body();
    const s = checkStatus(b);
    if ("error" in s) return fail(s.error, 422);
    const after = await updateRun(env, run, { status: s.status, url: httpUrl(b.details_url), log: outputLog(b.output) }, by);
    return after ? json(shaped(after)) : fail(`it's ${run.status} already`, 422);
  }

  // GET commits/:sha/status and commits/:sha/check-runs: what they wrote, read back.
  if (rest[0] === "commits" && rest[1] && !rest[3] && req.method === "GET" && (rest[2] === "status" || rest[2] === "check-runs")) {
    const { results } = await env.DB.prepare("SELECT * FROM check_runs WHERE owner = ? AND repo = ? AND sha = ? ORDER BY id").bind(owner, repo, rest[1]).all<CheckRun>();
    const latest = new Map<string, CheckRun>();
    for (const r of results) latest.set(r.name, r);
    const runs = [...latest.values()];
    if (rest[2] === "check-runs") {
      const checks = runs.filter((r) => !r.external_id?.startsWith("status:"));
      return json({ total_count: checks.length, check_runs: checks.map(shaped) });
    }
    const hide = await logsAreCrews(env, owner, repo);
    const statuses = runs.filter((r) => r.external_id?.startsWith("status:")).map((r) => asStatus(r, base, hide));
    const state = statuses.some((s) => s.state === "failure") ? "failure" : statuses.length && statuses.every((s) => s.state === "success") ? "success" : "pending";
    return json({ state, sha: rest[1], total_count: statuses.length, statuses, repository: { full_name: `${owner}/${repo}` } });
  }
  return fail("Not Found", 404);
}

// GitHub's read routes (#5702), so `gh api` (GH_HOST, GH_ENTERPRISE_TOKEN) and Octokit (a GitHub Enterprise baseUrl) read a
// repo here unchanged. Each one asks codeSplitter's own route with the caller's personal token (sent as `token …` or
// `Bearer …`, as GitHub clients send a PAT) and answers that reply in GitHub's shape, so access, rate limits and private
// lines are decided where they always are. Read-only: no write routes. A codeSplitter branch stands in for a pull
// request (numbered in the order the branches were opened; a merged one is closed and merged). Branches have no commits
// of their own until they merge, so a branch's and a pull's sha are main's tip. Lists past one page carry GitHub's
// `Link` header, which `gh api --paginate` and Octokit follow as given.
//
//   GET /api/gh/v3/user, /users/:u                 who the token is, or anyone
//   GET /api/gh/v3/user/repos, /users/:u/repos     their repos you may see
//   GET /api/gh/v3/repos/:o/:r                     the repo
//   GET /api/gh/v3/repos/:o/:r/branches[/:b]       main and the open branches
//   GET /api/gh/v3/repos/:o/:r/commits[?path=]     main's commits, newest first (the last 200), or one file's
//   GET /api/gh/v3/repos/:o/:r/commits/:ref        one of them, by sha or branch
//   GET /api/gh/v3/repos/:o/:r/contents/:path[?ref=]  a file (base64, or raw with Accept: application/vnd.github.raw) or a folder
//   GET /api/gh/v3/repos/:o/:r/pulls[?state=], /pulls/:n  the branches, as pull requests

/** Sends a request into the app as a call of the outer one (worker.ts counts it against the caller). */
export type Inner = (r: Request) => Promise<Response>;

const MAX_MS = Number.MAX_SAFE_INTEGER;
const any = str(Infinity, { min: 0 });
// The replies of codeSplitter's own routes that these read, as far as they read them.
const Session = obj({ user: opt(str()) });
const RepoListed = obj({ owner: str(), name: str(), visibility: oneOf(["public", "private"] as const), created_at: opt(num(0, MAX_MS)) });
const Profile = obj({ user: obj({ name: str(), bio: opt(any), avatar: opt(any) }), repos: arr(RepoListed, Infinity) });
const Repo = obj({ owner: str(), name: str(), visibility: oneOf(["public", "private"] as const), branch: opt(str()), upstream: opt(any), created_at: opt(num(0, MAX_MS)), canWrite: bool(false) });
const Branch = obj({ name: str(), by: str(), status: str(), parent: opt(str()), created_at: num(0, MAX_MS), merged_at: opt(num(0, MAX_MS)) });
const Graph = obj({ commits: arr(obj({ hash: str(), parents: arr(str(), Infinity), message: any, author: any, at: num(0, MAX_MS) }), Infinity), more: bool(false) });
const FileHistory = obj({ commits: arr(obj({ hash: str(), parents: opt(arr(str(), Infinity)), subject: any, author: any, date: str() }), Infinity), more: bool(false) });
const Tree = obj({ entries: arr(obj({ name: str(Infinity), path: str(Infinity), type: oneOf(["file", "dir"] as const) }), Infinity) });
const Protect = obj({ on: bool(false) });
type Repo = Of<typeof Repo>;
type Branch = Of<typeof Branch>;
type Commit = { sha: string; parents: string[]; message: string; author: string; at: number };

/** A codeSplitter reply that isn't a yes, as GitHub would say it: never a git error. */
async function ghFailure(res: Response) {
  if (res.status === 401) return fail("Bad credentials", 401);
  if (res.status === 403) return fail(await errorIn(res, "Forbidden"), 403);
  if (res.status === 404) return fail("Not Found", 404);
  if (res.status === 429) return fail("API rate limit exceeded", 429, { "retry-after": res.headers.get("retry-after") ?? "60" });
  // 202: a fork still landing.
  if (res.status === 202) return fail("This repository is still being copied in: try again in a minute", 409);
  return fail("codeSplitter couldn't answer just now: try again in a minute", 503);
}

const numQ = (url: URL, k: string) => { const v = url.searchParams.get(k); return v === null ? undefined : Number(v); };
/** GitHub's page and per_page (30 a page, 100 at most). */
const pageOf = (url: URL) => ({ per: int(1, 100, 30)(numQ(url, "per_page")), page: int(1, 1_000_000, 1)(numQ(url, "page")) });

/** One page of `items`, with GitHub's Link header when there are more (`next` says so when the list was cut short). */
function paged(url: URL, items: unknown[], next?: boolean) {
  const { per, page } = pageOf(url);
  const at = (n: number) => { const u = new URL(url); u.searchParams.set("per_page", String(per)); u.searchParams.set("page", String(n)); return u.toString(); };
  const links = [
    ...(next ?? items.length > page * per ? [`<${at(page + 1)}>; rel="next"`] : []),
    ...(page > 1 ? [`<${at(page - 1)}>; rel="prev"`, `<${at(1)}>; rel="first"`] : []),
  ];
  return json(items.slice((page - 1) * per, page * per), 200, links.length ? { link: links.join(", ") } : {});
}

/** A whole number for a name, as GitHub gives every user and repo an id. */
const idOf = async (s: string) => parseInt((await sha256(s)).slice(0, 12), 16);
/** Git's blob sha of these bytes, as GitHub names a file's contents. */
const blobSha = async (bytes: Uint8Array) => {
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`), all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  return hex(await crypto.subtle.digest("SHA-1", all));
};

/** /api/gh/v3/… GET: GitHub's read routes, or null for the CI routes below them. */
async function ghReads(req: Request, p: string[], url: URL, inner: Inner): Promise<Response | null> {
  if (req.method !== "GET" && req.method !== "HEAD") return null;
  const api = `${url.origin}/api/gh/v3`, site = url.origin;
  const secret = /^(?:token|bearer)\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  /** codeSplitter's own route, asked with the caller's token (or cookie): its reply through `g`, or GitHub's failure. */
  const ask = async <T>(path: string, g: Guard<T>): Promise<T | Response> => {
    const headers = new Headers();
    if (secret) headers.set("authorization", `Bearer ${secret}`);
    const cookie = req.headers.get("cookie");
    if (cookie) headers.set("cookie", cookie);
    const res = await inner(new Request(new URL(path, url.origin), { headers }));
    if (!res.ok || res.status === 202) return ghFailure(res);
    const v = check(g, await res.json().catch(() => null));
    return v ?? fail("codeSplitter couldn't answer just now: try again in a minute", 503);
  };
  const enc = encodeURIComponent;
  const ghUser = (login: string, id: number) => ({
    login, id, node_id: `U_${login}`, type: login.startsWith("agent-") ? "Bot" : "User", site_admin: false,
    url: `${api}/users/${enc(login)}`, html_url: `${site}/#/u/${enc(login)}`, avatar_url: "", repos_url: `${api}/users/${enc(login)}/repos`,
  });
  type GhUser = ReturnType<typeof ghUser>;
  /** The GitHub user of each login, ids worked out once. */
  const users = async (logins: string[]) => {
    const out = new Map<string, GhUser>();
    for (const login of new Set(logins)) out.set(login, ghUser(login, await idOf(`user:${login}`)));
    return (login: string) => out.get(login) ?? ghUser(login, 0);
  };
  const ghRepo = async (r: Pick<Repo, "owner" | "name" | "visibility" | "created_at"> & Partial<Repo>, who: (l: string) => GhUser, me?: string | null) => ({
    id: await idOf(`repo:${r.owner}/${r.name}`), node_id: `R_${r.owner}/${r.name}`, name: r.name, full_name: `${r.owner}/${r.name}`,
    owner: who(r.owner), private: r.visibility === "private", visibility: r.visibility, fork: !!r.upstream, description: null,
    url: `${api}/repos/${enc(r.owner)}/${enc(r.name)}`, html_url: `${site}/#/r/${enc(r.owner)}/${enc(r.name)}`,
    default_branch: r.branch ?? "main", created_at: iso(r.created_at ?? null), updated_at: iso(r.created_at ?? null), pushed_at: iso(r.created_at ?? null),
    ...(me !== undefined && { permissions: { admin: !!me && me === r.owner, maintain: !!me && me === r.owner, push: !!r.canWrite, triage: !!r.canWrite, pull: true } }),
  });
  const me = async () => {
    const s = await ask("/api/session", Session);
    if (s instanceof Response) return s;
    return s.user ?? fail("Requires authentication", 401);
  };
  const profile = async (login: string) => {
    const u = await ask(`/api/users/${enc(login)}`, Profile);
    if (u instanceof Response) return u;
    const who = await users([login, ...u.repos.map((r) => r.owner)]);
    return { u, who };
  };

  // GET /user, /users/:u: a person, and their repos.
  if ((p[3] === "user" && (!p[4] || (p[4] === "repos" && !p[5]))) || (p[3] === "users" && p[4] && (!p[5] || (p[5] === "repos" && !p[6])))) {
    const login = p[3] === "user" ? await me() : p[4]!;
    if (login instanceof Response) return login;
    const got = await profile(login);
    if (got instanceof Response) return got;
    if ((p[3] === "user" ? p[4] : p[5]) === "repos") return paged(url, await Promise.all(got.u.repos.map((r) => ghRepo(r, got.who))));
    return json({ ...got.who(login), name: login, avatar_url: httpUrl(got.u.user.avatar) ?? "", bio: got.u.user.bio || null, public_repos: got.u.repos.filter((r) => r.visibility === "public").length });
  }

  if (p[3] !== "repos" || !p[4] || !p[5]) return null;
  const [o, r] = [p[4], p[5]], rest = p.slice(6), here = `/api/repos/${enc(o)}/${enc(r)}`;
  const known = !rest[0] || ["branches", "contents", "pulls"].includes(rest[0]) || (rest[0] === "commits" && !rest[2]);
  if (!known) return null;
  const repo = await ask(here, Repo);
  if (repo instanceof Response) return repo;
  const main = repo.branch ?? "main";
  const branches = async () => {
    const b = await ask(`${here}/branches`, arr(Branch, Infinity));
    // Numbered in the order they were opened: rows are never deleted, so a number stays the branch's.
    return b instanceof Response ? b : b.sort((x, y) => x.created_at - y.created_at || (x.name < y.name ? -1 : 1));
  };
  const commits = async (limit: number, path?: string): Promise<{ list: Commit[]; more: boolean } | Response> => {
    if (path) {
      const h = await ask(`${here}/gitpath?path=${enc(path)}&limit=${limit}`, FileHistory);
      return h instanceof Response ? h : { list: h.commits.map((c) => ({ sha: c.hash, parents: c.parents ?? [], message: c.subject, author: c.author, at: Date.parse(c.date) })), more: h.more };
    }
    const g = await ask(`${here}/graph?limit=${limit}`, Graph);
    return g instanceof Response ? g : { list: g.commits.map((c) => ({ sha: c.hash, parents: c.parents, message: c.message, author: c.author, at: c.at })), more: g.more };
  };
  const tip = async () => {
    const c = await commits(1);
    return c instanceof Response ? c : c.list[0]?.sha ?? null;
  };
  const ghCommit = (c: Commit) => ({
    sha: c.sha, node_id: `C_${c.sha}`, url: `${api}/repos/${enc(o)}/${enc(r)}/commits/${c.sha}`, html_url: `${site}/#/r/${enc(o)}/${enc(r)}`,
    commit: { message: c.message, author: { name: c.author, email: null, date: iso(c.at) }, committer: { name: c.author, email: null, date: iso(c.at) }, comment_count: 0 },
    author: null, committer: null, parents: c.parents.map((s) => ({ sha: s, url: `${api}/repos/${enc(o)}/${enc(r)}/commits/${s}` })),
  });
  const ghBranch = (name: string, sha: string | null, protect: boolean) => ({
    name, commit: { sha, url: sha && `${api}/repos/${enc(o)}/${enc(r)}/commits/${sha}` }, protected: protect,
  });

  // GET /repos/:o/:r
  if (!rest[0]) {
    const s = await ask("/api/session", Session);
    return json(await ghRepo(repo, await users([o]), s instanceof Response ? null : s.user ?? null));
  }

  // GET /repos/:o/:r/branches[/:b]: main, then the open branches, newest first. Main's protection is the repo's.
  if (rest[0] === "branches" && !rest[2]) {
    const [list, sha, guard] = [await branches(), await tip(), await ask(`${here}/protect`, Protect)];
    if (list instanceof Response) return list;
    if (sha instanceof Response) return sha;
    const on = !(guard instanceof Response) && guard.on;
    const all = [ghBranch(main, sha, on), ...list.filter((b) => b.status === "open").reverse().map((b) => ghBranch(b.name, sha, false))];
    if (!rest[1]) return paged(url, all);
    const one = all.find((b) => b.name === rest[1]);
    return one ? json(one) : fail("Branch not found", 404);
  }

  // GET /repos/:o/:r/commits[?path=] and commits/:ref
  if (rest[0] === "commits") {
    const { per, page } = pageOf(url);
    const want = rest[1] ? GRAPH_MAX : Math.min(GRAPH_MAX, page * per);
    const c = await commits(want, rest[1] ? undefined : url.searchParams.get("path")?.replace(/^\/+|\/+$/g, "") || undefined);
    if (c instanceof Response) return c;
    if (!rest[1]) return paged(url, c.list.map(ghCommit), c.list.length > page * per || (c.more && page * per < GRAPH_MAX));
    const ref = rest[1], open = ref === main || ref === "HEAD" ? null : (await branches());
    if (open instanceof Response) return open;
    // A branch's commit is main's tip: its changes are line edits until it merges.
    const found = !open || open.some((b) => b.name === ref && b.status === "open") ? c.list[0]
      : ref.length >= 7 && /^[0-9a-f]+$/.test(ref) ? c.list.find((x) => x.sha.startsWith(ref)) : undefined;
    return found ? json({ ...ghCommit(found), files: [] }) : fail(`No commit found for SHA: ${ref}`, 422);
  }

  // GET /repos/:o/:r/contents/:path[?ref=]: a folder's entries, or a file in base64 (raw with Accept: application/vnd.github.raw).
  if (rest[0] === "contents") {
    const path = rest.slice(1).join("/").replace(/^\/+|\/+$/g, ""), ref = url.searchParams.get("ref") || main;
    let on = "";
    if (ref !== main && ref !== "HEAD") {
      const list = await branches();
      if (list instanceof Response) return list;
      if (!list.some((b) => b.name === ref && b.status === "open")) return fail(`No commit found for the ref ${ref}`, 404);
      on = `&branch=${enc(ref)}`;
    }
    const where = (q: string) => `${api}/repos/${enc(o)}/${enc(r)}/contents/${q.split("/").map(enc).join("/")}?ref=${enc(ref)}`;
    const entry = (e: { name: string; path: string; type: "file" | "dir" }) => ({
      type: e.type, name: e.name, path: e.path, sha: "", size: 0, url: where(e.path), html_url: `${site}/#/r/${enc(o)}/${enc(r)}/${enc(e.path)}`, git_url: null, download_url: null,
    });
    const folder = async (dir: string) => ask(`${here}/tree?path=${enc(dir)}${on}`, Tree);
    const up = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    const parent = path ? await folder(up) : null;
    if (parent instanceof Response) return parent;
    const hit = parent?.entries.find((e) => e.path === path);
    if (path && !hit) return fail("Not Found", 404);
    if (!hit || hit.type === "dir") {
      const t = await folder(path);
      return t instanceof Response ? t : json(t.entries.map(entry));
    }
    const doc = await ask(`${here}/do/file?path=${enc(path)}${on}`, (v) => { if (isDoc(v)) return v; throw new Bad("a lines doc"); });
    if (doc instanceof Response) return doc;
    const bytes = new TextEncoder().encode(text(doc));
    if (/application\/vnd\.github(\.v3)?\.raw/.test(req.headers.get("accept") ?? "")) return new Response(bytes, { headers: { "content-type": "text/plain; charset=utf-8" } });
    const sha = await blobSha(bytes);
    return json({ ...entry(hit), sha, size: bytes.length, encoding: "base64", content: b64(bytes).replace(/.{60}/g, "$&\n") });
  }

  // GET /repos/:o/:r/pulls[?state=open|closed|all] and pulls/:n: the branches, numbered in the order they were opened.
  if (rest[0] === "pulls" && !rest[2]) {
    const [list, sha] = [await branches(), await tip()];
    if (list instanceof Response) return list;
    if (sha instanceof Response) return sha;
    const who = await users([o, ...list.map((b) => b.by)]);
    const repoObj = await ghRepo(repo, who);
    const pull = (b: Branch, n: number) => ({
      url: `${api}/repos/${enc(o)}/${enc(r)}/pulls/${n}`, id: n, node_id: `PR_${o}/${r}/${n}`, number: n, html_url: `${site}/#/r/${enc(o)}/${enc(r)}`,
      state: b.status === "open" ? "open" : "closed", locked: false, title: b.name, body: null, user: who(b.by), draft: false,
      created_at: iso(b.created_at), updated_at: iso(b.merged_at ?? b.created_at), closed_at: iso(b.merged_at ?? null), merged_at: iso(b.merged_at ?? null),
      merged: b.status === "merged",
      head: { label: `${o}:${b.name}`, ref: b.name, sha, user: who(o), repo: repoObj },
      base: { label: `${o}:${b.parent ?? main}`, ref: b.parent ?? main, sha, user: who(o), repo: repoObj },
    });
    const pulls = list.map((b, i) => pull(b, i + 1));
    if (rest[1]) {
      const n = Number(rest[1]);
      return Number.isInteger(n) && pulls[n - 1] ? json(pulls[n - 1]) : fail("Not Found", 404);
    }
    const state = oneOf(["open", "closed", "all"] as const);
    const want = check(state, url.searchParams.get("state") ?? "open");
    if (!want) return fail("state: open, closed or all", 422);
    return paged(url, pulls.filter((x) => want === "all" || x.state === want).reverse());
  }
  return null;
}
