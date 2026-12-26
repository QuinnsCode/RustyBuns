import { expect, setDefaultTimeout, test } from "bun:test";
import { Octokit } from "@octokit/rest";
import { local as boot } from "./app-kit.ts";
import { watchGithub } from "../src/checks.ts";
import { stillClock } from "./still-clock.ts";

setDefaultTimeout(30_000);

const SHA = "b".repeat(40);
const GH = "/api/gh/v3/repos/ryan/lab";

/** The app, a repo with a CI token, and a client that calls it the way a GitHub client would. */
async function app() {
  const call = await boot({ GH_CLI: "off" });
  const send = (user: string, url: string, body: unknown, method = "POST") => call(user, url, { method, body: JSON.stringify(body) });
  await send("ryan", "/api/login", { name: "ryan" });
  await send("ryan", "/api/repos", { name: "lab" });
  await send("ryan", "/api/repos/ryan/lab/files", { path: "a.ts", content: "one\ntwo" });
  const made = await (await send("ryan", "/api/repos/ryan/lab/checks/tokens", { label: "jenkins" })).json() as { id: string; token: string };
  const github = (path: string, body?: unknown, method = body === undefined ? "GET" : "POST", auth = `token ${made.token}`) =>
    call(null, GH + path, { method, headers: { authorization: auth, accept: "application/vnd.github+json" }, ...(body !== undefined && { body: JSON.stringify(body) }) });
  // Main went upstream as SHA, as the mirror's push records it.
  await watchGithub(call.env as any, "ryan", "lab", "main", SHA);
  const checks = async (ref = "main") => (await call("ryan", `/api/repos/ryan/lab/checks?ref=${ref}`)).json() as Promise<any>;
  return { call, send, made, github, checks };
}

test("CI tokens: the owner's to make, list and revoke; the secret shows once", async () => {
  const { call, send, made, github } = await app();
  expect(made.token).toStartWith("csci_");
  await send("ana", "/api/login", { name: "ana" });
  expect((await send("ana", "/api/repos/ryan/lab/checks/tokens", { label: "x" })).status).toBe(403);
  expect((await send("ryan", "/api/repos/ryan/lab/checks/tokens", {})).status).toBe(400);
  const list = await (await call("ryan", "/api/repos/ryan/lab/checks/tokens")).json() as any[];
  expect(list).toMatchObject([{ id: made.id, label: "jenkins", last4: made.token.slice(-4), created_by: "ryan" }]);
  expect(JSON.stringify(list)).not.toContain(made.token);

  // No token, a wrong one, or one for another repo: GitHub's answers.
  expect((await github("/commits/" + SHA + "/status", undefined, "GET", "")).status).toBe(404);
  const bad = await github("/commits/" + SHA + "/status", undefined, "GET", "token nope");
  expect(bad.status).toBe(401);
  expect(await bad.json()).toMatchObject({ message: "Bad credentials" });
  await send("ryan", "/api/repos", { name: "other" });
  expect((await call(null, `/api/gh/v3/repos/ryan/other/commits/${SHA}/status`, { headers: { authorization: `token ${made.token}` } })).status).toBe(401);
  // Bearer works as well as token, and the token reaches nothing else.
  expect((await github("/commits/" + SHA + "/status", undefined, "GET", `Bearer ${made.token}`)).status).toBe(200);
  expect((await call(null, "/api/repos/ryan/lab/checks", { headers: { authorization: `Bearer ${made.token}` } })).status).toBe(401);

  expect((await send("ryan", `/api/repos/ryan/lab/checks/tokens/${made.id}`, {}, "DELETE")).status).toBe(200);
  expect((await github("/commits/" + SHA + "/status")).status).toBe(401);
});

