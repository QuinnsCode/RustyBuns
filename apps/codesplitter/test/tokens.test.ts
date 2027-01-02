import { describe, expect, test } from "bun:test";
import { adminRoute } from "../src/tokens.ts";
import { local as boot } from "./app-kit.ts";
import { queueCar } from "../src/train.ts";
import { stillClock } from "./still-clock.ts";

// These run the app end to end (real git, in-process D1): fine alone,
// but a full run on a busy machine can stretch one past bun's 5s default.

/** The app in alias mode with ryan signed in (and an admin), a private repo with a file, and ryan's tokens maker. */
async function app() {
  const call = await boot({ GH_CLI: "off", ADMINS: "ryan" });
  const send = (user: string, url: string, body: unknown, method = "POST") => call(user, url, { method, body: JSON.stringify(body) });
  await send("ryan", "/api/login", { name: "ryan" });
  await send("ryan", "/api/repos", { name: "lab", visibility: "private" });
  await send("ryan", "/api/repos/ryan/lab/files", { path: "a.ts", content: "one\ntwo\nthree" });
  const make = async (scope: string, days?: number) => {
    const res = await send("ryan", "/api/tokens", { label: `${scope} test`, scope, ...(days && { days }) });
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; token: string; scope: string; last4: string; expires_at: number };
  };
  /** Call as a bearer token, no cookie. */
  const as = (token: string, url: string, init: RequestInit = {}) =>
    call(null, url, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers as Record<string, string>) } });
  return { call, send, make, as };
}

