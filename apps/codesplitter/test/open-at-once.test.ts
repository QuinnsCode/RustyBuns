// Two requests that open a repo's file for the first time at once (#8479). The file page does this: it asks for a
// file's commits and its lines together. Neither may read the file before its lines are in.
import { expect, test } from "bun:test";
import { fakeGitHub, local, tooBigNow, upstream } from "./tarball-kit.ts";

test("a file being opened for the first time is never read empty, and gets its lines once", async () => {
  const { sha, tgz } = upstream(), call = await local({ GH_CLI: "off" }), restore = fakeGitHub(sha, tgz, { limited: true });
  call.artifacts.import = tooBigNow; // the dig takes the fake's tarball, all in when it answers, not a clone of github.com that runs on
  const files = call.env.FILES, real = files.get.bind(files), held = Promise.withResolvers<void>(), go = Promise.withResolvers<void>();
  const lines = async () => (await (await call("ana", "/api/repos/ana/big/do/file?path=src/twin.ts")).json()).lines.map((l: { text: string }) => l.text);
  try {
    await call("ana", "/api/login", { method: "POST", body: JSON.stringify({ name: "ana" }) });
    expect((await call("ana", "/api/github/dig", { method: "POST", body: JSON.stringify({ repo: "o/big" }) })).status).toBe(201);
    // The first request to write the file's lines stops just before they land.
    let first = true;
    files.get = (id: unknown) => ({ fetch: async (r: Request) => {
      if (first && new URL(r.url).pathname === "/ops") { first = false; held.resolve(); await go.promise; }
      return real(id).fetch(r);
    } });
    const commits = call("ana", "/api/repos/ana/big/do/commits?path=src/twin.ts");
    await held.promise;
    expect(await lines()).toEqual(["export const a = 1"]);
    go.resolve();
    expect((await commits).status).toBe(200);
    expect(await lines()).toEqual(["export const a = 1"]);
  } finally { go.resolve(); files.get = real; restore(); }
});
