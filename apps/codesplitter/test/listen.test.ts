import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { local as boot, type Call } from "../src/local.ts";
import { text, type Doc } from "../src/lines.ts";
import { upstreamOf } from "../src/listen.ts";

// End to end: real git, in-process D1.
setDefaultTimeout(20_000);
const opened: { close(): void }[] = [];
afterAll(() => { for (const o of opened) o.close(); });
const post = (call: Call, user: string | null, path: string, body: unknown) => call(user, path, { method: "POST", body: JSON.stringify(body) });

const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);

test("upstream's parts: a repo, or a dug folder of one", () => {
  expect(upstreamOf("github:o/r", "main")).toEqual({ repo: "o/r", branch: "main", folder: "" });
  expect(upstreamOf("github:o/r/tree/feat/x/apps/web", "feat/x")).toEqual({ repo: "o/r", branch: "feat/x", folder: "apps/web" });
  expect(upstreamOf("https://example.com/r.git", "main")).toBeNull();
});

test("a dug fork hears upstream move on, and takes its changes onto a branch (#870)", async () => {
  const call = await boot({ GH_CLI: "off" });
  opened.push(call);
  // GitHub, faked: git's ref list, the compare API and raw files. Anything else is the app's own.
  const real = globalThis.fetch, asked: string[] = [];
  let tip = A;
  const files: Record<string, Record<string, string>> = {
    [A]: { "README.md": "hello\nmiddle\nworld\n", "old.ts": "x\n", "src/a.ts": "a = 1\n" },
    [B]: { "README.md": "hello\nmiddle\nworld, again\n", "new.ts": "n\n", "src/a.ts": "a = 1\n", "logo.png": "\0png" },
  };
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof u === "string" ? u : u instanceof URL ? u.href : u.url);
    if (url.hostname === "github.com" && url.pathname === "/o/r.git/info/refs") return new Response(`${tip} HEAD\0side-band symref=HEAD:refs/heads/main\n${tip} refs/heads/main\n`);
    if (url.hostname === "api.github.com") {
      asked.push(url.pathname);
      if (url.pathname === `/repos/o/r/compare/${A}...${B}`) return Response.json({ ahead_by: 2, files: [
        { filename: "README.md", status: "modified" }, { filename: "old.ts", status: "removed" }, { filename: "new.ts", status: "added" }, { filename: "logo.png", status: "added" }] });
      if (url.pathname === `/repos/o/r/compare/${B}...${C}`) return new Response("{}", { status: 403 });
      return new Response("{}", { status: 404 });
    }
    if (url.hostname === "raw.githubusercontent.com") {
      const [, , , sha, ...path] = url.pathname.split("/");
      const t = files[sha!]?.[path.join("/")];
      return t === undefined ? new Response("", { status: 404 }) : new Response(t);
    }
    return real(u as any, init);
  }) as any;
  const { push } = await import("../src/git.ts");
  call.artifacts.import = (async (params: any) => {
    const art = await call.artifacts.create(params.target.name, { setDefaultBranch: "main" });
    await push(art.remote, art.token, { changes: files[A]!, message: "upstream", author: "upstream" });
    return art;
  }) as any;
  try {
    for (const u of ["ana", "bo"]) await post(call, u, "/api/login", { name: u });
    expect((await post(call, "ana", "/api/github/dig", { repo: "o/r" })).status).toBe(201);

    // Nothing new: git's ref list says so, and the API isn't asked.
    let u = await (await call("ana", "/api/repos/ana/r/upstream")).json() as any;
    expect([u.repo, u.branch, u.commit, u.tip, u.behind]).toEqual(["o/r", "main", A, A, 0]);
    expect(asked).toEqual([]);

    // Ana changes a line of the README here.
    const q = "?path=README.md", doc = await (await call("ana", `/api/repos/ana/r/do/file${q}`)).json() as Doc;
    await post(call, "ana", `/api/repos/ana/r/do/ops${q}`, { ops: [{ kind: "set", line: doc.lines[0]!.id, base: doc.lines[0]!.rev, text: "hello from ana" }] });

    // Upstream moves on: the page hears it once it's stale, the owner any time.
    tip = B;
    expect((await (await call("ana", "/api/repos/ana/r/upstream")).json() as any).behind).toBe(0);   // heard a moment ago
    expect((await post(call, "bo", "/api/repos/ana/r/upstream/hear", {})).status).toBe(403);
    u = await (await post(call, "ana", "/api/repos/ana/r/upstream/hear", {})).json() as any;
    expect([u.tip, u.behind]).toEqual([B, 2]);
    const meta = await (await call("bo", "/api/repos/ana/r")).json() as any;
    expect([meta.upstream_tip, meta.upstream_behind]).toEqual([B, 2]);

    // Take them: a branch of what upstream changed, ana's line kept where upstream didn't touch it.
    expect((await post(call, "bo", "/api/repos/ana/r/upstream/take", {})).status).toBe(403);
    const took = await (await post(call, "ana", "/api/repos/ana/r/upstream/take", {})).json() as any;
    expect(took).toMatchObject({ name: "upstream-bbbbbbb", from: A, commit: B, commits: 2, files: ["README.md", "new.ts"], deleted: ["old.ts"], skipped: ["logo.png"] });
    const onBranch = async (path: string) => text(await (await call("ana", `/api/repos/ana/r/do/file?path=${path}&branch=upstream-bbbbbbb`)).json() as Doc);
    expect(await onBranch("README.md")).toBe("hello from ana\nmiddle\nworld, again");
    expect(await onBranch("new.ts")).toBe("n");
    // Main is as it was until the branch merges; the fork now stands at upstream's tip.
    expect(text(await (await call("ana", `/api/repos/ana/r/do/file${q}`)).json() as Doc)).toBe("hello from ana\nmiddle\nworld");
    u = await (await call("ana", "/api/repos/ana/r/upstream")).json() as any;
    expect([u.commit, u.tip, u.behind]).toEqual([B, B, 0]);
    expect((await post(call, "ana", "/api/repos/ana/r/upstream/take", {})).status).toBe(409);

    // The hourly cron hears it next; GitHub's rate limit spent, it still knows the tip moved.
    tip = C;
    await call.env.DB.prepare("UPDATE repos SET upstream_heard_at = 0 WHERE owner = 'ana' AND name = 'r'").run();
    const { hearDue } = await import("../src/listen.ts");
    await hearDue(call.env);
    u = await (await call("ana", "/api/repos/ana/r/upstream")).json() as any;
    expect([u.tip, u.behind]).toEqual([C, null]);
  } finally { globalThis.fetch = real; }
});