test("personal API tokens: made once, scoped, limited and revoked", async () => {
  const j = await app();
  // a token acts as its owner, shows once, and is stored only as a hash
  {
    const { call, make, as } = j;
    const t = await make("read");
    expect(t.token).toMatch(/^cst_[A-Za-z0-9_-]{43}$/);
    expect(t.last4).toBe(t.token.slice(-4));
    expect(t.expires_at - Date.now()).toBeGreaterThan(29 * 86_400_000);
    expect(((await (await as(t.token, "/api/me")).json()) as any).name).toBe("ryan");
    // The private repo is ryan's to read, so it's the token's too; signed out, it isn't there.
    expect((await as(t.token, "/api/repos/ryan/lab/do/file?path=a.ts")).status).toBe(200);
    expect((await call(null, "/api/repos/ryan/lab/do/file?path=a.ts")).status).toBe(404);
    expect(await (await as(t.token, "/api/session")).json()).toMatchObject({ mode: "token", user: "ryan", token: { id: t.id, scope: "read" } });
    // The list never has a secret in it, and the table only a hash.
    const list = await (await call("ryan", "/api/tokens")).json() as any[];
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(t.token);
    const row = await call.env.DB.prepare("SELECT * FROM api_tokens").first();
    expect(JSON.stringify(row)).not.toContain(t.token);
  }

  // read tokens only GET; write tokens do what their owner can
  {
    const { make, as } = j;
    const read = await make("read"), write = await make("write");
    const post = (token: string, url: string, body: unknown) => as(token, url, { method: "POST", body: JSON.stringify(body) });
    const no = await post(read.token, "/api/repos", { name: "nope" });
    expect(no.status).toBe(403);
    expect(no.headers.get("www-authenticate")).toContain("insufficient_scope");
    expect((await post(write.token, "/api/repos", { name: "made" })).status).toBe(201);
    expect((await post(write.token, "/api/repos/ryan/made/files", { path: "x.ts", content: "hi" })).status).toBe(201);
    const c = await post(write.token, "/api/repos/ryan/made/do/commit?path=x.ts", { message: "from an agent" });
    expect(c.status).toBe(200);
    expect(((await c.json()) as any).by).toBe("ryan");
  }

  // a bad, revoked or expired token is a 401, never signed out or the cookie's
  {
    const { call, make, as } = j;
    const t = await make("write");
    expect((await as("cst_nonsense", "/api/me")).status).toBe(401);
    expect((await as("", "/api/me", { headers: { authorization: "Bearer" } })).status).toBe(401);
    // A wrong token next to a good cookie still fails: the bearer decides.
    expect((await call("ryan", "/api/me", { headers: { authorization: "Bearer cst_nonsense" } })).status).toBe(401);
    await call.env.DB.prepare("UPDATE api_tokens SET expires_at = ? WHERE id = ?").bind(Date.now() - 1, t.id).run();
    expect((await as(t.token, "/api/me")).status).toBe(401);
    const u = await make("read");
    expect((await call("ryan", `/api/tokens/${u.id}`, { method: "DELETE" })).status).toBe(200);
    expect((await as(u.token, "/api/me")).status).toBe(401);
    // Someone else's token isn't theirs to revoke (#3940: named).
    const gone = await call("mallory", `/api/tokens/${t.id}`, { method: "DELETE" });
    expect([gone.status, ((await gone.json()) as { tag?: string }).tag]).toEqual([404, "NoSuchToken"]);
  }

  // a token is never an admin, can't touch tokens or the account, and opens no sockets
  {
    const { call, make, as } = j;
    const t = await make("write");
    expect((await call("ryan", "/api/admin/limits")).status).toBe(200);
    for (const [method, url] of [["GET", "/api/admin/limits"], ["GET", "/api/admin/handles"], ["GET", "/api/tokens"], ["POST", "/api/tokens"],
      ["POST", "/api/logout"], ["POST", "/api/login"], ["GET", "/api/repos/ryan/lab/do/ws?path=a.ts"]] as const)
      expect([method, url, (await as(t.token, url, { method, body: method === "POST" ? "{}" : undefined })).status]).toEqual([method, url, 403]);
    expect((await as(t.token, "/api/levels/mitt/import", { method: "POST" })).status).toBe(403);
  }

  // tokens count against their owner's rate limits, admin or not
  await stillClock(async () => {
    const { send, make, as } = j;
    const t = await make("write");
    // Only requests from the internet are counted (cf-connecting-ip). New repos: 10 a day.
    const ip = { "cf-connecting-ip": "203.0.113.9" };
    const statuses = [];
    for (let i = 0; i < 11; i++) statuses.push((await as(t.token, "/api/repos", { method: "POST", headers: ip, body: JSON.stringify({ name: `r${i}` }) })).status);
    expect(statuses.slice(0, 10).every((s) => s === 201)).toBe(true);
    expect(statuses[10]).toBe(429);
    // The cookie is still the admin's, and isn't limited.
    expect((await send("ryan", "/api/repos", { name: "by-cookie" })).status).toBe(201);
  })();

  // a token needs a label, a scope and 1 to 365 days, and a cookie to be made
  {
    const { call, send } = j;
    for (const body of [{ scope: "read" }, { label: "x", scope: "root" }, { label: "x", scope: "read", days: 0 }, { label: "x", scope: "read", days: 366 }, { label: "x", scope: "read", days: 1.5 }]) {
      const res = await send("ryan", "/api/tokens", body);
      expect([body, res.status, ((await res.json()) as { tag?: string }).tag]).toEqual([body, 400, "BadInput"]);
    }
    expect((await call(null, "/api/tokens", { method: "POST", body: JSON.stringify({ label: "x", scope: "read" }) })).status).toBe(401);
  }
});

