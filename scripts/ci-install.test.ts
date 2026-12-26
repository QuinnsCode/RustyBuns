import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Runs the script with a stand-in `bun` that fails `fails` times saying `says`, then works. */
async function install(fails: number, says: string) {
  const dir = mkdtempSync(join(tmpdir(), "ci-install-"));
  try {
    const calls = join(dir, "calls");
    writeFileSync(calls, "");
    writeFileSync(join(dir, "bun"), `#!/bin/sh\necho "$*" >> "${calls}"\n[ "$(wc -l < "${calls}")" -gt ${fails} ] && exit 0\necho "${says}" >&2\nexit 1\n`);
    chmodSync(join(dir, "bun"), 0o755);
    const run = Bun.spawn(["bash", join(import.meta.dir, "ci-install.sh"), "--filter", "./apps/x"], { env: { PATH: `${dir}:/usr/bin:/bin`, CI_INSTALL_WAITS: "0 0" }, stdout: "ignore", stderr: "ignore" });
    const code = await run.exited;
    return { code, calls: readFileSync(calls, "utf8").trim().split("\n") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const DOWNLOAD = "error: failed to download a@github:o/a#1: HTTP 5xx";

test("a failed download is tried again, with the same filters", async () => {
  const { code, calls } = await install(2, DOWNLOAD);
  expect(code).toBe(0);
  expect(calls).toEqual(Array.from({ length: 3 }, () => "install --frozen-lockfile --filter ./apps/x"));
});

test("downloads that keep failing fail the step once the tries run out", async () => {
  const { code, calls } = await install(9, DOWNLOAD);
  expect(code).toBe(1);
  expect(calls).toHaveLength(3);
});

test("a lockfile that moved fails at once", async () => {
  const { code, calls } = await install(9, "error: lockfile had changes, but lockfile is frozen");
  expect(code).toBe(1);
  expect(calls).toHaveLength(1);
});