test("POST statuses/:sha: a run per context, moved on, read back, and in GET /checks", async () => {
  const { github, checks } = await app();
  const posted = await github(`/statuses/${SHA}`, { state: "pending", context: "ci/jenkins", target_url: "https://ci.example/1", description: "building" });
  expect(posted.status).toBe(201);
  expect(await posted.json()).toMatchObject({ context: "ci/jenkins", state: "pending", target_url: "https://ci.example/1", description: "building" });
  // The token's label names the CI in the checks pill.
  expect((await checks()).runs).toMatchObject([{ name: "ci/jenkins", runner: "external", runner_label: "jenkins", status: "running", sha: SHA, url: "https://ci.example/1" }]);

  await github(`/statuses/${SHA}`, { state: "success", context: "ci/jenkins", description: "all good" });
  await github(`/statuses/${SHA}`, { state: "error", context: "ci/lint" });
  const k = await checks();
  expect(k.runs).toHaveLength(2);
  expect(k.runs).toMatchObject([{ name: "ci/jenkins", status: "passed" }, { name: "ci/lint", status: "failed" }]);

  const combined = await (await github(`/commits/${SHA}/status`)).json() as any;
  expect(combined).toMatchObject({ state: "failure", sha: SHA, total_count: 2 });
  expect(combined.statuses.map((s: any) => [s.context, s.state])).toEqual([["ci/jenkins", "success"], ["ci/lint", "failure"]]);

  // A finished context posted again is a re-run: a new run, the newest one counting.
  await github(`/statuses/${SHA}`, { state: "pending", context: "ci/lint" });
  expect((await checks()).runs.find((r: any) => r.name === "ci/lint")).toMatchObject({ status: "running" });
  expect((await github(`/statuses/${SHA}`, { state: "great" })).status).toBe(422);
});

test("a status on a sha the repo never showed stays off main's checks", async () => {
  const { github, checks } = await app();
  await github(`/statuses/${SHA}`, { state: "success", context: "ci/jenkins" });
  const stray = "c".repeat(40);
  expect((await github(`/statuses/${stray}`, { state: "failure", context: "ci/jenkins" })).status).toBe(201);
  expect((await checks()).runs).toMatchObject([{ name: "ci/jenkins", status: "passed", sha: SHA }]);
  expect(await (await github(`/commits/${stray}/status`)).json()).toMatchObject({ state: "failure", total_count: 1 });
});

test("check-runs: POST and PATCH move a run on, GET reads them back", async () => {
  const { github, checks, call } = await app();
  const made = await github("/check-runs", { name: "build", head_sha: SHA, status: "in_progress", details_url: "https://ci.example/b" });
  expect(made.status).toBe(201);
  const run = await made.json() as any;
  expect(run).toMatchObject({ name: "build", head_sha: SHA, status: "in_progress", conclusion: null, html_url: "https://ci.example/b" });

  const done = await github(`/check-runs/${run.id}`, { status: "completed", conclusion: "failure", output: { title: "2 failed", summary: "see log" } }, "PATCH");
  expect(await done.json()).toMatchObject({ id: run.id, status: "completed", conclusion: "failure" });
  expect(await (await call("ryan", `/api/repos/ryan/lab/checks/${run.id}`)).json()).toMatchObject({ runner: "external", status: "failed", log: "2 failed\n\nsee log" });
  // A finished run stays finished.
  expect((await github(`/check-runs/${run.id}`, { conclusion: "success" }, "PATCH")).status).toBe(422);
  expect((await github("/check-runs", { name: "x", head_sha: SHA, status: "completed" })).status).toBe(422);

  // Completed at once, with a conclusion.
  await github("/check-runs", { name: "lint", head_sha: SHA, conclusion: "success" });
  const read = await (await github(`/commits/${SHA}/check-runs`)).json() as any;
  expect(read.total_count).toBe(2);
  expect(read.check_runs.map((c: any) => [c.name, c.conclusion])).toEqual([["build", "failure"], ["lint", "success"]]);
  expect((await checks()).runs.map((r: any) => [r.name, r.status])).toEqual([["build", "failed"], ["lint", "passed"]]);

  // Only external runs are its to change.
  const ours = await (await call("ryan", "/api/repos/ryan/lab/checks", { method: "POST", body: JSON.stringify({ ref: "main", sha: SHA, name: "test" }) })).json() as any;
  expect((await github(`/check-runs/${ours.id}`, { status: "in_progress" }, "PATCH")).status).toBe(404);
});

