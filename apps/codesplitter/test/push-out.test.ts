import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { root, up, sh, post, get, sync, editHere, mirrored, upstreamCommit, upShow } from "./mirror-kit.ts";

setDefaultTimeout(30_000);

describe("push-out and backups: ready for GitHub going away", () => {
  test("this machine leads, upstream only receives, and main goes out once checks here pass", async () => {
    const call = await mirrored("out") as Awaited<ReturnType<typeof mirrored>> & { env: any };
    expect(await sync(call, { mode: "out" })).toMatchObject({ mode: "out", pushOut: true, pullOnly: false, primary: "here", gated: false });

    // Checks don't run here: a commit goes straight out.
    await editHere(call, "README", 1, "from here");
    expect(await sync(call)).toMatchObject({ state: "ok", ahead: 0 });
    expect(await upShow("README")).toBe("from here\nworld");

    // Checks run here: a commit waits for them, and goes once they pass.
    expect((await call("ana", "/api/repos/ana/up/checks/settings", { method: "PUT", body: JSON.stringify({ where: "here" }) })).status).toBe(200);
    await editHere(call, "README", 2, "checked");
    const waits = await sync(call);
    expect(waits).toMatchObject({ state: "held", gated: true });
    expect(waits.error).toContain("waiting for this machine's checks");
    expect(await upShow("README")).toBe("from here\nworld");
    const tip = await sh(`git --git-dir ${call.artifacts.path("ana--up")} rev-parse main`);
    // A red check keeps it here.
    await call.env.DB.prepare("UPDATE check_runs SET status = 'failed' WHERE owner = 'ana' AND repo = 'up' AND sha = ?").bind(tip).run();
    expect((await sync(call)).error).toContain("failed here");
    expect(await upShow("README")).toBe("from here\nworld");
    await call.env.DB.prepare("UPDATE check_runs SET status = 'passed' WHERE owner = 'ana' AND repo = 'up' AND sha = ?").bind(tip).run();
    expect(await sync(call)).toMatchObject({ state: "ok", ahead: 0 });
    expect(await upShow("README")).toBe("from here\nchecked");
    await call("ana", "/api/repos/ana/up/checks/settings", { method: "PUT", body: JSON.stringify({ where: null }) });

    // Somebody pushes to upstream: nothing comes in, and nothing there is written over.
    await upstreamCommit({ "src/b.ts": "export const b = 1\n" }, "bo's change");
    const theirs = await sh(`git --git-dir ${up} rev-parse main`);
    await editHere(call, "README", 1, "still here");
    const held = await sync(call);
    expect(held).toMatchObject({ state: "held" });
    expect(held.error).toContain("never pulls");
    expect(await sh(`git --git-dir ${up} rev-parse main`)).toBe(theirs);
    expect((await get(call, "/api/repos/ana/up/tree?path=src")).entries.map((e: any) => e.name)).toEqual(["a.ts"]);

    // Two-way for one sync takes them in; push-out again sends the rest.
    expect(await sync(call, { mode: "both" })).toMatchObject({ mode: "both", state: "ok" });
    expect(await sync(call, { mode: "out" })).toMatchObject({ mode: "out", state: "ok", ahead: 0 });
    expect(await upShow("src/b.ts")).toBe("export const b = 1");
  });

  test("every commit is copied to each backup, and a backup that went its own way is never written over", async () => {
    const call = await mirrored("backed");
    const folder = join(root, "spare", "up.git");
    const add = await post(call, "/api/repos/ana/up/backups", { target: folder });
    expect(add.status).toBe(200);
    const here = () => sh(`git --git-dir ${call.artifacts.path("ana--up")} rev-parse main`);
    expect(await add.json()).toMatchObject([{ target: folder, kind: "folder", lastSha: await here(), error: null }]);

    await editHere(call, "README", 1, "backed up");
    await sync(call);
    expect(await sh(`git --git-dir ${folder} show main:README`)).toBe("backed up\nworld");
    expect((await get(call, "/api/repos/ana/up/mirror")).backups).toMatchObject([{ lastSha: await here(), error: null }]);

    // Somebody commits straight into the backup: the next copy leaves it be and says so.
    const work = mkdtempSync(join(root, "work-"));
    await sh(`git clone -q ${folder} . && printf 'odd\\n' > odd && git add -A && git commit -qm odd && git push -q origin main`, work);
    const odd = await sh(`git --git-dir ${folder} rev-parse main`);
    await editHere(call, "README", 2, "again");
    await sync(call);
    const [b] = (await get(call, "/api/repos/ana/up/mirror")).backups;
    expect(b.error).toContain("commits the repo doesn't");
    expect(await sh(`git --git-dir ${folder} rev-parse main`)).toBe(odd);

    // Not a place: a relative folder, the repo itself, or a fourth.
    expect((await post(call, "/api/repos/ana/up/backups", { target: "spare/up.git" })).status).toBe(400);
    expect((await post(call, "/api/repos/ana/up/backups", { target: call.artifacts.path("ana--up") })).status).toBe(400);
    for (const n of [2, 3]) expect((await post(call, "/api/repos/ana/up/backups", { target: join(root, `spare${n}`, "up.git") })).status).toBe(200);
    expect((await post(call, "/api/repos/ana/up/backups", { target: join(root, "spare4", "up.git") })).status).toBe(400);
    // Stopping one keeps its copy.
    const off = await call("ana", "/api/repos/ana/up/backups", { method: "DELETE", body: JSON.stringify({ target: folder }) });
    expect((await off.json()).map((x: any) => x.target)).not.toContain(folder);
    expect(await sh(`git --git-dir ${folder} rev-parse main`)).toBe(odd);
  });
});
