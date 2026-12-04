// #7067: GitHub out of reach (a `gh` that can't connect, a dead proxy, no GitHub token, a scratch HOME), and the
// CODESPLITTER_REPO repo standing in: preflight reads its open branches, `bun run pr <branch>` its hooks and checks.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

setDefaultTimeout(60_000);
const dirs: string[] = [];
const scratch = (p: string) => { const d = mkdtempSync(join(tmpdir(), p)); dirs.push(d); return d; };
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

test("GitHub down: preflight names codeSplitter's branches on your files and still stamps; pr shows a branch's hook and checks", async () => {
  let plan: unknown = { engine: "Mervin", order: ["office/old", "office/new"], held: [], waves: [[{ branch: "office/old", after: [] }], [{ branch: "office/new", after: [] }]] };
  const asked: string[] = [];
  const server = Bun.serve({
    port: 0, hostname: "127.0.0.1",
    fetch(req) {
      const u = new URL(req.url);
      if (req.headers.get("authorization") !== "Bearer cst_test") return new Response("no", { status: 401 });
      asked.push(u.pathname + u.search);
      const p = u.pathname.replace("/api/repos/me/repo", "");
      if (p === "/merge-plan") return Response.json(plan);
      if (p === "/dispatch-hint") return Response.json({ files: ["a.ts"], busy: [{ branch: "office/new", files: ["a.ts"] }, { branch: "mine", files: ["a.ts"] }, { branch: "office/old", files: ["a.ts"] }] });
      if (p === "/branches/office%2Fme") return Response.json({ name: "office/me", status: "open", by: "sprocket", files: [] });
      if (p === "/branches/office%2Fme/hooks") return Response.json({ hash: "h1", hooks: [{ at: "after-ester", mode: "ask", say: "waiting" }] });
      if (p === "/checks") return Response.json({ ref: "office/me", sha: "b".repeat(40), runs: [
        { id: 1, name: "typecheck", status: "passed", started_at: 1000, finished_at: 61_000, created_at: 1000 },
        { id: 2, name: "apps", status: "failed", started_at: 1000, finished_at: 5000, created_at: 1000 },
      ], gate: { required: ["typecheck", "apps"], ok: false, passed: ["typecheck"], waiting: [], failed: ["apps"], deferred: [], skipped: [] } });
      return new Response("not here", { status: 404 });
    },
  });
  try {
    const home = scratch("gh-down-home-"), bin = scratch("gh-down-bin-"), dir = scratch("gh-down-repo-");
    writeFileSync(join(bin, "gh"), "#!/bin/sh\necho 'error connecting to api.github.com' >&2\nexit 1\n");
    chmodSync(join(bin, "gh"), 0o755);
    const env: Record<string, string | undefined> = {
      ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, ".config"), PATH: `${bin}:${process.env.PATH}`,
      HTTPS_PROXY: "http://127.0.0.1:9", HTTP_PROXY: "http://127.0.0.1:9", ALL_PROXY: "http://127.0.0.1:9", NO_PROXY: "127.0.0.1",
      GIT_SSH_COMMAND: "false", GH_TOKEN: undefined, GITHUB_TOKEN: undefined, GH_ENTERPRISE_TOKEN: undefined,
      CODESPLITTER_URL: `http://127.0.0.1:${server.port}`, CODESPLITTER_TOKEN: "cst_test", CODESPLITTER_REPO: "me/repo",
    };
    const sh = async (cmd: string[], cwd = dir) => {
      const p = Bun.spawn(cmd, { cwd, env, stdout: "pipe", stderr: "pipe" });
      const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
      return { code: await p.exited, out, err };
    };
    const git = async (...a: string[]) => (await sh(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...a])).out.trim();
    await git("init", "-q", "-b", "main");
    writeFileSync(join(dir, "a.ts"), "1\n"); await git("add", "-A"); await git("commit", "-qm", "base");
    await git("checkout", "-qb", "mine");
    writeFileSync(join(dir, "a.ts"), "2\n"); await git("commit", "-qam", "change a");
    const stamp = join(dir, ".git", "rustybuns-preflight"), preflight = ["bun", join(import.meta.dir, "preflight.ts"), "--base", "main"];

    const pre = await sh(preflight);
    expect(pre.code).toBe(0);
    expect(pre.out).toContain("Read codeSplitter (me/repo), not GitHub");
    expect(pre.out).toContain("Merge after office/old, office/new"); // merge-plan order, your own branch left out
    expect(pre.out).not.toContain("open-PR overlap check was skipped");
    expect(asked).toContain("/api/repos/me/repo/dispatch-hint?paths=a.ts");
    expect(readFileSync(stamp, "utf8")).toBe(`${await git("rev-parse", "HEAD")} 0 \n`); // no GitHub PR named, so the guard asks for none

    plan = { waves: "not a list" }; // a reply of the wrong shape is said, never read as "no branches"
    const odd = await sh(preflight);
    expect(odd.code).toBe(0);
    expect(odd.out).toContain("a reply of the wrong shape");
    expect(odd.out).toContain("open-PR overlap check was skipped");

    const pr = await sh(["bun", join(import.meta.dir, "pr.ts"), "office/me", "--no-wait"], import.meta.dir);
    expect(pr.out.split("\n")[0]).toBe("Read codeSplitter (me/repo), not GitHub: GitHub did not answer.");
    expect(pr.out).toContain("pass    typecheck 1m0s");
    expect(pr.out).toContain("running hook after-ester (ask) waiting for a person");
    expect(pr.out).toContain("FAIL    apps 4s");
    expect(pr.out).toContain("gate    a merge waits, failed apps");
    expect(pr.code).toBe(1);
  } finally { server.stop(true); }
});