test("an external status gates a branch's merge like any required check", async () => {
  const { call, send, github, checks } = await app();
  await send("ryan", "/api/repos/ryan/lab/do/commit?path=a.ts", { message: "first" });
  await send("ryan", "/api/repos/ryan/lab/branches", { name: "tidy" });
  const doc = await (await call("ryan", "/api/repos/ryan/lab/do/file?path=a.ts&branch=tidy")).json() as any;
  await send("ryan", "/api/repos/ryan/lab/do/ops?path=a.ts&branch=tidy", { ops: [{ kind: "set", line: doc.lines[0].id, text: "ONE", base: doc.lines[0].rev }] });
  await send("ryan", "/api/repos/ryan/lab/checks/settings", { required: ["ci/jenkins"] }, "PUT");
  // The branch went upstream as SHA, so a status on SHA is the branch's.
  await watchGithub(call.env as any, "ryan", "lab", "tidy", SHA);

  await github(`/statuses/${SHA}`, { state: "failure", context: "ci/jenkins" });
  expect((await checks("tidy")).gate).toMatchObject({ ok: false, failed: ["ci/jenkins"] });
  expect((await send("ryan", "/api/repos/ryan/lab/branches/tidy/merge", {})).status).toBe(409);

  await github(`/statuses/${SHA}`, { state: "success", context: "ci/jenkins" });
  expect((await checks("tidy")).gate).toMatchObject({ ok: true, passed: ["ci/jenkins"] });
  const m = await send("ryan", "/api/repos/ryan/lab/branches/tidy/merge", {});
  expect(m.status).toBe(200);
  expect(await m.json()).toMatchObject({ status: "merged" });
});

test("on a repo with private lines, a CI token reads a status's state, not its log's first line", async () => {
  const { call, send, github } = await app();
  await github(`/statuses/${SHA}`, { state: "pending", context: "ci/jenkins", description: "building" });
  expect((await (await github(`/commits/${SHA}/status`)).json() as any).statuses[0].description).toBe("building");

  await send("ryan", "/api/repos/ryan/lab/do/commit?path=a.ts", { message: "first" });
  expect((await send("ryan", "/api/repos/ryan/lab/do/private?path=a.ts", { lines: ["L2"], private: true })).status).toBe(200);
  // The crew's log for the run quotes the private line.
  const run = (await (await call("ryan", "/api/repos/ryan/lab/checks?ref=main")).json() as any).runs.find((r: any) => r.name === "ci/jenkins");
  await send("ryan", `/api/repos/ryan/lab/checks/${run.id}`, { log: "expected two\n" }, "PUT");
  expect(await (await call("ryan", `/api/repos/ryan/lab/checks/${run.id}`)).json()).toMatchObject({ log: "expected two\n" });

  const combined = await (await github(`/commits/${SHA}/status`)).json() as any;
  expect(combined.statuses).toMatchObject([{ context: "ci/jenkins", state: "pending", description: null }]);
  expect(JSON.stringify(combined)).not.toContain("two");
  expect(await (await github(`/statuses/${SHA}`, { state: "success", context: "ci/jenkins" })).json()).toMatchObject({ state: "success", description: null });
});

test("an external run waiting in the queue is never a bring-your-own runner's to claim", async () => {
  const { github, send, call } = await app();
  const queued = await (await github("/check-runs", { name: "test", head_sha: SHA, status: "queued" })).json() as any;
  expect((await send("ryan", "/api/repos/ryan/lab/checks/claim", { runner_label: "box-a" })).status).toBe(204);
  expect((await send("ryan", "/api/repos/ryan/lab/checks/claim", { runner_label: "box-a", names: ["test"] })).status).toBe(204);
  expect(await (await call("ryan", `/api/repos/ryan/lab/checks/${queued.id}`)).json()).toMatchObject({ runner: "external", status: "queued", runner_label: "jenkins" });   // the CI token's, not box-a
});

