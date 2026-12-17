import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Artifacts } from "../src/env.ts";
import { local, post } from "./app-kit.ts";

// A push over ssh:// on Cloudflare (#5699): git-serve.sh (ssh/) lets it in, then says so (POST /api/ssh/pushed), and
// the app lands it in the files through landPushes, as the desktop lands a push to its own git. Here the "cloud" is
// the local Artifacts with its desktop handles hidden, so the app reads git only through the Artifacts handle, and the
// ssh door is git-serve.sh itself, run by a stand-in ssh. sshd and the container are ssh/try.ts's (it needs Docker).

const SECRET = "gate-secret";
const SERVE = join(import.meta.dir, "../ssh/git-serve.sh");

async function sh(cmd: string[], cwd: string, env: Record<string, string> = {}) {
  const p = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_TERMINAL_PROMPT: "0", ...env } });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  if (code) throw new Error(`${cmd.join(" ")}: ${err || out}`);
  return out.trim();
}

/** The Artifacts binding as Cloudflare's is: no folder on this machine to run git in, so mirror.ts localGit is null. */
const cloudOf = (a: Artifacts): Artifacts => ({
  create: (n, o) => a.create(n, o), get: (n) => a.get(n), import: (p) => a.import(p), ...a.delete && { delete: (n: string) => a.delete!(n) },
});

/** An app with ana's repo lab, README "hello" committed: the desktop's, or (cloud) one that reads git only through Artifacts. */
async function app(cloud: boolean) {
  const call = await local({ GH_CLI: "off", SSH_GATE_SECRET: SECRET });
  if (cloud) call.env.ARTIFACTS = cloudOf(call.env.ARTIFACTS);
  await post(call, "ana", "/api/login", { name: "ana" });
  expect((await post(call, "ana", "/api/repos", { name: "lab", visibility: "public" })).status).toBe(201);
  await post(call, "ana", "/api/repos/ana/lab/files", { path: "README", content: "hello" });
  expect((await post(call, "ana", "/api/repos/ana/lab/do/commit?path=README", { message: "add README" })).status).toBe(200);
  const lines = async () => ((await (await call("ana", "/api/repos/ana/lab/do/file?path=README")).json()) as { lines: { text: string; by: string }[] }).lines.map((l) => [l.text, l.by]);
  const notice = (body: unknown, secret = SECRET) =>
    call(null, "/api/ssh/pushed", { method: "POST", headers: { authorization: `Bearer ${secret}` }, body: JSON.stringify(body) });
  /** A clone of main, set to push straight to the repo's https remote with a write token, as the desktop's Push back is. */
  const https = async () => {
    const [remote, token] = (await (await call(null, `/api/ssh/remote?user=ana&repo=ana/lab&mode=write`, { headers: { authorization: `Bearer ${SECRET}` } })).text()).trim().split("\n");
    const dir = mkdtempSync(join(tmpdir(), "cs-https-"));
    await sh(["git", "init", "-q", "-b", "main"], dir);
    await sh(["git", "config", "remote.origin.url", remote!], dir);
    await sh(["git", "config", "http.extraHeader", `Authorization: Bearer ${token}`], dir);
    await sh(["git", "fetch", "-q", "origin", "main"], dir);
    await sh(["git", "checkout", "-q", "-B", "main", "FETCH_HEAD"], dir);
    return dir;
  };
  /** Push an edit of README over https, straight to the repo's git. */
  const pushHttps = async (text: string) => { const dir = await https(); await edit(dir, text); await sh(["git", "push", "-q", "origin", "main"], dir); };
  return { call, lines, notice, pushHttps };
}

/** Change README in `dir` and commit it as ana would on her laptop. */
async function edit(dir: string, text: string, who = "Ana") {
  writeFileSync(join(dir, "README"), `${text}\n`);
  await sh(["git", "-c", `user.name=${who}`, "-c", `user.email=${who.toLowerCase()}@example.com`, "commit", "-qam", text], dir);
}