test("a desktop dig answers while its clone is still landing, not with a 500", async () => {
  const call = await boot({ GH_CLI: "off" });
  opened.push(call);
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof u === "string" ? u : u instanceof URL ? u.href : u.url);
    if (url.hostname === "github.com" && url.pathname === "/o/slow.git/info/refs") return new Response(`${A} HEAD\0side-band symref=HEAD:refs/heads/main\n${A} refs/heads/main\n`);
    if (url.hostname === "api.github.com") return new Response("{}", { status: 404 });
    return real(u as any, init);
  }) as any;
  const { push } = await import("../src/git.ts");
  // The local binding's import: it answers at once and clones in the background.
  const arts = call.artifacts as any;
  arts.import = (async (params: any) => {
    const name = params.target.name;
    arts.importing = Bun.sleep(100).then(async () => {
      const art = await arts.create(name, { setDefaultBranch: "main" });
      await push(art.remote, art.token, { changes: { "README.md": "hi\n" }, message: "upstream", author: "upstream" });
    });
    return { id: "", name, description: null, defaultBranch: "main", remote: arts.remote(name), token: "" };
  }) as any;
  try {
    await post(call, "ana", "/api/login", { name: "ana" });
    expect((await post(call, "ana", "/api/github/dig", { repo: "o/slow" })).status).toBe(201);
  } finally { globalThis.fetch = real; }
});