test("each CI token counts against the ci rate limit, from the internet", stillClock(async () => {
  const { call, send, made } = await app();
  await call.env.DB.prepare("INSERT INTO limit_rules (name, max, window_s, enabled, on_fail) VALUES ('ci', 2, 3600, 1, 'reject')").run();
  const report = (token: string, ip = "203.0.113.7") => call(null, `${GH}/statuses/${SHA}`, { method: "POST", headers: { authorization: `token ${token}`, "cf-connecting-ip": ip }, body: JSON.stringify({ state: "pending" }) });
  expect((await report(made.token)).status).toBe(201);
  expect((await report(made.token, "198.51.100.1")).status).toBe(201);
  const over = await report(made.token);
  expect(over.status).toBe(429);
  expect(Number(over.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(await over.json()).toMatchObject({ message: expect.stringMatching(/ci reports is limited to 2 per hour/) });
  // Another token has its own count, and runs from the desktop and tests (no cf-connecting-ip) aren't counted.
  const other = await (await send("ryan", "/api/repos/ryan/lab/checks/tokens", { label: "circle" })).json() as { token: string };
  expect((await report(other.token)).status).toBe(201);
  expect((await call(null, `${GH}/statuses/${SHA}`, { method: "POST", headers: { authorization: `token ${made.token}` }, body: JSON.stringify({ state: "success" }) })).status).toBe(201);
}));

test("CI tokens are MCP tools", async () => {
  const { call } = await app();
  const tools = (await (await call(null, "/api/mcp/tools")).json()) as { name: string; http: string }[];
  expect(tools.filter((t) => t.name.includes("ci_token")).map((t) => `${t.name} ${t.http}`).sort()).toEqual([
    "create_ci_token POST /api/repos/{owner}/{repo}/checks/tokens",
    "list_ci_tokens GET /api/repos/{owner}/{repo}/checks/tokens",
    "revoke_ci_token DELETE /api/repos/{owner}/{repo}/checks/tokens/{id}",
  ]);
});

/** A repo with a commit, a folder and two branches, a read token for it, and Octokit pointed at the app as at GitHub Enterprise. */
async function reader() {
  const call = await boot({ GH_CLI: "off" });
  const send = (user: string, url: string, body: unknown) => call(user, url, { method: "POST", body: JSON.stringify(body) });
  await send("ryan", "/api/login", { name: "ryan" });
  await send("ryan", "/api/repos", { name: "lab" });
  await send("ryan", "/api/repos/ryan/lab/files", { path: "a.ts", content: "one\ntwo" });
  expect((await send("ryan", "/api/repos/ryan/lab/do/commit?path=a.ts", { message: "first" })).status).toBe(200);
  await send("ryan", "/api/repos/ryan/lab/files", { path: "src/b.ts", content: "b" });
  await send("ryan", "/api/repos/ryan/lab/branches", { name: "feat" });
  await send("ryan", "/api/repos/ryan/lab/branches", { name: "fix" });
  const { token } = await (await send("ryan", "/api/tokens", { label: "octokit", scope: "read" })).json() as { token: string };
  // Octokit's own requests, links it follows included, go into the app.
  const fetch = (u: string | URL | Request, init?: RequestInit) => { const url = new URL(u instanceof Request ? u.url : String(u)); return call(null, url.pathname + url.search, init); };
  const octokit = new Octokit({ baseUrl: "http://codesplitter.local/api/gh/v3", auth: token, request: { fetch } });
  return { call, send, token, octokit };
}

test("Octokit reads a repo here as it reads GitHub: user, repo, branches, commits, contents, pulls", async () => {
  const { octokit } = await reader();
  expect((await octokit.users.getAuthenticated()).data).toMatchObject({ login: "ryan", type: "User" });
  expect((await octokit.repos.listForAuthenticatedUser()).data.map((r) => r.full_name)).toContain("ryan/lab");

  const repo = (await octokit.repos.get({ owner: "ryan", repo: "lab" })).data;
  expect(repo).toMatchObject({ full_name: "ryan/lab", default_branch: "main", private: false, owner: { login: "ryan" }, permissions: { push: true } });

  // Main first, then the open branches; --paginate's way, one a page, finds them all through the Link header.
  const branches = await octokit.paginate(octokit.repos.listBranches, { owner: "ryan", repo: "lab", per_page: 1 });
  expect(branches.map((b) => b.name)).toEqual(["main", "fix", "feat"]);

  const commits = (await octokit.repos.listCommits({ owner: "ryan", repo: "lab" })).data;
  expect(commits[0]!.commit.message).toBe("first");
  expect(branches[0]!.commit.sha).toBe(commits[0]!.sha);
  expect((await octokit.repos.getCommit({ owner: "ryan", repo: "lab", ref: commits[0]!.sha.slice(0, 7) })).data.sha).toBe(commits[0]!.sha);

  // A file comes base64, named by git's blob sha; a folder is its entries.
  const file = (await octokit.repos.getContent({ owner: "ryan", repo: "lab", path: "a.ts" })).data;
  if (Array.isArray(file) || file.type !== "file") throw new Error("a.ts should be a file");
  const text = Buffer.from(file.content, "base64").toString();
  expect(text).toBe("one\ntwo");
  expect(file.sha).toBe(new Bun.CryptoHasher("sha1").update(`blob ${text.length}\0${text}`).digest("hex"));
  const src = (await octokit.repos.getContent({ owner: "ryan", repo: "lab", path: "src" })).data;
  expect(Array.isArray(src) && src.map((e) => [e.name, e.type])).toEqual([["b.ts", "file"]]);

  // The branches as pull requests, numbered as they were opened.
  const pulls = (await octokit.pulls.list({ owner: "ryan", repo: "lab" })).data;
  expect(pulls.map((p) => [p.number, p.title, p.state, p.head.ref, p.base.ref])).toEqual([[2, "fix", "open", "fix", "main"], [1, "feat", "open", "feat", "main"]]);
  expect((await octokit.pulls.get({ owner: "ryan", repo: "lab", pull_number: 1 })).data).toMatchObject({ number: 1, title: "feat", merged: false, user: { login: "ryan" } });
});

test("GitHub reads: GitHub's errors for the wrong shape, the wrong token or none, and no writes", async () => {
  const { call, send, token, octokit } = await reader();
  const gh = (path: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}, auth: string | null = `token ${token}`) =>
    call(null, path, { ...init, headers: { ...(auth && { authorization: auth }), ...init.headers } });

  // No token, or a wrong one: GitHub's answers. /api/v3 is where gh with GH_HOST looks, and answers the same.
  expect(await (await gh("/api/gh/v3/user", {}, null)).json()).toMatchObject({ message: "Requires authentication" });
  expect((await gh("/api/gh/v3/user", {}, "token nope")).status).toBe(401);
  expect(await (await gh("/api/v3/user")).json()).toMatchObject({ login: "ryan" });

  // Someone else's private repo is as missing as one that isn't there; neither says why in git's words.
  await send("ana", "/api/login", { name: "ana" });
  await send("ana", "/api/repos", { name: "secret", visibility: "private" });
  for (const [owner, repo] of [["ana", "secret"], ["ryan", "nope"]] as const)
    await expect(octokit.repos.get({ owner, repo })).rejects.toMatchObject({ status: 404, response: { data: { message: "Not Found" } } });
  await expect(octokit.repos.getContent({ owner: "ryan", repo: "lab", path: "missing.ts" })).rejects.toMatchObject({ status: 404 });
  await expect(octokit.repos.getContent({ owner: "ryan", repo: "lab", path: "a.ts", ref: "no-such-branch" })).rejects.toMatchObject({ status: 404 });
  await expect(octokit.repos.getCommit({ owner: "ryan", repo: "lab", ref: "f".repeat(40) })).rejects.toMatchObject({ status: 422 });
  await expect(octokit.pulls.get({ owner: "ryan", repo: "lab", pull_number: 99 })).rejects.toMatchObject({ status: 404 });

  // A query of the wrong shape: a bad state is GitHub's 422, a page size that isn't one is the default.
  const bad = await gh("/api/gh/v3/repos/ryan/lab/pulls?state=merged");
  expect([bad.status, await bad.json()]).toMatchObject([422, { message: "state: open, closed or all" }]);
  expect((await (await gh("/api/gh/v3/repos/ryan/lab/branches?per_page=lots&page=-3")).json() as unknown[]).length).toBe(3);

  // Raw contents, as `gh api -H "Accept: application/vnd.github.raw"` asks.
  expect(await (await gh("/api/gh/v3/repos/ryan/lab/contents/a.ts", { headers: { accept: "application/vnd.github.raw" } })).text()).toBe("one\ntwo");

  // Read-only: a write with a personal token goes nowhere.
  expect((await gh("/api/gh/v3/repos/ryan/lab/pulls", { method: "POST", body: JSON.stringify({ title: "x", head: "feat", base: "main" }) })).status).toBe(401);
});
