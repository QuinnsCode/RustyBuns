// A repo of your own, made on the desktop with GitHub out of reach, sent out later (#6993): it becomes a push-out
// mirror of the address you give. This copy is the truth: main goes up, never forced, and nothing comes back.
import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { local as boot } from "../src/local.ts";
import { editHere, get, named, opened, post, root, sh, sync, up, upShow } from "./mirror-kit.ts";

setDefaultTimeout(60_000);

test("a starter repo made here is sent out later: the outside gets main, and an outside that moved on makes it hold", async () => {
  named("sent-out");
  const call = await boot({ GH_CLI: "off" });
  opened.push(call);
  await post(call, "/api/login", { name: "ana" });
  expect((await post(call, "/api/github/starter", { name: "sent-out", title: "Sent Out" })).status).toBe(201);
  await editHere(call, "README.md", 1, "# Made offline");
  const repo = await get(call, "/api/repos/ana/sent-out");
  expect(repo).toMatchObject({ mirror: false, backups: true });
  expect(repo.mirrorable).toBeUndefined();

  // The outside: a bare repo standing in for GitHub. The page asks what would go up before anything does.
  await sh(`git init -q --bare ${up}`);
  const here = await sh(`git --git-dir ${call.artifacts.path("ana--sent-out")} rev-parse main`);
  const count = Number(await sh(`git --git-dir ${call.artifacts.path("ana--sent-out")} rev-list --count main`));
  const seen = await get(call, `/api/repos/ana/sent-out/mirror/turn?url=${encodeURIComponent(up)}`);
  expect(seen).toMatchObject({ url: up, branch: "main", commit: here, ahead: count, mode: "out" });
  expect((await post(call, "/api/repos/ana/sent-out/mirror/turn", { url: up, ahead: count + 1 })).status).toBe(409);
  expect((await post(call, "/api/repos/ana/sent-out/mirror/turn", { url: up, ahead: count, pullOnly: true })).status).toBe(400);
  expect((await post(call, "/api/repos/ana/sent-out/mirror/turn", { url: "not a remote", ahead: count })).status).toBe(400);

  const sent = await post(call, "/api/repos/ana/sent-out/mirror/turn", { url: up, ahead: count });
  expect(sent.status).toBe(201);
  expect(await sent.json()).toMatchObject({ mode: "out", pushOut: true, state: "ok", ahead: 0 });
  expect(await sh(`git --git-dir ${up} rev-parse main`)).toBe(here);
  expect((await upShow("README.md")).split("\n")[0]).toBe("# Made offline");

  // Somebody pushes to the outside: nothing comes in, and nothing there is written over.
  const work = mkdtempSync(join(root, "work-"));
  await sh(`git clone -q ${up} . && git config user.name Bo && git config user.email bo@example.com && printf 'bo\\n' > bo.txt && git add -A && git commit -qm bo && git push -q origin main`, work);
  const theirs = await sh(`git --git-dir ${up} rev-parse main`);
  await editHere(call, "README.md", 1, "# Still here");
  const held = await sync(call);
  expect(held).toMatchObject({ state: "held", mode: "out" });
  expect(held.error).toContain("never pulls");
  expect(await sh(`git --git-dir ${up} rev-parse main`)).toBe(theirs);
  expect((await get(call, "/api/repos/ana/sent-out/tree")).entries.map((e: { name: string }) => e.name)).not.toContain("bo.txt");
});
