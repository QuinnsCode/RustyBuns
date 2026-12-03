import { expect, test } from "bun:test";
import { git } from "../src/mirror.ts";

// #5563: a git a test starts never reaches the keychain, even one given its own GIT_CONFIG_COUNT
// the way a mirror's remote env is. The last credential.helper wins, and empty clears the list.
test("git started in a test has an empty credential helper last, even with its own GIT_CONFIG_COUNT", async () => {
  const own = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "http.lowSpeedLimit", GIT_CONFIG_VALUE_0: "1000" };
  for (const env of [{}, own]) {
    const r = await git(["config", "--get-all", "credential.helper"], undefined, env);
    expect(r.out.split("\n").at(-2)).toBe("");
  }
});