/**
 * The ssh door on this machine: git-serve.sh as sshd's forced command for `user`, its lookup the app served over HTTP.
 * `lose`: the gate's POST /api/ssh/pushed notice never reaches the app.
 */
async function sshDoor(call: Awaited<ReturnType<typeof local>>, user = "ana", lose = false) {
  const site = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    fetch: async (req) => {
      const u = new URL(req.url);
      if (lose && u.pathname === "/api/ssh/pushed") return new Response("lost", { status: 502 });
      return call(null, u.pathname + u.search, { method: req.method, headers: req.headers, ...req.method !== "GET" && { body: await req.arrayBuffer() } });
    },
  });
  const dir = mkdtempSync(join(tmpdir(), "cs-ssh-door-"));
  writeFileSync(join(dir, "gate.env"), `LOOKUP_URL=http://127.0.0.1:${site.port}/api/ssh/remote\nGATE_SECRET=${SECRET}\n`);
  // git runs `ssh <host> "git-receive-pack '/ana/lab.git'"`; sshd would hand that command to the forced one.
  const ssh = join(dir, "ssh");
  writeFileSync(ssh, `#!/bin/sh\nfor a; do last=$a; done\nSSH_ORIGINAL_COMMAND=$last GATE_ENV=${join(dir, "gate.env")} exec sh ${SERVE} ${user}\n`);
  chmodSync(ssh, 0o755);
  return { env: { GIT_SSH_COMMAND: ssh }, url: "ssh://git@codesplitter.local/ana/lab.git", stop: () => site.stop(true) };
}

