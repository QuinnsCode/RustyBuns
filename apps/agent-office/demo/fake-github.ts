// GitHub's device flow, faked: a code is handed out, then "pending" until the person types it, then a token. And the
// GraphQL list of open PRs the checks watch reads (live/checks-done.ts): each PR's head, branch and checks set by
// `checks`, on the stage's clock. "red" fails one fm-daw shard and the apps summary; "none" has no run at all.
export type FakeChecks = "pending" | "green" | "red" | "none";
export interface FakePr { oid: string; state: FakeChecks; branch: string; title: string; draft: boolean; pushedAt: number; endedAt: number }
/** The failed fm-daw shard's job and its log: the test the watch names. */
export const RED_JOB = "test fm-daw 1/10", RED_TEST = "room setup > opens the door";
export const RED_LOG = `${RED_JOB}\tbun test\t2026-12-11T22:22:00Z (fail) ${RED_TEST} [5012ms]`;

export function fakeGitHub(now: () => number = Date.now) {
  const prs = new Map<number, FakePr>();
  const iso = (t: number) => new Date(t).toISOString();
  const run = (name: string, workflow: string, job: number, state: "going" | "pass" | "fail", at: number) => ({ __typename: "CheckRun", name,
    status: state === "going" ? "IN_PROGRESS" : "COMPLETED", conclusion: state === "going" ? null : state === "fail" ? "FAILURE" : "SUCCESS",
    detailsUrl: `https://github.com/demo/repo/actions/runs/1/job/${job}`, completedAt: state === "going" ? null : iso(at), checkSuite: { workflowRun: { workflow: { name: workflow } } } });
  const contexts = (p: FakePr) => p.state === "none" ? []
    : p.state === "pending" ? [run("typecheck", "typecheck", 1, "going", 0), run("plan", "apps", 3, "going", 0)]
    : p.state === "green" ? [run("typecheck", "typecheck", 1, "pass", p.endedAt), run("plan", "apps", 3, "pass", p.endedAt), run("apps", "apps", 9, "pass", p.endedAt)]
    : [run("typecheck", "typecheck", 1, "pass", p.endedAt), run("plan", "apps", 3, "pass", p.endedAt), run(RED_JOB, "apps", 2, "fail", p.endedAt), run("apps", "apps", 9, "fail", p.endedAt)];
  let typed = new Set<string>();
  const users: Record<string, string> = {};
  let n = 0, down = false;
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname === "/login/device/code") {
        n++;
        return Response.json({ device_code: `dev${n}`, user_code: `ABCD-000${n}`, verification_uri: "https://github.com/login/device", expires_in: 900, interval: 0 });
      }
      if (url.pathname === "/login/oauth/access_token") {
        const code = new URLSearchParams(await req.text()).get("device_code") ?? "";
        return Response.json(typed.has(code) ? { access_token: `tok_${code}` } : { error: "authorization_pending" });
      }
      if (url.pathname === "/graphql" && req.method === "POST") {
        if (down) return Response.json({ message: "Server Error" }, { status: 502 });
        const nodes = [...prs].map(([number, p]) => ({ number, headRefOid: p.oid, headRefName: p.branch, isCrossRepository: false, isDraft: p.draft, title: p.title,
          commits: { nodes: [{ commit: { committedDate: iso(p.pushedAt), statusCheckRollup: p.state === "none" ? null : { contexts: { nodes: contexts(p) } } } }] } }));
        return Response.json({ data: { repository: { pullRequests: { nodes } } } });
      }
      if (url.pathname === "/user") {
        const login = users[(req.headers.get("authorization") ?? "").replace("Bearer ", "")];
        return login ? Response.json({ login }) : new Response("{}", { status: 401 });
      }
      return new Response("", { status: 404 });
    },
  });
  return {
    base: `http://localhost:${server.port}`,
    type(device: string, login: string) { users[`tok_${device}`] = login; typed.add(device); },
    expire(login: string) { for (const k of Object.keys(users)) if (users[k] === login) delete users[k]; },
    /** PR `n`'s head and how its checks stand; a new `oid` is a push (its clock starts now). */
    checks(n: number, state: FakeChecks, o: { oid?: string; branch?: string; title?: string; draft?: boolean } = {}) {
      const was = prs.get(n), oid = o.oid ?? was?.oid ?? "a1b2c3", t = now();
      prs.set(n, { oid, state, branch: o.branch ?? was?.branch ?? `office/pr-${n}`, title: o.title ?? was?.title ?? `PR ${n}`, draft: o.draft ?? was?.draft ?? false,
        pushedAt: was && was.oid === oid ? was.pushedAt : t, endedAt: state === "pending" || state === "none" ? 0 : was?.state === state && was.oid === oid ? was.endedAt : t });
    },
    /** A PR closed or merged: gone from the open list. */
    close(n: number) { prs.delete(n); },
    /** GitHub's GraphQL answers 502 while down. */
    down(on: boolean) { down = on; },
    stop: () => server.stop(true),
  };
}
