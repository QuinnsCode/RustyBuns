// One sitting (#6816): a new app from the starter, one line changed in the editor, a preview deploy. The starter comes
// file by file (never the whole repo's tarball), its first commit is the maker's own, so the preview goes up without
// approving anybody else's code first.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dirs, fakeGitHub, git, local } from "./tarball-kit.ts";
import { STARTER } from "../src/starter.ts";
import { review } from "../src/deploy-review.ts";
import type { Runner } from "../src/preview.ts";

/** GitHub's "o/big": a big repo with the starter in game/. */
function upstream() {
  const dir = mkdtempSync(join(tmpdir(), "cs-journey-"));
  dirs.push(dir);
  const files = {
    "README.md": "the whole repo\n",
    "other/huge.txt": "not the starter\n",
    "game/package.json": '{ "name": "starter-game" }\n',
    "game/rustybuns.config.ts": 'export default { name: "starter-game", targets: { edge: { provider: "cloudflare" } } };\n',
    "game/content/first-screen.json": '{\n  "title": "Starter Game",\n  "play": "Play"\n}\n',
  };
  for (const [p, c] of Object.entries(files)) { mkdirSync(join(dir, p, ".."), { recursive: true }); writeFileSync(join(dir, p), c); }
  git(dir, "init", "-q", "-b", "main"); git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "someone else's change to the big repo");
  return { dir, sha: git(dir, "rev-parse", "HEAD") };
}

test("new app from the starter, one line edited, a preview deploy: all in one sitting", async () => {
  const { dir, sha } = upstream();
  const call = await local({ GH_CLI: "off" });
  const seen: string[] = [];
  // No tarball to hand out: one asked for fails the dig.
  const restore = fakeGitHub(sha, join(dir, "no-such.tgz"), { dir, seen, limited: true }), was = { ...STARTER };
  Object.assign(STARTER, { repo: "o/big", folder: "game" });
  const ran: string[] = [];
  const runner: Runner = {
    async exec(cmd, _cwd, out) {
      const line = cmd.join(" ");
      ran.push(line);
      if (line.includes("rev-parse")) out(`${(await review(call.env, "ana", "rocket-golf")).tip}\n`);
      if (line.includes("bun -e")) out('RB {"adopt":false,"edge":true,"box":false}\n');
      if (line.includes("rustybuns deploy")) out('url: "https://rocket-golf-preview.ana.workers.dev"\n');
      return 0;
    },
    fetch: async () => ({ status: 200 }),
  };
  call.env.PREVIEW_RUNNER = runner;
  const post = (url: string, body: unknown) => call("ana", url, { method: "POST", body: JSON.stringify(body) });
  try {
    await post("/api/login", { name: "ana" });

    // New app: the starter's files, renamed, as a repo of hers.
    expect((await post("/api/github/starter", { name: "rocket-golf", title: "Rocket Golf" })).status).toBe(201);
    expect(seen.sort()).toEqual(["game/content/first-screen.json", "game/package.json", "game/rustybuns.config.ts"]);

    // Edit one line, as the editor does, and commit it.
    const path = "content/first-screen.json";
    const doc = await (await call("ana", `/api/repos/ana/rocket-golf/do/file?path=${path}`)).json() as { lines: { id: string; rev: number; text: string }[] };
    expect(doc.lines.map((l) => l.text)).toContain('  "title": "Rocket Golf",');
    const play = doc.lines.find((l) => l.text.includes('"play"'))!;
    expect((await post(`/api/repos/ana/rocket-golf/do/ops?path=${path}`, { ops: [{ kind: "set", line: play.id, base: play.rev, text: '  "play": "Tee off"' }] })).status).toBe(200);
    expect((await post(`/api/repos/ana/rocket-golf/do/commit?path=${path}`, { message: "Tee off" })).status).toBeLessThan(300);
    const main = await call.artifacts.get("ana--rocket-golf");
    expect(await (await main.readFile({ ref: "main", path }))!.text()).toContain('"play": "Tee off"');

    // Nothing waits on her: the starter's commit and her edit are both her own.
    const checked = await review(call.env, "ana", "rocket-golf");
    expect(checked.commits).toEqual([]);

    // The preview goes up, answers and comes down.
    expect((await post("/api/repos/ana/rocket-golf/preview", {})).status).toBe(202);
    let run: any;
    for (const end = performance.now() + 15_000; performance.now() < end;) {
      run = (await (await call("ana", "/api/repos/ana/rocket-golf/preview")).json() as any).run;
      if (run?.done) break;
      await Bun.sleep(10);
    }
    expect(Object.fromEntries(run.steps.map((s: any) => [s.key, s.status]))).toEqual({ clone: "done", install: "done", deploy: "done", check: "done", destroy: "done" });
    expect(run.url).toBe("https://rocket-golf-preview.ana.workers.dev");
    expect(run.commit).toBe(checked.tip);
    expect(ran.find((l) => l.includes("rustybuns deploy"))).toContain(`--stage ${run.stage}`);
  } finally { restore(); Object.assign(STARTER, was); }
});