describe("a push over ssh:// on Cloudflare", () => {
  test("lands in the files as the owner's edits, just as an https push to the desktop's git does", async () => {
    // The desktop: an https push to its own git is heard as it lands.
    const desk = await app(false);
    await desk.pushHttps("hello from the laptop");
    for (let i = 0; i < 50 && (await desk.lines())[0]![0] !== "hello from the laptop"; i++) await Bun.sleep(100);
    const want = await desk.lines();
    expect(want).toEqual([["hello from the laptop", "ana"]]);

    // The cloud: the same push through the ssh door.
    const cloud = await app(true);
    const door = await sshDoor(cloud.call);
    try {
      const dir = mkdtempSync(join(tmpdir(), "cs-ssh-ana-"));
      await sh(["git", "clone", "-q", door.url, dir], tmpdir(), door.env);
      await edit(dir, "hello from the laptop");
      await sh(["git", "push", "-q", "origin", "main"], dir, door.env);
      expect(await cloud.lines()).toEqual(want);

      // A forced push would rewrite git under the lines here: the door turns it away, and nothing moves.
      await sh(["git", "reset", "-q", "--hard", "HEAD~1"], dir);
      await edit(dir, "a rewrite");
      await expect(sh(["git", "push", "-q", "--force", "origin", "main"], dir, door.env)).rejects.toThrow();
      expect(await cloud.lines()).toEqual(want);
    } finally { door.stop(); }
  });

  test("a crew member's push to main lands as their own edits; a branch, or main once protected, is turned away", async () => {
    const cloud = await app(true);
    await post(cloud.call, "bo", "/api/login", { name: "bo" });
    await post(cloud.call, "ana", "/api/repos/ana/lab/collaborators", { name: "bo" });
    const door = await sshDoor(cloud.call, "bo");
    try {
      const dir = mkdtempSync(join(tmpdir(), "cs-ssh-bo-"));
      await sh(["git", "clone", "-q", door.url, dir], tmpdir(), door.env);
      await edit(dir, "hello from bo", "Bo");
      await sh(["git", "push", "-q", "origin", "main"], dir, door.env);
      expect(await cloud.lines()).toEqual([["hello from bo", "bo"]]);

      // A git branch of bo's would open as the owner's: the door sends bo to the app for it.
      await sh(["git", "checkout", "-q", "-b", "idea"], dir);
      await edit(dir, "an idea", "Bo");
      await expect(sh(["git", "push", "-q", "origin", "idea"], dir, door.env)).rejects.toThrow(/open a branch in the app/);

      // With main protected, bo's push to it is turned away too, and nothing moves.
      expect((await cloud.call("ana", "/api/repos/ana/lab/protect", { method: "PUT", body: JSON.stringify({ on: true }) })).status).toBe(200);
      await sh(["git", "checkout", "-q", "main"], dir);
      await edit(dir, "bo on a protected main", "Bo");
      await expect(sh(["git", "push", "-q", "origin", "main"], dir, door.env)).rejects.toThrow(/main is protected/);
      expect(await cloud.lines()).toEqual([["hello from bo", "bo"]]);
    } finally { door.stop(); }
  });

  test("deleting main over ssh is turned away, for the crew and the owner alike", async () => {
    const cloud = await app(true);
    await post(cloud.call, "bo", "/api/login", { name: "bo" });
    await post(cloud.call, "ana", "/api/repos/ana/lab/collaborators", { name: "bo" });
    for (const user of ["bo", "ana"]) {
      const door = await sshDoor(cloud.call, user);
      try {
        const dir = mkdtempSync(join(tmpdir(), `cs-ssh-${user}-`));
        await sh(["git", "clone", "-q", door.url, dir], tmpdir(), door.env);
        await expect(sh(["git", "push", "-q", "origin", ":main"], dir, door.env)).rejects.toThrow(/main can't be deleted/);
        // main is still there for the next clone.
        const again = mkdtempSync(join(tmpdir(), `cs-ssh-${user}-`));
        await sh(["git", "clone", "-q", door.url, again], tmpdir(), door.env);
        expect(await sh(["git", "rev-parse", "--abbrev-ref", "HEAD"], again)).toBe("main");
      } finally { door.stop(); }
    }
  });

  test("a crew push whose notice went missing lands at the next write lookup as theirs, not the owner's (#7321)", async () => {
    const cloud = await app(true);
    await post(cloud.call, "bo", "/api/login", { name: "bo" });
    await post(cloud.call, "ana", "/api/repos/ana/lab/collaborators", { name: "bo" });
    const door = await sshDoor(cloud.call, "bo", true);
    try {
      const dir = mkdtempSync(join(tmpdir(), "cs-ssh-bo-"));
      await sh(["git", "clone", "-q", door.url, dir], tmpdir(), door.env);
      await edit(dir, "hello from bo", "Bo");
      await sh(["git", "push", "-q", "origin", "main"], dir, door.env);
      expect(await cloud.lines()).toEqual([["hello", "ana"]]);

      // The owner's next push over ssh asks the write lookup first, which lands bo's.
      expect((await cloud.call(null, "/api/ssh/remote?user=ana&repo=ana/lab&mode=write", { headers: { authorization: `Bearer ${SECRET}` } })).status).toBe(200);
      expect(await cloud.lines()).toEqual([["hello from bo", "bo"]]);
    } finally { door.stop(); }
  });

  test("only the gate's notice, in its shape, lands a push the app wasn't told of", async () => {
    const { lines, notice, pushHttps } = await app(true);
    // A push straight to Artifacts: Cloudflare tells the Worker nothing, so the file still has its old lines.
    await pushHttps("pushed unseen");
    expect(await lines()).toEqual([["hello", "ana"]]);

    expect((await notice({ user: "ana", repo: "ana/lab" }, "not-the-secret")).status).toBe(404);
    expect((await notice({ user: "ana", repo: "ana/lab;rm -rf" })).status).toBe(400);
    expect((await notice({ user: "ana" })).status).toBe(400);
    expect((await notice({ user: "bo", repo: "ana/lab" })).status).toBe(403);
    expect(await lines()).toEqual([["hello", "ana"]]);

    const res = await notice({ user: "ana", repo: "ana/lab" });
    expect(await res.json()).toEqual({ landed: true });
    expect(await lines()).toEqual([["pushed unseen", "ana"]]);
  });
});
