// Security round 23h: New key on an agent folder whose old key can't be revoked. The old key is a read token for the
// folder, and the folder now holds the new key, so a New key pressed because the old one leaked must not succeed
// while the old one still reads: it fails, and the new token dies with it.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { gitHttp, LocalArtifacts } from "../../../packages/shell-bun/src/bindings/artifacts.ts";
import { makeFolder, newKey } from "../src/folder.ts";
import type { Repo, Repos } from "../src/keep.ts";

const dir = mkdtempSync(join(tmpdir(), "agentworld-revoke-"));
const artifacts = new LocalArtifacts(dir, "agentworld");
const git = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req) => gitHttp(req, [artifacts]) });
artifacts.remoteBase = `http://127.0.0.1:${git.port}`;
afterAll(() => { git.stop(true); rmSync(dir, { recursive: true, force: true }); });

test("New key fails, and its own token is revoked, when the old key can't be", async () => {
  const site = "https://agentworld.test";
  const first = await Effect.runPromise(makeFolder(artifacts, site));
  const revoked: string[] = [];
  // The same Artifacts, but revoking the first key always fails (an outage, a 500).
  const flaky: Repos = {
    create: (name, opts) => artifacts.create(name, opts),
    get: async (name) => {
      const r: Repo = await artifacts.get(name);
      const revokeToken = async (id: string) => {
        if (id === first.token) throw new Error("revoke: 500");
        revoked.push(id);
        return r.revokeToken(id);
      };
      return new Proxy(r, {
        get: (t, p) => {
          if (p === "revokeToken") return revokeToken;
          const v: unknown = Reflect.get(t, p, t);
          return typeof v === "function" ? v.bind(t) : v;
        },
      });
    },
  };
  const got = await Effect.runPromise(Effect.result(newKey(flaky, site, first)));
  expect(got._tag).toBe("Failure");
  if (got._tag === "Failure") expect(got.failure.step).toBe("revoke");
  // The token New key made is gone, so the old key, still alive, reads a folder whose key opens nothing.
  expect(revoked.length).toBe(1);
  expect(revoked[0]).not.toBe(first.token);
});