describe("GET /api/openapi.json", () => {
  const spec = async (call: Awaited<ReturnType<typeof app>>["call"]) => (await (await call(null, "/api/openapi.json")).json()) as any;

  test("names every path parameter, and each operation once", async () => {
    const { call } = await app();
    const s = await spec(call);
    expect(s.openapi).toBe("3.1.0");
    expect(s.servers[0].url).toBe("http://codesplitter.local/api");
    const ids = Object.values(s.paths).flatMap((m: any) => Object.values(m).map((o: any) => o.operationId));
    expect(new Set(ids).size).toBe(ids.length);
    for (const [path, methods] of Object.entries(s.paths) as [string, any][])
      for (const o of Object.values(methods) as any[])
        expect(o.parameters.filter((p: any) => p.in === "path").map((p: any) => p.name)).toEqual([...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
    // Executor's policy keys off these.
    const risky = Object.values(s.paths).flatMap((m: any) => Object.values(m).filter((o: any) => o["x-codesplitter-risky"]).map((o: any) => o.operationId)).sort();
    expect(risky).toEqual(["accept_agent_batch", "answer_ester", "beam_branch", "change_backups", "cherry_pick", "claim_invite", "commit_file", "create_ci_token", "create_invite",
      "create_mirror", "create_repo", "decide_dexter_trim", "delete_branch_file", "delete_mervin_learning", "delete_program", "delete_repo",
      "delete_share", "delete_tag", "deploy", "deploy_destroy", "invite", "land", "make_tag", "merge_branch", "merge_clean_branches",
      "push_branch_upstream", "push_tag_upstream", "record_check", "reject_agent_batch", "remove_backup", "remove_collaborator", "revert_commit", "revoke_ci_token",
      "revoke_invite", "run_cut", "set_check_settings", "set_city", "set_deploy_settings", "set_dexter", "set_mervin_learning", "set_private_lines", "set_protect_main",
      "set_repo_visibility", "share_lines", "start_agent", "start_try", "stop_agents", "sync_mirror", "take_upstream", "turn_into_mirror", "unfollow",
      "unstamp_line", "update_check", "update_me", "withdraw_beam"]);
  });

  test("every read in it answers a token", async () => {
    const { call, send, make, as } = await app();
    const t = await make("read");
    await send("ryan", "/api/repos/ryan/lab/branches", { name: "b" });
    const share = await (await send("ryan", "/api/repos/ryan/lab/shares", { path: "a.ts", from: 1, to: 2 })).json() as { id: string };
    const cut = await (await send("ryan", "/api/repos/ryan/lab/cuts", { pieces: [{ path: "a.ts", from: 1, to: 1 }] })).json() as { id: string };
    const pl = await (await send("ryan", "/api/playlists", { title: "faves" })).json() as { id: number };
    await send("ryan", "/api/me/programs/ryan", { code: "return 1;" }, "PUT");
    const run = await (await send("ryan", "/api/repos/ryan/lab/checks", { ref: "b", sha: "a".repeat(40), name: "test" })).json() as { id: number };
    const invite = await (await send("ryan", "/api/repos/ryan/lab/invites", {})).json() as { token: string };
    // Only a public repo plays (play.ts), and lab is private: the game read is asked of this one.
    await send("ryan", "/api/repos", { name: "game", visibility: "public" });
    await send("ryan", "/api/repos/ryan/game/files", { path: "index.html", content: "<h1>hi</h1>" });
    const repoOf: Record<string, string> = { "/repos/{owner}/{repo}/play-guide": "game", "/repos/{owner}/{repo}/play-now": "game" };
    const car = await queueCar(call.env, "ryan", "lab", ["b"], "ryan", "");
    // A beam needs a git branch: one commit past main, made in the repo's git.
    await send("ryan", "/api/repos/ryan/lab/do/commit?path=a.ts", { message: "a" });
    const bare = call.artifacts.path("ryan--lab"), who = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
    const g = (args: string[], stdin?: string) => Bun.spawnSync(["git", ...args], { cwd: bare, env: { ...process.env, ...who }, ...(stdin && { stdin: new TextEncoder().encode(stdin) }) }).stdout.toString().trim();
    const tree = g(["mktree"], `100644 blob ${g(["hash-object", "-w", "--stdin"], "one\n2\nthree\n")}\ta.ts\n`);
    g(["update-ref", "refs/heads/two", g(["commit-tree", tree, "-p", "main", "-m", "two"])]);
    const beam = await (await send("ryan", "/api/repos/ryan/lab/beams", { branch: "two" })).json() as { id: string };
    // A run to have a thread: its CLI does nothing.
    call.env.AGENT_EXEC = async () => ({ code: 0, out: "" });
    const agent = await (await send("ryan", "/api/repos/ryan/lab/agents", { path: "a.ts", harness: "codex", task: "x" })).json() as { id: number };
    const s = await spec(call);
    const fill: Record<string, string> = { owner: "ryan", repo: "lab", name: "ryan", branch: "b", slug: "mitt", id: "", token: invite.token };
    const ids: Record<string, string> = { "/shares/{id}": share.id, "/cuts/{id}": cut.id, "/playlists/{id}": String(pl.id), "/jobs/{id}": "1", "/repos/{owner}/{repo}/checks/{id}": String(run.id), "/beams/{id}": beam.id, "/beams/{id}/patch": beam.id, "/repos/{owner}/{repo}/train/{id}/files": String(car.id), "/repos/{owner}/{repo}/agents/{id}/thread": String(agent.id) };
    const query: Record<string, string> = { path: "a.ts", rev: "1", q: "one", since: "0" };
    const answers: Record<string, number> = {};
    for (const [path, methods] of Object.entries(s.paths) as [string, any][]) {
      if (!methods.get) continue;
      const url = path.replace(/\{(\w+)\}/g, (_, k) => k === "id" ? ids[path]! : (k === "repo" && repoOf[path]) || fill[k]!);
      const q = methods.get.parameters.filter((p: any) => p.in === "query").map((p: any) => `${p.name}=${query[p.name] ?? ""}`).join("&");
      answers[path] = (await as(t.token, `/api${url}${q ? `?${q}` : ""}`)).status;
    }
    // A level that isn't dug yet (409), a job that never was (404), and lab, which is no mirror or fork (404, 409), still answered as routes.
    expect(Object.entries(answers).filter(([p, n]) => n >= 400 && !(p.startsWith("/levels/") && n === 409) && !(p === "/jobs/{id}" && n === 404) && !(p.includes("/mirror") && (n === 404 || n === 409)))).toEqual([]);
    expect(answers["/repos/{owner}/{repo}/play-guide"]).toBe(200);
  });

  test("a write token edits code but can't manage the repo; admin can; a token can be held to a repo", async () => {
    const { send, call, make, as } = await app();
    const w = await make("write");
    const put = (t: string, url: string, body: unknown, method = "POST") => as(t, url, { method, body: JSON.stringify(body) });
    expect((await put(w.token, "/api/repos/ryan/lab/files", { path: "b.ts", content: "x" })).status).toBeLessThan(300);
    for (const [url, body, method] of [
      ["/api/repos/ryan/lab", { visibility: "public" }, "PUT"],
      ["/api/repos/ryan/lab/collaborators", { name: "agent-x" }, "POST"],
      ["/api/repos/ryan/lab/invites", {}, "POST"],
      ["/api/repos/ryan/lab/hooks", { url: "https://example.com" }, "POST"],
      ["/api/repos/ryan/lab/checks/tokens", { label: "ci" }, "POST"],
      ["/api/repos/ryan/lab/checks/settings", { pinned: true }, "PUT"],
      ["/api/repos/ryan/lab?confirm=lab", {}, "DELETE"],
    ] as const) {
      const r = await put(w.token, url, body, method);
      expect([method, url, r.status]).toEqual([method, url, 403]);
    }
    const a = await make("admin");
    expect((await put(a.token, "/api/repos/ryan/lab", { visibility: "public" }, "PUT")).status).toBe(200);
    // Held to a repo: the rest of the account is out of reach, and an unknown repo is refused.
    expect((await send("ryan", "/api/tokens", { label: "x", scope: "write", repo: "ryan/nope" })).status).toBe(400);
    await send("ryan", "/api/repos", { name: "other", visibility: "private" });
    const h = await (await send("ryan", "/api/tokens", { label: "held", scope: "write", repo: "ryan/lab" })).json() as { token: string };
    expect((await put(h.token, "/api/repos/ryan/lab/files", { path: "c.ts", content: "x" })).status).toBeLessThan(300);
    expect((await put(h.token, "/api/repos/ryan/other/files", { path: "c.ts", content: "x" })).status).toBe(403);
    // Reads that name another repo are refused too; the held repo's own, and the unnamed, stay open.
    for (const u of ["/api/search?q=x&repo=ryan/other", "/api/search?q=x", "/api/game/r/ryan/other/walls"]) expect([u, (await as(h.token, u)).status]).toEqual([u, 403]);
    expect((await as(h.token, "/api/search?q=x&repo=ryan/lab")).status).toBe(200);
    void call;
  });
});

test("a write token edits code but doesn't manage the repo: protect-main, a fresh start and a preview deploy are admin scope", () => {
  const table: [string[], string, boolean][] = [
    [["protect"], "PUT", true], [["protect"], "GET", false], [["branches"], "POST", false],
    [["fresh"], "POST", true], [["fresh"], "DELETE", true], [["fresh"], "GET", false],
    [["preview"], "POST", true], [["preview"], "GET", false],
  ];
  for (const [rest, method, admin] of table) expect([rest[0], method, adminRoute(["api", "repos", "o", "r", ...rest], method)]).toEqual([rest[0], method, admin]);
});