test("a file opened while its repo is still being copied in says so, opens once it lands, and a copy that failed says that (#8518)", async () => {
  const call = await boot({ GH_CLI: "off" });
  opened.push(call);
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof u === "string" ? u : u instanceof URL ? u.href : u.url);
    if (url.hostname === "github.com" && url.pathname.endsWith("/info/refs")) return new Response(`${A} HEAD\0side-band symref=HEAD:refs/heads/main\n${A} refs/heads/main\n`);
    if (url.hostname === "api.github.com") return new Response("{}", { status: 404 });
    return real(u as any, init);
  }) as any;
  const { push } = await import("../src/git.ts");
  const arts = call.artifacts as any, held = Promise.withResolvers<void>();
  // The local import, its clone held until the test lets it go: get() refuses the repo meanwhile, as Cloudflare's does.
  arts.import = (async (params: any) => {
    const name = params.target.name;
    arts.busy.set(name, "IMPORT_IN_PROGRESS");
    arts.importing = held.promise.then(async () => {
      if (name.includes("broken")) return;
      const art = await arts.create(name, { setDefaultBranch: "main" });
      await push(art.remote, art.token, { changes: { "README.md": "hi\n" }, message: "upstream", author: "upstream" });
    }).finally(() => arts.busy.delete(name));
    return { id: "", name, description: null, defaultBranch: "main", remote: arts.remote(name), token: "" };
  }) as any;
  const open = async (repo: string, route = "file") => {
    const r = await call("ana", `/api/repos/ana/${repo}/do/${route}?path=README.md`);
    return { status: r.status, body: await r.json() as any };
  };
  try {
    await post(call, "ana", "/api/login", { name: "ana" });
    const clones: Promise<unknown>[] = [];
    for (const repo of ["slow", "broken"]) {
      expect((await post(call, "ana", "/api/github/dig", { repo: `o/${repo}` })).status).toBe(201);
      clones.push(arts.importing);
    }
    for (const route of ["file", "commits"]) {
      const early = await open("slow", route);
      expect([early.status, early.body.tag, early.body.error]).toEqual([409, "StillCopying", "this repo is still being copied in"]);
    }
    // The routes that take lines of a file say the same, and work once it's in (#8524).
    const pl = await (await post(call, "ana", "/api/playlists", { title: "good lines" })).json() as any;
    const takes = (repo: string): [string, () => Promise<Response>, number][] => {
      const lines = { owner: "ana", repo, path: "README.md", from: 1, to: 1 }, api = `/api/repos/ana/${repo}`;
      return [
        ["collect", () => post(call, "ana", `/api/playlists/${pl.id}/tracks`, lines), 201],
        ["share", () => post(call, "ana", `${api}/shares`, lines), 201],
        ["follow", () => post(call, "ana", "/api/follows", lines), 201],
        ["stamp", () => post(call, "ana", `${api}/stamps`, { ...lines, stamp: "gem" }), 201],
        ["see stamps", () => call("ana", `${api}/stamps?path=README.md`), 200],
        ["unstamp", () => call("ana", `${api}/stamps?path=README.md&stamp=gem&line=x`, { method: "DELETE" }), 200],
        ["cut", () => post(call, "ana", `${api}/cuts`, lines), 201],
        // app.ts was written here, so only the import it follows needs the repo's git
        ["cut what imports", () => post(call, "ana", `${api}/cuts`, { path: "app.ts", from: 1, to: 2 }), 201],
      ];
    };
    const refused = async (repo: string, tag: string) => {
      for (const [what, take] of takes(repo)) {
        const r = await take(), body = await r.json() as any;
        expect([repo, what, r.status, body.tag]).toEqual([repo, what, 409, tag]);
      }
      const cut = await call.env.DB.prepare("SELECT (SELECT COUNT(*) FROM branches WHERE repo = ?1) + (SELECT COUNT(*) FROM cuts WHERE repo = ?1) AS n").bind(repo).first() as { n: number };
      expect(cut.n, "nothing half cut").toBe(0);
    };
    for (const repo of ["slow", "broken"]) {
      const made = await post(call, "ana", `/api/repos/ana/${repo}/files`, { path: "app.ts", content: "import { hi } from \"./lib.ts\";\nhi();\n" });
      expect(made.status).toBe(201);
    }
    await refused("slow", "StillCopying");
    held.resolve();
    await Promise.all(clones);
    for (const [what, take, ok] of takes("slow")) expect([what, (await take()).status]).toEqual([what, ok]);
    const landed = await open("slow");
    expect([landed.status, landed.body.lines?.map((l: any) => l.text)]).toEqual([200, ["hi"]]);
    const lost = await open("broken");
    expect([lost.status, lost.body.tag]).toEqual([409, "CopyFailed"]);
    expect(lost.body.error).toContain("never landed");
    await refused("broken", "CopyFailed");
  } finally { globalThis.fetch = real; }
});
